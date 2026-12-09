import * as THREE from 'three';
import {LOD_LEVELS,LOD_MAX,lodDimensions,encodeArtworkLOD,inspectArtworkLOD} from './shared/artwork-lod-format.js';
export const artworkLODURL=(base,id)=>base.replace(/\/$/,'')+'/api/art-lod/'+encodeURIComponent(id);
export const isLODStill=mime=>['image/jpeg','image/png','image/webp'].includes(mime);
export function buildArtworkLOD(image){
 const width=image.width,height=image.height;if(!(Math.max(width,height)>256)||width>16384||height>16384||width*height>67108864)return null;
 const c=document.createElement('canvas');try{
  c.width=c.height=128;const ctx=c.getContext('2d',{willReadFrequently:true});if(!ctx)return null;
  ctx.drawImage(image,0,0,128,128);const a=ctx.getImageData(0,0,128,128).data,mask=new Uint8Array(2048);for(let i=0;i<16384;i++)if(a[i*4+3]>9)mask[i>>3]|=1<<(i&7);
  const pixels=LOD_LEVELS.map(size=>{const d=lodDimensions(width,height,size);c.width=d.width;c.height=d.height;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,d.width,d.height);return new Uint8Array(ctx.getImageData(0,0,d.width,d.height).data);});
  return {width,height,mask,pixels};
 }finally{c.width=c.height=0;}
}
export function packArtworkLOD(bake,hash){return encodeArtworkLOD(bake.width,bake.height,hash,bake.mask,bake.pixels);}
export function localArtworkLOD(image){const b=buildArtworkLOD(image);return b?inspectArtworkLOD(packArtworkLOD(b,'0'.repeat(64))):null;}
// Copy smaller levels rather than retaining views of the full archive.
export function compactArtworkLOD(lod){if(!lod)return null;const mask=lod.mask.slice(),levels=lod.levels.filter(p=>p.size<=128).map(p=>({...p,data:p.data.slice()}));return {...lod,mask,levels,bytes:48+mask.length+levels.reduce((n,p)=>n+p.data.length,0)};}
export function makeArtworkProxy(lod,original,maxBytes=Infinity){
 for(let i=lod.levels.length-1;i>=0;i--){
  const p=lod.levels[i];if(p.size>128)continue;const raw=p.length,gpu=Math.ceil(raw*4/3)+16,bytes=lod.bytes+raw+gpu;if(bytes>maxBytes)continue;
  // Canvas bytes are top-down; reverse rows explicitly for typed WebGL data.
  const data=new Uint8Array(raw),stride=p.width*4;for(let y=0;y<p.height;y++)data.set(p.data.subarray(y*stride,(y+1)*stride),(p.height-1-y)*stride);
  const texture=new THREE.DataTexture(data,p.width,p.height,THREE.RGBAFormat,THREE.UnsignedByteType);
  texture.colorSpace=THREE.SRGBColorSpace;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=original.anisotropy;texture.needsUpdate=true;
  return {texture,bytes,size:p.size,level:0,confirmed:false};
 }
 return null;
}
// Direction-independent promotion with hysteresis. Full original if editing
// or actually near the authored surface; yaw is not an input.
export function artworkLODNear(distance,near,editing=false){return editing||Number.isFinite(distance)&&distance<=(near?6:4);}
async function boundedFetch(url,options={},read=null){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);const parent=options.signal,abort=()=>controller.abort(parent?.reason);if(parent?.aborted)abort();else parent?.addEventListener('abort',abort,{once:true});try{const r=await fetch(url,{...options,signal:controller.signal});return read?await read(r):r;}finally{clearTimeout(timer);parent?.removeEventListener('abort',abort);}}
export async function fetchArtworkLOD(url,blob,signal){
 try{return await boundedFetch(url,{signal},async r=>{if(!r.ok||Number(r.headers.get('Content-Length'))>LOD_MAX)return null;const b=new Uint8Array(await r.arrayBuffer());if(b.length>LOD_MAX)return null;const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');return inspectArtworkLOD(b,hash);});}catch{return null;}
}
export async function publishArtworkLOD(network,id,bake,hash){
 if(!bake||!hash)return false;
 try{const url=artworkLODURL(network.base,id),r=await boundedFetch(url,{method:'HEAD',cache:'no-store'});if(r.ok)return true;if(r.status!==404)return false;
 return (await boundedFetch(url,{method:'POST',headers:{Authorization:'Bearer '+network.token,'Content-Type':'application/octet-stream'},body:packArtworkLOD(bake,hash)})).ok;}catch{return false;}
}
export async function migrateArtworkLODs(network,records,onProgress=()=>{}){
 const rows=new Map((records||[]).filter(a=>isLODStill(a.mime)).map(a=>[a.mediaId,a]));let completed=0,skipped=0,failed=0;
 const {isStaticArtworkImage}=await import('./artwork-image-residency.js');
 for(const [id,r] of rows){let bitmap;try{const p=await boundedFetch(artworkLODURL(network.base,id),{method:'HEAD',cache:'no-store'});if(p.ok){skipped++;continue;}if(p.status!==404)throw Error('LOD endpoint unavailable');
 const blob=await boundedFetch(network.base+'/api/art-media/'+encodeURIComponent(id),{},async r=>{if(!r.ok)throw Error('Original missing');return r.blob();});if(!await isStaticArtworkImage(blob,r.mime)){skipped++;continue;}
 bitmap=await createImageBitmap(blob);const bake=buildArtworkLOD(bitmap);bitmap.close();bitmap=null;if(!bake){skipped++;continue;}
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');if(await publishArtworkLOD(network,id,bake,hash))completed++;else failed++;
 }catch{failed++;}finally{bitmap?.close();onProgress({completed,skipped,failed,total:rows.size});}}
 return {completed,skipped,failed,total:rows.size};
}
