import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base='http://127.0.0.1:8000',wait=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base)).ok)break;}catch{}await wait(500);}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/v286-sniper-probe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>'}));
 await page.goto(base+'/v286-sniper-probe.html');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{WeaponVFX}=await import('/src/weapon-vfx.js'),{itemById}=await import('/src/shared/catalog.js'),{installManagedShaderCompilation}=await import('/src/managed-shader-compilation.js');
  const scene=new T.Scene(),view=new T.PerspectiveCamera(55,1,.1,100),renderer=new T.WebGLRenderer({antialias:true,depth:false,stencil:false,alpha:false});
  renderer.setSize(256,256);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.82;installManagedShaderCompilation(renderer);
  view.position.set(8,6,14);view.lookAt(0,1,0);view.updateMatrixWorld(true);
  const vfx=new WeaponVFX(scene),gl=renderer.getContext(),target=new T.WebGLRenderTarget(32,32,{type:T.HalfFloatType});
  await vfx.warm(renderer,view);
  const anchor=vfx.sniperWarmMaterial;if(!anchor)throw Error('Missing retained sniper warm material');
  let anchorDisposals=0;anchor.addEventListener('dispose',()=>anchorDisposals++);
  const counters={compileShader:0,linkProgram:0,bufferData:0};
  for(const name of Object.keys(counters)){const native=gl[name].bind(gl);gl[name]=(...args)=>{counters[name]++;return native(...args);};}
  const rows=[],item=itemById('black-cat'),stage=new T.Scene();
  for(const charge of [0,1])for(const destination of ['halfFloat','default']){
   const before=vfx.snipers.length;
   vfx.play({weapon:item.id,charge,ultimate:charge===1,range:50,origin:[0,0,0],direction:[0,0,-1]},item,null);
   if(vfx.snipers.length!==before+1)throw Error('Real black-cat path did not create sniper');
   const effect=vfx.snipers.at(-1);let liveDisposals=0;effect.root.material.addEventListener('dispose',()=>liveDisposals++);
   stage.add(effect.root);
   renderer.setRenderTarget(destination==='halfFloat'?target:null);
   for(const name of Object.keys(counters))counters[name]=0;
   renderer.render(stage,view);
   rows.push({charge,destination,...counters,points:renderer.info.render.points,geometryCount:effect.root.geometry.getAttribute('position').count});
   scene.add(effect.root);renderer.setRenderTarget(null);
   for(let i=0;i<40;i++)vfx.update(.05,view);
   if(liveDisposals!==1)throw Error('Runtime sniper material not disposed once: '+liveDisposals);
   if(anchorDisposals!==0)throw Error('Runtime shot disposed retained warm material');
  }
  vfx.dispose();
  const cleared=vfx.sniperWarmMaterial===null;
  target.dispose();renderer.dispose();
  return {rows,anchorDisposals,cleared};
 });
 console.log('V286 SNIPER '+JSON.stringify(result));
 for(const row of result.rows){
  assert.equal(row.compileShader,0,JSON.stringify(row));assert.equal(row.linkProgram,0,JSON.stringify(row));assert.equal(row.bufferData,0,JSON.stringify(row));
  assert.ok(row.points>0,JSON.stringify(row));if(row.charge===0)assert.equal(row.geometryCount,2200);
 }
 assert.equal(result.anchorDisposals,1);assert.equal(result.cleared,true);assert.deepEqual(errors,[]);
}finally{await browser.close();}
