// Exact production boot path, Apple/coarse iPad canvas profile. Inject one
// actual WebGL native context loss during the first new shader compile batch;
// no production login, diagnostic capture, media or mutations.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
await mkdir('output/temple-ui-smoke',{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:1366,height:892},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPad; CPU OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  const original=window.matchMedia.bind(window);window.matchMedia=q=>q==='(pointer:coarse)'?{matches:true,media:q,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}:original(q);
  const history=[];window.bootLossFixture={history,injected:0,lost:0,restored:0,unsupported:false};let diag;
  Object.defineProperty(window,'templeIphoneDiag',{configurable:true,get:()=>diag,set(value){
   diag=Object.freeze({...value,mark(stage,...numbers){
    history.push([stage,...numbers]);value.mark(stage,...numbers);
    if(stage!=='boot-scene-compile-batch'||bootLossFixture.injected)return;
    const renderer=window.templeTest?.renderer,extension=renderer?.getContext().getExtension('WEBGL_lose_context');
    if(!extension){bootLossFixture.unsupported=true;return;}
    const canvas=renderer.domElement;bootLossFixture.injected++;
    canvas.addEventListener('webglcontextlost',()=>{bootLossFixture.lost++;setTimeout(()=>extension.restoreContext(),250);},{once:true});
    canvas.addEventListener('webglcontextrestored',()=>{bootLossFixture.restored++;},{once:true});
    extension.loseContext();
   }});
  }});
 });
 const cors={'Access-Control-Allow-Origin':'http://127.0.0.1:8000','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET, OPTIONS'};
 await page.route(url=>url.pathname==='/api/gallery-media-manifest',route=>route.fulfill({status:200,headers:{...cors,'Content-Type':'application/json'},body:JSON.stringify({preparationV299:true,artworks:[],layouts:{}})}));
 await page.goto('http://127.0.0.1:8000/?iphoneDiag=1',{waitUntil:'domcontentloaded',timeout:30000});
 await page.waitForFunction(()=>document.body.classList.contains('ready'),null,{timeout:150000});
 const result=await page.evaluate(()=>{
  const f=bootLossFixture,h=f.history,counts=stage=>h.filter(x=>x[0]===stage).length;
  return {injected:f.injected,lost:f.lost,restored:f.restored,unsupported:f.unsupported,boot:counts('boot-start'),ready:counts('entry-ready'),failed:counts('boot-failed'),waits:counts('boot-shader-context-wait'),retries:counts('boot-shader-context-retry'),restoredImages:counts('boot-shader-restored-images-ready'),sceneStarts:counts('scene-compile-start'),buildStarts:h.filter(x=>x[0]==='entry-build-stage'&&x[1]===1).length,builtins:templeTest.arena.artworks.size,pendingBuiltins:templeTest.arena.pendingEntryImages?.length||0,contextLost:templeTest.renderer.getContext().isContextLost(),programs:templeTest.renderer.info.programs.length,route:h.find(x=>x[0]==='renderer-route'),last:h.slice(-10)};
 });
 console.log('V527_NATIVE_BOOT_RECOVERY '+JSON.stringify(result));
 assert.equal(result.unsupported,false);assert.equal(result.injected,1);assert.equal(result.lost,1);assert.equal(result.restored,1);
 assert.equal(result.boot,1);assert.equal(result.sceneStarts,1);assert.equal(result.buildStarts,1);assert.equal(result.waits,1);assert.equal(result.retries,1);assert.equal(result.restoredImages,1);assert.equal(result.failed,0);assert.equal(result.ready,1);
 assert.equal(result.contextLost,false);assert.equal(result.builtins,13);assert.equal(result.pendingBuiltins,0);assert.ok(result.programs>0);
 assert.equal(result.route[1],1);assert.equal(result.route[2],1);
 assert.equal(await page.locator('#loading').isVisible(),false);assert.ok(await page.locator('[data-google-login]').isVisible());
 assert.deepEqual(errors,[]);
 await page.screenshot({path:'output/temple-ui-smoke/v527-ipad-boot-restored.png'});
}finally{await browser.close();}
