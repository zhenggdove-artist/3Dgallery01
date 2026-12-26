// Full-game matched comparison. Only synthetic media and an ephemeral Worker.
// Baseline serves exact V305 runtime modules, not an approximate feature toggle.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createServer,request} from 'node:http';
import {chromium,webkit} from 'playwright';
const engine=process.argv[2]||'chromium',upstream='http://127.0.0.1:8000',worker='http://127.0.0.1:8787',baselineSHA='6146c5687d19c507c3023981b1cea8cac55e0c00';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<120;i++){try{if((await fetch(upstream)).ok&&(await fetch(worker+'/health')).ok)break;}catch{}await delay(500);}
const changed=execFileSync('git',['diff','--name-only','--diff-filter=MD',baselineSHA,'HEAD','--','src/','vendor/','index.html','temple-config.js'],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
const old=new Map(changed.map(p=>['/'+p,execFileSync('git',['show',baselineSHA+':'+p],{encoding:'utf8'})]));
old.set('/index.html',execFileSync('git',['show',baselineSHA+':index.html'],{encoding:'utf8'}));old.set('/',old.get('/index.html'));
// Assert the exact checked-out candidate release, not a stale hardcoded version.
const candidateHTML=execFileSync('git',['show','HEAD:index.html'],{encoding:'utf8'});
const readRelease=html=>html.match(/const release = '([^']+)'/)?.[1];
const candidateRelease=readRelease(candidateHTML),baselineRelease=readRelease(old.get('/index.html'));
const candidateVersion=candidateHTML.match(/id="entry-version"[^>]*>(GGTEMPLE V\d+)<\/span>/)?.[1];
assert.ok(candidateVersion&&candidateRelease&&baselineRelease,'expected checked-out and historical release markers');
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
const nativeTailRoute=process.argv.includes('--native-tail-route');
const dims=nativeTailRoute?[[3528,2524],[3692,2688],[2628,2616],...Array.from({length:9},()=>[1028,1028])]:[[3530,2527],[3695,2688],[2631,2616],...Array.from({length:9},()=>[1025,1025])];
const makeAssets=async()=>{
 const page=await browser.newPage();try{
  await page.route('**/v306-assets',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));await page.goto(site+'/v306-assets');
  const urls=await page.evaluate(async dims=>{const out=[];for(let i=0;i<dims.length;i++){const c=document.createElement('canvas');[c.width,c.height]=dims[i];const x=c.getContext('2d',{alpha:false});x.fillStyle='#284ea3';x.fillRect(0,0,c.width,c.height);x.fillStyle='#cc6332';x.fillRect(0,0,c.width*.56,c.height*.36);x.fillStyle='#81cc45';x.fillRect(c.width*.3,c.height*.5,c.width*.6,c.height*.4);x.fillStyle='#fff';x.font='80px sans-serif';x.fillText(String(i),100,180);const data=c.toDataURL('image/jpeg',.9);c.width=c.height=0;out.push(data.split(',')[1]);}return out;},dims);
  return urls.map(x=>Buffer.from(x,'base64'));
 }finally{await page.close();}
};
try{
 const blobs=await makeAssets();
 let sequence=0;
 const run=async candidate=>{
  serveBaseline=!candidate;
  console.log('V306_GAME_PHASE '+engine+' '+(candidate?'candidate':'baseline')+' boot');
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  try{
   const page=await context.newPage(),faults=[],crashes=[];
   page.on('pageerror',e=>faults.push(e.message));page.on('crash',()=>crashes.push('crash'));
   await context.addInitScript(()=>{Object.defineProperty(navigator,'platform',{value:'MacIntel'});Object.defineProperty(navigator,'maxTouchPoints',{value:5});localStorage.setItem('temple-backend-url','http://127.0.0.1:8787');});
   let http=0;await context.route('**/api/art-media/v306-ci-*',route=>{const i=Number(new URL(route.request().url()).pathname.split('-').at(-1));http++;return route.fulfill({body:blobs[i],contentType:'image/jpeg',headers:{'Access-Control-Allow-Origin':'*'}});});
   const fixtures=Array.from({length:12},(_,i)=>({id:'v306-ci-root-'+i,title:'CI JPEG '+i,mediaId:'v306-ci-'+i,type:'image',mime:'image/jpeg',position:nativeTailRoute?[50*Math.sin(i*Math.PI/6),2,50*Math.cos(i*Math.PI/6)]:[(i%4-1.5)*4,2,-5-Math.floor(i/4)*4]}));
   const fixtureLayouts=nativeTailRoute?Object.fromEntries(fixtures.map((r,i)=>[r.id,{position:r.position,rotation:[0,i*Math.PI/6+Math.PI,0],scale:[1,1,1]}])):{};
   await context.route(url=>url.pathname==='/api/gallery-media-manifest',route=>route.fulfill({contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({preparationV299:true,artworks:fixtures,layouts:fixtureLayouts})}));
   await page.goto(site+'/?renderDiag=1',{waitUntil:'domcontentloaded',timeout:120000});
   try{await page.waitForFunction(()=>document.body.classList.contains('ready')&&!!window.templeTest,null,{timeout:240000});}catch(error){console.log('V306_STARTUP_FAILURE '+JSON.stringify(await page.evaluate(()=>({release:document.getElementById('entry-version')?.textContent,startup:window.templeStartupDiagnostics,loading:document.querySelector('#loading')?.textContent?.slice(0,1000),timings:window.templeLoadTimings,config:window.TEMPLE_CONFIG?.backendUrl,resources:performance.getEntriesByType('resource').slice(-15).map(r=>({name:r.name,duration:r.duration,responseStatus:r.responseStatus}))}))),JSON.stringify(faults));throw error;}
   assert.equal((await page.locator('#entry-version').textContent()).trim(),candidate?candidateVersion:'GGTEMPLE V305','test must boot the intended real release');
   assert.equal(await page.evaluate(()=>window.templeStartupDiagnostics?.release),candidate?candidateRelease:baselineRelease,'test must boot the exact release token');
   console.log('V306_GAME_PHASE '+engine+' '+(candidate?'candidate':'baseline')+' ready');
   await page.evaluate(({rows,layouts})=>{const a=templeTest.arena,load=a.loadCustomArtworks.bind(a);a.loadCustomArtworks=(records,base,options)=>load([...(records||[]).filter(r=>!r.id.startsWith('v306-ci-root-')),...rows],base,{...options,layouts:{...(options?.layouts||a.world?.artworkLayout||{}),...layouts}});},{rows:fixtures,layouts:fixtureLayouts});
   // Compare the same historical starter loadout on both releases. The new picker is tested in the separate entry smoke.
   await context.route('**/api/join',route=>{if(route.request().method()!=='POST')return route.continue();const body=JSON.parse(route.request().postData());delete body.chooseStarterAfterEntry;return route.continue({postData:JSON.stringify(body)});});
   const name='JPEGCI'+(++sequence);await page.locator('#guest-form').waitFor({state:'visible',timeout:30000});await page.locator('#guest-name').fill(name);await page.locator('#guest-enter').click();
   await page.waitForFunction(()=>templeTest.controller()?.enabled&&window.templeRenderDiagnostics?.runtime().lastSuccessfulSubmissionAt>0&&JSON.parse(window.render_game_to_text()).connected&&JSON.parse(window.render_game_to_text()).mode==='play',null,{timeout:180000});
   console.log('V306_GAME_PHASE '+engine+' '+(candidate?'candidate':'baseline')+' entered');
   const lifecycleAtEntry=nativeTailRoute?await page.evaluate(()=>({prepared:templeTest.arena.preparedNativeMips?.size||0,installed:[...templeTest.arena.artworks.keys()].filter(id=>id.startsWith('v306-ci-root-')).length,usage:templeTest.arena.galleryMipUsageDiagnostics()})):null;
   if(nativeTailRoute){console.log('V327_ENTRY_LIFECYCLE '+JSON.stringify(lifecycleAtEntry));assert.equal(lifecycleAtEntry.prepared,0,'prepared assets cannot remain detached at first entry');}
   // All twelve proxies must be ready before timed rotations.
   await page.evaluate(async({rows,nativeTailRoute})=>{
    const t=templeTest,c=t.controller(),a=t.arena;
    // Keep authoritative Worker traffic and the live frame loop. Inject only
    // synthetic gallery rows into the actual client installation method.
    c.cameraLocked=true;t.camera.position.set(0,3,nativeTailRoute?0:12);t.camera.lookAt(0,2,-7);t.camera.updateMatrixWorld(true);
    await a.loadCustomArtworks([],t.network.base);
    const {artworkImageResidency}=await import('/src/artwork-surface.js');
    const {originalImageResidencyStats}=await import('/src/artwork-image-residency.js');
    const fixtureRoots=()=>rows.map(r=>a.artworks.get(r.id)).filter(Boolean);
    window.v306Test={rows,stats:()=>originalImageResidencyStats(fixtureRoots(),artworkImageResidency),allStats:()=>a.originalImageDiagnostics(),textures:fixtureRoots().map(r=>artworkImageResidency.get(r))};
    // Use the normal warm path to certify every fixture source, including
    // offscreen ones, before the two matched timed routes.
    if(!nativeTailRoute)await a.warmArtworkTextures(rows.map(r=>a.artworks.get(r.id)));
    if(a.largeArtworkUploads)a.largeArtworkUploads.maintain();
   },{rows:fixtures,nativeTailRoute});
   if(nativeTailRoute){
    const result=await page.evaluate(async()=>{
     const t=templeTest,d=templeRenderDiagnostics,cam=t.camera,uploads=t.arena.largeArtworkUploads;
     const submitted=async()=>{const prior=d.runtime().lastSuccessfulSubmissionAt,deadline=performance.now()+20000;while(d.runtime().lastSuccessfulSubmissionAt===prior){if(performance.now()>deadline)throw Error('World submission stalled');await new Promise(requestAnimationFrame);}};
     const start=v306Test.stats().largeJPEG,prewarm=window.templeLoadTimings.nativeMipPrewarm;
     const samples=[],selected=[];
     for(let i=0;i<48;i++){
      const index=i%12,r=v306Test.rows[index],m=v306Test.textures[index];
      cam.position.set(0,3,0);cam.lookAt(...r.position);cam.updateMatrixWorld(true);
      const before=d.runtime().lastSuccessfulSubmissionAt;await submitted();
      samples.push(d.runtime().lastSuccessfulSubmissionAt-before);
      selected.push(!!m?.nativeMipTail?.confirmed&&m.nativeMipSelected===m.nativeMipTail.texture);
     }
     const final=v306Test.stats().largeJPEG;samples.sort((a,b)=>a-b);
     return {prewarm,start,final,selected:selected.filter(Boolean).length,views:selected.length,p95:samples[Math.ceil(samples.length*.95)-1],max:samples.at(-1),contextLosses:d.contextLosses,renderFaults:d.renderFaults,glError:t.renderer.getContext().getError(),quality:JSON.parse(render_game_to_text()).render.graphicsQuality,globalBudget:uploads.budgetSnapshot().bytes};
    });
    console.log('V326_NATIVE_WORLD_ROUTE '+JSON.stringify({engine,result,http,faults,crashes}));
    assert.deepEqual(faults,[]);assert.deepEqual(crashes,[]);assert.equal(http,12);assert.equal(result.contextLosses,0);assert.equal(result.renderFaults,0);assert.equal(result.glError,0);
    assert.equal(result.start.nativeMipTails,12);assert.equal(result.final.nativeMipTails,12);
    assert.equal(result.selected,result.views,'every targeted far artwork must use its retained LOD proxy');
    assert.equal(result.final.uploads,result.start.uploads,'no repeated original upload during fixed-position rotations');
    assert.equal(result.final.decodes,result.start.decodes,'no repeated original decode during fixed-position rotations');
    const nearLOD=await page.evaluate(async()=>{const t=templeTest,cam=t.camera,m=v306Test.textures[11],r=v306Test.rows[11],u=t.arena.largeArtworkUploads;const until=async f=>{const deadline=performance.now()+30000;while(!f()){if(performance.now()>deadline)throw Error('V337 near/far LOD timeout');await new Promise(requestAnimationFrame);}};cam.position.set(r.position[0],r.position[1],r.position[2]+2);cam.lookAt(...r.position);cam.updateMatrixWorld(true);await until(()=>u.ready(m)&&m.nativeMipSelected===m.texture&&!m.restoreJob);const full=u.ready(m)&&m.nativeMipSelected===m.texture;cam.position.set(0,3,0);cam.lookAt(...r.position);cam.updateMatrixWorld(true);await until(()=>m.nativeMipSelected===m.nativeMipTail.texture&&!u.ready(m));return {full,demoted:true,glError:t.renderer.getContext().getError()};});console.log('V337_NEAR_LOD '+JSON.stringify({engine,nearLOD}));assert.equal(nearLOD.full,true);assert.equal(nearLOD.demoted,true);assert.equal(nearLOD.glError,0);
    const lifecycle=await page.evaluate(async()=>{
     const t=templeTest,a=t.arena,base=t.network.base;
     const video={id:'v327-stalled-video',title:'Slow video fixture',mediaId:'v327-stalled-video',type:'video',mime:'video/mp4',position:[0,2,-50]},still={id:'v327-late-still',title:'Late still fixture',mediaId:v306Test.rows[0].mediaId,type:'image',mime:'image/jpeg',position:[-200,2,-200]};
     const cache=await caches.open('ggtemple-artwork-media-v1'),url=base+'/api/art-media/'+video.mediaId;
     await cache.put(url,new Response(new Uint8Array([0,0,0,0]),{headers:{'Content-Type':'video/mp4'}}));
     const create=document.createElement.bind(document),attempts=[];let enabled=true;
     document.createElement=function(tag,...args){const el=create(tag,...args);if(enabled&&String(tag).toLowerCase()==='video'){
      const state={started:false,reset:false};attempts.push(state);
      Object.defineProperty(el,'src',{configurable:true,set(){state.started=true;},get(){return '';}});
      el.load=()=>{state.reset=true;};el.pause=()=>{};
     }return el;};
     const until=async(predicate)=>{const deadline=performance.now()+20000;while(!predicate()){if(performance.now()>deadline)throw Error('V327 lifecycle wait timed out');await new Promise(r=>setTimeout(r,20));}};
     try{
      // Reuse authoritative rows and add only the synthetic video/still to
      // the existing test injection. No real video texture is created.
      await a.loadCustomArtworks([video],base,{background:true});
      await until(()=>attempts.some(x=>x.started)&&!!a.nativeArtworkQueue.waiting?.controller);
      const originalAttempt=attempts[0];
      await a.loadCustomArtworks([video,still],base,{background:true});
      await until(()=>a.artworks.has(still.id));
      const installedBeforeVideoReady=!a.artworks.has(video.id)&&originalAttempt.reset;
      await until(()=>attempts.length>=2&&attempts.at(-1).started);
      return {installedBeforeVideoReady,resumed:attempts.length>=2,staticInstalled:a.artworks.has(still.id),nativeQueueActive:a.nativeArtworkQueue.active};
     }finally{enabled=false;document.createElement=create;await a.loadCustomArtworks([],base,{background:true});await cache.delete(url);}
    });
    console.log('V327_STALLED_VIDEO_LIFECYCLE '+JSON.stringify({engine,lifecycle}));
    assert.equal(lifecycle.installedBeforeVideoReady,true);assert.equal(lifecycle.resumed,true);assert.equal(lifecycle.staticInstalled,true);
    await page.evaluate(()=>templeTest.network.close());return result;
   }
   try{await page.waitForFunction(candidate=>!candidate||(v306Test.textures.length===12&&v306Test.textures.every(m=>m?.lod&&m.nativeMipTail?.confirmed&&!m.restoreJob)&&!templeTest.arena.nativeArtworkQueue?.active),candidate,{timeout:90000});}
   catch(error){console.log('V325_FULL_RESIDENCY_FAILURE '+JSON.stringify(await page.evaluate(()=>({stats:v306Test.stats(),allStats:v306Test.allStats(),budget:templeTest.arena.largeArtworkUploads?.pressureSnapshot(),regionLimit:templeTest.arena.largeArtworkUploads?.lastLimit,regionFit:templeTest.arena.largeArtworkUploads?.regionFit,regionalEvictions:templeTest.arena.largeArtworkUploads?.regionalEvictions}))));/* Continue measuring the real overloaded route. The original strict residency assertion below still fails this run. */}
   console.log('V306_GAME_PHASE '+engine+' '+(candidate?'candidate':'baseline')+' gallery-warm');
   const initial=await page.evaluate(()=>({stats:v306Test.stats(),buffer:[templeTest.renderer.domElement.width,templeTest.renderer.domElement.height],quality:JSON.parse(render_game_to_text()).render.graphicsQuality}));
   const route=async(name,x,z)=>page.evaluate(async({x,z})=>{
    const t=templeTest,d=templeRenderDiagnostics,cam=t.camera,s=t.performanceSamples;
    cam.position.set(x,3,z);cam.lookAt(0,2,-7);cam.updateMatrixWorld(true);
    const frame=()=>new Promise(requestAnimationFrame),submitted=async()=>{const prior=d.runtime().lastSuccessfulSubmissionAt,deadline=performance.now()+20000;while(d.runtime().lastSuccessfulSubmissionAt===prior){if(performance.now()>deadline)throw Error('World submission stalled');await frame();}};
    for(let i=0;i<4;i++)await submitted();s.submissionGap.length=0;const samples=[],work=[];
    for(let i=0;i<20;i++){cam.lookAt((i%2?1:-1)*7,2,-7);cam.updateMatrixWorld(true);const start=d.runtime().lastSuccessfulSubmissionAt;await submitted();samples.push(d.runtime().lastSuccessfulSubmissionAt-start);work.push({calls:t.renderer.info.render.calls,triangles:t.renderer.info.render.triangles,geometry:t.renderer.info.memory.geometries,textures:t.renderer.info.memory.textures,gpu:d.runtime().gpu,stages:d.runtime().stages});}
    samples.sort((a,b)=>a-b);return {p95:samples[Math.ceil(samples.length*.95)-1],over50:samples.filter(x=>x>50).length,count:samples.length,work};
   },{name,x,z});
   const centre=await route('centre',0,12),periphery=await route('periphery',20,28),afterTurns=await page.evaluate(()=>v306Test.stats());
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
   console.log('V306_GAME_RESULT '+JSON.stringify({candidate,initial,final,afterTurns,centre,periphery,combat,http,faults,crashes}));
   assert.deepEqual(faults,[]);assert.deepEqual(crashes,[]);assert.equal(final.renderFaults,0);assert.equal(final.contextLosses,0);assert.equal(final.glError,0);assert.ok(combat.iceActive&&combat.fireActive,JSON.stringify(combat));assert.equal(http,12,'one HTTP request per unique fixture media');
   if(candidate){assert.equal(initial.stats.largeJPEG.nativeMipTails,12);assert.equal(initial.stats.largeJPEG.estimatedNativeBytes,0);assert.equal(afterTurns.largeJPEG.uploads,initial.stats.largeJPEG.uploads,'far fixed-position rotations must not upload full images');assert.equal(afterTurns.largeJPEG.decodes,initial.stats.largeJPEG.decodes,'far fixed-position rotations must not decode full images');}
   await page.evaluate(()=>templeTest.network.close());return {initial,final,centre,periphery,combat,http};
  }finally{await context.close();}
 };
 if(nativeTailRoute){await run(true);}else{
 const base=await run(false),next=await run(true);assert.deepEqual(next.initial.buffer,base.initial.buffer);assert.equal(next.initial.quality,base.initial.quality);
 const worse=(a,b)=>['centre','periphery'].some(k=>b[k].p95>a[k].p95*1.25&&b[k].p95-a[k].p95>10);
 let reversed=null;{const c=await run(true),b=await run(false);reversed={base:b,next:c};console.log('V533_HISTORICAL_P95 '+JSON.stringify({forward:worse(base,next),reverse:worse(b,c)}));}
 console.log('V306_GAMEPLAY='+JSON.stringify({engine,base,next,reversed}));
 }
}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
