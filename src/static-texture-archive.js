import {deflateSync,inflateSync} from '../vendor/three/examples/jsm/libs/fflate.module.js';

// Explicit opt-in for a single immutable DataTexture owned by the world
// renderer. Never apply to canvas/video, mutable paint, or shared renderers.
const archives=new WeakMap(),CHUNK=256*1024;
export function packStaticPixels(pixels){
 if(!(pixels instanceof Uint8Array)||!pixels.byteLength)return null;
 const blocks=[];let bytes=0;
 for(let offset=0;offset<pixels.length;offset+=CHUNK){
  const input=pixels.subarray(offset,offset+CHUNK),packed=deflateSync(input,{level:3}).slice();
  // Certify exact byte parity before detaching the only uncompressed copy.
  const check=inflateSync(packed);
  if(check.length!==input.length||!check.every((v,i)=>v===input[i]))throw Error('Static texture archive parity failed');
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
export function staticTextureArchiveBytes(source){return archives.get(source)?.archive.bytes??null;}
export function staticTextureSavedBytes(texture){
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
// Final owner disposal: do not allocate the raw pixels just to free them.
export function forgetStaticTexture(texture){
 const state=archives.get(texture?.source);if(!state||state.texture!==texture)return;
 texture.removeEventListener('dispose',state.onDispose);archives.delete(texture.source);
}
export async function archiveStaticTexture(texture,renderer,wait){
 const source=texture?.source,image=texture?.image,pixels=image?.data;
 if(!texture?.isDataTexture||!(pixels instanceof Uint8Array)||pixels.byteLength!==image.width*image.height*4||archives.has(source))return 0;
 const gl=renderer.getContext(),version=texture.version,sourceVersion=source.version;
 if(gl.isContextLost())return 0;
 const archive=packStaticPixels(pixels);if(!archive)return 0;
 renderer.initTexture(texture);
 const ready=()=>{const p=renderer.properties.get(texture),sp=renderer.properties.get(source);return !gl.isContextLost()&&!!p.__webglTexture&&p.__version===version&&sp.__version===sourceVersion&&texture.version===version&&source.version===sourceVersion&&texture.image===image&&image.data===pixels;};
 if(!ready()||gl.getError()!==gl.NO_ERROR||!await wait(renderer)||!ready())return 0;
 const onDispose=()=>restoreStaticTexture(texture);
 texture.addEventListener('dispose',onDispose);archives.set(source,{texture,image,archive,onDispose});
 image.data=null;
 const saved=archive.length-archive.bytes;
 globalThis.templeIphoneDiag?.mark('static-atlas-archived',image.width,image.height,archive.length,archive.bytes,saved);
 return saved;
}
