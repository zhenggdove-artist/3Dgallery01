// Build-time, read-only snapshot of published exhibition images. No account data,
// production credentials, production writes or runtime production dependencies.
import {execFileSync} from 'node:child_process';
const BASE='https://temple-arena.zhenggdove-artist.workers.dev',MAX_SOURCE=8*1024*1024,TARGET=12;
function jpeg(input,size){
 return execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-threads','1','-i','pipe:0','-frames:v','1','-vf','scale='+size+':'+size+':force_original_aspect_ratio=decrease','-c:v','mjpeg','-q:v',size===96?'8':'5','-f','image2pipe','pipe:1'],{input,maxBuffer:512*1024,timeout:15000});
}
export function previewImage(input,mime){
 // Preserve alpha in PNG/WebP/GIF copies; JPEG is reserved for opaque JPEG originals.
 if(mime==='image/jpeg')return {image:jpeg(input,384),mime};
 const image=execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-threads','1','-i','pipe:0','-frames:v','1','-vf','scale=384:384:force_original_aspect_ratio=decrease,format=rgba','-c:v','png','-threads','1','-f','image2pipe','pipe:1'],{input,maxBuffer:1024*1024,timeout:15000});
 return {image,mime:'image/png'};
}
async function boundedImage(id){
 const r=await fetch(BASE+'/api/art-media/'+encodeURIComponent(id),{signal:AbortSignal.timeout(12000),redirect:'error'});
 if(!r.ok||!r.body||Number(r.headers.get('content-length'))>MAX_SOURCE)throw Error('image unavailable');
 const reader=r.body.getReader(),parts=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>MAX_SOURCE){await reader.cancel();throw Error('image exceeds source cap');}parts.push(value);}}finally{reader.releaseLock();}
 return Buffer.concat(parts);
}
function fixture(i){
 // Clearly marked generated test works, never attributed to real artists.
 const colors=['e69c75','80bad6','e1c478','9ac491','ba95d6','d98599','dcb5a3','b4bddd','94d1ce','e5df93','b4cf9b','cfa5c5'];
 const color=colors[i%colors.length];
 return execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-threads','1','-f','lavfi','-i','color=c=0x'+color+':s=256x256','-vf','drawbox=x='+String(12+i*9)+':y=24:w=64:h=192:color=black:t=fill,drawbox=x=24:y='+String(12+i*9)+':w=192:h=42:color=white:t=fill','-frames:v','1','-c:v','mjpeg','-f','image2pipe','pipe:1'],{maxBuffer:512*1024,timeout:15000});
}
export async function buildCollectSnapshot(){
 const rows=[];let records=[];
 try{const r=await fetch(BASE+'/api/gallery-media-manifest?prepare=1',{signal:AbortSignal.timeout(12000),redirect:'error'});if(r.ok){const j=await r.json();records=(j.artworks||[]).filter(a=>a.type==='image'&&/^[a-zA-Z0-9_-]{1,128}$/.test(a.mediaId||'')).slice(0,24);}}catch{}
 for(const a of records){if(rows.length>=TARGET)break;try{
  const raw=await boundedImage(a.mediaId),{image,mime}=previewImage(raw,a.mime),thumb=jpeg(image,96);
  if(thumb.length>8192||image.length>768*1024)continue;
  rows.push({title:String(a.title||'Untitled').slice(0,100),author:String(a.author||'').slice(0,100),image:image.toString('base64'),mime,thumb:thumb.toString('base64'),source:'public'});
 }catch{}}
 const actual=rows.length;
 while(rows.length<TARGET){const i=rows.length,raw=fixture(i),thumb=jpeg(raw,96);rows.push({title:'Collect test '+String(i+1).padStart(2,'0'),author:'Preview fixture',image:raw.toString('base64'),thumb:thumb.toString('base64'),source:'fixture'});}
 console.log('Collect preview: '+actual+' published image copies + '+(TARGET-actual)+' labelled test fixtures');
 return rows;
}
