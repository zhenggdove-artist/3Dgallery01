import {deflateSync,inflateSync} from '../vendor/three/examples/jsm/libs/fflate.module.js';

// Explicit opt-in for a single immutable DataTexture owned by the world
// renderer. Never apply to canvas/video, mutable paint, or shared renderers.
const archives=new WeakMap(),lazyArchives=new WeakMap(),CHUNK=256*1024;
export function packStaticPixels(pixels){
 if(!(pixels instanceof Uint8Array)||!pixels.byteLength)return null;
 const blocks=[],scratch=new Uint8Array(Math.min(CHUNK,pixels.byteLength));let bytes=0;
 for(let offset=0;offset<pixels.length;offset+=CHUNK){
  const input=pixels.subarray(offset,offset+CHUNK),packed=deflateSync(input,{level:3});
  // Certify exact byte parity before detaching the only uncompressed copy.
  // The vendored codec returns the supplied destination itself only on an
  // exact fit. Avoid growing/copying a guessed buffer for every attribute.
  const check=input.length===scratch.length?scratch:scratch.subarray(0,input.length);
  if(inflateSync(packed,check)!==check)throw Error('Static texture archive parity failed');
  for(let i=0;i<input.length;i++)if(check[i]!==input[i])throw Error('Static texture archive parity failed');
  blocks.push(packed);bytes+=packed.byteLength;
  if(bytes>pixels.byteLength/2)return null;
 }
 return {blocks,bytes,length:pixels.byteLength};
}
export function unpackStaticPixels(archive){
 const data=new Uint8Array(archive.length);
 let offset=0;
 for(const block of archive.blocks){
  const end=Math.min(data.length,offset+CHUNK),target=data.subarray(offset,end),result=inflateSync(block,target);
  if(result.length!==target.length)throw Error('Static texture archive length mismatch');
  offset=end;
 }
 if(offset!==data.length)throw Error('Static texture archive incomplete');
 return data;
}
export function staticTextureArchiveBytes(source){const lazy=lazyArchives.get(source);return lazy?lazy.archive.bytes+(lazy.decoded?.byteLength||0):archives.get(source)?.archive.bytes??null;}
export function hasLazyStaticTexture(texture){return lazyArchives.get(texture?.source)?.texture===texture;}
export function lazyStaticTextureSavedBytes(texture){const s=lazyArchives.get(texture?.source);return s&&s.texture===texture?s.archive.length-s.archive.bytes-(s.decoded?.byteLength||0):0;}
export function staticTextureSavedBytes(texture){
 const lazy=lazyArchives.get(texture?.source);if(lazy&&lazy.texture===texture)return lazyStaticTextureSavedBytes(texture);
 const state=archives.get(texture?.source);
 return state&&texture.image===state.image&&state.image.data===null?state.archive.length-state.archive.bytes:0;
}
export function restoreStaticTexture(texture){
 const state=archives.get(texture?.source);if(!state)return false;
 if(texture!==state.texture||texture.image!==state.image)throw Error('Static texture source changed while archived');
 const pixels=unpackStaticPixels(state.archive);
 state.image.data=pixels;texture.removeEventListener('dispose',state.onDispose);archives.delete(texture.source);
 texture.needsUpdate=true;
 globalThis.templeIphoneDiag?.mark('static-atlas-restored',pixels.byteLength);
 return true;
}
// Native context loss destroys only GPU handles. Retain the certified
// compressed source across the recovery draw, instead of permanently
// expanding the entire immutable atlas into a second 40MB CPU copy.
export function recoverStaticTexture(texture){
 const source=texture?.source,state=archives.get(source);
 if(!state)return hasLazyStaticTexture(texture);
 if(texture!==state.texture||texture.image!==state.image)throw Error('Static texture source changed while archived');
 const descriptor=Object.getOwnPropertyDescriptor(state.image,'data');
 if(!descriptor?.configurable||!descriptor.writable)throw Error('Static atlas cannot be restored lazily');
 texture.removeEventListener('dispose',state.onDispose);archives.delete(source);
 installLazyStaticTexture(texture,source,state.image,state.archive,descriptor.enumerable);
 texture.needsUpdate=true;
 globalThis.templeIphoneDiag?.mark('static-atlas-recovery-armed',state.archive.length,state.archive.bytes);
 return true;
}
// Final owner disposal: do not allocate the raw pixels just to free them.
export function forgetStaticTexture(texture){
 const lazy=lazyArchives.get(texture?.source);if(lazy&&lazy.texture===texture){lazy.finish(null);return;}
 const state=archives.get(texture?.source);if(!state||state.texture!==texture)return;
 texture.removeEventListener('dispose',state.onDispose);archives.delete(texture.source);
}
// Keep persistent callbacks outside the allocation scope. No original pixels,
// renderer or readiness closure are reachable through the disposal listener.
function installTextureArchive(texture,source,image,archive){
 const onDispose=()=>restoreStaticTexture(texture);
 texture.addEventListener('dispose',onDispose);
 archives.set(source,{texture,image,archive,onDispose});
}
export async function archiveStaticTexture(texture,renderer,wait){
 const source=texture?.source,image=texture?.image,pixels=image?.data;
 if(!texture?.isDataTexture||!(pixels instanceof Uint8Array)||pixels.byteLength!==image.width*image.height*4||archives.has(source)||lazyArchives.has(source))return 0;
 const gl=renderer.getContext(),version=texture.version,sourceVersion=source.version;
 if(gl.isContextLost())return 0;
 const archive=packStaticPixels(pixels);if(!archive)return 0;
 renderer.initTexture(texture);
 const ready=()=>{const p=renderer.properties.get(texture),sp=renderer.properties.get(source);return !gl.isContextLost()&&!!p.__webglTexture&&p.__version===version&&sp.__version===sourceVersion&&texture.version===version&&source.version===sourceVersion&&texture.image===image&&image.data===pixels;};
 if(!ready()||gl.getError()!==gl.NO_ERROR||!await wait(renderer)||!ready())return 0;
 installTextureArchive(texture,source,image,archive);
 image.data=null;
 const saved=archive.length-archive.bytes;
 globalThis.templeIphoneDiag?.mark('static-atlas-archived',image.width,image.height,archive.length,archive.bytes,saved);
 return saved;
}

// Explicitly selected immutable, non-position/non-index city attributes.
// Three r160 reads array only on actual upload or CPU access. A lazy getter
// restores the exact typed array for either case (including context loss).
const attributeArchives=new WeakMap();
export function staticAttributeArchiveKey(attribute){return attribute?.isInterleavedBufferAttribute?attribute.data:attribute;}
export function staticAttributeArchiveInfo(attribute){return attributeArchives.get(staticAttributeArchiveKey(attribute))??null;}
export function recoverStaticAttribute(attribute){const state=attributeArchives.get(attribute);return state?.recover?.()??0;}
export function archiveUploadedAttribute(attribute){
 if(!attribute?.isBufferAttribute||attribute.isInterleavedBufferAttribute||attributeArchives.has(attribute))return 0;
 const array=attribute.array;
 if(!(array instanceof Float32Array)||array.byteLength<256*1024||array.byteOffset!==0||array.byteLength!==array.buffer.byteLength)return 0;
 const descriptor=Object.getOwnPropertyDescriptor(attribute,'array');
 if(!descriptor?.configurable||!descriptor.writable)return 0;
 const archive=packStaticPixels(new Uint8Array(array.buffer));if(!archive)return 0;
 return installAttributeArchive(attribute,archive,descriptor.enumerable);
}
// Deliberately separate lexical scope: never capture the original array,
// descriptor.value, or any view into its ArrayBuffer.
function installAttributeArchive(attribute,archive,enumerable){
 const state={bytes:archive.bytes,rawBytes:archive.length,recover:()=>installLazyRubbleAttribute(attribute,archive,enumerable)};
 function restore(value,replace=false){
  const restored=replace?value:new Float32Array(unpackStaticPixels(archive).buffer);
  Object.defineProperty(attribute,'array',{configurable:true,enumerable,writable:true,value:restored});
  attributeArchives.delete(attribute);
  return restored;
 }
 Object.defineProperty(attribute,'array',{configurable:true,enumerable,get(){return restore();},set(value){restore(value,true);}});
 attributeArchives.set(attribute,state);
 return state.rawBytes-state.bytes;
}
// Arm before the existing boot warm draw. Never assume compileAsync uploads
// buffers, never archive an attribute which did not actually reach WebGL.
export function trackImmutableAttributeUploads(attributes){
 const tracked=attributes.map(attribute=>{
  const previous=attribute.onUploadCallback,version=attribute.version;
  const state={attribute,previous,version,uploaded:false};
  state.hook=function(...args){previous?.apply(this,args);if(attribute.version===version)state.uploaded=true;};
  attribute.onUploadCallback=state.hook;return state;
 });
 return async (renderer,wait)=>{
  try{
   const gl=renderer.getContext();
   if(!tracked.some(x=>x.uploaded)||gl.isContextLost()||gl.getError()!==gl.NO_ERROR||!await wait(renderer)||gl.isContextLost())return 0;
   let saved=0;
   for(const state of tracked)if(state.uploaded&&state.attribute.version===state.version){
    const bytes=archiveUploadedAttribute(state.attribute);saved+=bytes;
    if(bytes)globalThis.templeIphoneDiag?.mark('static-city-buffer-archived',bytes,state.attribute.count,state.attribute.itemSize);
   }
   return saved;
  }finally{for(const state of tracked)if(state.attribute.onUploadCallback===state.hook)state.attribute.onUploadCallback=state.previous;}
 };
}

// Immutable byte-exact source for labels: store compressed CPU backing before
// their first draw, materialize only on actual pixel access, then release the
// transient bytes in Three's normal texture-upload callback. No additional
// upload, framebuffer, timer, or GPU fence. A future context/renderer can
// recover the same bytes; disposal and explicit mutation abandon the archive.
// This is only for explicitly owned immutable RGBA DataTextures.
export function archiveLazyStaticTexture(texture){
 const source=texture?.source,image=texture?.image,pixels=image?.data;
 if(!texture?.isDataTexture||!(pixels instanceof Uint8Array)||pixels.byteLength!==image.width*image.height*4||archives.has(source)||lazyArchives.has(source))return 0;
 const descriptor=Object.getOwnPropertyDescriptor(image,'data');
 if(!descriptor?.configurable||!descriptor.writable)return 0;
 const archive=packStaticPixels(pixels);if(!archive)return 0;
 return installLazyStaticTexture(texture,source,image,archive,descriptor.enumerable);
}
// No raw original or descriptor.value in the persistent lexical scope.
function installLazyStaticTexture(texture,source,image,archive,enumerable){
 const previous=texture.onUpdate,state={texture,archive,decoded:null,finish:null};
 const upload=function(...args){try{previous?.apply(this,args);}finally{state.decoded=null;}};
 const finish=value=>{
  Object.defineProperty(image,'data',{value,writable:true,configurable:true,enumerable});
  if(texture.onUpdate===upload)texture.onUpdate=previous;
  lazyArchives.delete(source);state.decoded=null;state.archive=null;
 };
 state.finish=finish;
 Object.defineProperty(image,'data',{configurable:true,enumerable,get(){
  return state.decoded??=unpackStaticPixels(state.archive);
 },set(value){finish(value);}});
 texture.onUpdate=upload;lazyArchives.set(source,state);
 const saved=archive.length-archive.bytes;
 globalThis.templeIphoneDiag?.mark('static-label-archived',image.width,image.height,archive.length,archive.bytes,saved);
 return saved;
}

// V489: the last frame of a parked video is immutable until it wakes.
// Use the existing byte-exact archive and process one small block in the
// existing maintenance lane. Active/visible video is NEVER archived.
// The normal DataTexture data setter releases the archive on the next frame.
export function stepParkedVideoFrameArchive(texture,work=null){
 const source=texture?.source,image=texture?.image;
 if(!texture?.userData?.templeArtworkVideo||!texture.isDataTexture||hasLazyStaticTexture(texture)||archives.has(source))return {done:true,saved:0};
 const descriptor=Object.getOwnPropertyDescriptor(image??{},'data'),pixels=descriptor?.value;
 if(!descriptor?.configurable||!descriptor.writable||!(pixels instanceof Uint8Array)||pixels.byteLength<CHUNK||pixels.byteLength!==image.width*image.height*4)return {done:true,saved:0};
 if(work&&(work.image!==image||work.pixels!==pixels))return {done:true,saved:0};
 work??={image,pixels,offset:0,blocks:[],bytes:0};
 const end=Math.min(pixels.length,work.offset+CHUNK),block=packStaticPixels(pixels.subarray(work.offset,end));
 if(!block)return {done:true,saved:0};
 work.blocks.push(...block.blocks);work.bytes+=block.bytes;work.offset=end;
 if(end<pixels.length)return {done:false,work,saved:0};
 const archive={blocks:work.blocks,bytes:work.bytes,length:pixels.length};
 installLazyStaticTexture(texture,source,image,archive,descriptor.enumerable);
 return {done:true,saved:archive.length-archive.bytes};
}

// Only packed static rubble (private, immutable normal/color/local/surface
// arrays) uses this persistent archive. Unlike the boot upload archive, it
// survives repeated GPU retire/restore cycles; exact bytes are materialized
// for Three's upload and released by its ordinary onUploadCallback. Position
// and index remain conventional arrays, including for picking and bounds.
export function archiveLazyStaticRubbleAttribute(attribute){
 if(!attribute?.isBufferAttribute||attribute.isInterleavedBufferAttribute||attributeArchives.has(attribute))return 0;
 const array=attribute.array;
 if(!(array instanceof Float32Array)||array.byteLength<1024||array.byteOffset!==0||array.byteLength!==array.buffer.byteLength)return 0;
 const descriptor=Object.getOwnPropertyDescriptor(attribute,'array');
 if(!descriptor?.configurable||!descriptor.writable)return 0;
 const archive=packStaticPixels(new Uint8Array(array.buffer));if(!archive)return 0;
 return installLazyRubbleAttribute(attribute,archive,descriptor.enumerable);
}
// No original array/descriptor is retained by callbacks. Accounting uses
// archived.bytes without triggering decompression.
function installLazyRubbleAttribute(attribute,archive,enumerable){
 const previous=attribute.onUploadCallback,version=attribute.version;
 const state={rawBytes:archive.length,decoded:null,get bytes(){return archive.bytes+(this.decoded?.byteLength||0);}};
 const upload=function(...args){try{previous?.apply(this,args);}finally{if(attribute.version!==version&&state.decoded)replace(state.decoded);else state.decoded=null;}};
 const replace=value=>{
  Object.defineProperty(attribute,'array',{configurable:true,enumerable,writable:true,value});
  if(attribute.onUploadCallback===upload)attribute.onUploadCallback=previous;
  attributeArchives.delete(attribute);state.decoded=null;
 };
 Object.defineProperty(attribute,'array',{configurable:true,enumerable,get(){
  return state.decoded??=new Float32Array(unpackStaticPixels(archive).buffer);
 },set(value){replace(value);}});
 attribute.onUploadCallback=upload;attributeArchives.set(attribute,state);
 return state.rawBytes-state.bytes;
}

// A trusted same-release CPU worker has already byte-verified the archive.
// Only the immutable historical rubble pipeline may install this representation.
export function installWorkerRubbleArchive(attribute,archive){
 const stride=attribute?.isInterleavedBuffer?attribute.stride:attribute?.itemSize;
 if(!(attribute?.isBufferAttribute||attribute?.isInterleavedBuffer)||attributeArchives.has(attribute)||!archive||archive.length!==attribute.count*stride*4||archive.bytes>archive.length/2)return 0;
 return installLazyRubbleAttribute(attribute,archive,true);
}
