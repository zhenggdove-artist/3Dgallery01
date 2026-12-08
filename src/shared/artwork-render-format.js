export const RENDER_MAGIC=0x31525447,RENDER_HEADER=16+2048,RENDER_MAX=24*1024*1024;
export const RENDER_TYPES=new Set(['image/jpeg','image/png','image/webp']);
export const renderAssetURL=(base,id)=>base.replace(/\/$/,'')+'/api/art-render/'+encodeURIComponent(id);
export function renderDimensions(width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>4096||height>4096)throw Error('Invalid artwork dimensions');
 // Do not reduce source resolution. Only align to the codec's 4-pixel block grid.
 return [Math.ceil(width/4)*4,Math.ceil(height/4)*4];
}
const signature=[0xab,0x4b,0x54,0x58,0x20,0x32,0x30,0xbb,13,10,26,10];
export function inspectRenderAsset(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<RENDER_HEADER+104||bytes.length>RENDER_MAX)throw Error('Invalid artwork render asset size');
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),width=d.getUint32(4,true),height=d.getUint32(8,true);
 if(d.getUint32(0,true)!==RENDER_MAGIC||d.getUint32(12,true)!==1)throw Error('Invalid artwork render asset version');
 const [w,h]=renderDimensions(width,height),p=RENDER_HEADER;
 if(signature.some((n,i)=>bytes[p+i]!==n))throw Error('Invalid KTX2 identifier');
 const u=i=>d.getUint32(p+i,true),levels=u(40),scheme=u(44),total=bytes.length-p;
 if(u(12)!==0||u(16)!==1||u(20)!==w||u(24)!==h||u(28)!==0||u(32)!==0||u(36)!==1||levels!==1+Math.floor(Math.log2(Math.max(w,h)))||![0,2].includes(scheme))throw Error('Unsupported KTX2 texture');
 const dfd=u(48),dfdLength=u(52),indexEnd=80+levels*24;
 if(dfd<indexEnd||dfdLength<28||dfd+dfdLength>total||bytes[p+dfd+12]!==166||bytes[p+dfd+14]!==2)throw Error('Expected sRGB UASTC KTX2');
 for(let i=0;i<levels;i++){
  const q=p+80+24*i,offset=d.getBigUint64(q,true),length=d.getBigUint64(q+8,true),raw=d.getBigUint64(q+16,true);
  const expected=BigInt(Math.ceil(Math.max(1,w>>i)/4)*Math.ceil(Math.max(1,h>>i)/4)*16);
  if(offset<BigInt(indexEnd)||length<1n||offset+length>BigInt(total)||raw!==expected)throw Error('Invalid UASTC mip level');
 }
 return {width,height,textureWidth:w,textureHeight:h,levels,mask:bytes.subarray(16,RENDER_HEADER)};
}
export function packRenderAsset(width,height,mask,ktx){
 if(mask.byteLength!==2048)throw Error('Invalid artwork silhouette');
 const bytes=new Uint8Array(RENDER_HEADER+ktx.byteLength),d=new DataView(bytes.buffer);
 d.setUint32(0,RENDER_MAGIC,true);d.setUint32(4,width,true);d.setUint32(8,height,true);d.setUint32(12,1,true);
 bytes.set(mask,16);bytes.set(ktx,RENDER_HEADER);inspectRenderAsset(bytes);return bytes;
}
export const renderMaskSolid=(mask,x,y)=>x>=0&&y>=0&&x<128&&y<128&&!!(mask[(y*128+x)>>3]&(1<<((y*128+x)&7)));
