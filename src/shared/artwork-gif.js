// Bounded GIF89a/87a parser + streaming LZW decoder. Never retain decoded frames.
export const GIF_MAX_BYTES=2*1024*1024,GIF_MAX_EDGE=512,GIF_MAX_FRAMES=120,GIF_MAX_PIXELS=12*1024*1024,GIF_ROOM_LIMIT=8;
export const GIF_LIMIT_LABEL='GIF ≤ 2 MB · 512 × 512 max · 120 frames · 8 GIFs per room';
const invalid=()=>{throw Error('Invalid or truncated GIF');};
export function parseArtworkGif(input){
 const b=input instanceof Uint8Array?input:new Uint8Array(input);let p=0;
 if(!b.length||b.length>GIF_MAX_BYTES)throw Error('GIF exceeds 2 MB');
 const take=n=>{if(p+n>b.length)invalid();const s=b.subarray(p,p+n);p+=n;return s;};
 const byte=()=>take(1)[0],word=()=>{const a=take(2);return a[0]+a[1]*256;};
 const header=String.fromCharCode(...take(6));if(header!=='GIF87a'&&header!=='GIF89a')invalid();
 const width=word(),height=word(),flags=byte(),background=byte();byte();
 if(!width||!height||width>GIF_MAX_EDGE||height>GIF_MAX_EDGE)throw Error('GIF dimensions must not exceed 512 × 512');
 const palette=n=>take(3*(2<<(n&7))).slice();
 const global=flags&128?palette(flags):null;
 const blocks=()=>{const parts=[];let n,total=0;while((n=byte())){parts.push(take(n));total+=n;}const out=new Uint8Array(total);let i=0;for(const part of parts){out.set(part,i);i+=part.length;}return out;};
 let gce={delay:100,disposal:0,transparent:-1},loops=null,pixels=0,ended=false;const frames=[];
 while(p<b.length){
  const tag=byte();
  if(tag===0x3b){ended=true;break;}
  if(tag===0x21){
   const ext=byte();
   if(ext===0xf9){if(byte()!==4)invalid();const f=byte(),delay=word()*10,idx=byte();if(byte()!==0)invalid();gce={delay:delay<20?100:delay,disposal:(f>>2)&7,transparent:f&1?idx:-1};}
   else if(ext===0xff){const id=String.fromCharCode(...take(byte())),data=blocks();if((id==='NETSCAPE2.0'||id==='ANIMEXTS1.0')&&data.length>=3&&data[0]===1)loops=data[1]+256*data[2];}
   else{blocks();if(ext===1)gce={delay:100,disposal:0,transparent:-1};}
   continue;
  }
  if(tag!==0x2c)invalid();
  const x=word(),y=word(),w=word(),h=word(),f=byte();
  if(!w||!h||x+w>width||y+h>height)invalid();
  pixels+=w*h;if(frames.length>=GIF_MAX_FRAMES||pixels>GIF_MAX_PIXELS)throw Error('GIF exceeds 120 frames or 12 Mi decoded frame pixels');
  const colors=f&128?palette(f):global,minCode=byte();
  if(!colors||minCode<2||minCode>8||gce.transparent>=colors.length/3)invalid();
  const data=blocks();if(!data.length)invalid();
  frames.push({x,y,w,h,colors,minCode,data,interlace:!!(f&64),...gce});gce={delay:100,disposal:0,transparent:-1};
 }
 if(!ended||!frames.length)invalid();
 return {width,height,background,global,frames,loops};
}
export function gifDecodeScratch(maxPixels){
 return {indices:new Uint8Array(maxPixels),prefix:new Uint16Array(4096),suffix:new Uint8Array(4096),stack:new Uint8Array(4097)};
}
export function decodeGifFrame(frame,scratch){
 const {indices,prefix,suffix,stack}=scratch,limit=frame.w*frame.h,data=frame.data,clear=1<<frame.minCode,end=clear+1;
 let bit=0,size=frame.minCode+1,next=end+1,prev=-1,first=0,out=0,ended=false;
 if(indices.length<limit)invalid();
 while(bit+size<=data.length*8){
  const i=bit>>3,shift=bit&7,code=((data[i]|(data[i+1]||0)<<8|(data[i+2]||0)<<16)>>shift)&((1<<size)-1);bit+=size;
  if(code===clear){size=frame.minCode+1;next=end+1;prev=-1;continue;}
  if(code===end){ended=true;break;}
  if(code>next||code===next&&prev<0)invalid();
  let value=code,top=0;
  if(value===next){stack[top++]=first;value=prev;}
  while(value>=clear){if(value>=next||top>=4096)invalid();stack[top++]=suffix[value];value=prefix[value];}
  first=value;if(first>=frame.colors.length/3)invalid();stack[top++]=first;
  if(out+top>limit)invalid();while(top)indices[out++]=stack[--top];
  if(prev>=0&&next<4096){prefix[next]=prev;suffix[next]=first;next++;if(next===(1<<size)&&size<12)size++;}
  prev=code;
 }
 if(!ended||out!==limit)invalid();
 return indices;
}
export function validateArtworkGif(bytes){
 const gif=parseArtworkGif(bytes),scratch=gifDecodeScratch(gif.width*gif.height);
 for(const f of gif.frames)decodeGifFrame(f,scratch);
 return gif;
}
// Compile small GIFs to immutable palette indices once. The total cache is
// at most 512 KiB per GIF (4 MiB across the existing eight-GIF room limit).
// No full RGBA frame archive; larger GIFs keep the original streaming path.
// Drop the compressed payload for compiled frames to avoid retaining both.
export const GIF_PREPARED_INDEX_BYTES=512*1024;
export function prepareGifPlayback(input){
 const gif=parseArtworkGif(input);
 const pixels=gif.frames.reduce((n,f)=>n+f.w*f.h,0);
 if(pixels>GIF_PREPARED_INDEX_BYTES)return gif;
 const scratch=gifDecodeScratch(gif.width*gif.height);
 const indices=new Uint8Array(pixels);let offset=0;
 for(const frame of gif.frames){
  const size=frame.w*frame.h;
  const target=indices.subarray(offset,offset+size);
  target.set(decodeGifFrame(frame,scratch).subarray(0,size));
  frame.indices=target;delete frame.data;offset+=size;
 }
 return gif;
}
// Compositor has one RGBA image, one reusable index buffer and an optional
// restore-previous buffer. No allocation per decoded frame.
export class GifCompositor{
 constructor(gif,rgba){this.gif=gif;this.rgba=rgba;this.scratch=gif.frames.every(f=>f.indices)?null:gifDecodeScratch(gif.width*gif.height);this.previous=gif.frames.some(f=>f.disposal===3)?new Uint8ClampedArray(rgba.length):null;this.words=rgba.byteOffset%4===0&&rgba.byteLength%4===0?new Uint32Array(rgba.buffer,rgba.byteOffset,rgba.byteLength/4):null;this.palettes=new WeakMap();this.reset();}
 paletteWords(colors){
  let words=this.palettes.get(colors);if(words)return words;
  const bytes=new Uint8Array(colors.length/3*4);for(let i=0,j=0;i<colors.length;i+=3,j+=4){bytes[j]=colors[i];bytes[j+1]=colors[i+1];bytes[j+2]=colors[i+2];bytes[j+3]=255;}
  words=new Uint32Array(bytes.buffer);this.palettes.set(colors,words);return words;
 }
 background(f,x=0,y=0,w=this.gif.width,h=this.gif.height){
  const {global,background,width}=this.gif,opaque=f.transparent<0&&global&&background*3+2<global.length,c=background*3;
  if(this.words){const color=opaque?this.paletteWords(global)[background]:0;if(x===0&&w===width)this.words.fill(color,y*width,(y+h)*width);else for(let row=y;row<y+h;row++){const first=row*width+x;this.words.fill(color,first,first+w);}return;}
  for(let row=y;row<y+h;row++)for(let col=x;col<x+w;col++){const i=(row*width+col)*4;this.rgba[i]=opaque?global[c]:0;this.rgba[i+1]=opaque?global[c+1]:0;this.rgba[i+2]=opaque?global[c+2]:0;this.rgba[i+3]=opaque?255:0;}
 }
 reset(){this.last=null;this.background(this.gif.frames[0]);}
 draw(index){
  const f=this.gif.frames[index],last=this.last;
  if(last?.disposal===2)this.background(last,last.x,last.y,last.w,last.h);
  else if(last?.disposal===3&&this.previous)this.rgba.set(this.previous);
  if(f.disposal===3&&this.previous)this.previous.set(this.rgba);
  const src=f.indices??decodeGifFrame(f,this.scratch),rgba=this.rgba,width=this.gif.width;let i=0;
  const words=this.words,colors=words?this.paletteWords(f.colors):null;
  const row=words?y=>{let dest=(f.y+y)*width+f.x;for(let x=0;x<f.w;x++,dest++){const c=src[i++];if(c!==f.transparent)words[dest]=colors[c];}}:y=>{let dest=((f.y+y)*width+f.x)*4;for(let x=0;x<f.w;x++,dest+=4){const c=src[i++];if(c===f.transparent)continue;const k=c*3;rgba[dest]=f.colors[k];rgba[dest+1]=f.colors[k+1];rgba[dest+2]=f.colors[k+2];rgba[dest+3]=255;}};
  if(f.interlace){for(let y=0;y<f.h;y+=8)row(y);for(let y=4;y<f.h;y+=8)row(y);for(let y=2;y<f.h;y+=4)row(y);for(let y=1;y<f.h;y+=2)row(y);}else for(let y=0;y<f.h;y++)row(y);
  this.last=f;return rgba;
 }
}
