import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {mkdir} from 'node:fs/promises';
const engine=process.argv[2]||'chromium',base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({...(process.env.TEMPLE_CHROMIUM_EXECUTABLE?{executablePath:process.env.TEMPLE_CHROMIUM_EXECUTABLE}:{channel:'chrome'}),headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:700,height:500},deviceScaleFactor:1});
 const faults=[];page.on('pageerror',e=>faults.push(e.message));
 await page.route('**/__house-utility-v535',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><style>body{margin:0}</style><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>'}));
 await page.goto(base+'/__house-utility-v535');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{stuffBatch,poseHome,disposeStuffUtility}=await import('/src/stuff-house.js');
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(700,500);document.body.append(renderer.domElement);
  const scene=new T.Scene();scene.background=new T.Color('#c8d1db');
  const camera=new T.OrthographicCamera(-14,14,10,-10,.1,90);camera.position.set(0,6,24);camera.lookAt(0,4,0);camera.updateMatrixWorld(true);
  const bytes=new Uint8Array(3072*280*4);
  for(let i=0;i<bytes.length;i+=4){const top=Math.floor(i/(3072*4))>=208;bytes[i]=top?240:10;bytes[i+1]=top?10:240;bytes[i+2]=10;bytes[i+3]=255;}
  const map=new T.DataTexture(bytes,3072,280);map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
  const signs={material:{map},userData:{stuffSignTiles:[0],stuffBladeTiles:[72*32],stuffSignHeight:280}};
  const house={id:'street',seed:3,kind:'house',stuff:true,position:[0,0,0],rotation:0,hp:220,maxHp:220};
  const mesh=stuffBatch([house],()=>0,null,signs),lot=mesh.userData.homes.get(house.id);scene.add(mesh);lot.mesh=mesh;
  mesh.userData.pristineMatrices=Array.from({length:mesh.count},(_,i)=>{const m=new T.Matrix4();mesh.getMatrixAt(i,m);return m;});mesh.userData.baseMatrices=mesh.userData.pristineMatrices.map(m=>m.clone());
  renderer.render(scene,camera);const intact={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,lines:renderer.info.render.lines};
  const ctx=renderer.getContext(),pixels=new Uint8Array(700*500*4);ctx.readPixels(0,0,700,500,ctx.RGBA,ctx.UNSIGNED_BYTE,pixels);
  const sign=mesh.userData.parts.find(p=>p.slot===-5),q=new T.Vector3(sign.x,sign.y,sign.z).project(camera),sx=Math.round((q.x+1)*350),sy=Math.round((q.y+1)*250);
  let green=0;for(let y=Math.max(0,sy-25);y<Math.min(500,sy+25);y++)for(let x=Math.max(0,sx-14);x<Math.min(700,sx+14);x++){const j=(y*700+x)*4;if(pixels[j+1]>pixels[j]*2&&pixels[j+1]>pixels[j+2]*2&&pixels[j+1]>25)green++;}
  poseHome(lot,8.5);renderer.render(scene,camera);const collapsed={calls:renderer.info.render.calls,lines:renderer.info.render.lines};
  const pole=mesh.userData.parts.findIndex(p=>p.utilityPoleZ!==undefined),m=new T.Matrix4();mesh.getMatrixAt(pole,m);
  const tilt=Math.abs(m.elements[5])/Math.abs(mesh.userData.pristineMatrices[pole].elements[5]);
  let glError=ctx.getError();poseHome(lot,0);renderer.render(scene,camera);
  // Actual WebGL elevated house (not just inspecting JS objects), same two draws.
  scene.remove(mesh);const raised=stuffBatch([{...house,position:[0,12,0]}],()=>0,null,signs);scene.add(raised);
  camera.position.set(0,14,30);camera.lookAt(0,10,0);camera.updateMatrixWorld(true);renderer.render(scene,camera);
  const raisedCalls=renderer.info.render.calls,raisedLines=renderer.info.render.lines;
  const i=raised.userData.parts.findIndex(p=>p.utilityShaft);raised.getMatrixAt(i,m);
  const raisedFoot=m.elements[13]-m.elements[5]/2;
  glError||=ctx.getError();scene.remove(raised);disposeStuffUtility(raised);raised.dispose();raised.geometry.dispose();raised.material.dispose();
  scene.add(mesh);camera.position.set(0,6,24);camera.lookAt(0,4,0);camera.updateMatrixWorld(true);renderer.render(scene,camera);
  window.cleanupHouse=()=>{disposeStuffUtility(mesh);mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();map.dispose();renderer.dispose();};
  return {intact,collapsed,green,poles:lot.poles.length,tilt,instances:mesh.count,glError,raisedCalls,raisedLines,raisedFoot};
 });
 console.log('V535_HOUSE_UTILITY='+JSON.stringify({engine,...result}));
 assert.deepEqual(faults,[]);assert.equal(result.glError,0);assert.equal(result.poles,2);assert.equal(result.intact.calls,2);assert.equal(result.intact.triangles,result.instances*12);assert.equal(result.intact.lines,72);assert.equal(result.collapsed.calls,2);assert.equal(result.raisedCalls,2);assert.equal(result.raisedLines,72);assert.ok(Math.abs(result.raisedFoot)<.0001);assert.ok(result.green>40,'vertical side sign samples original atlas addressing');assert.ok(result.tilt<.5,'pole falls during normal collapse');
 await mkdir('output/house-utility',{recursive:true});await page.screenshot({path:'output/house-utility/v535-'+engine+'.png'});await page.evaluate(()=>window.cleanupHouse());
}finally{await browser.close();}
