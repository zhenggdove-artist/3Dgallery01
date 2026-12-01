import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const site=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
for(let i=0;i<80;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--ignore-gpu-blocklist']});
try{
 const page=await browser.newPage(),faults=[];
 page.on('pageerror',e=>faults.push(e.message));
 await page.route('**/v211-runtime-probe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script>'}));
 await page.goto(site+'/v211-runtime-probe.html');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{createVHS}=await import('/src/reletter-vhs.js');
  const names=['arc-ray','energy-vortex','frost-wheel','tidal-surge','revival-bloom','darkchain-detonation','black-hole','radiant-beam'];
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(192,144);
  const scene=new T.Scene();scene.background=new T.Color('#191939');
  const light=new T.HemisphereLight('#ffeedd','#202030',2);scene.add(light);
  const camera=new T.PerspectiveCamera(55,4/3,.1,100);camera.position.set(7,5,12);camera.lookAt(0,1,0);
  const vhs=createVHS(renderer),nativeRandom=Math.random;
  const ground=new T.Mesh(new T.PlaneGeometry(35,35),new T.MeshStandardMaterial({color:'#5f5878'}));ground.rotation.x=-Math.PI/2;scene.add(ground);
  const sample=(factory,options)=>{
   let seed=93475;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   let fx;
   try{
    fx=factory(options);scene.add(fx.group);
    const frames=[];
    for(const time of [.15,.65,1.1]){fx.update(time);vhs.render(scene,camera,10+time);frames.push(renderer.domElement.toDataURL());}
    return frames;
   }finally{if(fx){fx.group.removeFromParent();fx.dispose();}Math.random=nativeRandom;}
  };
  const rows=[];
  try{
   for(const name of names){
    const original=await import('/vendor/00gamedevs/source/'+name+'.js');
    const shared=await import('/vendor/00gamedevs/runtime-exact/'+name+'.js');
    const options={size:1.2,speed:1,detail:1,density:.5};
    const before=sample(original.default,options),after=sample(shared.default,options);
    rows.push({name,identical:before.every((p,i)=>p===after[i]),frames:before.length,changed:before[0]!==before[1]});
   }
   return rows;
  }finally{ground.geometry.dispose();ground.material.dispose();renderer.dispose();renderer.forceContextLoss();}
 });
 console.log(JSON.stringify({vendorRuntimePixelParity:result}));
 assert.deepEqual(faults,[]);
 assert.ok(result.every(r=>r.identical),JSON.stringify(result));
 assert.ok(result.some(r=>r.changed),'at least one rendered skill must visibly animate');
}finally{await browser.close();}
