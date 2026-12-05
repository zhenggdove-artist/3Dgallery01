import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base='http://127.0.0.1:8000',wait=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base)).ok)break;}catch{}await wait(500);}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/v286-probe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>'}));
 await page.goto(base+'/v286-probe.html');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{addArtworkDepth,applyArtworkAppearance,withArtworkPlaneCull,disposeArtworkRoot}=await import('/src/artwork-surface.js');
  const renderer=new T.WebGLRenderer({antialias:false}),scene=new T.Scene(),camera=new T.PerspectiveCamera(55,1,.1,100),target=new T.WebGLRenderTarget(256,256);
  renderer.setSize(256,256);scene.background=new T.Color('#1e263b');scene.add(new T.AmbientLight(0xffffff,2));const roots=[];
  for(let i=0;i<12;i++){
   const canvas=document.createElement('canvas');canvas.width=canvas.height=32;const ctx=canvas.getContext('2d');ctx.fillStyle=i%2?'#e76831':'#628bda';ctx.fillRect(0,0,32,32);ctx.clearRect(8,8,12,12);
   const tex=new T.CanvasTexture(canvas),root=new T.Group(),mesh=new T.Mesh(new T.PlaneGeometry(1.7,1.7),new T.MeshStandardMaterial({map:tex,roughness:.7,side:T.DoubleSide}));
   root.add(mesh);root.position.set((i%4-1.5)*2,(Math.floor(i/4)-1)*2,0);if(i%4===1)root.scale.x=-1;if(i%4===2)root.scale.z=-1;
   addArtworkDepth(root,tex,1.7,1.7);applyArtworkAppearance(root,{depth:i%4===3?0:.3,brightness:1.1,saturation:.8,tint:'#dfefff'});
   scene.add(root);roots.push(root);
  }
  renderer.setRenderTarget(target);
  const capture=optimized=>{
   const draw=()=>renderer.render(scene,camera);
   if(optimized)withArtworkPlaneCull(renderer,scene,camera,roots.values(),draw);else draw();
   const calls=renderer.info.render.calls,pixels=new Uint8Array(256*256*4);renderer.readRenderTargetPixels(target,0,0,256,256,pixels);
   return {calls,pixels};
  };
  const rows=[];
  for(const xyz of [[0,0,12],[0,0,-12],[8,3,12],[-8,2,-12],[16,0,.15]]){
   camera.position.fromArray(xyz);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
   const a=capture(false),b=capture(true);let changed=0;for(let i=0;i<a.pixels.length;i++)if(a.pixels[i]!==b.pixels[i])changed++;
   rows.push({xyz,base:a.calls,candidate:b.calls,changed});
  }
  camera.position.set(0,0,12);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
  const pair=roots[0].userData.depthParts,original=[pair.front.layers.mask,pair.back.layers.mask];let masked=false,threw=false;
  try{withArtworkPlaneCull(renderer,scene,camera,roots.values(),()=>{masked=pair.back.layers.mask===0;throw Error('probe');});}catch(e){threw=e.message==='probe';}
  const restored=original.every((m,i)=>m===[pair.front.layers.mask,pair.back.layers.mask][i]);
  const ray=new T.Raycaster(new T.Vector3(roots[0].position.x,roots[0].position.y,6),new T.Vector3(0,0,-1));scene.updateMatrixWorld(true);
  const picked=ray.intersectObject(roots[0],true).length>0;roots[0].userData.editing=true;let editingBypass=false;
  withArtworkPlaneCull(renderer,scene,camera,roots.values(),()=>{editingBypass=pair.back.layers.mask===original[1];});
  for(const root of roots)disposeArtworkRoot(root);renderer.setRenderTarget(null);target.dispose();renderer.dispose();
  return {rows,masked,threw,restored,picked,editingBypass};
 });
 console.log('V286 ARTWORK '+JSON.stringify(result));
 assert.ok(result.rows.every(x=>x.changed===0),'exact RGBA parity');
 assert.ok(result.rows.filter(x=>x.candidate<x.base).length>=3,'fewer draw calls in at least three views');
 for(const key of ['masked','threw','restored','picked','editingBypass'])assert.equal(result[key],true,key);
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
