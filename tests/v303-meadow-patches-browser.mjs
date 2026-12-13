import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const site=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
for(let i=0;i<80;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/v303-meadow-probe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script>'}));
 await page.goto(site+'/v303-meadow-probe.html');
 const probe=await page.evaluate(async()=>{
  const T=await import('three'),{GrassField}=await import('/src/grass-field.js'),{createVHS}=await import('/src/reletter-vhs.js');
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(390,390);const gl=renderer.getContext(),vhs=createVHS(renderer);
  const camera=new T.PerspectiveCamera(55,1,.1,400),setup=groupedMeadow=>{const scene=new T.Scene();scene.background=new T.Color('#191939');const grass=new GrassField(scene,{mobile:true,lod:true,stable:true,distantMeadow:true,groupedMeadow});grass.setDistanceFog(new T.FogExp2('#12284d',Math.sqrt(Math.log(1000))/180));return {scene,grass};};
  const before=setup(false),after=setup(true),rows=[];
  const render=(field,time)=>{field.grass.update(time,new Map());field.grass.prepareVisibility(camera,null,390);vhs.render(field.scene,camera,time);gl.finish();const pixels=new Uint8Array(390*390*4);gl.readPixels(0,0,390,390,gl.RGBA,gl.UNSIGNED_BYTE,pixels);const d=field.grass.visibilityDiagnostics();return {pixels,instances:d.reduce((n,x)=>n+x.instances,0),triangles:renderer.info.render.triangles,error:gl.getError()};};
  try{for(const eye of [[0,3,0],[55,4,10],[130,3,25]])for(const angle of [0,1.57,3.14,4.71]){
   camera.position.fromArray(eye);camera.lookAt(eye[0]+Math.sin(angle)*80,1,eye[2]+Math.cos(angle)*80);
   const a=render(before,10),b=render(after,10);let diff=0,changed=0;
   for(let i=0;i<a.pixels.length;i+=4){let peak=0;for(let j=0;j<3;j++){const d=Math.abs(a.pixels[i+j]-b.pixels[i+j]);diff+=d;peak=Math.max(peak,d);}if(peak>12)changed++;}
   rows.push({before:a.instances,after:b.instances,trianglesBefore:a.triangles,trianglesAfter:b.triangles,mae:diff/(390*390*3),changed:changed/(390*390),errors:[a.error,b.error]});
  }
   // V358: isolate near grass silhouettes at a stable camera and compare
   // actual pixel coverage, memory capacity and submitted draw work.
   const f=after.grass;after.scene.background=new T.Color(0);
   // V359: real ground AND vegetation, with identical geometry and textures.
   // Compare old/new blend at the same position, wind time and draw budget.
   camera.position.set(0,4,28);camera.lookAt(0,0,48);camera.updateMatrixWorld(true);
   f.update(10,new Map());f.prepareVisibility(camera,null,390);
   const groundTarget=new T.WebGLRenderTarget(390,390);
   const groundFrame=()=>{
    renderer.setRenderTarget(groundTarget);renderer.render(after.scene,camera);gl.finish();
    const pixels=new Uint8Array(390*390*4);renderer.readRenderTargetPixels(groundTarget,0,0,390,390,pixels);
    let green=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i+1]>pixels[i]+8&&pixels[i+1]>pixels[i+2]+8)green++;
    return {green,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,error:gl.getError()};
   };
   const newBias=f.groundCoverBias;f.groundCoverBias=f.originalGroundCoverBias;const groundBase=groundFrame();f.groundCoverBias=newBias;const groundDense=groundFrame();
   renderer.setRenderTarget(null);groundTarget.dispose();
   f.canopy.visible=f.outerCanopy.visible=f.outerMesh.visible=f.flowerMesh.visible=f.outerFlowerMesh.visible=false;
   camera.position.set(0,3,28);camera.lookAt(0,1,48);camera.updateMatrixWorld(true);
   const target=new T.WebGLRenderTarget(390,390),read=()=>{
    f.update(10,new Map([['player',{visible:true,position:new T.Vector3(0,0,30)}]]));f.prepareVisibility(camera,null,390);
    renderer.setRenderTarget(target);renderer.render(after.scene,camera);gl.finish();
    const pixels=new Uint8Array(390*390*4);renderer.readRenderTargetPixels(target,0,0,390,390,pixels);
    let covered=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i+1]>0)covered++;
    const d=f.visibilityDiagnostics();return {covered,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,bytes:d.reduce((n,x)=>n+x.sourceBytes+x.streamBytes,0),error:gl.getError()};
   };
   const base=read();f.setTerrainStyle({terrain:{grassCoverage:1.35}});const denser=read();
   f.setTerrainStyle({});const restored=read();
   renderer.setRenderTarget(null);target.dispose();
   return {rows,coverage:{base,denser,restored},ground:{base:groundBase,dense:groundDense}};
  }finally{before.grass.dispose();after.grass.dispose();renderer.dispose();renderer.forceContextLoss();}
 });
 const result=probe.rows,{base,denser,restored}=probe.coverage;
 console.log('V358_COVERAGE='+JSON.stringify(probe.coverage));
 console.log('V359_GROUND='+JSON.stringify(probe.ground));
 assert.ok(probe.ground.dense.green>probe.ground.base.green,'ground green coverage must improve');
 assert.equal(probe.ground.dense.calls,probe.ground.base.calls);
 assert.equal(probe.ground.dense.triangles,probe.ground.base.triangles);
 assert.equal(probe.ground.dense.error,0);
 assert.ok(denser.covered>base.covered,'near coverage must actually increase');
 assert.equal(denser.bytes,base.bytes);assert.equal(denser.calls,base.calls);
 assert.ok(denser.triangles<=base.triangles*1.15,'coverage bounds must not materially increase triangle submission');
 assert.equal(restored.covered,base.covered);assert.equal(restored.error,0);assert.equal(denser.error,0);
 console.log('V303_MEADOW='+JSON.stringify(result));assert.deepEqual(errors,[]);
 assert.ok(result.every(x=>x.errors.every(e=>e===0)));
 assert.ok(result.reduce((n,x)=>n+x.after,0)<result.reduce((n,x)=>n+x.before,0),'grouped route must reduce submitted instances');
 assert.ok(result.reduce((n,x)=>n+x.trianglesAfter,0)<result.reduce((n,x)=>n+x.trianglesBefore,0),'grouped route must reduce actual triangles');
 // This is intentionally not an exact-pixel path. Fail if the visual approximation is too large.
 assert.ok(result.every(x=>x.mae<5&&x.changed<.20),'grouped middle-distance visual deviation exceeds initial guard');
}finally{await browser.close();}
