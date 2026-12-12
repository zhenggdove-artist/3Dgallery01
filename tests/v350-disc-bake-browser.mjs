import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base='http://127.0.0.1:8000';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();
 await page.route('**/v350-disc-bake-probe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script>'}));
 await page.goto(base+'/v350-disc-bake-probe.html');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{DisplayPlatforms,originalDiscMaterial,bakeDiscMaterial}=await import('/src/display-platforms.js');
  const renderer=new T.WebGLRenderer({antialias:false});renderer.setSize(256,256);
  const scene=new T.Scene(),env=document.createElement('canvas');env.width=256;env.height=128;
  const ctx=env.getContext('2d'),gradient=ctx.createLinearGradient(0,0,256,0);
  ['#152f64','#385fa0','#749bd5','#ffe7a2','#a7b9d8','#2c578a'].forEach((c,i)=>gradient.addColorStop(i/5,c));
  ctx.fillStyle=gradient;ctx.fillRect(0,0,256,128);ctx.globalAlpha=.35;ctx.fillStyle='#fff';ctx.fillRect(0,0,256,128*.45);
  scene.environment=new T.CanvasTexture(env);scene.environment.mapping=T.EquirectangularReflectionMapping;
  scene.add(new T.HemisphereLight('#86adff','#15304c',.72),new T.AmbientLight('#8fafff',.35));
  const sun=new T.DirectionalLight('#ffe2a1',1.05);sun.position.set(-32,55,-48);scene.add(sun);
  const platforms=new DisplayPlatforms({scene,renderer}),pink=platforms.material,material=bakeDiscMaterial(renderer,scene,{gradePink:false});
  if(!material.isMeshBasicMaterial||!material.map)throw Error('PBR bake fell back instead of producing a shared unlit atlas');
  const atlas=material.map.image.data,sideColors=new Set();
  for(let u=16;u<240;u+=4){const i=(128*512+u)*4;sideColors.add(atlas.slice(i,i+3).join(','));}
  const camera=new T.PerspectiveCamera(55,1,.1,100);camera.position.set(0,8,12);camera.lookAt(0,0,0);
  const mesh=new T.Mesh(new T.CylinderGeometry(1,1.06,.4,48),originalDiscMaterial());mesh.scale.set(5.4,1,5.4);scene.add(mesh);
  const target=new T.WebGLRenderTarget(256,256),a=new Uint8Array(256*256*4),b=new Uint8Array(a.length),c=new Uint8Array(a.length);
  renderer.setClearColor(0,0);renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,256,256,a);
  const originalGeometry=mesh.geometry,originalMaterial=mesh.material;mesh.geometry=platforms.geometry;mesh.material=material;
  renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,256,256,b);
  sun.intensity=0;scene.environment=null;
  renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,256,256,c);
  let n=0,error=0,changed=0;
  for(let i=0;i<a.length;i+=4){if(a[i+3]===255&&b[i+3]===255){n++;for(let k=0;k<3;k++)error+=Math.abs(a[i+k]-b[i+k]);}for(let k=0;k<4;k++)if(b[i+k]!==c[i+k])changed++;}
  // Exercise the actual production material with instancing and the real
  // half-float VHS compositor, including the underside missed by V350.
  if(!pink.isMeshBasicMaterial||!pink.map)throw Error('Pink disc atlas unavailable');
  mesh.removeFromParent();
  const batch=new T.InstancedMesh(platforms.geometry,pink,1);
  batch.setMatrixAt(0,new T.Matrix4().makeScale(5.4,1,5.4));batch.instanceMatrix.needsUpdate=true;scene.add(batch);
  // V358: exercise the actual shared instanced material and each face in
  // isolation, then prove that resetting the palette reproduces its pixels.
  const faceViews=[[0,10,.001],[0,0,12],[0,-10,.001]],paletteFrames=[];
  const faceFrame=position=>{
   camera.position.fromArray(position);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
   renderer.setRenderTarget(target);renderer.render(scene,camera);
   const frame=new Uint8Array(256*256*4);
   renderer.readRenderTargetPixels(target,0,0,256,256,frame);
   const i=(128*256+128)*4;return {frame,pixel:[...frame.subarray(i,i+4)],calls:renderer.info.render.calls};
  };
  const defaults=faceViews.map(faceFrame);
  platforms.setPalette({discTopColor:'#ff0000',discSideColor:'#00ff00',discBottomColor:'#0000ff'});
  const tinted=faceViews.map(faceFrame);
  platforms.setPalette({});
  const restored=faceViews.map(faceFrame);
  for(let i=0;i<3;i++){
   let delta=0;for(let j=0;j<defaults[i].frame.length;j++)if(defaults[i].frame[j]!==restored[i].frame[j])delta++;
   paletteFrames.push({pixel:tinted[i].pixel,delta,calls:defaults[i].calls,tintedCalls:tinted[i].calls});
  }
  const {createVHS}=await import('/src/reletter-vhs.js');
  const vhs=createVHS(renderer);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.3;
  renderer.setRenderTarget(null);scene.background=new T.Color('#020516');scene.fog=new T.FogExp2('#12284d',.0011);
  const gl=renderer.getContext(),views=[];
  for(const position of [[0,8,12],[0,.6,12],[0,-8,12]]){
   camera.position.fromArray(position);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
   vhs.render(scene,camera,0);
   const out=new Uint8Array(256*256*4);gl.readPixels(0,0,256,256,gl.RGBA,gl.UNSIGNED_BYTE,out);
   let total=0,hotPink=0;const colors=[0,0,0],shades=new Set();
   for(let i=0;i<out.length;i+=4){const [r,g,b]=out.subarray(i,i+3);
    if(r<90)continue;
    total++;colors[0]+=r;colors[1]+=g;colors[2]+=b;shades.add(r);
    if(r>=150&&r-g>=55&&b-g>=18&&r-b>=35)hotPink++;
   }
   views.push({position,total,pinkFraction:hotPink/Math.max(1,total),mean:colors.map(c=>c/Math.max(1,total)),shades:shades.size});
  }
  batch.removeFromParent();batch.dispose();pink.map.dispose();pink.dispose();
  const result={n,meanDelta:error/(3*n),sideColors:sideColors.size,changed,views,paletteFrames,contextLost:renderer.getContext().isContextLost()};
  renderer.setRenderTarget(null);target.dispose();originalGeometry.dispose();originalMaterial.dispose();material.map.dispose();material.dispose();platforms.geometry.dispose();renderer.dispose();return result;
 });
 assert.ok(result.n>1000,JSON.stringify(result));assert.ok(result.sideColors>12,JSON.stringify(result));
 assert.ok(result.meanDelta<12,JSON.stringify(result));assert.equal(result.changed,0,JSON.stringify(result));assert.equal(result.contextLost,false);
 for(let i=0;i<3;i++){const f=result.paletteFrames[i];assert.equal(f.delta,0,JSON.stringify(result));assert.equal(f.calls,f.tintedCalls,JSON.stringify(result));assert.equal(f.pixel[3],255,JSON.stringify(result));assert.ok(f.pixel[i]>Math.max(...f.pixel.slice(0,3).filter((_,j)=>i!==j))+15,JSON.stringify(result));}
 for(const view of result.views){assert.ok(view.total>200,JSON.stringify(result));assert.ok(view.pinkFraction>.9,JSON.stringify(result));assert.ok(view.shades>5,JSON.stringify(result));}console.log(JSON.stringify(result));
}finally{await browser.close();}
