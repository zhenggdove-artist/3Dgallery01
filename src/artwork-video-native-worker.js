// Upload-only mobile codec route: stream local Blob ranges through the
// browser codecs rather than allocate the FFmpeg WebAssembly software heap.
// The pinned module is downloaded only when an incompatible/oversize video
// is selected. Source bytes never leave this worker until the verified MP4.
const LIB='https://cdn.jsdelivr.net/npm/mediabunny@1.66.0/+esm';
const AAC='https://cdn.jsdelivr.net/npm/@mediabunny/aac-encoder@1.66.0/dist/bundles/mediabunny-aac-encoder.min.js';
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
function boundedOutput(buffer){
 const cap=buffer.byteLength;let length=0,overflow=false;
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
  // Load the known-working ESM core inside this classic dedicated worker.
  // Expose its exact registry to the optional classic AAC extension. CDN .cjs
  // is not served as executable JavaScript and cannot be used by importScripts.
  self.Mediabunny=await import(LIB);
  const {Input,BlobSource,MP4,QTFF,MATROSKA,WEBM,MPEG_TS,OGG,Output,Mp4OutputFormat,StreamTarget,Conversion}=self.Mediabunny;
  const formats=[MP4,QTFF,MATROSKA,WEBM,MPEG_TS,OGG];
  const source=blob=>new Input({formats,source:new BlobSource(blob,{maxCacheSize:2*1024*1024})});
  phase='source metadata';input=source(file);
  const video=await input.getPrimaryVideoTrack(),audio=await input.getPrimaryAudioTrack();
  if(!video)fail('No decodable video track was found.');
  const [width,height,cw,ch,duration]=await Promise.all([video.getDisplayWidth(),video.getDisplayHeight(),video.getCodedWidth(),video.getCodedHeight(),input.computeDuration([video,...(audio?[audio]:[])])]);
  if(!Number.isFinite(duration)||duration<=0||duration>900||!width||!height||!cw||!ch||cw>4096||ch>4096||cw*ch>8388608)fail('Conversion safety limit: source up to 4K / 8 megapixels and 15 minutes.');
  progress('probe',{width,height,durationMs:Math.round(duration*1000)});
  const videoCodec=await video.getCodec(),audioCodec=audio?await audio.getCodec():null;
  const codecCodes=['avc','hevc','vp8','vp9','av1','aac','opus','mp3','pcm-s16','pcm-s16le'];
  progress('codec',{videoCodec:codecCodes.indexOf(videoCodec)+1,audioCodec:codecCodes.indexOf(audioCodec)+1,hasAudio:Number(!!audio)});
  let ratio=1,audioExtension=false,copyAudio=audioCodec==='aac',copyVideo=videoCodec==='avc'&&file.size<maxBytes&&width<=3840&&height<=2160;
  // Exactly one output buffer per upload; failed configurations cannot
  // accumulate a new 8/32 MiB allocation for each retry.
  const buffer=new Uint8Array(maxBytes);let frameRate;
  for(let attempt=1;attempt<=5;attempt++){
   const p=plan(duration,!!audio,maxBytes,ratio),scale=Math.min(1,p.edge/Math.max(width,height));
   const w=Math.max(2,Math.floor(width*scale/2)*2),h=Math.max(2,Math.floor(height*scale/2)*2);
   if(attempt>1)buffer.fill(0);
   const bounded=boundedOutput(buffer);
   const output=new Output({format:new Mp4OutputFormat({fastStart:false}),target:new StreamTarget(bounded.writable)});
   phase='codec configuration';
   // Avoid forcing AAC re-encoding on iOS when the original AAC packets can
   // be copied. Preserve A/V sync; allow only small codec priming shifts.
   const conversion=await Conversion.init({input,output,tracks:'primary',copy:{shiftTolerance:.15},video:copyVideo?{codec:'avc'}:{codec:'avc',bitrate:p.video,width:w,height:h,fit:'contain',hardwareAcceleration:'no-preference',forceTranscode:true,frameRate:(frameRate??=Math.min(30,Math.max(1,(await video.computePacketStats(60)).averagePacketRate||30)))},audio:copyAudio?{codec:'aac'}:{codec:'aac',bitrate:p.audio||96000,numberOfChannels:2,sampleRate:44100},tags:{}});
   const missingVideo=!conversion.utilizedTracks.includes(video),missingAudio=!!audio&&!conversion.utilizedTracks.includes(audio);
   if(!conversion.isValid||missingVideo||missingAudio){
    const reasons=['unknown_source_codec','undecodable_source_codec','no_encodable_target_codec','cannot_copy','unknown_maximum_packet_count'];
    const vd=conversion.discardedTracks.find(d=>d.track===video),ad=conversion.discardedTracks.find(d=>d.track===audio);
    progress('codec-rejected',{videoReason:reasons.indexOf(vd?.reason)+1,audioReason:reasons.indexOf(ad?.reason)+1,attempt});
    // Retry only a different viable configuration, never the same discarded tracks.
    if(missingVideo&&copyVideo){copyVideo=false;continue;}
    if(missingVideo&&vd?.reason==='no_encodable_target_codec'&&attempt<4){ratio*=.5;continue;}
    if(missingAudio&&copyAudio){copyAudio=false;continue;}
    if(missingAudio&&ad?.reason==='no_encodable_target_codec'&&!audioExtension){
     // Small AAC-only encoder, not the large FFmpeg video WASM heap.
     importScripts(AAC);self.MediabunnyAacEncoder.registerAacEncoder();audioExtension=true;continue;
    }
    fail('Video codec configuration rejected: '+[missingVideo?'video '+(vd?.reason||'unavailable'):null,missingAudio?'audio '+(ad?.reason||'unavailable'):null].filter(Boolean).join('; '));
   }
   let percent=-1;
   const emit=value=>{if(!Number.isFinite(value)||value<0)return;const n=Math.max(0,Math.min(99,Math.floor(value*100)));if(n<=percent)return;percent=n;progress('encode',{attempt,percent:n,width:w,height:h});};
   emit(0);conversion.onProgress=emit;
   phase='encoding';
   try{await conversion.execute();}catch(error){await conversion.cancel().catch(()=>{});if(!bounded.overflow)throw error;copyVideo=false;ratio*=.65;if(attempt>=3)copyAudio=false;continue;}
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