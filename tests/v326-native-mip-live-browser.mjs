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
  const T=await import('three'),{createNativeMipTail,captureNativeMipPages,unpackMipPage,exactImplicitMipLevel,canCopyNativeMip,probeNativeAnisotropicMip,supportsNativeMipTail}=await import('/src/artwork-native-mip-pages.js');
  const {nativeMipDemand}=await import('/src/artwork-mip-demand.js');
  const {createFlatArtworkMaterial,addArtworkDepth,applyArtworkAppearance}=await import('/src/artwork-surface.js');
  const renderer=new T.WebGLRenderer({antialias:false,alpha:true,premultipliedAlpha:false});renderer.setSize(390,844,false);
  const target=new T.WebGLRenderTarget(390,844),camera=new T.PerspectiveCamera(55,390/844,.1,200),scene=new T.Scene();
  if(!canCopyNativeMip(renderer))throw Error('Exact GPU copy capability probe failed on test renderer');
  const factor=probeNativeAnisotropicMip(renderer);console.log('V328_ANISOTROPY_PROBE '+JSON.stringify({available:renderer.capabilities.getMaxAnisotropy(),factor}));
  const cases=[],compare=(a,b)=>{let unequal=0,max=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d)unequal++;max=Math.max(max,d);}return {unequal,max};};
  for(const [w,h,alpha=false,anisotropy=1] of [[2048,2048],[3072,2048],[3074,2050],[3073,2049],[2048,2048,true],[3074,2050,true],[2048,1358],[2048,1632],[3994,2032],...(factor>1?[[2048,2048,false,factor],[1536,2048,true,factor]]:[])]){
   const pixels=new Uint8Array(w*h*4);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;pixels[i]=(x*19+y*5)&255;pixels[i+1]=(x^y)&255;pixels[i+2]=(x*7+y*13)&255;pixels[i+3]=alpha&&((x>>5)+(y>>5))%3===0?0:255;}
   const original=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.UnsignedByteType);
   original.colorSpace=T.SRGBColorSpace;original.anisotropy=anisotropy;original.generateMipmaps=true;original.minFilter=T.LinearMipmapLinearFilter;original.magFilter=T.LinearFilter;original.needsUpdate=true;renderer.initTexture(original);
   const originalError=renderer.getContext().getError();if(originalError!==0)throw Error('Original texture upload GL error '+originalError);
   const exactLevel=exactImplicitMipLevel(w,h),level=exactLevel||2;
   const tail=createNativeMipTail(renderer,original,w,h,level,{probeAnisotropy:anisotropy>1});
   if(!tail)throw Error('Actual Three native mip tail could not be created');
   const gl=renderer.getContext(),a=captureNativeMipPages(gl,renderer.properties.get(original).__webglTexture,w,h,level,128),b=captureNativeMipPages(gl,renderer.properties.get(tail.texture).__webglTexture,tail.width,tail.height,0,128);
   let rawMismatch=0;for(let l=0;l<a.levels.length;l++)for(let p=0;p<a.levels[l].pages.length;p++)rawMismatch+=compare(unpackMipPage(a.levels[l].pages[p].encoded),unpackMipPage(b.levels[l].pages[p].encoded)).unequal;
   let directCopy=null;const direct=createNativeMipTail(renderer,original,w,h,level,{gpuCopy:true,probeAnisotropy:anisotropy>1});
   if(direct){const c=captureNativeMipPages(gl,renderer.properties.get(direct.texture).__webglTexture,direct.width,direct.height,0,128);directCopy=0;for(let l=0;l<a.levels.length;l++)for(let p=0;p<a.levels[l].pages.length;p++)directCopy+=compare(unpackMipPage(a.levels[l].pages[p].encoded),unpackMipPage(c.levels[l].pages[p].encoded)).unequal;direct.texture.dispose();}
   const root=new T.Group(),width=3*w/h,height=3;
   root.userData.record={type:'image',mime:alpha?'image/png':'image/jpeg'};root.add(new T.Mesh(new T.PlaneGeometry(width,height),createFlatArtworkMaterial(original)));
   if(alpha){const maskCanvas=document.createElement('canvas');maskCanvas.width=w;maskCanvas.height=h;maskCanvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),w,h),0,0);addArtworkDepth(root,original,width,height,maskCanvas);maskCanvas.width=maskCanvas.height=0;}else addArtworkDepth(root,original,width,height);applyArtworkAppearance(root,{depth:.1,brightness:1.13,contrast:.93,saturation:1.2,tint:'#d5d5ef'});
   scene.add(root);const d=root.userData.depthParts,materials=[d.front.material,d.back.material,d.side.material];
   const view=()=>{camera.updateMatrixWorld(true);const matrix=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);return {matrix,frustum:new T.Frustum().setFromProjectionMatrix(matrix)};};
   const draw=(map,useTail)=>{for(const m of materials)m.map=map;renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();renderer.render(scene,camera);const error=gl.getError();if(error!==gl.NO_ERROR)throw Error('Actual artwork draw GL error '+error+' tail '+useTail);const p=new Uint8Array(390*844*4);renderer.readRenderTargetPixels(target,0,0,390,844,p);return p;};
   const views=[];
   for(const position of (anisotropy>1?[[0,0,155],[35,15,150],[-42,5,150],[0,0,2]]:[[0,0,60],[18,5,60],[-22,5,60],[0,0,2]])){
    camera.position.fromArray(position);camera.lookAt(0,0,0);const allowed=!!exactLevel&&nativeMipDemand(d,view(),390,844,w,h,exactLevel,anisotropy);
    const full=draw(original,false);const sample=allowed?draw(tail.texture,true):draw(original,false);const diff=compare(full,sample);
    views.push({position,allowed,...diff,nonzero:full.some(v=>v!==0)});
   }
   // Exercise actual removal and recreation of full-level storage. The
   // retained native tail must survive independently of the original handle.
   const certified=views.find(v=>v.allowed);camera.position.fromArray(certified?.position||[0,0,60]);camera.lookAt(0,0,0);view();const prior=draw(original,false);if(certified)original.dispose();const after=draw(certified?tail.texture:original,!!certified);
   const detached=compare(prior,after);
   // Original dimensions observed in the V328 device gate trace. Verify
   // newly admissible back-facing/mirrored views and every L1-only sample
   // without lowering the ordinary pixel-parity assertion.
   let adaptive=[];
   if(anisotropy===1&&exactLevel&&[[2048,1358],[2048,1632],[3994,2032]].some(([a,b])=>a===w&&b===h)){
    // Original was disposed for the detach test; rebuild it with identical data.
    original.needsUpdate=true;renderer.initTexture(original);
    const finer=exactLevel===2?createNativeMipTail(renderer,original,w,h,1,{gpuCopy:true}):tail;
    if(!finer)throw Error('V329 L1 validation allocation failed');
    for(const mirror of [false,true])for(const pose of [[0,0,25],[13,3,32],[-9,3,-25],[0,0,-30],[0,0,12],[2,0,3]]){
     root.scale.x=mirror?-1:1;camera.position.fromArray(pose);camera.lookAt(0,0,0);
     const allowed=nativeMipDemand(d,view(),390,844,w,h,1),coarse=nativeMipDemand(d,view(),390,844,w,h,exactLevel),full=draw(original,false),candidate=allowed?draw(finer.texture,true):full;
     adaptive.push({mirror,pose,allowed,coarse,...compare(full,candidate)});
    }
    if(finer!==tail)finer.texture.dispose();root.scale.x=1;
   }
   const glError=gl.getError();cases.push({w,h,alpha,anisotropy,liveEligible:supportsNativeMipTail(renderer,original),exactLevel,rawMismatch,directCopy,views,detached,adaptive,glError,tailBytes:tail.bytes});
   scene.remove(root);for(const m of materials)m.dispose();d.front.geometry.dispose();d.side.geometry.dispose();original.dispose();tail.texture.dispose();
  }
  renderer.setRenderTarget(null);target.dispose();renderer.dispose();return cases;
 });
 console.log('V326_LIVE_MIP_PARITY '+JSON.stringify({engine,report,faults}));assert.deepEqual(faults,[]);
 for(const r of report){if(r.anisotropy>1){assert.equal(r.liveEligible,false,'anisotropic experiment must not enter the live path');console.log('V328_ANISOTROPIC_EXPERIMENT '+JSON.stringify({engine,...r}));continue;}assert.equal(r.rawMismatch,0);assert.equal(r.directCopy,0);assert.equal(r.glError,0);assert.equal(r.detached.unequal,0);assert.ok(r.views.every(v=>v.nonzero),'all views must actually render the artwork');if(!r.alpha)assert.ok(r.views.slice(0,3).every(v=>v.allowed===!!r.exactLevel),'opaque exact dimensions must use retained tails');else assert.ok(r.views.slice(0,3).some(v=>v.allowed),'alpha silhouettes must use retained tails on certified views; edge-on uncertainty must retain original');assert.equal(r.views.at(-1).allowed,false,'close view must use original');for(const v of r.views)assert.equal(v.unequal,0,'actual authored artwork shader must be pixel identical');for(const v of r.adaptive){assert.equal(v.unequal,0,'V329 adaptive L1 raster must match original exactly');if(v.mirror)assert.equal(v.allowed,false,'mirrored projections must retain original sampler');}}
 const ownership=await page.evaluate(async()=>{
  const T=await import('three'),{LargeArtworkUploads}=await import('/src/artwork-image-residency.js');
  const {prepareNativeMipGallery,loadCustomArtwork,artworkImageResidency,disposeArtworkRoot,nativeArtworkAlphaMask,forEachMaskEdge}=await import('/src/artwork-surface.js');
  const {nativeMipDemand}=await import('/src/artwork-mip-demand.js');
  Object.defineProperty(navigator,'platform',{value:'MacIntel',configurable:true});Object.defineProperty(navigator,'maxTouchPoints',{value:5,configurable:true});
  const renderer=new T.WebGLRenderer({antialias:false});renderer.setSize(390,844,false);
  const wait=async()=>{renderer.getContext().finish();return !renderer.getContext().isContextLost();};
  const uploads=new LargeArtworkUploads(renderer,{wait,budgetBytes:192*1024*1024,peakBudgetBytes:384*1024*1024});
  const arena={renderer,largeArtworkUploads:uploads,artworkRenderEnabled:false,world:null};
  const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=1296;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#a5a8dd';ctx.fillRect(0,0,1536,1296);ctx.fillStyle='#f8823b';ctx.fillRect(87,73,1060,820);
  ctx.clearRect(230,180,511,417);
  const pngBlob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));const jpegBlob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.92));canvas.width=canvas.height=0;
  // Compare against the actual pre-V326 native HTMLImageElement decode, not
  // the authoring canvas: Chromium may use different resampling kernels.
  const referenceURL=URL.createObjectURL(pngBlob);let expectedMask;
  try{const reference=await new T.TextureLoader().loadAsync(referenceURL);const image=reference.image;
   const probe=document.createElement('canvas');probe.width=probe.height=128;const context=probe.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0,128,128);const pixels=context.getImageData(0,0,128,128).data;expectedMask=new Uint8Array(2048);for(let i=0;i<16384;i++)if(pixels[i*4+3]>9)expectedMask[i>>3]|=1<<(i&7);probe.width=probe.height=0;reference.dispose();image.removeAttribute?.('src');
  }finally{URL.revokeObjectURL(referenceURL);}
  const record={id:'v326-live-fixture',mediaId:'v326-native-prewarm-fixture',title:'Native fixture',type:'image',mime:'image/jpeg',position:[0,0,0]},png={...record,id:'v326-png-fixture',mediaId:'v326-native-prewarm-png',mime:'image/png'};
  const oldFetch=globalThis.fetch;let requests=0;
  globalThis.fetch=(url,options)=>{if(String(url).endsWith('/api/art-media/'+record.mediaId)){requests++;return Promise.resolve(new Response(jpegBlob,{headers:{'Content-Type':'image/jpeg'}}));}if(String(url).endsWith('/api/art-media/'+png.mediaId)){requests++;return Promise.resolve(new Response(pngBlob,{headers:{'Content-Type':'image/png'}}));}return oldFetch(url,options);};
  let root,pngRoot;const cache=await caches.open('ggtemple-artwork-media-v1'),fixtureURL=location.origin+'/api/art-media/'+record.mediaId,pngURL=location.origin+'/api/art-media/'+png.mediaId;
  try{
   await cache.put(fixtureURL,await fetch(fixtureURL));await cache.put(pngURL,await fetch(pngURL));
   const prewarm=await prepareNativeMipGallery(arena,[record,png],location.origin);
   const p=arena.preparedNativeMips.get(png.mediaId);if(!p)throw Error('PNG mip prewarm missing');
   const alphaMaskExact=p.mask?.length===expectedMask.length&&p.mask.every((v,i)=>v===expectedMask[i]);
   pngRoot=await loadCustomArtwork(arena,png,location.origin);const pm=artworkImageResidency.get(pngRoot);
   const alphaAdopted=pm.nativeMipTail?.confirmed&&pm.texture.source.data===null&&!arena.preparedNativeMips.has(png.mediaId);
   const positions=[],uv=[],width=3*1536/1296,height=3;
   forEachMaskEdge(128,(x,y)=>x>=0&&y>=0&&x<128&&y<128&&!!(expectedMask[(y*128+x)>>3]&(1<<((y*128+x)&7))),(x1,y1,x2,y2)=>{const a=[(x1/128-.5)*width,(.5-y1/128)*height],b=[(x2/128-.5)*width,(.5-y2/128)*height];for(const [p,z] of [[a,-.5],[b,-.5],[b,.5],[a,-.5],[b,.5],[a,.5]]){positions.push(p[0],p[1],z);uv.push(p[0]/width+.5,p[1]/height+.5);}});
   const geometry=pngRoot.userData.depthParts.side.geometry,expectedPositions=new Float32Array(positions),expectedUV=new Float32Array(uv);
   const alphaGeometryExact=geometry.attributes.position.array.length===expectedPositions.length&&geometry.attributes.position.array.every((v,i)=>v===expectedPositions[i])&&geometry.attributes.uv.array.length===expectedUV.length&&geometry.attributes.uv.array.every((v,i)=>v===expectedUV[i]);
   disposeArtworkRoot(pngRoot);pngRoot=null;
   const prepared=arena.preparedNativeMips.get(record.mediaId),before=uploads.budgetSnapshot();
   if(!prepared)throw Error('Native JPEG prewarm was not adopted into the loading cache');
   const oldSource=prepared.member.texture.source;
   const retainedBefore=uploads.nativeMipBytes,prewarmSourceReleased=oldSource.data===null;
   root=await loadCustomArtwork(arena,record,location.origin);
   const image=artworkImageResidency.get(root),depth=root.userData.depthParts;
   image.nativeMipMaterials=[depth.front.material,depth.back.material,depth.side.material];
   const camera=new T.PerspectiveCamera(55,390/844,.1,200);
   image.liveVisibility=()=>2;image.liveRegion=()=>true;
   image.liveMipDemand=(level=2)=>{camera.updateMatrixWorld(true);const matrix=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);return nativeMipDemand(depth,{matrix,frustum:new T.Frustum().setFromProjectionMatrix(matrix)},390,844,1536,1296,level);};
   camera.position.z=60;const far=uploads.useNativeMip(image);
   const noFull=uploads.budgetSnapshot().handles.size===0,adopted=arena.preparedNativeMips.size===0&&image.texture.source===oldSource&&image.nativeMipTail?.confirmed&&uploads.nativeMipBytes===retainedBefore;
   camera.position.z=2;const nearRejected=!uploads.useNativeMip(image);
   // Find an actual camera projection which needs L1 but not L0. Restore
   // the original once; the adaptive tail must then cover this projection.
   let promotionZ=0;for(let z=3;z<60;z+=.25){camera.position.z=z;if(image.liveMipDemand(1)&&!image.liveMipDemand(2)){promotionZ=z;break;}}
   if(!promotionZ)throw Error('No L1-only projection in adaptive fixture');
   camera.position.z=promotionZ;const previousTail=image.nativeMipTail,restored=await uploads.upload(image);uploads.releaseConfirmed(image);
   const promoted=image.nativeMipTail?.level===1&&image.nativeMipTail?.confirmed&&image.nativeMipTail!==previousTail&&uploads.nativeMipBytes===image.nativeMipTail.bytes;
   const promotionUsable=uploads.useNativeMip(image);
   camera.position.z=60;const reused=uploads.useNativeMip(image),handle=renderer.properties.get(image.texture).__webglTexture,entry=uploads.budgetSnapshot().handles.get(handle),evicted=uploads.evictHandle(entry,null,true);
   const remained=uploads.useNativeMip(image)&&!uploads.ready(image)&&image.texture.source.data===null;
   camera.position.z=promotionZ;const retainedFiner=uploads.useNativeMip(image)&&!uploads.ready(image)&&image.nativeMipTail.level===1;
   camera.position.z=2;const nearStillRejected=!uploads.useNativeMip(image);
   disposeArtworkRoot(root);root=null;
   return {prewarm,alphaMaskExact,alphaAdopted,alphaGeometryExact,beforeFullHandles:before.handles.size,prewarmSourceReleased,far,noFull,adopted,nearRejected,restored,promoted,promotionUsable,retainedFiner,nearStillRejected,reused,evicted,remained,requests,remainingTailBytes:uploads.nativeMipBytes};
  }finally{if(root)disposeArtworkRoot(root);if(pngRoot)disposeArtworkRoot(pngRoot);await cache.delete(fixtureURL);await cache.delete(pngURL);globalThis.fetch=oldFetch;renderer.dispose();}
 });
 console.log('V326_LIVE_MIP_OWNERSHIP '+JSON.stringify({engine,ownership}));assert.equal(ownership.prewarm.prepared,2);assert.equal(ownership.beforeFullHandles,0);assert.equal(ownership.requests,2);assert.equal(ownership.remainingTailBytes,0);
 for(const key of ['alphaMaskExact','alphaAdopted','alphaGeometryExact','prewarmSourceReleased','far','noFull','adopted','nearRejected','restored','promoted','promotionUsable','retainedFiner','nearStillRejected','reused','evicted','remained'])assert.equal(ownership[key],true,key);
}finally{await browser.close();}
