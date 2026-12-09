// Exercise the production Three texture allocation, shader, depth geometry,
// demand certificate and context-independent ownership path, not a mock sampler.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const engine=process.argv[2]||'chromium',site='http://127.0.0.1:8000';
for(let i=0;i<60;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),faults=[];page.on('pageerror',e=>faults.push(e.message));page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log('V326_BROWSER '+m.type()+' '+m.text());});
 await page.route('**/v326-live-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body></body>'}));
 await page.goto(site+'/v326-live-test');
 const report=await page.evaluate(async()=>{
  const T=await import('three'),{createNativeMipTail,captureNativeMipPages,unpackMipPage,installNativeMipMaterial}=await import('/src/artwork-native-mip-pages.js');
  const {nativeMipDemand}=await import('/src/artwork-mip-demand.js');
  const {createFlatArtworkMaterial,addArtworkDepth,applyArtworkAppearance}=await import('/src/artwork-surface.js');
  const renderer=new T.WebGLRenderer({antialias:false,alpha:true,premultipliedAlpha:false});renderer.setSize(390,844,false);
  const target=new T.WebGLRenderTarget(390,844),camera=new T.PerspectiveCamera(55,390/844,.1,200),scene=new T.Scene();
  const cases=[],compare=(a,b)=>{let unequal=0,max=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d)unequal++;max=Math.max(max,d);}return {unequal,max};};
  for(const [w,h] of [[2048,2048],[3073,2049]]){
   const pixels=new Uint8Array(w*h*4);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;pixels[i]=(x*19+y*5)&255;pixels[i+1]=(x^y)&255;pixels[i+2]=(x*7+y*13)&255;pixels[i+3]=255;}
   const original=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.UnsignedByteType);
   original.colorSpace=T.SRGBColorSpace;original.generateMipmaps=true;original.minFilter=T.LinearMipmapLinearFilter;original.magFilter=T.LinearFilter;original.needsUpdate=true;renderer.initTexture(original);
   console.log('V326 original upload',w,h,renderer.getContext().getError());
   const tail=createNativeMipTail(renderer,original,w,h,2);
   if(!tail)throw Error('Actual Three native mip tail could not be created');
   const gl=renderer.getContext(),a=captureNativeMipPages(gl,renderer.properties.get(original).__webglTexture,w,h,2,128),b=captureNativeMipPages(gl,renderer.properties.get(tail.texture).__webglTexture,tail.width,tail.height,0,128);
   let rawMismatch=0;for(let l=0;l<a.levels.length;l++)for(let p=0;p<a.levels[l].pages.length;p++)rawMismatch+=compare(unpackMipPage(a.levels[l].pages[p].encoded),unpackMipPage(b.levels[l].pages[p].encoded)).unequal;
   const root=new T.Group(),width=3*w/h,height=3;
   root.userData.record={type:'image',mime:'image/jpeg'};root.add(new T.Mesh(new T.PlaneGeometry(width,height),createFlatArtworkMaterial(original)));
   addArtworkDepth(root,original,width,height);applyArtworkAppearance(root,{depth:.1,brightness:1.13,contrast:.93,saturation:1.2,tint:'#d5d5ef'});
   scene.add(root);const d=root.userData.depthParts,gradient={value:new T.Vector3(1,1,0)},materials=[d.front.material,d.back.material,d.side.material];
   for(const m of materials)installNativeMipMaterial(m,gradient);
   const view=()=>{camera.updateMatrixWorld(true);const matrix=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);return {matrix,frustum:new T.Frustum().setFromProjectionMatrix(matrix)};};
   const draw=(map,useTail)=>{gradient.value.set(useTail?tail.gradientX:1,useTail?tail.gradientY:1,useTail?1:0);for(const m of materials)m.map=map;renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();renderer.render(scene,camera);const error=gl.getError();if(error!==gl.NO_ERROR)throw Error('Actual artwork draw GL error '+error+' tail '+useTail);const p=new Uint8Array(390*844*4);renderer.readRenderTargetPixels(target,0,0,390,844,p);return p;};
   const views=[];
   for(const position of [[0,0,60],[18,5,60],[-22,5,60],[0,0,2]]){
    camera.position.fromArray(position);camera.lookAt(0,0,0);const allowed=nativeMipDemand(d,view(),390,844,w,h,2);
    const full=draw(original,false);const sample=allowed?draw(tail.texture,true):draw(original,false);const diff=compare(full,sample);
    views.push({position,allowed,...diff,nonzero:full.some(v=>v!==0)});
   }
   // Exercise actual removal and recreation of full-level storage. The
   // retained native tail must survive independently of the original handle.
   camera.position.set(0,0,60);camera.lookAt(0,0,0);view();const prior=draw(original,false);original.dispose();const after=draw(tail.texture,true);
   const detached=compare(prior,after);
   const glError=gl.getError();cases.push({w,h,rawMismatch,views,detached,glError,tailBytes:tail.bytes});
   scene.remove(root);for(const m of materials)m.dispose();d.front.geometry.dispose();d.side.geometry.dispose();original.dispose();tail.texture.dispose();
  }
  renderer.setRenderTarget(null);target.dispose();renderer.dispose();return cases;
 });
 console.log('V326_LIVE_MIP_PARITY '+JSON.stringify({engine,report,faults}));assert.deepEqual(faults,[]);
 for(const r of report){assert.equal(r.rawMismatch,0);assert.equal(r.glError,0);assert.equal(r.detached.unequal,0);assert.ok(r.views.slice(0,3).every(v=>v.allowed&&v.nonzero),'far views must actually use native mip tails');assert.equal(r.views.at(-1).allowed,false,'close view must use original');for(const v of r.views)assert.equal(v.unequal,0,'actual authored artwork shader must be pixel identical');}
}finally{await browser.close();}
