// Full-game matched comparison with actual published fixtures in an ephemeral
// Worker. The existing gallery is present before navigation/Ready; no test-only
// warmup may hide the first turn of the candidate release.
// Baseline serves exact V305 runtime modules.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createServer,request} from 'node:http';
import {chromium,webkit} from 'playwright';
import WebSocket from 'ws';
import {PLAYER_SPAWNS} from '../src/shared/arena.js';
const engine=process.argv[2]||'chromium',upstream='http://127.0.0.1:8000',worker='http://127.0.0.1:8787',baselineSHA='6146c5687d19c507c3023981b1cea8cac55e0c00';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<120;i++){try{if((await fetch(upstream)).ok&&(await fetch(worker+'/health')).ok)break;}catch{}await delay(500);}
const changed=execFileSync('git',['diff','--name-only',baselineSHA,'HEAD','--','src/','vendor/','index.html','temple-config.js'],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
const old=new Map(changed.map(p=>['/'+p,execFileSync('git',['show',baselineSHA+':'+p],{encoding:'utf8'})]));
old.set('/index.html',execFileSync('git',['show',baselineSHA+':index.html'],{encoding:'utf8'}));old.set('/',old.get('/index.html'));
// Both variants use the same loopback HTTP origin and unmodified network stack.
// Intercept only the changed source bytes on the server, not thousands of
// browser asset/module requests via Playwright routing.
let serveBaseline=false;
const server=createServer((req,res)=>{
 const path=new URL(req.url,upstream).pathname;
 if(serveBaseline&&old.has(path)){const body=Buffer.from(old.get(path));res.writeHead(200,{'Content-Type':path.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Content-Length':body.length,'Cache-Control':'no-store','Cross-Origin-Resource-Policy':'cross-origin'});res.end(body);return;}
 const proxy=request(upstream+req.url,{method:req.method,headers:{...req.headers,host:'127.0.0.1:8000'}},response=>{res.writeHead(response.statusCode,response.headers);response.pipe(res);});proxy.on('error',error=>{if(!res.headersSent)res.writeHead(502);res.end(String(error));});req.pipe(proxy);
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(4173,'127.0.0.1',resolve);});
const site='http://127.0.0.1:'+server.address().port;
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage','--enable-webgl','--enable-unsafe-swiftshader']});
const dims=[[3530,2527],[3695,2688],[2631,2616],...Array.from({length:9},()=>[2048,2048])];
const makeAssets=async()=>{
 const page=await browser.newPage();try{
  await page.route('**/v306-assets',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));await page.goto(site+'/v306-assets');
  const urls=await page.evaluate(async dims=>{const out=[];for(let i=0;i<dims.length;i++){const c=document.createElement('canvas');[c.width,c.height]=dims[i];const x=c.getContext('2d',{alpha:false});x.fillStyle='#284ea3';x.fillRect(0,0,c.width,c.height);x.fillStyle='#cc6332';x.fillRect(0,0,c.width*.56,c.height*.36);x.fillStyle='#81cc45';x.fillRect(c.width*.3,c.height*.5,c.width*.6,c.height*.4);x.fillStyle='#fff';x.font='80px sans-serif';x.fillText(String(i),100,180);const data=c.toDataURL('image/jpeg',.9);c.width=c.height=0;out.push(data.split(',')[1]);}return out;},dims);
  return urls.map(x=>Buffer.from(x,'base64'));
 }finally{await page.close();}
};
try{
 const blobs=await makeAssets();
 // Fixture credentials are local to this disposable CI Worker; never use a
 // production account or copy real exhibition data.
 const post=async(path,body,token,mime='application/json')=>{const res=await fetch(worker+path,{method:'POST',headers:{'Content-Type':mime,...(token?{Authorization:'Bearer '+token}:{})},body:mime==='application/json'?JSON.stringify(body):body,signal:AbortSignal.timeout(30000)});const out=await res.json();assert.equal(res.status,200,JSON.stringify(out));return out;};
 const admin=await post('/api/join',{name:'Ely',color:'#43b59a',memoryCode:'local-fixture-only'}),rows=[];
 // Same authenticated spawn handshake as the existing artwork Worker smoke.
 const socketURL=new URL('/api/socket',worker);socketURL.protocol='ws:';socketURL.searchParams.set('patch','2');socketURL.searchParams.set('token',admin.token);
 const socket=new WebSocket(socketURL),wire=[];socket.on('message',raw=>wire.push(JSON.parse(String(raw))));
 const until=async fn=>{const deadline=Date.now()+15000;while(!fn()){if(Date.now()>deadline)throw Error('Fixture spawn handshake timed out');await delay(10);}};
 try{
  await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
  await until(()=>wire.some(m=>m.type==='welcome'));
  socket.send(JSON.stringify({type:'state',data:{position:PLAYER_SPAWNS[admin.seat],rotation:0,animation:'idle',visible:true,seq:1}}));
  await until(()=>wire.some(m=>m.type==='state-ack'&&m.data.seq===1));
  const uploadWindow=Date.now();
  for(let i=0;i<blobs.length;i++){if(i===8){console.log('V307 fixture: respecting existing 8 uploads/minute rate limit');await delay(Math.max(0,uploadWindow+61000-Date.now()));}const media=await post('/api/art-media',blobs[i],admin.token,'image/jpeg');const published=await post('/api/action',{action:'add-artwork',requestId:crypto.randomUUID(),artwork:{mediaId:media.id,title:'CI JPEG '+i,position:[(i%4-1.5)*4,2,-5-Math.floor(i/4)*4]}},admin.token);rows.push(published.artwork);}
 }finally{socket.close();}
 assert.equal(rows.length,12);const mediaIds=new Set(rows.map(r=>r.mediaId));
 let sequence=0;
 const run=async candidate=>{
  serveBaseline=!candidate;
  console.log('V306_GAME_PHASE '+engine+' '+(candidate?'candidate':'baseline')+' boot');
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  try{
   const page=await context.newPage(),faults=[],crashes=[];
   page.on('pageerror',e=>faults.push(e.message));page.on('crash',()=>crashes.push('crash'));
   await context.addInitScript(()=>{Object.defineProperty(navigator,'platform',{value:'MacIntel'});Object.defineProperty(navigator,'maxTouchPoints',{value:5});localStorage.setItem('temple-backend-url','http://127.0.0.1:8787');});
   let http=0;page.on('request',req=>{const path=new URL(req.url()).pathname;if(path.startsWith('/api/art-media/')&&mediaIds.has(decodeURIComponent(path.slice(15))))http++;});
   const bootStarted=performance.now();await page.goto(site+'/?renderDiag=1',{waitUntil:'domcontentloaded',timeout:120000});
   try{await page.waitForFunction(()=>document.body.classList.contains('ready')&&!!window.templeTest,null,{timeout:240000});}catch(error){console.log('V306_STARTUP_FAILURE '+JSON.stringify(await page.evaluate(()=>({release:document.getElementById('entry-version')?.textContent,startup:window.templeStartupDiagnostics,loading:document.querySelector('#loading')?.textContent?.slice(0,1000),timings:window.templeLoadTimings,config:window.TEMPLE_CONFIG?.backendUrl,resources:performance.getEntriesByType('resource').slice(-15).map(r=>({name:r.name,duration:r.duration,responseStatus:r.responseStatus}))}))),JSON.stringify(faults));throw error;}
   assert.match(await page.locator('#entry-version').textContent(),candidate?/V307/:/V305/,'test must boot the intended real release');
   const bootMs=performance.now()-bootStarted,atReady=await page.evaluate(ids=>({mounted:ids.filter(id=>templeTest.arena.artworks.has(id)).length,stats:templeTest.arena.originalImageDiagnostics(),timings:window.templeLoadTimings}),rows.map(r=>r.id));
   console.log('V307_ENTRY_READY '+JSON.stringify({candidate,bootMs,atReady,http}));
   if(candidate){assert.equal(atReady.mounted,12,'all original fixtures must be mounted BEFORE guest/Google choice');assert.equal(atReady.stats.largeJPEG.gpuAndBlobOnly,12);assert.equal(atReady.stats.largeJPEG.estimatedNativeBytes,0);assert.equal(atReady.timings.galleryRender.failed,0);}
   assert.equal(http,12,'one encoded download per fixture in initial Loading');
   console.log('V306_GAME_PHASE '+engine+' '+(candidate?'candidate':'baseline')+' ready');
   const joinStarted=performance.now(),name='JPEGCI'+(++sequence);await page.locator('#guest-form').waitFor({state:'visible',timeout:30000});await page.locator('#guest-name').fill(name);await page.locator('#guest-enter').click();
   await page.waitForFunction(()=>templeTest.controller()?.enabled&&window.templeRenderDiagnostics?.runtime().lastSuccessfulSubmissionAt>0&&JSON.parse(window.render_game_to_text()).connected,null,{timeout:180000});
   console.log('V306_GAME_PHASE '+engine+' '+(candidate?'candidate':'baseline')+' entered');
   const joinMs=performance.now()-joinStarted;
   await page.evaluate(()=>{const t=templeTest,c=t.controller();c.cameraLocked=true;t.camera.position.set(0,3,12);t.camera.lookAt(0,2,-7);t.camera.updateMatrixWorld(true);});
   // First camera turn occurs before manual warmup or waiting for legacy
   // background installation; capture submission gaps and live owner counts.
   const firstTurn=await page.evaluate(async()=>{
    const t=templeTest,d=templeRenderDiagnostics,cam=t.camera,samples=[];for(let i=0;i<8;i++){cam.lookAt((i%2?1:-1)*7,2,-7);cam.updateMatrixWorld(true);const start=d.runtime().lastSuccessfulSubmissionAt,deadline=performance.now()+20000;while(d.runtime().lastSuccessfulSubmissionAt===start){if(performance.now()>deadline)throw Error('First camera turn stalled');await new Promise(requestAnimationFrame);}samples.push(d.runtime().lastSuccessfulSubmissionAt-start);}
    samples.sort((a,b)=>a-b);return {p95:samples.at(-1),over50:samples.filter(v=>v>50).length,stats:t.arena.originalImageDiagnostics()};
   });
   if(candidate){assert.equal(firstTurn.stats.largeJPEG.uploads,atReady.stats.largeJPEG.uploads,'no first-view GPU upload');assert.equal(firstTurn.stats.largeJPEG.decodes,atReady.stats.largeJPEG.decodes,'no first-view JPEG decode');}
   await page.waitForFunction(ids=>ids.every(id=>templeTest.arena.artworks.has(id)),rows.map(r=>r.id),{timeout:180000});
   await page.evaluate(async({rows,candidate})=>{
    const a=templeTest.arena;const {artworkImageResidency}=await import('/src/artwork-surface.js');
    window.v306Test={rows,stats:()=>a.originalImageDiagnostics(),textures:rows.map(r=>artworkImageResidency.get(a.artworks.get(r.id)))};
    // Legacy baseline is warmed ONLY AFTER the unmodified first-turn probe
    // so the later steady-route comparison has equal mounted content.
    if(!candidate)await a.warmArtworkTextures(rows.map(r=>a.artworks.get(r.id)));
   },{rows,candidate});
   console.log('V307_GAME_PHASE '+engine+' '+(candidate?'candidate':'baseline')+' gallery-present');
   const initial=await page.evaluate(()=>({stats:v306Test.stats(),buffer:[templeTest.renderer.domElement.width,templeTest.renderer.domElement.height],quality:JSON.parse(render_game_to_text()).render.graphicsQuality}));
   const route=async(name,x,z)=>page.evaluate(async({x,z})=>{
    const t=templeTest,d=templeRenderDiagnostics,cam=t.camera,s=t.performanceSamples;
    cam.position.set(x,3,z);cam.lookAt(0,2,-7);cam.updateMatrixWorld(true);
    const frame=()=>new Promise(requestAnimationFrame),submitted=async()=>{const prior=d.runtime().lastSuccessfulSubmissionAt,deadline=performance.now()+20000;while(d.runtime().lastSuccessfulSubmissionAt===prior){if(performance.now()>deadline)throw Error('World submission stalled');await frame();}};
    for(let i=0;i<4;i++)await submitted();s.submissionGap.length=0;const samples=[];
    for(let i=0;i<20;i++){cam.lookAt((i%2?1:-1)*7,2,-7);cam.updateMatrixWorld(true);const start=d.runtime().lastSuccessfulSubmissionAt;await submitted();samples.push(d.runtime().lastSuccessfulSubmissionAt-start);}
    samples.sort((a,b)=>a-b);return {p95:samples[Math.ceil(samples.length*.95)-1],over50:samples.filter(x=>x>50).length,count:samples.length};
   },{name,x,z});
   const centre=await route('centre',0,12),periphery=await route('periphery',20,28);
   // Restore the production camera controller; exercise actual movement and BAG.
   const before=await page.evaluate(()=>{const c=templeTest.controller();c.cameraLocked=false;c.updateCamera(1,true);document.activeElement?.blur?.();return c.root.position.toArray();});
   // The controller consumes KeyboardEvent.code ('KeyW'), not the character
   // 'w'. Exercise the same real input path as the existing browser smoke test.
   await page.keyboard.down('w');
   try{await page.waitForFunction(p=>Math.hypot(templeTest.controller().root.position.x-p[0],templeTest.controller().root.position.z-p[2])>.3,before,{timeout:30000,polling:150});}catch(error){console.log('V306_MOVEMENT_FAILURE '+JSON.stringify(await page.evaluate(()=>{const c=templeTest.controller();return {position:c.root.position.toArray(),keys:[...c.keys],enabled:c.enabled,role:c.role,awaitingSpawn:c.awaitingSpawn,grounded:c.grounded,status:c.status,focused:document.activeElement?.tagName,panel:templeTest.ui.panelName};})));throw error;}finally{await page.keyboard.up('w');}
   console.log('V306_GAME_PHASE '+engine+' '+(candidate?'candidate':'baseline')+' movement-passed');
   await page.evaluate(()=>templeTest.ui.openPanel('bag'));await page.locator('#bag-items').waitFor({state:'visible',timeout:30000});await page.evaluate(()=>templeTest.ui.closePanel());
   const combat=await page.evaluate(async()=>{
    const t=templeTest,v=t.arena.presentation.vfx,origin=t.controller().root.position.toArray(),event={origin,direction:[0,0,1],range:17,qualityScale:1,qualityTier:1,ultimate:true,area:{mode:'area',center:[origin[0],origin[1]+.12,origin[2]+4],visualCenter:[origin[0],origin[1]+.16,origin[2]+4],radius:4,travel:14}};
    const ice=t.items.find(i=>i.id==='frost-1'),fire=t.items.find(i=>i.id==='ember-1');v.play(event,ice,null);v.play({...event,channel:true,ultimate:false,fusionEcho:true},fire,null);
    const iceActive=v.active.some(e=>e.id==='ice-shatter'),fireActive=v.numberedEffects.active.length>0,first=templeRenderDiagnostics.runtime().lastSuccessfulSubmissionAt;
    const deadline=performance.now()+20000;while(templeRenderDiagnostics.runtime().lastSuccessfulSubmissionAt<=first){if(performance.now()>deadline)throw Error('Ice/fire submission stalled');await new Promise(requestAnimationFrame);}
    return {iceActive,fireActive};
   });
   const final=await page.evaluate(()=>({stats:v306Test.stats(),runtime:templeRenderDiagnostics.runtime(),renderFaults:templeRenderDiagnostics.renderFaults,contextLosses:templeRenderDiagnostics.contextLosses,glError:templeTest.renderer.getContext().getError()}));
   console.log('V306_GAME_RESULT '+JSON.stringify({candidate,bootMs,joinMs,atReady,firstTurn,initial,final,centre,periphery,combat,http,faults,crashes}));
   assert.deepEqual(faults,[]);assert.deepEqual(crashes,[]);assert.equal(final.renderFaults,0);assert.equal(final.contextLosses,0);assert.equal(final.glError,0);assert.ok(combat.iceActive&&combat.fireActive,JSON.stringify(combat));assert.equal(http,12,'one HTTP request per unique fixture media');
   if(candidate){assert.equal(initial.stats.largeJPEG.gpuAndBlobOnly,12);assert.equal(initial.stats.largeJPEG.estimatedNativeBytes,0);assert.equal(final.stats.largeJPEG.uploads,initial.stats.largeJPEG.uploads);assert.equal(final.stats.largeJPEG.decodes,initial.stats.largeJPEG.decodes);}
   await page.evaluate(()=>templeTest.network.close());return {bootMs,joinMs,atReady,firstTurn,initial,final,centre,periphery,combat,http};
  }finally{await context.close();}
 };
 const base=await run(false),next=await run(true);assert.deepEqual(next.initial.buffer,base.initial.buffer);assert.equal(next.initial.quality,base.initial.quality);
 const worse=(a,b)=>['centre','periphery'].some(k=>b[k].p95>a[k].p95*1.25&&b[k].p95-a[k].p95>10);
 let reversed=null;if(worse(base,next)){const c=await run(true),b=await run(false);reversed={base:b,next:c};assert.equal(worse(b,c),false,'repeatable game submission p95 regression');}
 console.log('V307_GAMEPLAY='+JSON.stringify({engine,base,next,reversed}));
}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
