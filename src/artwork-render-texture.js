import {RENDER_HEADER,RENDER_TYPES,renderAssetURL,inspectRenderAsset} from './shared/artwork-render-format.js';
import {cachedArtworkResponse,acquireArtworkAsset} from './artwork-media-cache.js';
import * as THREE from 'three';
const loaders=new WeakMap();
export function artworkCompressionRequested(search=''){return new URLSearchParams(search).get('artworkKtx')==='1';}
export function supportsArtworkRender(renderer){
 // Only high-quality 8-bpp GPU formats. Do not silently transcode to RGBA
 // or a lower-quality legacy block format.
 return !!renderer?.extensions&&(renderer.extensions.has('WEBGL_compressed_texture_astc')||renderer.extensions.has('EXT_texture_compression_bptc'));
}
function acquireLoader(renderer){
 let entry=loaders.get(renderer);
 if(!entry){
  const pending=import('../vendor/three/examples/jsm/loaders/KTX2Loader.js').then(({KTX2Loader})=>new KTX2Loader().setTranscoderPath(new URL('../vendor/three/examples/jsm/libs/basis/',import.meta.url).href).setWorkerLimit(1).detectSupport(renderer));
  entry={pending,active:0,lastUsed:performance.now()};loaders.set(renderer,entry);
  pending.catch(()=>{if(loaders.get(renderer)===entry)loaders.delete(renderer);});
 }
 entry.active++;return {pending:entry.pending,release(){entry.active--;entry.lastUsed=performance.now();}};
}
export function retireIdleArtworkRenderLoader(renderer,now=performance.now()){
 const entry=loaders.get(renderer);if(!entry||entry.active||now-entry.lastUsed<15000)return false;
 loaders.delete(renderer);entry.pending.then(loader=>loader.dispose()).catch(()=>{});return true;
}
export async function loadArtworkRender(root,arena,record,base,signal){
 if(arena.artworkRenderEnabled!==true||!RENDER_TYPES.has(record.mime)||!supportsArtworkRender(arena.renderer)||arena.renderAssetAvailability?.get(record.mediaId)!==true)return null;
 const url=renderAssetURL(base,record.mediaId),aliasURL=renderAssetURL(base,arena.renderAssetAliases?.get(record.mediaId)||record.mediaId);
 const identity=arena.renderAssetHashes?.get(record.mediaId)||url;
 try{
  const value=await acquireArtworkAsset(root,'render-v1:'+identity,async sharedSignal=>{
   globalThis.templeIphoneDiag?.mark('ktx-read-start');
   const controller=new AbortController(),abort=()=>controller.abort(sharedSignal.reason);if(sharedSignal.aborted)abort();else sharedSignal.addEventListener('abort',abort,{once:true});
   const timer=setTimeout(()=>controller.abort(Error('Artwork KTX download timed out')),30000);
   let response,bytes;try{
   response=await cachedArtworkResponse(aliasURL,{signal:controller.signal});
   if(!response.ok&&aliasURL!==url){await response.body?.cancel();response=await cachedArtworkResponse(url,{signal:controller.signal});}
   if(response.status===404){arena.renderAssetAvailability?.set(record.mediaId,false);return null;}
   if(!response.ok){await response.body?.cancel();throw Error('Render asset HTTP '+response.status);}
   bytes=new Uint8Array(await response.arrayBuffer());
   }finally{clearTimeout(timer);sharedSignal.removeEventListener('abort',abort);}
   const meta=inspectRenderAsset(bytes);globalThis.templeIphoneDiag?.mark('ktx-transcode-start',meta.width,meta.height,bytes.byteLength);
   if(sharedSignal.aborted)throw sharedSignal.reason;
   const lease=acquireLoader(arena.renderer);let blobURL;
   try{
    const loader=await lease.pending;blobURL=URL.createObjectURL(new Blob([bytes.subarray(RENDER_HEADER)],{type:'image/ktx2'}));
    const texture=await loader.loadAsync(blobURL);
    if(sharedSignal.aborted){texture.dispose();throw sharedSignal.reason;}
    if(!texture.isCompressedTexture||![THREE.RGBA_ASTC_4x4_Format,THREE.RGBA_BPTC_Format].includes(texture.format)||texture.image.width!==meta.textureWidth||texture.image.height!==meta.textureHeight){texture.dispose();throw Error('Unexpected GPU texture format');}
    texture.colorSpace=THREE.SRGBColorSpace;texture.generateMipmaps=false;texture.flipY=false;
    // Copy only 2 KiB silhouette; do not retain the encoded container.
    const mipBytes=texture.mipmaps.reduce((n,m)=>n+m.data.byteLength,0);globalThis.templeIphoneDiag?.mark('ktx-transcode-ready',meta.width,meta.height,mipBytes);
    return {texture,width:meta.width,height:meta.height,mask:new Uint8Array(meta.mask)};
   }finally{if(blobURL)URL.revokeObjectURL(blobURL);lease.release();}
  },signal,value=>value?.texture.dispose());
  if(!value)return null;
  arena.renderAssetAvailability?.set(record.mediaId,true);
  // Materials and geometry own per-exhibit appearance. The encoded map is
  // immutable and shared as a single Texture, not cloned (clone increments
  // Source.version and can trigger another upload). Last lease disposes it.
  return value;
 }catch(error){if(signal?.aborted)throw error;globalThis.templeIphoneDiag?.rare('art-ktx-fallback');return null;}
}
