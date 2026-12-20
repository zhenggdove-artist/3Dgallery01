// Still-image reconstruction eligibility; never alter the encoded container.
// Native HTMLImageElement decoding remains the rendering authority.
const SOF=[0xc0,0xc1,0xc2];
async function markerDirectory(blob,start,end,allowMPF){
 // JPEG markers cluster before the scan. Avoid a native Blob read per
 // marker while retaining the same segment and MPF boundaries.
 let base=start,bytes=new Uint8Array(await blob.slice(start,Math.min(end,start+16384)).arrayBuffer());
 const read=async(p,n)=>{
  if(p<base||p+n>base+bytes.length){
   base=p;bytes=new Uint8Array(await blob.slice(p,Math.min(end,p+Math.max(16384,n))).arrayBuffer());
  }
  return bytes.subarray(p-base,p-base+n);
 };
 const head=await read(start,2);if(head[0]!==255||head[1]!==216)return null;
 let frame=false,mpf=null,p=start+2;
 for(let segments=0;segments<512&&p+4<=end;segments++){
  const h=await read(p,4);if(h[0]!==255)return null;
  if(h[1]===255){p++;continue;}const marker=h[1],n=h[2]*256+h[3];
  if(marker===0xd9||marker===0||n<2||p+2+n>end)return null;
  if(marker===0xda)return frame?{scanEnd:p+2+n,mpf}:null;
  if(marker===0xe2&&n>=6){
   const v=await read(p+4,4);
   if(v[0]===77&&v[1]===80&&v[2]===70&&v[3]===0){
    if(!allowMPF||mpf)return null;
    const tiffStart=p+8;
    // APP2 length is at most 65535; only its directory is materialized.
    mpf={tiffStart,bytes:await read(tiffStart,n-6)};
   }
  }
  if(SOF.includes(marker)){
   if(frame||n<8)return null;const sof=await read(p+4,6);
   if(sof[0]!==8||![1,3].includes(sof[5])||!(sof[1]*256+sof[2])||!(sof[3]*256+sof[4]))return null;
   frame=true;
  }else if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xcc].includes(marker))return null;
  p+=2+n;
 }
 return null;
}
function twoPictureIndex(mpf,total){
 const {bytes,tiffStart}=mpf,d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(bytes.length<14)return null;
 const little=bytes[0]===73&&bytes[1]===73;
 if(!little&&!(bytes[0]===77&&bytes[1]===77))return null;
 const u16=p=>d.getUint16(p,little),u32=p=>d.getUint32(p,little);
 if(u16(2)!==42)return null;
 const first=u32(4);if(first<8||first+2>bytes.length)return null;
 const count=u16(first);if(!count||count>64||first+2+12*count+4>bytes.length)return null;
 let number=null,offset=null;
 for(let i=0;i<count;i++){
  const p=first+2+i*12,tag=u16(p),type=u16(p+2),n=u32(p+4);
  if(tag===0xb001){if(number!==null||type!==4||n!==1)return null;number=u32(p+8);}
  if(tag===0xb002){if(offset!==null||type!==7||n!==32)return null;offset=u32(p+8);}
 }
 if(number!==2||offset===null||offset<first+2+12*count+4||offset+32>bytes.length)return null;
 const primary=offset,secondary=offset+16;
 // Baseline-primary and unspecified auxiliary JPEG, no dependent/stereo flags,
 // no overlapping directory, gaps, or unindexed appended bytes.
 if(u32(primary)!==0x030000||u32(secondary)!==0||u32(primary+8)!==0||
    u16(primary+12)||u16(primary+14)||u16(secondary+12)||u16(secondary+14))return null;
 const firstSize=u32(primary+4),secondSize=u32(secondary+4),secondStart=tiffStart+u32(secondary+8);
 if(firstSize<4||secondSize<4||secondStart!==firstSize||secondStart+secondSize!==total)return null;
 return {firstSize,secondStart};
}
async function endsAt(blob,end){const b=new Uint8Array(await blob.slice(end-2,end).arrayBuffer());return b[0]===255&&b[1]===217;}
// 0 unsupported; 1 ordinary JPEG; 2 validated two-picture MPF.
// The second picture is NOT removed or decoded separately for display.
export async function staticJPEGKind(blob){
 if(blob.type!=='image/jpeg'||blob.size<4||!await endsAt(blob,blob.size))return 0;
 try{
  const primary=await markerDirectory(blob,0,blob.size,true);if(!primary)return 0;
  if(!primary.mpf)return 1;
  const index=twoPictureIndex(primary.mpf,blob.size);
  if(!index||primary.scanEnd>index.firstSize-2||!await endsAt(blob,index.firstSize))return 0;
  const second=await markerDirectory(blob,index.secondStart,blob.size,false);
  return second&&second.scanEnd<=blob.size-2?2:0;
 }catch{return 0;}
}
export async function staticLargeJPEG(blob){return (await staticJPEGKind(blob))!==0;}
