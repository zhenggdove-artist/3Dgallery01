// Full-game matched comparison. Only synthetic media and an ephemeral Worker.
// Baseline serves exact V305 runtime modules, not an approximate feature toggle.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium,webkit} from 'playwright';
const engine=process.argv[2]||'chromium',site='http://127.0.0.1:8000',worker='http://127.0.0.1:8787',baselineSHA='6146c5687d19c507c3023981b1cea8cac55e0c00';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<120;i++){try{if((await fetch(site)).ok&&(await fetch(worker+'/health')).ok)break;}catch{}await delay(500);}
const changed=['src/main.js','src/arena-view.js','src/artwork-surface.js','src/artwork-image-residency.js','src/render-residency.js'];
const old=new Map(changed.map(p=>['/'+p,execFileSync('git',['show',baselineSHA+':'+p],{encoding:'utf8'})]));
old.set('/index.html',execFileSync('git',['show',baselineSHA+':index.html'],{encoding:'utf8'}));old.set('/',old.get('/index.html'));
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage','--enable-webgl','--enable-unsafe-swiftshader']});
const dims=[[3530,2527],[3695,2688],[2631,2616],...Array.from({length:9},()=>[1025,1025])];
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
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  try{
   const page=await context.newPage(),faults=[],crashes=[];
   page.on('pageerror',e=>faults.push(e.message));page.on('crash',()=>crashes.push('crash'));
   await context.addInitScript(()=>{Object.defineProperty(navigator,'platform',{value:'MacIntel'});Object.defineProperty(navigator,'maxTouchPoints',{value:5});localStorage.setItem('temple-backend-url','http://127.0.0.1:8787');});
   if(!candidate)await context.route(site+'/**',route=>{const path=new URL(route.request().url()).pathname;return old.has(path)?route.fulfill({body:old.get(path),contentType:path.endsWith('.js')?'text/javascript':'text/html'}):route.continue();});
   let http=0;await context.route('**/api/art-media/v306-ci-*',route=>{const i=Number(new URL(route.request().url()).pathname.split('-').at(-1));http++;return route.fulfill({body:blobs[i],contentType:'image/jpeg',headers:{'Access-Control-Allow-Origin':'*'}});});
   await page.goto(site+'/?renderDiag=1',{waitUntil:'domcontentloaded',timeout:120000});
   await page.waitForFunction(()=>document.body.classList.contains('ready')&&!!window.templeTest,null,{timeout:180000});
   const name='JPEGCI'+(++sequence);await page.evaluate(name=>templeTest.ui.emit('join',{name,color:'#43b59a',backendUrl:'http://127.0.0.1:8787'}),name);
   await page.waitForFunction(()=>templeTest.controller()?.enabled&&window.templeRenderDiagnostics?.runtime().lastSuccessfulSubmissionAt>0&&JSON.parse(window.render_game_to_text()).connected,null,{timeout:180000});
   await page.evaluate(async()=>{
    const T=await import('three'),t=templeTest,c=t.controller(),a=t.arena;
    // Keep authoritative Worker traffic and the live frame loop. Inject only
    // synthetic gallery rows into the actual client installation method.
    const rows=Array.from({length:12},(_,i)=>({id:'v306-ci-root-'+i,title:'CI JPEG '+i,mediaId:'v306-ci-'+i,type:'image',mime:'image/jpeg',position:[(i%4-1.5)*4,2,-5-Math.floor(i/4)*4]}));
    const load=a.loadCustomArtworks.bind(a);a.loadCustomArtworks=(records,base,options)=>load([...(records||[]).filter(r=>!r.id.startsWith('v306-ci-root-')),...rows],base,options);
    c.cameraLocked=true;t.camera.position.set(0,3,12);t.camera.lookAt(0,2,-7);t.camera.updateMatrixWorld(true);
    await a.loadCustomArtworks([],t.network.base);
    const {artworkImageResidency}=await import('/src/artwork-surface.js');
    window.v306Test={rows,stats:()=>a.originalImageDiagnostics(),textures:rows.map(r=>artworkImageResidency.get(a.artworks.get(r.id)))};
    // Use the normal warm path to certify every fixture source, including
    // offscreen ones, before the two matched timed routes.
    if(a.largeArtworkUploads){for(const m of v306Test.textures)await a.largeArtworkUploads.upload(m);a.largeArtworkUploads.maintain();}
    else await a.warmArtworkTextures(rows.map(r=>a.artworks.get(r.id)));
   });
   await page.waitForFunction(candidate=>!candidate||v306Test.stats().largeJPEG.gpuAndBlobOnly===12,candidate,{timeout:90000});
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
   const before=await page.evaluate(()=>{const c=templeTest.controller();c.cameraLocked=false;c.updateCamera(1,true);c.keys.add('w');return c.root.position.toArray();});
   try{await page.waitForFunction(p=>Math.hypot(templeTest.controller().root.position.x-p[0],templeTest.controller().root.position.z-p[2])>.3,before,{timeout:30000});}finally{await page.evaluate(()=>templeTest.controller().keys.delete('w'));}
   await page.evaluate(()=>templeTest.ui.openPanel('bag'));await page.locator('#bag-items').waitFor({state:'visible',timeout:30000});await page.evaluate(()=>templeTest.ui.closePanel());
   const combat=await page.evaluate(async()=>{
    const t=templeTest,v=t.arena.presentation.vfx,origin=t.controller().root.position.toArray(),event={origin,direction:[0,0,1],range:17,qualityScale:1,qualityTier:1,ultimate:true,area:{mode:'area',center:[origin[0],origin[1]+.12,origin[2]+4],visualCenter:[origin[0],origin[1]+.16,origin[2]+4],radius:4,travel:14}};
    const ice=t.items.find(i=>i.id==='frost-1'),fire=t.items.find(i=>i.id==='ember-1');v.play(event,ice,null);v.play(event,fire,null);
    const iceActive=v.active.some(e=>e.id==='ice-shatter'),fireActive=v.numberedEffects.active.length>0,first=templeRenderDiagnostics.runtime().lastSuccessfulSubmissionAt;
    const deadline=performance.now()+20000;while(templeRenderDiagnostics.runtime().lastSuccessfulSubmissionAt<=first){if(performance.now()>deadline)throw Error('Ice/fire submission stalled');await new Promise(requestAnimationFrame);}
    return {iceActive,fireActive};
   });
   const final=await page.evaluate(()=>({stats:v306Test.stats(),runtime:templeRenderDiagnostics.runtime(),renderFaults:templeRenderDiagnostics.renderFaults,contextLosses:templeRenderDiagnostics.contextLosses,glError:templeTest.renderer.getContext().getError()}));
   assert.deepEqual(faults,[]);assert.deepEqual(crashes,[]);assert.equal(final.renderFaults,0);assert.equal(final.contextLosses,0);assert.equal(final.glError,0);assert.ok(combat.iceActive&&combat.fireActive,JSON.stringify(combat));assert.equal(http,12,'one HTTP request per unique fixture media');
   if(candidate){assert.equal(initial.stats.largeJPEG.gpuAndBlobOnly,12);assert.equal(initial.stats.largeJPEG.estimatedNativeBytes,0);assert.equal(final.stats.largeJPEG.uploads,initial.stats.largeJPEG.uploads);assert.equal(final.stats.largeJPEG.decodes,initial.stats.largeJPEG.decodes);}
   await page.evaluate(()=>templeTest.network.close());return {initial,final,centre,periphery,combat,http};
  }finally{await context.close();}
 };
 const base=await run(false),next=await run(true);assert.deepEqual(next.initial.buffer,base.initial.buffer);assert.equal(next.initial.quality,base.initial.quality);
 const worse=(a,b)=>['centre','periphery'].some(k=>b[k].p95>a[k].p95*1.25&&b[k].p95-a[k].p95>10);
 let reversed=null;if(worse(base,next)){const c=await run(true),b=await run(false);reversed={base:b,next:c};assert.equal(worse(b,c),false,'repeatable game submission p95 regression');}
 console.log('V306_GAMEPLAY='+JSON.stringify({engine,base,next,reversed}));
}finally{await browser.close();}
