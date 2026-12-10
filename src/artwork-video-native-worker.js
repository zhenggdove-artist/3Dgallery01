// Upload-only mobile codec route: stream local Blob ranges through the
// browser codecs rather than allocate the FFmpeg WebAssembly software heap.
// The pinned module is downloaded only when an incompatible/oversize video
// is selected. Source bytes never leave this worker until the verified MP4.
const LIB='https://cdn.jsdelivr.net/npm/mediabunny@1.66.0/+esm';
const LIMIT=128*1024*1024;
const fail=message=>{throw Error(message);};
const progress=(stage,extra={})=>self.postMessage({progress:{stage,...extra}});
function plan(duration,hasAudio,maxBytes,ratio){
 const total=Math.floor(maxBytes*8*.82/duration*ratio);
 const audio=hasAudio?Math.max(24000,Math.min(96000,Math.floor(total*.25/1000)*1000)):0;
 const video=Math.min(8000000,total-audio);
 if(video<40000)fail('The full video cannot fit the upload limit at a usable bitrate; shorten the source clip.');
 const edge=video>=2600000?1920:video>=1200000?1280:video>=600000?960:video>=250000?640:480;
 return {audio,video,edge};
}
// A fixed output budget is enforced before every write, not after allocating
// an arbitrarily large output. Random access is needed for MP4 box headers.
function boundedOutput(cap){
 const buffer=new Uint8Array(cap);let length=0,overflow=false;
 const writable=new WritableStream({write({data,position}){
  if(!Number.isSafeInteger(position)||position<0||position+data.byteLength>=cap){overflow=true;throw Error('Video exceeded the output byte budget');}
  buffer.set(data,position);length=Math.max(length,position+data.byteLength);
 }});
 return {writable,get overflow(){return overflow;},blob:()=>new Blob([buffer.subarray(0,length)],{type:'video/mp4'})};
}
self.onmessage=async({data:{file,maxBytes}})=>{
 let input,phase='initialization';
 try{
  if(!(file instanceof Blob)||!file.size||file.size>LIMIT||!Number.isSafeInteger(maxBytes)||maxBytes<16384||maxBytes>32*1024*1024)fail('Video exceeds the safe source or output budget.');
  if(typeof VideoEncoder!=='function'||typeof VideoDecoder!=='function')fail('This mobile browser cannot safely convert this video. Use a compatible MP4 or a desktop browser.');
  const {Input,BlobSource,MP4,QTFF,MATROSKA,WEBM,MPEG_TS,OGG,Output,Mp4OutputFormat,StreamTarget,Conversion}=await import(LIB);
  const formats=[MP4,QTFF,MATROSKA,WEBM,MPEG_TS,OGG];
  const source=blob=>new Input({formats,source:new BlobSource(blob,{maxCacheSize:2*1024*1024})});
  phase='source metadata';input=source(file);
  const video=await input.getPrimaryVideoTrack(),audio=await input.getPrimaryAudioTrack();
  if(!video)fail('No decodable video track was found.');
  const [width,height,cw,ch,duration]=await Promise.all([video.getDisplayWidth(),video.getDisplayHeight(),video.getCodedWidth(),video.getCodedHeight(),input.computeDuration([video,...(audio?[audio]:[])])]);
  if(!Number.isFinite(duration)||duration<=0||duration>900||!width||!height||!cw||!ch||cw>4096||ch>4096||cw*ch>8388608)fail('Conversion safety limit: source up to 4K / 8 megapixels and 15 minutes.');
  progress('probe',{width,height,durationMs:Math.round(duration*1000)});
  let ratio=1;
  for(let attempt=1;attempt<=4;attempt++){
   const p=plan(duration,!!audio,maxBytes,ratio),scale=Math.min(1,p.edge/Math.max(width,height));
   const w=Math.max(2,Math.floor(width*scale/2)*2),h=Math.max(2,Math.floor(height*scale/2)*2);
   const bounded=boundedOutput(maxBytes);
   const output=new Output({format:new Mp4OutputFormat({fastStart:false}),target:new StreamTarget(bounded.writable)});
   phase='codec configuration';
   const conversion=await Conversion.init({input,output,tracks:'primary',video:{codec:'avc',bitrate:p.video,width:w,height:h,fit:'contain',hardwareAcceleration:'no-preference',forceTranscode:true},audio:{codec:'aac',bitrate:p.audio||96000,numberOfChannels:2},tags:{}});
   // Never silently drop the original primary audio or video track.
   if(!conversion.isValid||!conversion.utilizedTracks.includes(video)||(audio&&!conversion.utilizedTracks.includes(audio)))fail('This mobile browser cannot safely convert the video or its audio codec. Use a desktop browser.');
   let percent=-1;
   const emit=value=>{if(!Number.isFinite(value)||value<0)return;const n=Math.max(0,Math.min(99,Math.floor(value*100)));if(n<=percent)return;percent=n;progress('encode',{attempt,percent:n,width:w,height:h});};
   emit(0);conversion.onProgress=emit;
   phase='encoding';
   try{await conversion.execute();}catch(error){if(!bounded.overflow)throw error;await conversion.cancel().catch(()=>{});ratio*=.65;continue;}
   const blob=bounded.blob();
   progress('check-video');
   phase='output validation';
   const check=source(blob);
   try{
    const v=await check.getPrimaryVideoTrack(),a=await check.getPrimaryAudioTrack(),d=await check.computeDuration();
    if(!v||await v.getCodec()!=='avc'||(audio&&(!a||await a.getCodec()!=='aac'))||!Number.isFinite(d)||Math.abs(d-duration)>Math.max(.35,duration*.005))fail('Converted video failed duration, video or audio validation.');
   }finally{check.dispose();}
   self.postMessage({blob});return;
  }
  fail('The entire converted video could not fit within the upload limit.');
 }catch(error){self.postMessage({error:'Native video '+phase+': '+String(error?.message||error)});}
 finally{input?.dispose();}
};