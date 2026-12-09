import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const engine=process.argv[2]||'chromium',site='http://127.0.0.1:8000';
for(let i=0;i<60;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']});
try{
 const page=await browser.newPage();await page.route('**/v329-native-page-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body></body>'}));await page.goto(site+'/v329-native-page-test');
 const report=await page.evaluate(async()=>{
  const T=await import('three'),{archiveNativeFullChain,restoreNativeFullChain}=await import('/tests/fixtures/v329-native-page-store.mjs'),{createFlatArtworkMaterial,addArtworkDepth,applyArtworkAppearance}=await import('/src/artwork-surface.js');
  const renderer=new T.WebGLRenderer({antialias:false,alpha:true,premultipliedAlpha:false});renderer.setSize(390,844,false);const gl=renderer.getContext(),target=new T.WebGLRenderTarget(390,844),camera=new T.PerspectiveCamera(55,390/844,.1,200),scene=new T.Scene();
  const dbName='v329-native-page-ci',request=indexedDB.open(dbName,1);
  request.onupgradeneeded=()=>request.result.createObjectStore('pages');
  const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
  const tx=(mode,work)=>new Promise((resolve,reject)=>{const t=db.transaction('pages',mode),r=work(t.objectStore('pages'));t.oncomplete=()=>resolve(r.result);t.onerror=t.onabort=()=>reject(t.error||Error('Page transaction failed'));});
  const store={put:(key,value)=>tx('readwrite',o=>o.put(value,key)),get:key=>tx('readonly',o=>o.get(key))};
  const results=[];
  try{for(const [w,h,anisotropy] of [[2049,1357,1],[3695,2688,Math.min(4,renderer.capabilities.getMaxAnisotropy())||1]]){
   await tx('readwrite',o=>o.clear());
   // Use an actual native JPEG decode and original Three sRGB sampler.
   const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const c=canvas.getContext('2d');c.fillStyle='#8d85ab';c.fillRect(0,0,w,h);
   for(let j=0;j<240;j++){c.fillStyle='hsl('+(j*37%360)+' 74% 48%)';c.fillRect(j*79%w,j*131%h,183,137);}
   const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.92));canvas.width=canvas.height=0;const url=URL.createObjectURL(blob);
   const original=await new T.TextureLoader().loadAsync(url);URL.revokeObjectURL(url);original.colorSpace=T.SRGBColorSpace;original.anisotropy=anisotropy;original.needsUpdate=true;
   renderer.initTexture(original);gl.finish();const root=new T.Group(),width=3*w/h;root.userData.record={type:'image',mime:'image/jpeg'};root.add(new T.Mesh(new T.PlaneGeometry(width,3),createFlatArtworkMaterial(original)));addArtworkDepth(root,original,width,3);applyArtworkAppearance(root,{depth:.1,brightness:1.13,contrast:.93,saturation:1.2,tint:'#d5d5ef'});scene.add(root);
   const d=root.userData.depthParts,materials=[d.front.material,d.back.material,d.side.material],poses=[[0,0,60],[18,5,40],[-18,3,-40],[0,0,2],[2,0,3]];
   const draw=(texture,pose)=>{camera.position.fromArray(pose);camera.lookAt(0,0,0);for(const m of materials)m.map=texture;renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();renderer.render(scene,camera);const p=new Uint8Array(390*844*4);renderer.readRenderTargetPixels(target,0,0,390,844,p);return p;};
   const references=poses.map(p=>draw(original,p)),start=performance.now(),archive=await archiveNativeFullChain(renderer,original,w,h,store),archiveMs=performance.now()-start;
   original.dispose();original.image.removeAttribute('src');original.source.data=null;
   const before=performance.now(),restored=await restoreNativeFullChain(renderer,original,archive,store,{wait:async()=>{gl.finish();return !gl.isContextLost();}}),restoreMs=performance.now()-before;
   let unequal=0;for(let i=0;i<poses.length;i++){const p=draw(restored.texture,poses[i]);for(let k=0;k<p.length;k++)if(p[k]!==references[i][k])unequal++;}
   results.push({w,h,anisotropy,pages:archive.pages,rawBytes:archive.rawBytes,storedBytes:archive.storedBytes,maxCapturePage:archive.maxPage,maxRestorePage:restored.maxPage,archiveMs,restoreMs,unequal,nonzero:references.every(p=>p.some(v=>v!==0)),glError:gl.getError(),nativeDetached:original.source.data===null});
   scene.remove(root);for(const m of materials)m.dispose();d.front.geometry.dispose();d.side.geometry.dispose();restored.texture.dispose();
  }}finally{db.close();indexedDB.deleteDatabase(dbName);renderer.setRenderTarget(null);target.dispose();renderer.dispose();}
  return results;
 });
 console.log('V329_NATIVE_FULL_PAGE_RESEARCH '+JSON.stringify({engine,report}));for(const x of report){assert.equal(x.unequal,0);assert.equal(x.glError,0);assert.equal(x.nativeDetached,true);assert.equal(x.nonzero,true);assert.ok(x.maxCapturePage<=256*1024&&x.maxRestorePage<=256*1024);}
}finally{await browser.close();}
