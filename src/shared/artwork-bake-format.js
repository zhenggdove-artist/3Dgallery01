// Lossless native texture candidate archive. A source hash binds the archive
// to the immutable original; it does NOT certify cross-device sampling.
import {mipPageLayout} from './native-mip-page-data.js';
export const BAKE_MAX=24*1024*1024,BAKE_HEADER=48,BAKE_PAGE=256;
const MAGIC=0x314b4247;
export function bakePageLayout(width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>4096||height>4096)throw Error('Invalid bake dimensions');
 return mipPageLayout(width,height,0,BAKE_PAGE).flatMap(l=>l.pages.map(p=>({level:l.level,...p})));
}
export function bakeHeader(width,height,hash){
 const pages=bakePageLayout(width,height);
 if(!/^[a-f0-9]{64}$/.test(hash))throw Error('Invalid bake source hash');
 const b=new Uint8Array(BAKE_HEADER),d=new DataView(b.buffer);
 d.setUint32(0,MAGIC,true);d.setUint16(4,1,true);d.setUint16(6,BAKE_PAGE,true);d.setUint16(8,width,true);d.setUint16(10,height,true);d.setUint32(12,pages.length,true);
 for(let i=0;i<32;i++)b[16+i]=parseInt(hash.slice(i*2,i*2+2),16);
 return b;
}
export function bakePageHeader(raw,length){
 if(typeof raw!=='boolean'||!Number.isInteger(length)||length<1||length>BAKE_PAGE*BAKE_PAGE*4)throw Error('Invalid bake page');
 const b=new Uint8Array(5);b[0]=Number(raw);new DataView(b.buffer).setUint32(1,length,true);return b;
}
export function inspectArtworkBake(bytes,expectedHash=null){
 if(!(bytes instanceof Uint8Array)||bytes.length<BAKE_HEADER||bytes.length>BAKE_MAX)throw Error('Invalid bake size');
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(d.getUint32(0,true)!==MAGIC||d.getUint16(4,true)!==1||d.getUint16(6,true)!==BAKE_PAGE)throw Error('Unsupported bake format');
 const width=d.getUint16(8,true),height=d.getUint16(10,true),pages=bakePageLayout(width,height);
 const hash=Array.from(bytes.subarray(16,48),b=>b.toString(16).padStart(2,'0')).join('');
 if(expectedHash!==null&&hash!==expectedHash)throw Error('Bake source mismatch');
 if(d.getUint32(12,true)!==pages.length)throw Error('Bake page count mismatch');
 let offset=BAKE_HEADER,rawBytes=0;
 for(const p of pages){
  if(offset+5>bytes.length)throw Error('Truncated bake page');
  const flag=bytes[offset],n=d.getUint32(offset+1,true),raw=p.width*p.height*4;offset+=5;
  if(flag>1||!n||n>raw||flag===1&&n!==raw||offset+n>bytes.length)throw Error('Invalid bake page length');
  p.raw=flag===1;p.offset=offset;p.length=n;p.rawLength=raw;offset+=n;rawBytes+=raw;
 }
 if(offset!==bytes.length)throw Error('Trailing bake bytes');
 return {width,height,hash,pages,rawBytes,bytes:bytes.length};
}
