// Immutable, bounded uploader-generated RGBA proxy pyramid. Full artwork
// stays authoritative. Raw bytes avoid decompress bombs and decoder work.
export const LOD_LEVELS=Object.freeze([32,64,128,256]),LOD_MASK_BYTES=2048,LOD_HEADER=48;
export const LOD_MAX=LOD_HEADER+LOD_MASK_BYTES+LOD_LEVELS.reduce((n,s)=>n+s*s*4,0);
export function lodDimensions(w,h,size){const scale=Math.min(1,size/Math.max(w,h));return {width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale))};}
function layout(w,h){
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w>16384||h>16384||w*h>67108864)throw Error('Invalid artwork dimensions');
 let offset=LOD_HEADER+LOD_MASK_BYTES;
 const levels=LOD_LEVELS.map(size=>{const d=lodDimensions(w,h,size),length=d.width*d.height*4,p={size,...d,offset,length};offset+=length;return p;});
 return {levels,length:offset};
}
export function encodeArtworkLOD(w,h,hash,mask,pixels){
 if(!/^[a-f0-9]{64}$/.test(hash)||mask?.length!==LOD_MASK_BYTES||pixels?.length!==4)throw Error('Invalid artwork LOD source');
 const l=layout(w,h),out=new Uint8Array(l.length),d=new DataView(out.buffer);
 d.setUint32(0,0x31444f4c,true);d.setUint16(4,1,true);d.setUint16(6,4,true);d.setUint32(8,w,true);d.setUint32(12,h,true);
 for(let i=0;i<32;i++)out[16+i]=parseInt(hash.slice(i*2,i*2+2),16);
 out.set(mask,LOD_HEADER);for(let i=0;i<4;i++){const p=l.levels[i];if(pixels[i]?.length!==p.length)throw Error('Invalid artwork LOD pixels');out.set(pixels[i],p.offset);}
 return out;
}
export function inspectArtworkLOD(bytes,expectedHash=null){
 if(!(bytes instanceof Uint8Array)||bytes.length<LOD_HEADER+LOD_MASK_BYTES||bytes.length>LOD_MAX)throw Error('Invalid LOD size');
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);if(d.getUint32(0,true)!==0x31444f4c||d.getUint16(4,true)!==1||d.getUint16(6,true)!==4)throw Error('Invalid LOD header');
 const width=d.getUint32(8,true),height=d.getUint32(12,true),l=layout(width,height),hash=Array.from(bytes.subarray(16,48),x=>x.toString(16).padStart(2,'0')).join('');
 if(expectedHash&&hash!==expectedHash||bytes.length!==l.length)throw Error('LOD source or length mismatch');
 return {width,height,hash,mask:bytes.subarray(LOD_HEADER,LOD_HEADER+LOD_MASK_BYTES),levels:l.levels.map(p=>({...p,data:bytes.subarray(p.offset,p.offset+p.length)})),bytes:bytes.length};
}
