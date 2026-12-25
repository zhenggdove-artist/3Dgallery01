import {cachedArtworkResponse,acquireCachedArtworkVideoURL,acquireArtworkAsset,artworkAssetReady,releaseArtworkAssets,cachedArtworkOnly,acquireNativeImageContent,releaseNativeImageContent} from './artwork-media-cache.js';
import {snapshotLabelTexture,packColdLabelPixels,unpackColdLabelPixels,useStablePaintPixels} from './paint-texture-source.js';
import {archiveLazyStaticTexture,hasLazyStaticTexture,forgetStaticTexture} from './static-texture-archive.js';
import {updateResidency} from './render-residency.js';
import {nativeImageHeader} from './artwork-peak-budget.js';
import {artworkLODURL,fetchArtworkLOD,localArtworkLOD} from './artwork-lod.js';
import {renderMaskSolid} from './shared/artwork-render-format.js';
import {prepareOriginalImageSource,registerOriginalImageMember,removeOriginalImageMember,ensureOriginalImageSource,pinOriginalImageSource,releaseOriginalImageSource,largeArtworkMember,originalArtworkDimensions,isStaticArtworkImage,originalArtworkLOD,originalArtworkDeferred} from './artwork-image-residency.js';
import {supportsNativeMipTail,nativeMipTailSize,exactImplicitMipLevel} from './artwork-native-mip-pages.js';
import {loadGifArtwork,artworkGifOwners,releaseGifArtwork} from './artwork-gif-view.js';
import {createArtworkVideo,releaseArtworkVideo,artworkVideoOwners} from './artwork-video-view.js';
import {VISIBLE_ARTWORK_PRIORITY} from './native-artwork-load-queue.js';
import * as THREE from 'three';
import {registerRenderOwner,renderOwnerKind,releaseWearable} from './shared-render-resources.js';
import {artworkAppearanceDefaults,LABEL_STYLE_DEFAULTS} from './shared/artwork-library.js';
import {TERRAIN_DEFAULTS} from './shared/terrain-style.js';
// One shared uniform pair; the GPU evaluates camera-space *surface* distance,
 // so even a huge artwork whose center is far away cannot cover the near plane.
 // Screen-door fading preserves opaque ordering, depth/alpha masks, native mip
 // selection and texture ownership. No per-frame traversal or material swaps.
 const artworkNearFade={value:new THREE.Vector2(TERRAIN_DEFAULTS.artworkNearDistance,TERRAIN_DEFAULTS.artworkNearOpacity)};
 export function setArtworkNearFade(distance,opacity){artworkNearFade.value.set(distance,opacity);}
 export function installArtworkNearFade(shader){
  shader.uniforms.artworkNearFade=artworkNearFade;
  shader.vertexShader='varying vec3 vArtworkViewPosition;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvArtworkViewPosition=mvPosition.xyz;');
  shader.fragmentShader='uniform vec2 artworkNearFade; varying vec3 vArtworkViewPosition;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
   if(artworkNearFade.x>0. && artworkNearFade.y<1. && dot(vArtworkViewPosition,vArtworkViewPosition)<artworkNearFade.x*artworkNearFade.x){
    vec2 pixel=mod(floor(gl_FragCoord.xy),4.);
    if(mod(pixel.x*5.+pixel.y*12.,16.)/16.>=artworkNearFade.y)discard;
   }`);
 }
const artworkAnimations=new WeakMap(),coldTitleStates=new WeakMap();
export const artworkImageResidency=new WeakMap();
export function releaseArtworkAnimation(root){const record=artworkAnimations.get(root);if(!record)return;const {arena,mixer,model}=record;mixer.stopAllAction();mixer.uncacheRoot(model);const i=arena.mixers.indexOf(mixer);if(i>=0)arena.mixers.splice(i,1);artworkAnimations.delete(root);}
// Merge only contiguous collinear boundaries, retaining exact shape and UV.
export function forEachMaskEdge(size,solid,edge){
 const runs=(test,emit)=>{for(let fixed=0;fixed<size;fixed++)for(let a=0;a<size;){if(!test(a,fixed)){a++;continue;}let b=a+1;while(b<size&&test(b,fixed))b++;emit(a,b,fixed);a=b;}};
 runs((y,x)=>solid(x,y)&&!solid(x-1,y),(a,b,x)=>edge(x,b,x,a));
 runs((y,x)=>solid(x,y)&&!solid(x+1,y),(a,b,x)=>edge(x+1,a,x+1,b));
 runs((x,y)=>solid(x,y)&&!solid(x,y-1),(a,b,y)=>edge(a,y,b,y));
 runs((x,y)=>solid(x,y)&&!solid(x,y+1),(a,b,y)=>edge(b,y+1,a,y+1));
}
export function nativeArtworkAlphaMask(source){
 const size=128,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 try{const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,size,size);const pixels=ctx.getImageData(0,0,size,size).data,mask=new Uint8Array(2048);for(let i=0;i<size*size;i++)if(pixels[i*4+3]>9)mask[i>>3]|=1<<(i&7);return mask;}finally{canvas.width=canvas.height=0;}
}
const staticNativeMime=mime=>mime==='image/jpeg'||mime==='image/png'||mime==='image/webp';
// Flat media is intentionally independent of room lighting. Preserve image color, alpha, fog and geometry.
export function createFlatArtworkMaterial(texture,options={}){
 const material=new THREE.MeshBasicMaterial({...options,map:texture,toneMapped:false});
 material.userData.flatArtwork=true;return material;
}
export function addArtworkDepth(root,texture,width,height,maskSource=texture.image,owner=undefined){
 const front=root.children.find(o=>o.isMesh&&o.geometry?.type==='PlaneGeometry');if(!front)return;
 if(!renderOwnerKind(root))registerRenderOwner(root,'artwork');
 // Only this artwork owns the image; front, back and side share it.
 if(!root.userData.video&&!artworkGifOwners.has(root)){const state={texture,width,height,farSince:null,released:false};artworkImageResidency.set(root,state);registerOriginalImageMember(state,owner);}front.material.alphaTest=.035;front.material.transparent=false;
 front.material.side=THREE.FrontSide;
 const back=new THREE.Mesh(front.geometry,front.material.clone());back.material.side=THREE.BackSide;root.add(back);
 const positions=[],uv=[],size=128;
 const edge=(x1,y1,x2,y2)=>{const a=[(x1/size-.5)*width,(.5-y1/size)*height],b=[(x2/size-.5)*width,(.5-y2/size)*height];for(const [p,z]of [[a,-.5],[b,-.5],[b,.5],[a,-.5],[b,.5],[a,.5]]){positions.push(p[0],p[1],z);uv.push(p[0]/width+.5,p[1]/height+.5);}};
 // JPEG has no alpha channel. Emit the same four oriented mask edges
 // without allocating a native canvas, pixel readback or scanning the mask.
 if(root.userData.renderMask){forEachMaskEdge(size,(x,y)=>renderMaskSolid(root.userData.renderMask,x,y),edge);delete root.userData.renderMask;}
 else if(root.userData.record?.type==='image'&&root.userData.record?.mime==='image/jpeg'){
  edge(0,size,0,0);edge(size,0,size,size);edge(0,0,size,0);edge(size,size,0,size);
 }else{
  const mask=nativeArtworkAlphaMask(maskSource);forEachMaskEdge(size,(x,y)=>renderMaskSolid(mask,x,y),edge);
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.computeVertexNormals();const side=new THREE.Mesh(geo,createFlatArtworkMaterial(texture,{side:THREE.DoubleSide}));root.add(side);root.userData.depthParts={front,back,side};
}
export function applyArtworkAppearance(root,value){const appearance={...artworkAppearanceDefaults(root.userData.record),...value,...root.userData.previewAppearance},signature=JSON.stringify(appearance);const title=root.userData.editTitleDraft??root.userData.titleOverride??(root.userData.record?.mediaId?root.userData.record.title:'');if(title||root.userData.titlePlate)addArtworkTitlePlate(root,title,appearance.labelBackground,appearance);if(root.userData.appearanceSignature===signature)return;root.userData.appearanceSignature=signature;root.userData.appearance=appearance;const p=root.userData.depthParts;if(p){p.back.visible=appearance.depth>0;const side=appearance.depth>0?THREE.FrontSide:THREE.DoubleSide;if(p.front.material.side!==side){p.front.material.side=side;p.front.material.needsUpdate=true;}p.front.position.z=appearance.depth/2;p.back.position.z=-appearance.depth/2;p.side.scale.z=Math.max(.00001,appearance.depth);p.side.visible=appearance.depth>0;}
 root.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){if(!m.isMeshStandardMaterial&&!m.isMeshPhongMaterial&&!(m.isMeshBasicMaterial&&m.userData.flatArtwork)){if(root.userData.model&&m.isMeshBasicMaterial&&!m.userData.artNearFade){m.userData.artNearFade=true;const previous=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);m.onBeforeCompile=function(shader,...args){previous?.call(this,shader,...args);installArtworkNearFade(shader);};const priorKey=key();m.customProgramCacheKey=()=>priorKey+'-temple-art-near';m.needsUpdate=true;}continue;}let state=m.userData.artAdjust;if(!state){state=m.userData.artAdjust={gain:{value:new THREE.Vector4()},tint:{value:new THREE.Color()}};const old=m.onBeforeCompile;m.onBeforeCompile=shader=>{old?.(shader);installArtworkNearFade(shader);shader.uniforms.artGain=state.gain;shader.uniforms.artTint=state.tint;shader.fragmentShader='uniform vec4 artGain;uniform vec3 artTint;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`vec3 adjusted=max(vec3(0.),(outgoingLight-vec3(artGain.w))/max(.05,1.-artGain.w));adjusted=(adjusted-.5)*artGain.y+.5;float gray=dot(adjusted,vec3(.2126,.7152,.0722));outgoingLight=max(vec3(0.),mix(vec3(gray),adjusted,artGain.z)*artGain.x*artTint);\n#include <opaque_fragment>`);};m.customProgramCacheKey=()=> m.userData.nativeMipGradient?'temple-art-adjust-v2-near-mip-tail':'temple-art-adjust-v2-near';m.needsUpdate=true;}state.gain.value.set(appearance.brightness,appearance.contrast,appearance.saturation,appearance.blackPoint);state.tint.value.set(appearance.tint);}});
}
// Proximity fade operates on existing SpriteMaterial opacity; unlike texture
// regeneration it is safe to evaluate on every render frame.
export function titleOpacityByDistance(distance,revealDistance=LABEL_STYLE_DEFAULTS.labelRevealDistance,nearFadeDistance=LABEL_STYLE_DEFAULTS.labelNearFadeDistance,minOpacity=LABEL_STYLE_DEFAULTS.labelNearMinOpacity,nearDistance=distance){
 if(!Number.isFinite(distance)||!Number.isFinite(nearDistance))return 0;
 const far=THREE.MathUtils.clamp(Number(revealDistance)||LABEL_STYLE_DEFAULTS.labelRevealDistance,3,80);
 const fadeSpan=Math.min(3,far*.45);
 const t=THREE.MathUtils.clamp((far-distance)/fadeSpan,0,1);
 const farAlpha=t*t*(3-2*t);
 const near=THREE.MathUtils.clamp(Number.isFinite(nearFadeDistance)?nearFadeDistance:LABEL_STYLE_DEFAULTS.labelNearFadeDistance,0,20);
 if(near===0)return farAlpha;
 const floor=THREE.MathUtils.clamp(Number.isFinite(minOpacity)?minOpacity:LABEL_STYLE_DEFAULTS.labelNearMinOpacity,0,1);
 const n=THREE.MathUtils.clamp(nearDistance/near,0,1);
 return farAlpha*(floor+(1-floor)*n*n*(3-2*n));
}
const titleArtWorld=new THREE.Vector3(),titlePlateWorld=new THREE.Vector3(),titlePlateScale=new THREE.Vector3(),titleTextScale=new THREE.Vector3();
// Use the billboard's camera-independent enclosing radius and vertical extent.
// Compare against the standing avatar's body rather than just its feet.
export function titleDistanceToAvatar(plate,viewerPosition){
 if(!viewerPosition?.isVector3)return Infinity;
 // Only absolute scale and translation are consumed below. Column lengths
 // match Matrix4.decompose's absolute scales, without computing a determinant,
 // inverse scale or quaternion for every nearby title on every frame.
 plate.updateWorldMatrix(true,false);
 titlePlateWorld.setFromMatrixPosition(plate.matrixWorld);
 titlePlateScale.setFromMatrixScale(plate.matrixWorld);
 const text=plate.userData.textSprite;
 if(text){text.updateWorldMatrix(text.parent!==plate,false);titleTextScale.setFromMatrixScale(text.matrixWorld);}else titleTextScale.set(0,0,0);
 const halfWidth=Math.max(Math.abs(titlePlateScale.x),Math.abs(titleTextScale.x))*.5;
 const halfHeight=Math.max(Math.abs(titlePlateScale.y),Math.abs(titleTextScale.y))*.5;
 const dx=titlePlateWorld.x-viewerPosition.x,dz=titlePlateWorld.z-viewerPosition.z;
 const horizontal=Math.max(0,Math.hypot(dx,dz)-halfWidth);
 const vertical=Math.max(0,titlePlateWorld.y-halfHeight-(viewerPosition.y+1.6),viewerPosition.y-(titlePlateWorld.y+halfHeight));
 return Math.hypot(horizontal,vertical);
}
export function updateArtworkTitleVisibility(root,viewerPosition,force=false){
 const plate=root?.userData?.titlePlate;
 if(!plate?.material)return 0;
 // No local player yet: keep the name hidden rather than falling back to
 // camera distance (which changes when the user zooms in or out).
 const distance=viewerPosition?.isVector3?
  root.getWorldPosition(titleArtWorld).distanceTo(viewerPosition):Infinity;
 const appearance=root.userData.appearance;
 const reveal=THREE.MathUtils.clamp(Number(appearance?.labelRevealDistance)||LABEL_STYLE_DEFAULTS.labelRevealDistance,3,80);
 const alpha=force||root.userData.editing?1:distance>=reveal?0:
  titleOpacityByDistance(distance,appearance?.labelRevealDistance,appearance?.labelNearFadeDistance,appearance?.labelNearMinOpacity,titleDistanceToAvatar(plate,viewerPosition));
 // Zero opacity sprites still enter Three's render lists and issue draws.
 // The full plate and lettering remain resident and immediately reappear.
 // Restore exactly the original native pixels before the first visible draw.
 if(alpha>0)wakeArtworkTitlePixels(plate);
 plate.visible=alpha>0;
 if(plate.material.opacity!==alpha)plate.material.opacity=alpha;
 const text=plate.userData.textSprite;
 if(text?.material&&text.material.opacity!==alpha)text.material.opacity=alpha;
 return alpha;
}
// Require a decoded first frame, not only metadata: artwork depth samples video pixels.
export function loadArtworkVideo(url,title,signal,timeoutMs=20000,interruptSignal=null){
 const v=document.createElement('video');v.crossOrigin='anonymous';v.defaultMuted=true;v.muted=true;v.loop=true;v.playsInline=true;v.preload='auto';
 return new Promise((resolve,reject)=>{
  let done=false,requestedPlay=false,frameRequest=null;
  const finish=error=>{
   if(done)return;done=true;clearTimeout(timeout);signal?.removeEventListener('abort',abort);interruptSignal?.removeEventListener('abort',interrupt);
   v.onloadedmetadata=v.onloadeddata=v.oncanplay=v.onplaying=v.ontimeupdate=v.onseeked=v.onerror=null;
   if(frameRequest!==null){try{v.cancelVideoFrameCallback?.(frameRequest);}catch{}frameRequest=null;}
   if(error){v.pause();v.removeAttribute('src');v.load();reject(error);return;}
   if(requestedPlay)v.pause();
   resolve(v);
  };
  const abort=()=>finish(signal?.reason||Error('Video load cancelled'));
  const interrupt=()=>finish(interruptSignal.reason);
  const ready=()=>{if(v.readyState>=2&&v.videoWidth>0&&v.videoHeight>0)finish();};
  const timeout=setTimeout(()=>{const error=Error('Video load timed out: '+title);error.code='ART_VIDEO_TIMEOUT';finish(error);},timeoutMs);
  v.onloadeddata=v.oncanplay=v.onplaying=v.ontimeupdate=v.onseeked=ready;
  v.onloadedmetadata=()=>{
   globalThis.templeIphoneDiag?.rare('video-metadata-ready',v.videoWidth,v.videoHeight);ready();if(done||requestedPlay)return;
   // Mobile Safari may load metadata but defer the first frame despite preload=auto.
   // Muted inline playback is best-effort; a rejected play must not reject decoding.
   requestedPlay=true;
   // Some native first-frame transitions resolve play or present a frame
   // without another loadeddata/canplay event. Check the same readiness
   // predicate, without polling, seeking, or changing playback speed.
   try{if(typeof v.requestVideoFrameCallback==='function')frameRequest=v.requestVideoFrameCallback(()=>{frameRequest=null;ready();});}catch{}
   try{Promise.resolve(v.play()).then(ready,()=>{});}catch{}
  };
  v.onerror=()=>finish(Error('Video cannot be decoded: '+title));
  if(signal?.aborted){abort();return;}
  signal?.addEventListener('abort',abort,{once:true});
  if(interruptSignal?.aborted){interrupt();return;}
  interruptSignal?.addEventListener('abort',interrupt,{once:true});
  v.src=url;ready();
 });
}
// Bound transport time independently of decoding; deletion aborts in-flight requests.
async function artworkResponse(url,signal,kind){const controller=new AbortController(),cancel=()=>controller.abort(signal?.reason);if(signal?.aborted)cancel();else signal?.addEventListener('abort',cancel,{once:true});const timer=setTimeout(()=>controller.abort(Error('Artwork download timed out')),30000);try{const r=await cachedArtworkResponse(url,{signal:controller.signal});if(!r.ok)throw Error('Artwork download HTTP '+r.status);return kind==='blob'?await r.blob():await r.arrayBuffer();}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}}
function releaseNativeArtworkSource(source){releaseNativeImageContent(source,releaseOriginalImageSource);}
async function decodeNativeArtworkSource(arena,blob,mime,lodURL=null,signal=null){
 const owner=arena.largeArtworkUploads;
 // A nominal PNG/WebP can contain animation. Only a structurally validated
 // static container may share its native decoded source across upload IDs.
 let immutable=false;if(owner&&staticNativeMime(mime))try{immutable=await isStaticArtworkImage(blob,mime);}catch{}
 return acquireNativeImageContent(immutable?owner:null,blob,mime,()=>decodeUniqueNativeArtworkSource(arena,blob,mime,immutable&&(useStablePaintPixels()||mime==='image/jpeg')?lodURL:null,signal),releaseOriginalImageSource);
}
async function decodeUniqueNativeArtworkSource(arena,blob,mime,lodURL=null,signal=null){
 const owner=arena.largeArtworkUploads;
 // Saved proxies bypass full image decode. Validate source identity and
 // header dimensions before accepting the uploader's baked metadata.
 const lod=owner&&lodURL&&lodURL!=='local'?await fetchArtworkLOD(lodURL,blob,signal):null;
 if(lod){const size=await nativeImageHeader(blob);if(size&&(size.width===lod.width&&size.height===lod.height||mime==='image/jpeg'&&size.width===lod.height&&size.height===lod.width)){
  const source=new THREE.Source(null);
  if(useStablePaintPixels()){await prepareOriginalImageSource(source,blob,mime,owner,lod);return source;}
  // Desktop keeps the exact native JPEG sampler, not a proxy. The hash-
  // validated baked dimensions and JPEG's opaque geometry allow installing
  // the original Blob/rectangle with no native decode until real demand.
  if(mime==='image/jpeg'&&!THREE.Cache.enabled&&lod.width*lod.height>1024*1024&&blob.size<lod.width*lod.height*4){await prepareOriginalImageSource(source,blob,mime,owner,null,{width:lod.width,height:lod.height});globalThis.templeIphoneDiag?.mark('desktop-original-decode-deferred',lod.width,lod.height);return source;}
 }}
 if(signal?.aborted)throw signal.reason||Error('Artwork load cancelled');
 if(owner){const size=await nativeImageHeader(blob);if(!await owner.beforeDecode(size?.width,size?.height))throw Error('Artwork GPU retirement not confirmed');}
 const objectURL=URL.createObjectURL(blob);
 try{globalThis.templeIphoneDiag?.mark('image-decode-start',blob.size);const decoded=await new THREE.TextureLoader().loadAsync(objectURL);globalThis.templeIphoneDiag?.mark('image-decode-ready',decoded.image.width,decoded.image.height,decoded.image.width*decoded.image.height*4);let local=null;if(owner&&lodURL&&useStablePaintPixels())try{local=localArtworkLOD(decoded.image);}catch{}await prepareOriginalImageSource(decoded.source,blob,mime,owner,local);return decoded.source;}
 finally{URL.revokeObjectURL(objectURL);}
}
// Before the heavy city/actor scene exists, prepare immutable native mip
// tails for downloaded static images. The shared original Blob stays in the
// same lease registry; the temporary full GL allocation is retired serially.
// Failed/unsupported entries follow the old exact original path.
function releasePreparedMip(arena,id){
 const entry=arena.preparedNativeMips?.get(id);if(!entry)return;
 arena.preparedNativeMips.delete(id);
 removeOriginalImageMember(entry.member);entry.member.texture.dispose();releaseArtworkAssets(entry.lease);
}
export function prunePreparedNativeMips(arena,records,base=null){
 if(!arena.preparedNativeMips?.size)return;
 const live=new Set((records||[]).map(r=>r.mediaId));
 for(const id of arena.preparedNativeMips.keys())if(!arena.preparedNativeMips.get(id)?.builtin&&(!live.has(id)||!hasPreparedNativeMip(arena,id,base)))releasePreparedMip(arena,id);
}
export function hasPreparedNativeMip(arena,id,base=null){
 const e=arena.preparedNativeMips?.get(id);return !!(e&&(!base||e.url===base+'/api/art-media/'+encodeURIComponent(id))&&preparedMip(arena,id,e.member.texture.source));
}
export function preparedNativeMipStats(arena){let bytes=0,valid=0;for(const [id,e] of arena.preparedNativeMips||[]){bytes+=e.member.nativeMipTail?.bytes||0;if(hasPreparedNativeMip(arena,id))valid++;}return {count:arena.preparedNativeMips?.size||0,valid,bytes};}
function preparedMip(arena,id,source){
 const e=arena.preparedNativeMips?.get(id),u=arena.largeArtworkUploads,t=e?.member.nativeMipTail;
 return e&&e.member.texture.source===source&&t?.confirmed&&t.generation===u?.generation&&!u.lost&&u.renderer.properties.get(t.texture).__webglTexture?e:null;
}
export async function prepareNativeMipGallery(arena,records,base,onProgress=()=>{}){
 // Custom stills now enter through LOD at installation. No competing full
 // texture prewarm or native-tail ownership for these uploads.
 return {prepared:0,total:0,lod:true};
}
export async function prepareBuiltinNativeMips(arena,urls,onProgress=()=>{}){
 const u=arena.largeArtworkUploads;if(!u||!arena.renderer.capabilities?.isWebGL2)return {prepared:0,total:0};
 const anisotropy=Math.min(4,arena.renderer.capabilities.getMaxAnisotropy());
 // Perspective parity is still unresolved for anisotropy > 1. Do not
 // allocate a second native chain or run a probe in the live game.
 if(anisotropy>1){globalThis.templeIphoneDiag?.mark('image-builtin-mip-original-sampler',anisotropy,urls.length);return {prepared:0,total:urls.length};}
 const rows=[...new Set(urls)].map(url=>({id:'builtin:'+url,url,key:'builtin-image:'+url,builtin:true,anisotropy}));
 arena.preparedNativeMips??=new Map();const result=await prepareNativeMipEntries(arena,rows,onProgress);
 globalThis.templeIphoneDiag?.mark('image-builtin-mip-prewarm-complete',result.prepared,result.total,u.nativeMipBytes);return result;
}
async function prepareNativeMipEntries(arena,rows,onProgress){
 const u=arena.largeArtworkUploads;let prepared=0,done=0;
 for(const record of rows){
  if(u.lost||arena.renderer.getContext().isContextLost())break;
  const id=record.id;
  if(arena.preparedNativeMips.has(id)){prepared++;onProgress(++done,rows.length);continue;}
  const lease={},url=record.url;let texture,member,keep=false,reason=0,width=0,height=0,mime=record.mime;
  try{
   const source=await acquireArtworkAsset(lease,record.key,async signal=>{
    let blob;if(record.builtin){blob=await artworkResponse(url,signal,'blob');mime=blob.type;}else{const cached=await cachedArtworkOnly(url);if(cached?.status!==200){reason=1;throw Error('Native mip prewarm requires complete cached original');}blob=await cached.blob();}
    if(!staticNativeMime(mime)){reason=7;throw Error('Native mip prewarm requires static image');}
    const size=await nativeImageHeader(blob);
    width=size?.width||0;height=size?.height||0;const level=size&&exactImplicitMipLevel(width,height);
    reason=!size?2:!level?3:width*height<=1024*1024?4:u.nativeMipBytes+nativeMipTailSize(width,height,level).bytes>u.nativeMipCap?5:0;
    if(reason)throw Error('Native mip prewarm not applicable');
    return decodeNativeArtworkSource(arena,blob,mime);
   },undefined,releaseNativeArtworkSource);
   const dim=source.data;
   if(!dim){reason=6;continue;}
   texture=new THREE.Texture();texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=record.anisotropy;texture.needsUpdate=true;texture.source=source;
   if(!supportsNativeMipTail(arena.renderer,texture)){reason=7;continue;}
   member={texture,width:dim.width,height:dim.height,nativeMipMaterials:[],liveVisibility:()=>0,liveRegion:()=>false};
   registerOriginalImageMember(member,u);
   if(!largeArtworkMember(member)){reason=8;continue;}
   const mask=!record.builtin&&mime==='image/jpeg'?null:nativeArtworkAlphaMask(dim);
   if(!await u.upload(member,{speculative:true})){reason=9;continue;}if(!member.nativeMipTail?.confirmed){reason=10;continue;}
   u.releaseConfirmed(member);
   if(!u.retirePreparedFull(member)){reason=11;continue;}
   arena.preparedNativeMips.set(id,{lease,member,mask,url,builtin:!!record.builtin});keep=true;prepared++;
  }catch(error){reason||=12;}
  finally{
   if(!keep){globalThis.templeIphoneDiag?.mark('image-native-mip-prewarm-skip-reason',reason||12,width,height,u.nativeMipBytes,u.lastLimit);const handle=texture&&arena.renderer.properties.get(texture).__webglTexture;if(member)removeOriginalImageMember(member);texture?.dispose();if(handle)u.noteRetirement();releaseArtworkAssets(lease);}
   onProgress(++done,rows.length);
  }
  if(!await u.waitForRetirements())break;
 }
 await u.waitForRetirements();
 globalThis.templeIphoneDiag?.mark('image-native-mip-prewarm-complete',prepared,rows.length,u.nativeMipBytes);
 return {prepared,total:rows.length};
}
export function adoptPreparedMip(arena,root,record){
 const m=artworkImageResidency.get(root),e=m&&preparedMip(arena,record.mediaId,m.texture.source);
 if(!e||!largeArtworkMember(m)||!supportsNativeMipTail(arena.renderer,m.texture)){if(arena.preparedNativeMips?.has(record.mediaId)){globalThis.templeIphoneDiag?.mark('image-native-mip-adoption-rejected',Number(!!m),Number(!!e));releasePreparedMip(arena,record.mediaId);}return;}
 m.nativeMipTail=e.member.nativeMipTail;e.member.nativeMipTail=null;arena.largeArtworkUploads.regionFitUntil=0;
 releasePreparedMip(arena,record.mediaId);
 globalThis.templeIphoneDiag?.mark('image-native-mip-prewarm-adopted',m.texture.id,m.nativeMipTail.bytes);
}
export async function loadBuiltinNativeTexture(root,arena,url){
 if(!arena.largeArtworkUploads)return new THREE.TextureLoader().loadAsync(url);
 const source=await acquireArtworkAsset(root,'builtin-image:'+url,async signal=>{const blob=await artworkResponse(url,signal,'blob');return decodeNativeArtworkSource(arena,blob,blob.type);},undefined,releaseNativeArtworkSource);
 const prepared=preparedMip(arena,'builtin:'+url,source);if(prepared?.mask)root.userData.renderMask=prepared.mask;if(!prepared)await ensureOriginalImageSource(source);
 const texture=new THREE.Texture();texture.needsUpdate=true;texture.source=source;return texture;
}
// Each encoded source lease is independently cancellable. Shared media still
// uses the existing ImmutableArtworkAssets pool, not another cache.
async function acquireVideoSource(url,signal){
 const owner={};
 try{const cached=await acquireCachedArtworkVideoURL(owner,url,signal);return {url:cached||url,cached:!!cached,release:()=>releaseArtworkAssets(owner)};}
 catch(error){releaseArtworkAssets(owner);throw error;}
}
export async function loadCustomArtwork(arena,record,base,signal,waitForMedia=work=>work()){let videoSource=null;const root=new THREE.Group();registerRenderOwner(root,'artwork');root.name='Artwork '+record.title;root.userData={platformId:record.id,record,base:record.position};const url=base+'/api/art-media/'+encodeURIComponent(record.mediaId);
 try{if(record.type==='model'){const encoded=await waitForMedia(()=>artworkResponse(url,signal,'buffer'),{transportOnly:true});if(signal?.aborted)throw signal.reason||Error('Artwork load cancelled');if(arena.largeArtworkUploads&&!await arena.largeArtworkUploads.beforeDecode())throw Error('Artwork GPU retirement not confirmed');const gltf=await arena.parseArtworkModel(encoded),model=gltf.scene;model.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(model,true),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3()),scale=3/Math.max(size.x,size.y,size.z,.001);model.position.copy(center).negate();const holder=new THREE.Group();holder.add(model);holder.scale.setScalar(scale);root.add(holder);root.userData.model=true;if(gltf.animations.length){const mixer=new THREE.AnimationMixer(model);mixer.clipAction(gltf.animations[0]).play();arena.mixers.push(mixer);artworkAnimations.set(root,{arena,mixer,model});}}
 else{let texture,width,height;if(record.mime==='image/gif'){({texture,width,height}=await loadGifArtwork(root,url,signal));}else if(record.type==='video'){
 // Never pin the next encoded video Blob before retiring already parked
 // sources at the previous admission's measured pressure boundary.
 if(arena.largeArtworkUploads?.scenePressure())arena.releaseInactiveArtworkVideoSources?.();
 const localURL=await waitForMedia(async()=>{globalThis.templeIphoneDiag?.mark('video-blob-start');videoSource=await acquireVideoSource(url,signal);globalThis.templeIphoneDiag?.mark('video-blob-ready',Number(videoSource.cached));return videoSource.cached?videoSource.url:null;},{transportOnly:true});
 if(signal?.aborted)throw signal.reason;
 // Bind this decoder to the currently healthy GPU generation. Safari can
 // clear videoWidth/videoHeight during context loss even after a first-frame
 // event; never mount a NaN plane or continue another native capture then.
 const uploads=arena.largeArtworkUploads, generation=uploads?.generation;
 const current=()=>!signal?.aborted&&!arena.renderer?.getContext?.()?.isContextLost?.()&&(!uploads||(!uploads.lost&&uploads.generation===generation));
 const check=()=>{if(!current()){globalThis.templeIphoneDiag?.mark('video-first-frame-interrupted');throw signal?.reason||Error('Video first frame context interrupted');}};
 check();if(uploads&&!await uploads.beforeDecode())throw Error('Artwork GPU retirement not confirmed');check();
 if(uploads?.scenePressure())arena.releaseInactiveArtworkVideoSources?.();
 const v=await waitForMedia(async interrupt=>{try{return await loadArtworkVideo(localURL||url,record.title,signal,20000,interrupt);}catch(error){if(!localURL||signal?.aborted||interrupt?.aborted||!current())throw error;return loadArtworkVideo(url,record.title,signal,20000,interrupt);}},{interruptible:true});
 root.userData.video=v;check();
 width=v.videoWidth;height=v.videoHeight;
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0)throw Error('Video first frame context interrupted');
 globalThis.templeIphoneDiag?.mark('video-first-frame-ready',width,height);
 if(uploads&&!await uploads.beforeDecode(width,height))throw Error('Artwork GPU retirement not confirmed');check();
 if(v.videoWidth!==width||v.videoHeight!==height)throw Error('Video first frame context interrupted');
 globalThis.templeIphoneDiag?.mark('video-pixels-start',width,height);
 texture=await createArtworkVideo(root,v,undefined,current);check();
 const state=artworkVideoOwners.get(root);
 if(videoSource?.cached&&v.src===videoSource.url){
  // Pressure-reclaimed encoded sources rejoin the same native lane on
  // wake. Several videos entering range cannot allocate simultaneous
  // cached Blobs; a cancelled source request is revalidated before read.
  const open=signal=>arena.nativeArtworkQueue?.enqueue(record.id+':video-source',()=>acquireVideoSource(url,signal),VISIBLE_ARTWORK_PRIORITY,null,()=>signal.aborted?0:VISIBLE_ARTWORK_PRIORITY)??acquireVideoSource(url,signal);
  state.cachedSource={lease:videoSource,open};videoSource=null;
 }
 else {videoSource?.release();videoSource=null;}
 if(v.videoWidth!==width||v.videoHeight!==height||texture.image.width!==width||texture.image.height!==height)throw Error('Video first frame context interrupted');
 globalThis.templeIphoneDiag?.mark('video-pixels-ready',width,height);globalThis.templeIphoneDiag?.mark('video-texture-ready',width,height);
}else{
 const key='image:'+url;
 // Release the native lane for the encoded JPEG/PNG/WebP response only.
 // Do not suspend inside the shared lease: cancellation can resolve that outer
 // consumer independently, and an alias must not block its own queued producer.
 // Park other static installs while waiting; visible resident restores still bypass.
 const imageBytes=artworkAssetReady(key)?null:await waitForMedia(()=>artworkResponse(url,signal,'blob'),{transportOnly:true,allowStaticBypass:false});
 const source=await acquireArtworkAsset(root,key,async sharedSignal=>{const blob=imageBytes??await artworkResponse(url,sharedSignal,'blob');return decodeNativeArtworkSource(arena,blob,record.mime,arena.lodAvailability?.get(record.mediaId)===false?'local':artworkLODURL(base,record.mediaId),sharedSignal);},signal,releaseNativeArtworkSource);const unpin=pinOriginalImageSource(source);try{const prepared=staticNativeMime(record.mime)&&preparedMip(arena,record.mediaId,source);if(prepared?.mask)root.userData.renderMask=prepared.mask;const lod=originalArtworkLOD({source}),deferred=originalArtworkDeferred({source});if(lod){if(record.mime!=='image/jpeg')root.userData.renderMask=lod.mask;}else if(!prepared&&!deferred)await ensureOriginalImageSource(source);if(signal?.aborted)throw signal.reason||Error('Artwork load cancelled');texture=new THREE.Texture();texture.needsUpdate=true;texture.source=source;const dim=prepared||lod||deferred?originalArtworkDimensions(texture):texture.image;width=dim.width;height=dim.height;}finally{unpin();}}texture.colorSpace=THREE.SRGBColorSpace;const h=3,w=3*width/height,mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),createFlatArtworkMaterial(texture,{alphaTest:.035,side:THREE.DoubleSide}));root.add(mesh);addArtworkDepth(root,texture,w,h,root.userData.video||texture.image,arena.largeArtworkUploads??null);if(staticNativeMime(record.mime)){const member=artworkImageResidency.get(root),lod=member&&originalArtworkLOD(texture),p=root.userData.depthParts;if(lod&&largeArtworkMember(member)){let installed=false;try{installed=await arena.largeArtworkUploads.installLOD(member,lod,[p.front.material,p.back.material,p.side.material]);}catch(error){if(signal?.aborted||arena.renderer.getContext().isContextLost())throw error;globalThis.templeIphoneDiag?.rare('image-lod-install-fallback',texture.id);console.warn('Artwork proxy failed; using validated original',error);}if(!installed){await ensureOriginalImageSource(texture.source);}}else adoptPreparedMip(arena,root,record);}}
 const initialLayout=arena.world?.artworkLayout?.[record.id],initialAppearance=initialLayout?.appearance||record.appearance;
 root.userData.titleOverride=initialLayout?.title;root.userData.authorOverride=initialLayout?.author;
 addArtworkTitlePlate(root,initialLayout?.title??record.title,initialAppearance?.labelBackground,initialAppearance);
 root.position.fromArray(record.position);applyArtworkAppearance(root,initialAppearance);if(signal?.aborted)throw signal.reason||Error('Artwork load cancelled');return root;
 }catch(error){videoSource?.release();disposeArtworkRoot(root);throw error;}
}

/**
 * Two independent sprites: the editable coloured backdrop and a centered
 * text sprite. Editing width/height only alters the backdrop while the
 * glyphs retain a fixed physical size and center without stretch/jumping.
 * The parent remains an actual Sprite to preserve artwork picking behavior.
 */
export function addArtworkTitlePlate(root,title,background='#000000',options={}){
 const value=String(title||'').trim().slice(0,120),author=String(root.userData.editAuthorDraft??root.userData.authorOverride??root.userData.record?.author??'').trim().slice(0,100);
 const style={...LABEL_STYLE_DEFAULTS,...options,labelBackground:background||options?.labelBackground||'#000000'};
 const color=/^#[0-9a-f]{6}$/i.test(style.labelColor)?style.labelColor:'#ffffff';
 const backdrop=/^#[0-9a-f]{6}$/i.test(style.labelBackground)?style.labelBackground:'#000000';
 const fontSize=Math.max(18,Math.min(120,Number(style.labelFontSize)||44));
 const width=Math.max(.5,Math.min(12,Number(style.labelWidth)||3.5));
 const height=Math.max(.18,Math.min(4,Number(style.labelHeight)||.492));
 const offsetX=Number.isFinite(style.labelOffsetX)?style.labelOffsetX:0;
 const offsetY=Number.isFinite(style.labelOffsetY)?style.labelOffsetY:0;
 const signature=JSON.stringify([value,backdrop,color,fontSize,width,height,offsetX,offsetY,author]);
 if(root.userData.titlePlateSignature===signature)return root.userData.titlePlate||null;
 const prior=root.userData.titlePlate;
 const pixelsSignature=JSON.stringify([value,backdrop,color,author]);
 // Moving/resizing a label or changing its world-space font scale is not a
 // texture edit. Reuse the original full-resolution canvas and GPU texture.
 if(prior&&root.userData.titlePlatePixelsSignature===pixelsSignature){
  const text=prior.userData.textSprite,textWorldWidth=3.5*fontSize/44;
  prior.scale.set(width,height,1);text.scale.set(textWorldWidth/width,(textWorldWidth*320/1024)/height,1);
  prior.position.set(offsetX,root.userData.titlePlateBaseY-height/2-.13+offsetY,.18);
  root.userData.titlePlateSignature=signature;return prior;
 }
 if(prior){
  coldTitleStates.delete(prior);prior.removeFromParent();
  prior.traverse(node=>{const tex=node.material?.map;const image=tex?.image;if(tex)forgetStaticTexture(tex);tex?.dispose();if(tex?.isCanvasTexture&&image){image.width=image.height=0;}else if(tex?.isDataTexture&&image){image.data=null;}node.material?.dispose();});
  delete root.userData.titlePlate;
 }
 root.userData.titlePlateSignature=signature;root.userData.titlePlatePixelsSignature=pixelsSignature;
 if(!value)return null;
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 if(!ctx)return null;
 canvas.width=4;canvas.height=4;
 ctx.fillStyle=backdrop;ctx.fillRect(0,0,canvas.width,canvas.height);
 const backgroundTexture=snapshotLabelTexture(THREE,canvas);
 backgroundTexture.colorSpace=THREE.SRGBColorSpace;
 const sprite=new THREE.Sprite(new THREE.SpriteMaterial({
  map:backgroundTexture,transparent:true,opacity:1,depthTest:false,depthWrite:false,toneMapped:false
 }));
 const textCanvas=document.createElement('canvas');
 textCanvas.width=1024;textCanvas.height=320;
 const textCtx=textCanvas.getContext('2d');
 if(textCtx){
  const rows=[];let current='';
  textCtx.font='bold 44px system-ui, sans-serif';
  // Fixed wrapping width independent from background resize. Text never
  // reflows merely because a GM drags an edge handle.
  for(const glyph of Array.from(value)){
   if(glyph==='\n'){rows.push(current);current='';continue;}
   if(current&&textCtx.measureText(current+glyph).width>940){
    rows.push(current);current=glyph;
   }else current+=glyph;
  }
  if(current||!rows.length)rows.push(current);
  textCtx.textAlign='center';textCtx.textBaseline='middle';
  textCtx.font='bold 44px system-ui, sans-serif';textCtx.fillStyle=color;
  const lineHeight=58;
  const center=author?137:160;
  for(let i=0;i<rows.length;i++)
   textCtx.fillText(rows[i],512,center+(i-(rows.length-1)/2)*lineHeight,940);
  if(author){textCtx.font='32px system-ui, sans-serif';textCtx.fillText(author,512,Math.min(298,center+(rows.length-1)*lineHeight/2+55),940);}
 }
 const textAspect=textCanvas.height/textCanvas.width;
 const textTexture=snapshotLabelTexture(THREE,textCanvas);
 textTexture.colorSpace=THREE.SRGBColorSpace;
 textTexture.minFilter=THREE.LinearFilter;textTexture.generateMipmaps=false;
 // Store the exact generated lettering without a persistent raw RGBA backing.
 // Only Apple-touch DataTextures use this path; all authored settings remain.
 if(useStablePaintPixels())try{archiveLazyStaticTexture(textTexture);}catch(error){console.warn('Artwork label archive unavailable',error);}
 const textSprite=new THREE.Sprite(new THREE.SpriteMaterial({
  map:textTexture,transparent:true,depthTest:false,depthWrite:false,toneMapped:false
 }));
 textSprite.name='Artwork title lettering';textSprite.position.z=.03;
 sprite.add(textSprite);
 sprite.userData.textSprite=textSprite;
 // The text's world-size stays constant when the parent background grows.
 const textWorldWidth=3.5*fontSize/44;
 const textWorldHeight=textWorldWidth*textAspect;
 sprite.scale.set(width,height,1);
 textSprite.scale.set(textWorldWidth/width,textWorldHeight/height,1);
 if(!Number.isFinite(root.userData.titlePlateBaseY)){
  root.updateMatrixWorld(true);
  const inverse=root.matrixWorld.clone().invert(),bounds=new THREE.Box3().makeEmpty();
  root.traverse(o=>{
   if(!o.geometry)return;
   o.geometry.computeBoundingBox();
   bounds.union(o.geometry.boundingBox.clone().applyMatrix4(
    new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld)));
  });
  root.userData.titlePlateBaseY=Number.isFinite(bounds.min.y)?bounds.min.y:-1.5;
 }
 sprite.position.set(offsetX,root.userData.titlePlateBaseY-height/2-.13+offsetY,.18);
 sprite.name='Artwork title: '+value;sprite.renderOrder=10;
 textSprite.renderOrder=11;
 root.add(sprite);root.userData.titlePlate=sprite;
 return sprite;
}

function wakeArtworkTitlePixels(plate){
 const state=coldTitleStates.get(plate);if(state?.lazy&&state.dormant){state.texture.needsUpdate=true;state.dormant=false;state.farSince=null;return;}
 if(!state?.packed)return;
 state.texture.image.data=unpackColdLabelPixels(state.packed,state.bytes);state.texture.needsUpdate=true;state.packed=null;state.dormant=false;state.farSince=null;
}
export function updateArtworkTitleResidency(root,now,manager){
 const plate=root?.userData?.titlePlate,texture=plate?.userData.textSprite?.material?.map;
 if(!texture?.isDataTexture)return;
 let state=coldTitleStates.get(plate);
 if(!state){const lazy=hasLazyStaticTexture(texture);if(plate.visible||!lazy&&!texture.image?.data)return;state={texture,lazy,bytes:lazy?texture.image.width*texture.image.height*4:texture.image.data.byteLength,packed:null,dormant:false,farSince:null,unpackedNever:false};coldTitleStates.set(plate,state);}
 if(state.unpackedNever)return;
 const far=!plate.visible&&!root.userData.editing;
 if(!far){manager?.cancelSceneRetirement?.(state);wakeArtworkTitlePixels(plate);state.farSince=null;return;}
 const actions=state.actions??={retire:()=>{if(state.lazy&&hasLazyStaticTexture(texture)){texture.dispose();return;}state.lazy=false;const packed=packColdLabelPixels(texture.image.data);if(!packed){state.unpackedNever=true;return;}texture.dispose();state.packed=packed;texture.image.data=null;},wake:()=>wakeArtworkTitlePixels(plate),live:()=>root.userData.titlePlate===plate&&!plate.visible&&!root.userData.editing};
 updateResidency(state,true,now,actions.retire,actions.wake,true,manager,'artworkLabel',actions.live);
}
// Only independently parsed custom models are eligible. Retain every CPU
// attribute, material, native image and animation; Three recreates the exact
// GPU handles on the next in-range draw. The authored render distance is
// already a hard clipping boundary, so no visible model is removed.
export function updateArtworkModelResidency(root,now,manager,outside,pressure){
 if(!root.userData.model||!root.userData.record?.mediaId||!manager)return;
 const state=root.userData.modelResidency??={farSince:null,dormant:false};
 const far=outside&&!root.userData.editing;
 if(!far){manager.cancelSceneRetirement(state);state.farSince=null;if(state.dormant){state.dormant=false;manager.recordWake('artworkModel');}return;}
 state.farSince??=now;
 if(state.dormant||!pressure||now-state.farSince<5000)return;
 const since=state.farSince;
 const valid=()=>!!root.parent&&root.userData.modelResidency===state&&!root.userData.editing&&state.farSince===since&&!state.dormant;
 const retire=()=>{
  const geometries=new Set(),textures=new Set();
  root.traverse(o=>{
   if(!o.isMesh)return;
   if(o.geometry)geometries.add(o.geometry);
   for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)for(const t of Object.values(m))if(t?.isTexture)textures.add(t);
  });
  // Do not dispose materials, skeletal state or CPU backing. Model
  // resources belong to this GLTF parse (not shared gallery image sources).
  for(const g of geometries)g.dispose();
  for(const t of textures)t.dispose();
  state.dormant=true;
  globalThis.templeIphoneDiag?.rare('art-model-gpu-retired',geometries.size,textures.size);
 };
 if(!manager.renewSceneRetirement(state,'artworkModel'))manager.queueSceneRetirement(state,'artworkModel',retire,valid);
}
export function releaseArtworkTitlePixels(root){
 const plate=root?.userData?.titlePlate;if(!plate)return;
 coldTitleStates.delete(plate);
 plate.traverse(o=>{const t=o.material?.map;if(t)forgetStaticTexture(t);if(t?.isCanvasTexture&&t.image){t.image.width=t.image.height=0;}else if(t?.isDataTexture&&t.image){t.image.data=null;}});
}

export function disposeArtworkRoot(root){
 if(!root)return;
 return releaseWearable(root,()=>{
 const video=root.userData.video,videoTexture=releaseArtworkVideo(root);
 if(video){video.pause();video.removeAttribute('src');video.load();}
 const gifTexture=artworkGifOwners.get(root)?.texture;releaseGifArtwork(root);releaseArtworkAnimation(root);releaseArtworkTitlePixels(root);removeOriginalImageMember(artworkImageResidency.get(root));artworkImageResidency.delete(root);
 const geometries=new Set(),materials=new Set(),textures=new Set();
 root.traverse(obj=>{
  if(obj.isInstancedMesh)obj.dispose();
  if(obj.isSkinnedMesh)obj.skeleton?.dispose?.();
  if(obj.geometry&&!obj.isSprite)geometries.add(obj.geometry);
  for(const mat of Array.isArray(obj.material)?obj.material:obj.material?[obj.material]:[]){
   materials.add(mat);
   for(const val of Object.values(mat))if(val?.isTexture)textures.add(val);
  }
 });
 root.removeFromParent();
 for(const g of geometries)g.dispose();
 for(const m of materials)m.dispose();
 const bitmaps=new Set();for(const tex of textures){const image=tex.image;if(tex!==gifTexture&&tex!==videoTexture&&!(root.userData.gpuCompressed&&tex.isCompressedTexture))tex.dispose();if(root.userData.model&&typeof ImageBitmap!=='undefined'&&image instanceof ImageBitmap&&!THREE.Cache.enabled)bitmaps.add(image);}
 for(const image of bitmaps)image.close();
 releaseArtworkAssets(root);
 });
}
