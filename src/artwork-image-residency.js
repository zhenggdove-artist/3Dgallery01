import * as THREE from 'three';
import {packColdLabelPixels,unpackColdLabelPixels} from './paint-texture-source.js';
// Native decoding remains authoritative. Plain 8-bit PNG and unprofiled
// JPEG/WebP may archive only when every decoded alpha byte is opaque.
// Colour-managed, translucent, animated and oversized images retain their
// original native decode rather than risk a different visible pixel.
// No new timer, cache of encoded files, worker or GPU readback.
const sources=new WeakMap(),MAX_PIXELS=1024*1024,BAND=64;
export function isPlainOpaquePNG(bytes){
 if(bytes.length<33)return false;const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(d.getUint32(0)!==0x89504e47||d.getUint32(4)!==0x0d0a1a0a||d.getUint32(8)!==13||d.getUint32(12)!==0x49484452||bytes[24]!==8||![0,2,3,4,6].includes(bytes[25]))return false;
 const w=d.getUint32(16),h=d.getUint32(20);if(!w||!h||w*h>MAX_PIXELS)return false;
 const allowed=new Set(['IHDR','IDAT','IEND','PLTE','sRGB','pHYs','tEXt','zTXt','iTXt','tIME']);let data=false;
 for(let p=8;p+12<=bytes.length;){const n=d.getUint32(p),type=String.fromCharCode(...bytes.subarray(p+4,p+8));if(n>bytes.length-p-12||!allowed.has(type))return false;if(type==='IDAT')data=true;if(type==='IEND')return data&&n===0&&p+12===bytes.length;p+=n+12;}
 return false;
}
export function isPlainOpaqueJPEG(bytes){
 if(bytes.length<4||bytes[0]!==255||bytes[1]!==216)return false;
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let frame=false;
 for(let p=2;p+4<=bytes.length;){if(bytes[p++]!==255)return false;while(bytes[p]===255)p++;const marker=bytes[p++];if(marker===0xda)return frame;
  if(marker===0xd9||marker===0||p+2>bytes.length)return false;const n=d.getUint16(p);if(n<2||p+n>bytes.length)return false;
  if(marker>=0xe1&&marker<=0xef)return false;
  if([0xc0,0xc1,0xc2].includes(marker)){if(n<8||bytes[p+2]!==8||![1,3].includes(bytes[p+7]))return false;const w=d.getUint16(p+5),h=d.getUint16(p+3);if(!w||!h||w*h>MAX_PIXELS)return false;frame=true;}
  else if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xcc].includes(marker))return false;
  p+=n;
 }
 return false;
}
export function isPlainOpaqueWebP(bytes){
 if(bytes.length<20)return false;const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),ascii=(p,n)=>String.fromCharCode(...bytes.subarray(p,p+n));
 if(ascii(0,4)!=='RIFF'||ascii(8,4)!=='WEBP'||d.getUint32(4,true)+8!==bytes.length)return false;
 let image=false;
 for(let p=12;p+8<=bytes.length;){const type=ascii(p,4),n=d.getUint32(p+4,true),q=p+8;if(q+n+(n&1)>bytes.length)return false;
  if(type==='VP8X'){if(n!==10||bytes[q]!==0)return false;}
  else if(type==='VP8 '||type==='VP8L'){if(image)return false;image=true;}
  else return false;
  p=q+n+(n&1);if(p===bytes.length)return image;
 }return false;
}
export async function prepareOriginalImageSource(source,blob,mime){
 const image=source.data,w=image.width,h=image.height;
 let eligible=false;
 const inspect=mime==='image/png'?isPlainOpaquePNG:mime==='image/jpeg'?isPlainOpaqueJPEG:mime==='image/webp'?isPlainOpaqueWebP:null;
 if(!THREE.Cache.enabled&&w*h<=MAX_PIXELS&&inspect&&blob.size<=2*1024*1024){
  try{eligible=inspect(new Uint8Array(await blob.arrayBuffer()));}catch{}
 }
 sources.set(source,{width:w,height:h,eligible,members:new Set(),archive:null,packedBytes:0});
}
export function registerOriginalImageMember(member){sources.get(member.texture.source)?.members.add(member);}
export function removeOriginalImageMember(member){if(member)sources.get(member.texture.source)?.members.delete(member);}
function encodeBands(image,w,h){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=Math.min(BAND,h);
 const archive=[];let bytes=0;
 try{
  const ctx=canvas.getContext('2d',{willReadFrequently:true,alpha:true});if(!ctx)return null;
  for(let y=0;y<h;y+=BAND){
   const rows=Math.min(BAND,h-y);ctx.clearRect(0,0,w,rows);ctx.drawImage(image,0,y,w,rows,0,0,w,rows);
   const rgba=ctx.getImageData(0,0,w,rows).data;
   if(ctx.isContextLost?.()||rgba.length!==w*rows*4)return null;
   for(let a=3;a<rgba.length;a+=4)if(rgba[a]!==255)return null;
   const runs=packColdLabelPixels(rgba);
   if(runs){archive.push({rows,runs});bytes+=runs.byteLength;}
   else{const rgb=new Uint8Array(w*rows*3);for(let a=0,b=0;a<rgba.length;a+=4,b+=3){rgb[b]=rgba[a];rgb[b+1]=rgba[a+1];rgb[b+2]=rgba[a+2];}archive.push({rows,rgb});bytes+=rgb.byteLength;}
  }
  return {archive,bytes};
 }finally{canvas.width=canvas.height=0;}
}
export function retireOriginalArtworkImage(member){
 const texture=member.texture,source=texture.source,state=sources.get(source);texture.dispose();
 if(!state?.eligible||state.archive||!source.data||[...state.members].some(m=>m!==member&&!m.dormant))return;
 // Run within the existing cold-scene retirement lane. Abort on any
 // unavailable native pixel read; preserve the live image on failure.
 try{const packed=encodeBands(source.data,state.width,state.height);if(!packed){state.eligible=false;return;}
  const old=source.data;state.archive=packed.archive;state.packedBytes=packed.bytes;source.data=null;
  if(typeof HTMLCanvasElement!=='undefined'&&old instanceof HTMLCanvasElement){old.width=old.height=0;}else if(typeof ImageBitmap!=='undefined'&&old instanceof ImageBitmap)old.close();else old.removeAttribute?.('src');
 }catch{state.eligible=false;}
}
export function restoreOriginalImageSource(source){
 const state=sources.get(source);if(!state?.archive)return false;
 const canvas=document.createElement('canvas');canvas.width=state.width;canvas.height=state.height;
 try{
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Original artwork canvas unavailable');
  let y=0;for(const band of state.archive){const data=ctx.createImageData(state.width,band.rows);
   if(band.runs)data.data.set(unpackColdLabelPixels(band.runs,data.data.length));
   else for(let a=0,b=0;b<band.rgb.length;a+=4,b+=3){data.data[a]=band.rgb[b];data.data[a+1]=band.rgb[b+1];data.data[a+2]=band.rgb[b+2];data.data[a+3]=255;}
   ctx.putImageData(data,0,y);y+=band.rows;
  }
  if(ctx.isContextLost?.())throw Error('Original artwork restore failed');
  source.data=canvas;source.needsUpdate=true;state.archive=null;state.packedBytes=0;return true;
 }catch(error){canvas.width=canvas.height=0;throw error;}
}
export function wakeOriginalArtworkImage(member){restoreOriginalImageSource(member.texture.source);member.texture.needsUpdate=true;}
export function releaseOriginalImageSource(source){
 const state=sources.get(source);if(!state)return;sources.delete(source);
 const data=source.data;source.data=null;state.archive=null;state.members.clear();
 if(data&&!THREE.Cache.enabled){if(typeof HTMLCanvasElement!=='undefined'&&data instanceof HTMLCanvasElement)data.width=data.height=0;else if(typeof ImageBitmap!=='undefined'&&data instanceof ImageBitmap)data.close();else data.removeAttribute?.('src');}
}
export function originalImageResidencyStats(roots,owners){
 const seen=new Set(),stats={uniqueSources:0,owners:0,eligible:0,cold:0,estimatedDecodedBytes:0,packedBytes:0};
 for(const root of roots){const member=owners.get(root);if(!member)continue;const source=member.texture.source,state=sources.get(source);if(!state)continue;stats.owners++;if(seen.has(source))continue;seen.add(source);stats.uniqueSources++;if(state.eligible)stats.eligible++;if(state.archive){stats.cold++;stats.packedBytes+=state.packedBytes;}else stats.estimatedDecodedBytes+=state.width*state.height*4;}
 return stats;
}
