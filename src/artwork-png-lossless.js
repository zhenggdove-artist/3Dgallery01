// Recompress the existing PNG scanline byte stream, never render through a
// canvas (which could alter colour profiles, alpha or pixel precision).
function crc(bytes){let c=0xffffffff;for(const v of bytes){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
async function limited(stream,limit){const reader=stream.getReader(),parts=[];let n=0;try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>limit){await reader.cancel();throw Error('PNG expansion budget');}parts.push(value);}}finally{reader.releaseLock();}return new Blob(parts);}
export async function losslessPNG(file,width,height,validatedBytes=null){
 if(typeof CompressionStream==='undefined'||typeof DecompressionStream==='undefined'||file.size>2*1024*1024||width*height>4*1024*1024)return file;
 try{const b=validatedBytes??new Uint8Array(await file.arrayBuffer()),d=new DataView(b.buffer),parts=[];let first=-1,last=-1,ended=false;
  for(let p=8;p+12<=b.length;){const n=d.getUint32(p),type=String.fromCharCode(...b.subarray(p+4,p+8)),end=p+n+12;if(type==='IDAT'){if(ended)return file;if(first<0)first=p;last=end;parts.push(b.subarray(p+8,p+8+n));}else if(first>=0)ended=true;p=end;}
  if(first<0)return file;
  const raw=await limited(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate')),32*1024*1024);
  const packed=await limited(raw.stream().pipeThrough(new CompressionStream('deflate')),file.size);
  if(packed.size+12>=last-first)return file;
  const data=new Uint8Array(12+packed.size),v=new DataView(data.buffer);v.setUint32(0,packed.size);data.set([73,68,65,84],4);data.set(new Uint8Array(await packed.arrayBuffer()),8);v.setUint32(8+packed.size,crc(data.subarray(4,8+packed.size)));
  return new Blob([b.subarray(0,first),data,b.subarray(last)],{type:'image/png'});
 }catch{return file;}
}
