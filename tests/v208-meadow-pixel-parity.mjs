import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const site=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const baseline=execFileSync('git',['show','290ceb27582835bdfbeb046c32e23ba9dbff6303:src/grass-field.js'],{encoding:'utf8'});
for(let i=0;i<80;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--ignore-gpu-blocklist']});
try{
 const page=await browser.newPage(),faults=[];
 page.on('pageerror',e=>faults.push(e.message));page.on('console',m=>{if(m.type()==='error')faults.push(m.text());});
 await page.route('**/v208-meadow-probe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script>'}));
 await page.route('**/src/grass-field.js?v207-baseline',r=>r.fulfill({contentType:'text/javascript',body:baseline}));
 await page.goto(site+'/v208-meadow-probe.html');
 const results=await page.evaluate(async()=>{
  const T=await import('three'),{GrassField:Old}=await import('/src/grass-field.js?v207-baseline'),{GrassField:New}=await import('/src/grass-field.js');
  const {createVHS}=await import('/src/reletter-vhs.js');
  const steps=[
   {eye:[0,3,0],aim:[20,.3,40],length:1,density:1,players:[]},
   {eye:[0,3,0],aim:[-20,.3,-40],length:1,density:1,players:[[0,0,0]]},
   {eye:[103,3,-52],aim:[125,0,-25],length:3,density:1,players:Array.from({length:6},(_,i)=>[104+i*.1,0,-50])},
   {eye:[103,3,-52],aim:[125,0,-25],length:3,density:1,players:[[123,0,-25],[240,0,30]]},
   {eye:[103,3,-52],aim:[80,0,-78],length:3,density:.37,players:[[85,0,-75]]},
   {eye:[180,4,20],aim:[240,0,27],length:.45,density:1,players:[]},
   {eye:[12,25,-10],aim:[13,0,-9],length:1.8,density:1,players:[[14,0,-9]]},
   {eye:[0,3,0],aim:[20,.3,40],length:1,density:1,players:[]}
  ];
  const run=async(Grass,mobile)=>{
   const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(360,270);
   const scene=new T.Scene();scene.background=new T.Color('#191939');const camera=new T.PerspectiveCamera(55,4/3,.1,400),vhs=createVHS(renderer),g=new Grass(scene,{mobile});
   const frames=[],triangles=[],instances=[];
   for(let i=0;i<steps.length;i++){
    const s=steps[i],time=10+i*.45;camera.position.fromArray(s.eye);camera.lookAt(...s.aim);
    g.setTerrainStyle({terrain:{grassNearOpacity:1,flowerNearOpacity:1,grassLength:s.length,grassDensity:s.density,flowerDensity:s.density===1?.8:s.density,grassPushRadius:4,grassPushStrength:1.5,windStrength:2,grassWidth:1.5,flowerSize:1.5}});
    g.update(time,new Map(s.players.map((p,k)=>[k,{visible:true,position:new T.Vector3(...p)}])));
    g.prepareVisibility(camera);vhs.render(scene,camera,time);
    frames.push(renderer.domElement.toDataURL());triangles.push(renderer.info.render.triangles);
    instances.push(g.visibilityPairs.map(([mesh])=>mesh.geometry.instanceCount));
   }
   const diagnostics=g.visibilityDiagnostics?.();g.dispose();renderer.dispose();renderer.forceContextLoss();
   return {frames,triangles,instances,diagnostics};
  };
  return {before:[await run(Old,true),await run(Old,false)],after:[await run(New,true),await run(New,false)]};
 });
 assert.deepEqual(faults,[]);
 for(let i=0;i<2;i++){
  assert.deepEqual(results.after[i].frames,results.before[i].frames,'meadow and VHS pixels must be identical before/after');
  assert.ok(results.after[i].triangles.reduce((a,b)=>a+b,0)<results.before[i].triangles.reduce((a,b)=>a+b,0),'total hidden triangles must decrease');
 }
 const summary=xs=>xs.map(({frames,...rest})=>({identicalFrameCount:frames.length,...rest}));
 console.log(JSON.stringify({before:summary(results.before),after:summary(results.after)}));
}finally{await browser.close();}
