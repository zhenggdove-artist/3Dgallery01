import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const site=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const baseline=execFileSync('git',['show','c3abfb111bf7a1e40fa850e4e5b382c71497b676:src/grass-field.js'],{encoding:'utf8'});
for(let i=0;i<80;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--ignore-gpu-blocklist']});
try{
 const page=await browser.newPage(),faults=[];page.on('pageerror',e=>faults.push(e.message));
 await page.route('**/v210-rotation-probe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script>'}));
 await page.route('**/src/grass-field.js?v209-baseline',r=>r.fulfill({contentType:'text/javascript',body:baseline}));
 await page.goto(site+'/v210-rotation-probe.html');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{GrassField:Old}=await import('/src/grass-field.js?v209-baseline'),{GrassField:New}=await import('/src/grass-field.js');
  const {residencyView}=await import('/src/render-residency.js'),{createVHS}=await import('/src/reletter-vhs.js');
  function run(Grass){
   const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(256,192);
   const scene=new T.Scene();scene.background=new T.Color('#191939');
   const camera=new T.PerspectiveCamera(55,4/3,.1,400),grass=new Grass(scene,{mobile:true}),vhs=createVHS(renderer);
   // Compare historical renderer with the new optional near-camera fade disabled.
   grass.setTerrainStyle({terrain:{grassNearOpacity:1,flowerNearOpacity:1}});
   const actor={visible:true,position:new T.Vector3()},players=new Map([['player',actor]]);
   let instances=0,prepareMs=0;const frames=[];
   for(let i=0;i<180;i++){
    const angle=i*.035,px=40+Math.sin(i*.04)*.16,pz=34+Math.cos(i*.04)*.16,time=10+i/60;
    camera.position.set(px,3,pz);camera.lookAt(px+Math.sin(angle)*60,1,pz+Math.cos(angle)*60);
    actor.position.set(41+i*.025,0,32);
    grass.update(time,players);const start=performance.now();grass.prepareVisibility(camera,residencyView(camera));prepareMs+=performance.now()-start;
    for(const [mesh] of grass.visibilityPairs)instances+=mesh.geometry.instanceCount;
    if(i%30===0){vhs.render(scene,camera,time);frames.push(renderer.domElement.toDataURL());}
   }
   const stats=grass.visibilityDiagnostics(),sum=key=>stats.reduce((n,s)=>n+s[key],0);
   const report={frames,instances,prepareMs,repacks:sum('repacks'),copiedBytes:sum('copiedBytes'),dirtyBytes:sum('dirtyBytes')};
   grass.dispose();renderer.dispose();renderer.forceContextLoss();return report;
  }
  return {before:run(Old),after:run(New)};
 });
 assert.deepEqual(faults,[]);assert.deepEqual(result.after.frames,result.before.frames,'exact WebGL/VHS pixel parity during continuous rotation');
 const {frames:oldFrames,...before}=result.before,{frames:newFrames,...after}=result.after;
 console.log(JSON.stringify({before,after,pixelIdenticalFrames:newFrames.length}));
 assert.ok(after.repacks<before.repacks,'guard must reduce repacking');
 assert.ok(after.copiedBytes<before.copiedBytes,'guard must reduce copied bytes');
 assert.ok(after.instances<=before.instances*1.12,'guard must not trade excessive additional GPU geometry for uploads');
}finally{await browser.close();}
