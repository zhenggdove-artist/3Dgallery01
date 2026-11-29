// Byte-level, browser/Worker-compatible validation. Never trusts an extension or MIME alone.
const bad=message=>{throw Error(message);};
const ascii=(b,p,n)=>String.fromCharCode(...b.subarray(p,p+n));
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const align=n=>(n+3)&~3;
export function inspectImage(b,type){
 const d=view(b);let width=0,height=0;
 if(type==='image/png'){
  if(b.length<33||ascii(b,0,8)!=='\x89PNG\r\n\x1a\n'||d.getUint32(8)!==13||ascii(b,12,4)!=='IHDR')bad('Invalid PNG header');
  width=d.getUint32(16);height=d.getUint32(20);let end=false,idat=false;
  for(let p=8;p+12<=b.length;){const n=d.getUint32(p),t=ascii(b,p+4,4);if(n>b.length-p-12)bad('Truncated PNG chunk');if(t==='IDAT')idat=true;if(t==='IEND'){end=n===0&&p+12===b.length;break;}p+=n+12;}if(!end||!idat)bad('Incomplete PNG');
 }else if(type==='image/jpeg'){
  if(b.length<4||d.getUint16(0)!==0xffd8||d.getUint16(b.length-2)!==0xffd9)bad('Invalid JPEG');
  for(let p=2;p+4<=b.length;){if(b[p++]!==255)bad('Invalid JPEG marker');while(b[p]===255)p++;const m=b[p++];if(m===0xda||m===0xd9)break;if(m===1||m>=0xd0&&m<=0xd7)continue;if(p+2>b.length)bad('Truncated JPEG');const n=d.getUint16(p);if(n<2||n>b.length-p)bad('Truncated JPEG segment');if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(m)){if(n<8)bad('Invalid JPEG dimensions');height=d.getUint16(p+3);width=d.getUint16(p+5);}p+=n;}
 }else if(type==='image/webp'){
  if(b.length<20||ascii(b,0,4)!=='RIFF'||ascii(b,8,4)!=='WEBP'||d.getUint32(4,true)+8!==b.length)bad('Invalid WebP');
  for(let p=12;p+8<=b.length;){const n=d.getUint32(p+4,true),t=ascii(b,p,4),q=p+8;if(n>b.length-q||q+n+(n&1)>b.length)bad('Truncated WebP');if(t==='VP8X'&&n>=10){width=1+b[q+4]+(b[q+5]<<8)+(b[q+6]<<16);height=1+b[q+7]+(b[q+8]<<8)+(b[q+9]<<16);}else if(!width&&t==='VP8L'&&n>=5&&b[q]===0x2f){const bits=d.getUint32(q+1,true);width=1+(bits&16383);height=1+((bits>>>14)&16383);}else if(!width&&t==='VP8 '&&n>=10&&ascii(b,q+3,3)==='\x9d\x01\x2a'){width=d.getUint16(q+6,true)&16383;height=d.getUint16(q+8,true)&16383;}p=q+n+(n&1);}
 }else bad('Unsupported image format');
 if(!width||!height||width>4096||height>4096)bad('Image dimensions must be within 4096 × 4096; no automatic downscaling.');
 return {width,height};
}
function boxes(b,start=0,end=b.length){const d=view(b),out=[];for(let p=start;p<end;){if(end-p<8)bad('Truncated MP4 box');let n=d.getUint32(p),header=8;const type=ascii(b,p+4,4);if(n===1){if(end-p<16)bad('Truncated MP4 extended box');n=Number(d.getBigUint64(p+8));header=16;}else if(n===0)n=end-p;if(!Number.isSafeInteger(n)||n<header||n>end-p)bad('Invalid MP4 box size');if(out.length>=65536)bad('Too many MP4 boxes');out.push({type,start:p,end:p+n,body:p+header,header});p+=n;}return out;}
export function inspectMP4(b){
 const top=boxes(b),moov=top.filter(x=>x.type==='moov'),mdat=top.filter(x=>x.type==='mdat'),d=view(b);
 if(top[0]?.type!=='ftyp'||moov.length!==1||!mdat.length)bad('Invalid MP4 container');
 const tracks=boxes(b,moov[0].body,moov[0].end).filter(x=>x.type==='trak');let video=0;const offsets=[];
 for(const track of tracks){
  const mdia=boxes(b,track.body,track.end).find(x=>x.type==='mdia');if(!mdia)bad('Invalid MP4 track');
  const children=boxes(b,mdia.body,mdia.end),hdlr=children.find(x=>x.type==='hdlr'),minf=children.find(x=>x.type==='minf');if(!hdlr||hdlr.end-hdlr.body<12||!minf)bad('Invalid MP4 media');
  const stbl=boxes(b,minf.body,minf.end).find(x=>x.type==='stbl');if(!stbl)bad('Missing MP4 sample table');const tables=boxes(b,stbl.body,stbl.end);
  if(ascii(b,hdlr.body+8,4)==='vide'){
   video++;const stsd=tables.find(x=>x.type==='stsd');if(!stsd||stsd.end-stsd.body<8)bad('Missing MP4 video description');const entries=boxes(b,stsd.body+8,stsd.end);
   if(entries.length!==d.getUint32(stsd.body+4)||!entries.length||entries.some(x=>!['avc1','avc3'].includes(x.type)))bad('MP4 video must use H.264 (AVC); export without changing resolution/frame rate.');
   for(const e of entries){if(e.end-e.body<78)bad('Invalid H.264 sample entry');const w=d.getUint16(e.body+24),h=d.getUint16(e.body+26);if(!w||!h||w>3840||h>2160)bad('Video dimensions exceed existing 4K limit');const avc=boxes(b,e.body+78,e.end).find(x=>x.type==='avcC');if(!avc||avc.end-avc.body<7||b[avc.body]!==1)bad('Missing AVC decoder configuration');}
  }
  for(const table of tables.filter(x=>x.type==='stco'||x.type==='co64')){
   const stride=table.type==='stco'?4:8;if(table.end-table.body<8)bad('Invalid MP4 offsets');const count=d.getUint32(table.body+4);if(count!==(table.end-table.body-8)/stride||count+offsets.length>250000)bad('Invalid or excessive MP4 offset count');
   for(let i=0;i<count;i++){const p=table.body+8+i*stride,n=stride===4?d.getUint32(p):Number(d.getBigUint64(p));if(!Number.isSafeInteger(n)||!mdat.some(x=>n>=x.body&&n<x.end))bad('MP4 sample points outside media');offsets.push({p,n,stride});}
  }
 }
 if(!video)bad('MP4 contains no H.264 video');
 return {top,moov:moov[0],mdat,offsets,fastStart:moov[0].start<mdat[0].start};
}
// Move only classic, nonfragmented files with ordinary top-level boxes. The
// encoded samples and all track metadata stay byte-identical except offsets.
export function fastStartMP4(b){
 const info=inspectMP4(b);if(info.fastStart)return b;
 if(info.top.some(x=>!['ftyp','free','skip','wide','mdat','moov'].includes(x.type))||info.moov.header!==8||view(b).getUint32(info.moov.start)===0||boxes(b,info.moov.body,info.moov.end).some(x=>['mvex','cmov'].includes(x.type))||!info.offsets.length)bad('Export MP4 with Fast Start (web optimized); this layout cannot be safely remuxed.');
 // Avoid relocating encrypted/auxiliary sample offsets or unknown absolute pointers.
 for(const trak of boxes(b,info.moov.body,info.moov.end).filter(x=>x.type==='trak')){
  const mdia=boxes(b,trak.body,trak.end).find(x=>x.type==='mdia'),minf=boxes(b,mdia.body,mdia.end).find(x=>x.type==='minf'),stbl=boxes(b,minf.body,minf.end).find(x=>x.type==='stbl');
  if(boxes(b,stbl.body,stbl.end).some(x=>!['stsd','stts','ctts','cslg','stsc','stsz','stz2','stco','co64','stss','stps','sdtp','sbgp','sgpd','subs','padb','stdp'].includes(x.type)))bad('MP4 uses unsupported sample offsets; export with Fast Start.');
 }
 const first=info.mdat[0].start,moov=info.moov,len=moov.end-moov.start,out=new Uint8Array(b.length);
 out.set(b.subarray(0,first));out.set(b.subarray(moov.start,moov.end),first);out.set(b.subarray(first,moov.start),first+len);out.set(b.subarray(moov.end),moov.end);
 const d=view(out);for(const {p,n,stride} of info.offsets){const at=first+p-moov.start,next=n<moov.start?n+len:n;if(stride===4)d.setUint32(at,next);else d.setBigUint64(at,BigInt(next));}
 inspectMP4(out);return out;
}
export function inspectGLB(b){
 if(b.length<20)bad('Truncated GLB');const d=view(b);if(d.getUint32(0,true)!==0x46546c67||d.getUint32(4,true)!==2||d.getUint32(8,true)!==b.length)bad('Invalid GLB header');
 const n=d.getUint32(12,true);if(n%4||n>b.length-20||d.getUint32(16,true)!==0x4e4f534a)bad('Invalid GLB JSON chunk');
 const doc=JSON.parse(new TextDecoder().decode(b.subarray(20,20+n)));if(doc.asset?.version!=='2.0')bad('GLB must be glTF 2.0');
 for(const r of [...doc.buffers||[],...doc.images||[]])if(r.uri&&!r.uri.startsWith('data:'))bad('GLB external dependencies are not accepted');
 let bin=null;for(let p=20+n;p<b.length;){if(b.length-p<8)bad('Truncated GLB chunk');const size=d.getUint32(p,true),type=d.getUint32(p+4,true);if(size%4||size>b.length-p-8)bad('Invalid GLB chunk');if(type===0x004e4942){if(bin)bad('Duplicate GLB binary chunk');bin=b.subarray(p+8,p+8+size);}p+=8+size;}
 for(const [i,r] of (doc.buffers||[]).entries()){if(!Number.isSafeInteger(r.byteLength)||r.byteLength<0)bad('Invalid GLB buffer');if(!r.uri&&(i!==0||!bin||r.byteLength>bin.length||bin.length-r.byteLength>3))bad('GLB binary buffer missing');}
 for(const r of doc.bufferViews||[]){const buffer=doc.buffers?.[r.buffer],o=r.byteOffset??0,n=r.byteLength;if(!buffer||!Number.isSafeInteger(o)||o<0||!Number.isSafeInteger(n)||n<1||o+n>buffer.byteLength)bad('GLB bufferView outside buffer');}
 return {doc,bin,jsonLength:n};
}
// Exact binary bufferView deduplication only for ordinary self-contained GLB.
// No quantization, mesh simplification, texture resize or extension rewriting.
export function deduplicateGLB(b){
 const {doc,bin,jsonLength}=inspectGLB(b);if(!bin||doc.buffers?.length!==1||doc.buffers[0].uri||doc.extensionsUsed?.length||doc.extensionsRequired?.length||/\"(?:extensions|extras)\"\s*:/.test(new TextDecoder().decode(b.subarray(20,20+jsonLength)))||b.length!==28+jsonLength+bin.length)return b;
 const list=(doc.bufferViews||[]).map((r,i)=>({r,i,o:r.byteOffset||0,n:r.byteLength})).sort((a,b)=>a.o-b.o);let last=0;
 for(const x of list){if(x.o<last||x.o%4||bin.subarray(last,x.o).some(v=>v!==0))return b;last=x.o+x.n;}if(bin.subarray(last).some(v=>v!==0))return b;
 const seen=new Map(),parts=[];let end=0,duplicates=0;
 for(const x of list){const data=bin.subarray(x.o,x.o+x.n);let hash=2166136261;for(const v of data)hash=Math.imul(hash^v,16777619);const key=x.n+':'+hash+':'+(x.r.target||0)+':'+(x.r.byteStride||0);const candidates=seen.get(key)||[];const same=candidates.find(c=>data.every((v,i)=>v===c.data[i]));if(same){x.r.byteOffset=same.offset;duplicates++;continue;}const offset=align(end);x.r.byteOffset=offset;candidates.push({data,offset});seen.set(key,candidates);parts.push({data,offset});end=offset+x.n;}
 if(!duplicates)return b;doc.buffers[0].byteLength=end;const json=new TextEncoder().encode(JSON.stringify(doc)),j=align(json.length),n=align(end),total=28+j+n;if(total>=b.length)return b;const out=new Uint8Array(total),d=view(out);d.setUint32(0,0x46546c67,true);d.setUint32(4,2,true);d.setUint32(8,total,true);d.setUint32(12,j,true);d.setUint32(16,0x4e4f534a,true);out.fill(32,20,20+j);out.set(json,20);d.setUint32(20+j,n,true);d.setUint32(24+j,0x004e4942,true);for(const part of parts)out.set(part.data,28+j+part.offset);inspectGLB(out);return out;
}
// Read EBML element IDs and sizes without allocating an object per video frame.
function vint(b,p,id=false){if(p>=b.length)bad('Truncated WebM');let mask=128,n=1;while(n<=8&&!(b[p]&mask)){mask>>=1;n++;}if(n>8||p+n>b.length||id&&n>4)bad('Invalid EBML integer');let v=BigInt(id?b[p]:b[p]&(~mask));for(let i=1;i<n;i++)v=(v<<8n)|BigInt(b[p+i]);return {n,v,unknown:!id&&v===(1n<<BigInt(n*7))-1n};}
function ebml(b,p,end){const id=vint(b,p,true),size=vint(b,p+id.n),start=p+id.n+size.n,stop=size.unknown?end:start+Number(size.v);if(!Number.isSafeInteger(stop)||stop> end||start>stop)bad('Truncated WebM element');return {id:Number(id.v),start,end:stop,unknown:size.unknown};}
function elements(b,p,end){const out=[];while(p<end){if(out.length>=16384)bad('Too many WebM metadata elements');const e=ebml(b,p,end);out.push(e);p=e.end;}return out;}
function uint(b,e){if(!e||e.end-e.start>6||e.end===e.start)bad('Invalid WebM integer');let v=0;for(let i=e.start;i<e.end;i++)v=v*256+b[i];return v;}
export function inspectWebM(b){const header=ebml(b,0,b.length);if(header.id!==0x1a45dfa3||header.unknown)bad('Invalid WebM header');const doc=elements(b,header.start,header.end).find(e=>e.id===0x4282);if(!doc||doc.end-doc.start!==4||ascii(b,doc.start,4)!=='webm')bad('Expected WebM container');
 let seg=null;for(let p=header.end;p<b.length;){const e=ebml(b,p,b.length);if(e.id===0x18538067){seg=e;break;}if(e.unknown)bad('Invalid WebM segment');p=e.end;}if(!seg)bad('Missing WebM segment');
 let tracks=null,cluster=false;for(let p=seg.start;p<seg.end;){const e=ebml(b,p,seg.end);if(e.id===0x1654ae6b){if(e.unknown)bad('Invalid WebM tracks');tracks=e;}if(e.id===0x1f43b675){cluster=true;if(tracks)break;}if(e.unknown)break;p=e.end;}
 if(!tracks||!cluster)bad('Incomplete WebM');let video=0;
 for(const t of elements(b,tracks.start,tracks.end).filter(e=>e.id===0xae)){const fields=elements(b,t.start,t.end);if(uint(b,fields.find(e=>e.id===0x83))!==1)continue;const codec=fields.find(e=>e.id===0x86),v=fields.find(e=>e.id===0xe0);if(!codec||codec.end-codec.start>16||!['V_VP8','V_VP9'].includes(ascii(b,codec.start,codec.end-codec.start))||!v)bad('WebM video must use VP8 or VP9');const props=elements(b,v.start,v.end),w=uint(b,props.find(e=>e.id===0xb0)),h=uint(b,props.find(e=>e.id===0xba));if(!w||!h||w>3840||h>2160)bad('Video dimensions exceed existing 4K limit');video++;}
 if(!video)bad('WebM contains no supported video');return {video};
}
export function validateArtworkBytes(b,type){
 if(['image/png','image/jpeg','image/webp'].includes(type))return inspectImage(b,type);
 if(type==='video/mp4')return inspectMP4(b);
 if(type==='video/webm')return inspectWebM(b);
 if(type==='model/gltf-binary')return inspectGLB(b);
 if(type!=='image/gif')bad('Unsupported artwork bytes');
}
