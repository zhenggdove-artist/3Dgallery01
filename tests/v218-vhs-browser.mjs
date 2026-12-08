import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const site=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const baseline=execFileSync('git',['show','4abb133a8281fd761b8e9793b9be08e6ccf2f368:src/reletter-vhs.js'],{encoding:'utf8'});
const skyBaseline=execFileSync('git',['show','d2ee975171dacf69352d68eae9ec00590e2af228:src/night-sky.js'],{encoding:'utf8'});
for(let i=0;i<80;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage();await page.route('**/v218-vhs.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script>'}));
 await page.route('**/src/reletter-vhs.js?v217-baseline',r=>r.fulfill({contentType:'text/javascript',body:baseline}));
 await page.route('**/src/night-sky.js?v304-baseline',r=>r.fulfill({contentType:'text/javascript',body:skyBaseline}));
 await page.goto(site+'/v218-vhs.html');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{createVHS:old}=await import('/src/reletter-vhs.js?v217-baseline'),{createVHS:fresh}=await import('/src/reletter-vhs.js');
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(390,220,false);
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.82;
  const gl=renderer.getContext(),scene=new T.Scene(),camera=new T.Camera();
  const geometry=new T.PlaneGeometry(2,2),material=new T.ShaderMaterial({vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 v;void main(){gl_FragColor=vec4(v.x,v.y,.5+.5*sin(v.x*100.),1.);}'});
  scene.add(new T.Mesh(geometry,material));const a=old(renderer),b=fresh(renderer);
  const pixels=new Uint8Array(390*220*4),q=new Uint8Array(pixels.length);let worst=0,max=0;
  for(const dizzy of [0,1])for(const time of [0,1.25,10.1,123.4]){
   a.setDizzy(dizzy);b.setDizzy(dizzy);a.render(scene,camera,time);gl.readPixels(0,0,390,220,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   b.render(scene,camera,time);gl.readPixels(0,0,390,220,gl.RGBA,gl.UNSIGNED_BYTE,q);
   let total=0;for(let i=0;i<pixels.length;i++){const d=Math.abs(pixels[i]-q[i]);total+=d;max=Math.max(max,d);}
   worst=Math.max(worst,total/pixels.length);
  }
  const {createMoonlitSky:oldSky}=await import('/src/night-sky.js?v304-baseline'),{createMoonlitSky:newSky}=await import('/src/night-sky.js');
  const before=new T.Scene(),after=new T.Scene(),skyCamera=new T.PerspectiveCamera(65,390/220,.1,1000);
  const aSky=oldSky(before,renderer,{mobile:true}),bSky=newSky(after,renderer,{mobile:true});
  let skyMax=0,skyChanged=0;
  for(const time of [0,1.25,123.4]){
   skyCamera.rotation.set(.25,time*.031,0);aSky.update(skyCamera,time);bSky.update(skyCamera,time);
   renderer.render(before,skyCamera);gl.readPixels(0,0,390,220,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   renderer.render(after,skyCamera);gl.readPixels(0,0,390,220,gl.RGBA,gl.UNSIGNED_BYTE,q);
   for(let i=0;i<pixels.length;i++){const d=Math.abs(pixels[i]-q[i]);if(d)skyChanged++;skyMax=Math.max(skyMax,d);}
  }
  aSky.dispose();bSky.dispose();
  const {acquireAuxiliaryRenderer,releaseAuxiliaryRenderer,renderAuxiliaryPortrait}=await import('/src/auxiliary-renderer.js');
  const portraitScene=new T.Scene(),portraitCamera=new T.Camera();portraitScene.add(new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:0x5634af})));
  const original=new T.WebGLRenderer({alpha:false,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});original.setSize(128,160,false);original.setClearColor(0xf5f4f7,1);original.render(portraitScene,portraitCamera);
  const originalCanvas=document.createElement('canvas'),copy=document.createElement('canvas');originalCanvas.width=128;originalCanvas.height=160;const ctx=originalCanvas.getContext('2d',{alpha:false});ctx.drawImage(original.domElement,0,0);
  const shared=acquireAuxiliaryRenderer();shared.setSize(192,192,false);renderAuxiliaryPortrait(portraitScene,portraitCamera,copy,128,160,1);
  const same=acquireAuxiliaryRenderer()===shared;releaseAuxiliaryRenderer(shared);
  const expected=ctx.getImageData(0,0,128,160).data,actual=copy.getContext('2d').getImageData(0,0,128,160).data;let portraitMax=0;
  for(let i=0;i<expected.length;i++)portraitMax=Math.max(portraitMax,Math.abs(expected[i]-actual[i]));
  const restored=shared.domElement.width===192&&shared.domElement.height===192;releaseAuxiliaryRenderer(shared);original.dispose();original.forceContextLoss();
  renderer.dispose();renderer.forceContextLoss();return {worst,max,skyMax,skyChanged,portraitMax,same,restored};
 });
 console.log('V218_VHS_PARITY='+JSON.stringify(result));assert.ok(result.worst<.01&&result.max<=2);assert.equal(result.skyChanged,0,'sky branch optimization must preserve every pixel');assert.equal(result.portraitMax,0,'shared auxiliary context must preserve opaque portrait pixels');assert.equal(result.same,true);assert.equal(result.restored,true);
}finally{await browser.close();}
