/* One upload-only classic Worker; single-thread FFmpeg core pinned to an exact
 * release. No player data, game state, WebGL, shared cache, or server encoding.
 * Original File is mounted read-only via WORKERFS rather than copied to MEMFS.
 * Termination is the ownership boundary for all WASM/codec/FS allocations. */
const CORE='https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.js';
const WASM=CORE.replace(/\.js$/,'.wasm');
const LIMIT=128*1024*1024;
const fail=message=>{throw Error(message);};
function describe(core,path,log){
 core.reset();
 log.length=0;
 const ret=core.ffprobe('-v','error','-protocol_whitelist','file,pipe','-show_entries','format=duration:stream=codec_type,width,height,duration,codec_name:stream_disposition=attached_pic','-of','json',path);
 // core 0.12.10 can report -1 even on a successful ffprobe (#817).
 // Accept that sentinel only with complete JSON and no stderr errors.
 const errors=log.filter(x=>x.type==='stderr').map(x=>x.message).join(' ');
 if((ret!==0&&ret!==-1)||errors)fail('Video probe failed: '+errors.slice(-400));
 const raw=log.filter(x=>x.type==='stdout').map(x=>x.message).join('\n'),start=raw.indexOf('{'),end=raw.lastIndexOf('}');
 if(start<0||end<start)fail('Video metadata missing: '+raw.slice(-400));
 const doc=JSON.parse(raw.slice(start,end+1));
 const tracks=doc.streams||[],video=tracks.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic);
 if(!video||!video.width||!video.height)fail('No decodable video track was found.');
 const duration=Number(doc.format?.duration)||Math.max(0,...tracks.map(s=>Number(s.duration)||0));
 if(!Number.isFinite(duration)||duration<=0)fail('Video duration could not be established safely.');
 return {duration,video,audio:tracks.find(s=>s.codec_type==='audio')};
}
function plan(info,maxBytes,ratio=1){
 const total=Math.floor(maxBytes*8*.89/info.duration*ratio);
 const audio=info.audio?Math.max(24000,Math.min(96000,Math.floor(total*.25/1000)*1000)):0;
 const video=Math.min(8000000,total-audio);
 if(video<40000)fail('The full video cannot fit the upload limit at a usable bitrate; shorten the source clip.');
 const edge=video>=2600000?1920:video>=1200000?1280:video>=600000?960:video>=250000?640:480;
 return {audio,video,edge};
}
self.onmessage=async({data:{file,maxBytes}})=>{
 try{
  if(!(file instanceof Blob)||!file.size||file.size>LIMIT||!Number.isSafeInteger(maxBytes)||maxBytes<16384||maxBytes>32*1024*1024)fail('Video exceeds the safe source or output budget.');
  importScripts(CORE);
  const core=await self.createFFmpegCore({mainScriptUrlOrBlob:CORE+'#'+btoa(JSON.stringify({wasmURL:WASM,workerURL:''}))});
  const log=[];core.setLogger(({type,message})=>{if(log.length<4096)log.push({type,message:String(message)});});
  const fs=core.FS;fs.mkdir('/source');fs.mount(fs.filesystems.WORKERFS,{blobs:[{name:'clip',data:file}]},'/source');
  self.postMessage({progress:{stage:'probe'}});
  const input='/source/clip',output='/output.mp4',info=describe(core,input,log);
  if(info.video.width>4096||info.video.height>4096||info.video.width*info.video.height>8388608||info.duration>900)fail('Conversion safety limit: source up to 4K / 8 megapixels and 15 minutes. Already compatible files are not re-encoded.');
  let ratio=1;
  for(let attempt=0;attempt<4;attempt++){
   const {audio,video,edge}=plan(info,maxBytes,ratio);
   core.reset();log.length=0;
   let percent=-1;
   const emit=ratio=>{if(!Number.isFinite(ratio)||ratio<0)return;const next=Math.max(0,Math.min(99,Math.floor(ratio*100)));if(next<=percent)return;percent=next;self.postMessage({progress:{stage:'encode',attempt:attempt+1,percent}});};
   self.postMessage({progress:{stage:'encode',attempt:attempt+1,percent:0,width:info.video.width,height:info.video.height}});percent=0;
   core.setProgress?.(({progress,time})=>emit(Number.isFinite(time)&&time>0?time/(info.duration*1000000):progress));
   const args=['-v','error','-y','-max_alloc','67108864','-protocol_whitelist','file,pipe','-threads','1','-i',input,'-map','0:V:0','-map','0:a:0?','-sn','-dn','-filter_threads','1','-vf',"scale=w='min(iw,"+edge+")':h='min(ih,"+edge+")':force_original_aspect_ratio=decrease:force_divisible_by=2",'-c:v','libx264','-preset','veryfast','-threads','1','-pix_fmt','yuv420p','-b:v',String(video),'-maxrate',String(video),'-bufsize',String(video*2),'-fpsmax','30'];
   if(audio)args.push('-c:a','aac','-b:a',String(audio),'-ac','2');else args.push('-an');
   args.push('-movflags','+faststart',output);
   if(core.exec(...args)!==0)fail('Video conversion failed: '+log.map(x=>x.message).join(' ').slice(-400));
   core.setProgress?.(()=>{});
   const size=fs.stat(output).size;
   if(size>=maxBytes){fs.unlink(output);ratio*=Math.min(.8,maxBytes/size*.86);continue;}
   self.postMessage({progress:{stage:'check-video'}});
   const result=describe(core,output,log);
   if(result.video.codec_name!=='h264'||(info.audio&&result.audio?.codec_name!=='aac')||Math.abs(result.duration-info.duration)>Math.max(.35,info.duration*.005))fail('Converted video failed duration, video or audio validation.');
   const bytes=fs.readFile(output);
   self.postMessage({blob:new Blob([bytes],{type:'video/mp4'})});
   return;
  }
  fail('The entire converted video could not fit within the upload limit.');
 }catch(error){self.postMessage({error:String(error?.message||error)});}
};