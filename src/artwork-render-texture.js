import {RENDER_HEADER,RENDER_TYPES,renderAssetURL,inspectRenderAsset} from './shared/artwork-render-format.js';
import {cachedArtworkResponse,acquireArtworkAsset} from './artwork-media-cache.js';
import * as THREE from 'three';
const loaders=new WeakMap();
export function supportsArtworkRender(renderer){
 // Only high-quality 8-bpp GPU formats. Do not silently transcode to RGBA
 // or a lower-quality legacy block format.
 return !!renderer?.extensions&&(renderer.extensions.has('WEBGL_compressed_texture_astc')||renderer.extensions.has('EXT_texture_compression_bptc'));
}
async function getLoader(renderer){
 let pending=loaders.get(renderer);
 if(!pending){
  pending=import('../vendor/three/examples/jsm/loaders/KTX2Loader.js').then(({KTX2Loader})=>new KTX2Loader().setTranscoderPath(new URL('../vendor/three/examples/jsm/libs/basis/',import.meta.url).href).setWorkerLimit(1).detectSupport(renderer));
  loaders.set(renderer,pending);pending.catch(()=>loaders.delete(renderer));
 }
 return pending;
}
export async function loadArtworkRender(root,arena,record,base,signal){
 if(!RENDER_TYPES.has(record.mime)||!supportsArtworkRender(arena.renderer)||arena.renderAssetAvailability?.get(record.mediaId)===false)return null;
 const url=renderAssetURL(base,record.mediaId),aliasURL=renderAssetURL(base,arena.renderAssetAliases?.get(record.mediaId)||record.mediaId);
 const identity=arena.renderAssetHashes?.get(record.mediaId)||url;
 try{
  const value=await acquireArtworkAsset(root,'render-v1:'+identity,async sharedSignal=>{
   let response=await cachedArtworkResponse(aliasURL,{signal:sharedSignal});
   if(!response.ok&&aliasURL!==url){await response.body?.cancel();response=await cachedArtworkResponse(url,{signal:sharedSignal});}
   if(response.status===404){arena.renderAssetAvailability?.set(record.mediaId,false);return null;}
   if(!response.ok)throw Error('Render asset HTTP '+response.status);
   const bytes=new Uint8Array(await response.arrayBuffer()),meta=inspectRenderAsset(bytes);
   if(sharedSignal.aborted)throw sharedSignal.reason;
   const loader=await getLoader(arena.renderer),blobURL=URL.createObjectURL(new Blob([bytes.subarray(RENDER_HEADER)],{type:'image/ktx2'}));
   try{
    const texture=await loader.loadAsync(blobURL);
    if(sharedSignal.aborted){texture.dispose();throw sharedSignal.reason;}
    if(!texture.isCompressedTexture||![THREE.RGBA_ASTC_4x4_Format,THREE.RGBA_BPTC_Format].includes(texture.format)||texture.image.width!==meta.textureWidth||texture.image.height!==meta.textureHeight){texture.dispose();throw Error('Unexpected GPU texture format');}
    texture.colorSpace=THREE.SRGBColorSpace;texture.generateMipmaps=false;texture.flipY=false;
    // Copy only 2 KiB silhouette; do not retain the encoded container.
    return {texture,width:meta.width,height:meta.height,mask:new Uint8Array(meta.mask)};
   }finally{URL.revokeObjectURL(blobURL);}
  },signal,value=>value?.texture.dispose());
  if(!value)return null;
  arena.renderAssetAvailability?.set(record.mediaId,true);
  // Clone mutable texture owner, share immutable compressed mip byte arrays
  // and source, so Three's native cache shares the actual GPU allocation.
  return {...value,texture:value.texture.clone()};
 }catch(error){if(signal?.aborted)throw error;globalThis.templeIphoneDiag?.rare('art-ktx-fallback');return null;}
}
