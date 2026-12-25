import {useStablePaintPixels} from './paint-texture-source.js';
import * as THREE from 'three';
import {stepParkedVideoFrameArchive,forgetStaticTexture} from './static-texture-archive.js';
import {registerRenderOwner,releaseWearable} from './shared-render-resources.js';
// The live media surface must never be imported by the WebGL renderer.
// Prefer a transferable VideoFrame and off-thread sRGB RGBA extraction.
// The render loop only swaps an already completed native-resolution buffer.
export const artworkVideoOwners=new WeakMap();
let worker=null,serial=0,owners=0,workerUnavailable=false,workerScratchAt=null;
const jobs=new Map();let nativeBitmapPending=0;
// One partial archive globally; never hold speculative compressed frames for
// several videos. It lives in the existing retirement lane, not a new timer.
let parkedArchiveOwner=null;
function cancelParkedArchive(s){if(parkedArchiveOwner===s){s.parkedArchiveWork=null;parkedArchiveOwner=null;}}
// One extraction lane for the one shared scratch/worker. Queue only owner
// metadata, never a captured native frame or bitmap. No timer-based FPS cap.
const extractionQueue=[];let activeExtractions=0,peakExtractions=0,cancelledExtractions=0;
// Canvas2D readback is synchronous after the asynchronous source capture.
// One scratch surface is enough for every fallback video, and returned RGBA
// arrays own their pixels. Never share the displayed textures or decoder.
const fallbackScratch={canvas:null,ctx:null,row:null,lastUsed:null};
function clearFallbackScratch(){
 const s=fallbackScratch;if(s.canvas)s.canvas.width=s.canvas.height=0;
 s.canvas=s.ctx=s.row=null;s.lastUsed=null;
}
export function videoScratchDiagnostics(){
 const s=fallbackScratch;return {fallbackBytes:(s.canvas?.width||0)*(s.canvas?.height||0)*4+(s.row?.byteLength||0),workerJobs:jobs.size,videoOwners:owners,queuedExtractions:extractionQueue.length,activeExtractions,peakExtractions,cancelledExtractions,nativeBitmapPending};
}
function stopWorker(error){
 const old=worker;worker=null;workerScratchAt=null;
 if(old){old.onmessage=old.onerror=old.onmessageerror=null;old.terminate();}
 for(const job of jobs.values()){clearTimeout(job.timer);job.reject(error);}
 jobs.clear();
}
function frameWorker(){
 if(workerUnavailable||typeof Worker!=='function'||typeof OffscreenCanvas!=='function')return null;
 if(worker)return worker;
 try{
  const url=new URL('./artwork-video-frame-worker.js',import.meta.url);url.search=new URL(import.meta.url).search;
  const instance=worker=new Worker(url,{type:'module'});
  instance.onmessage=({data})=>{if(worker!==instance)return;const job=jobs.get(data.id);if(!job)return;jobs.delete(data.id);clearTimeout(job.timer);if(data.error)job.reject(Error(data.error));else job.resolve(new Uint8Array(data.pixels));};
  instance.onerror=()=>{if(worker!==instance)return;workerUnavailable=true;stopWorker(Error('Video frame worker unavailable'));};
  instance.onmessageerror=()=>{if(worker!==instance)return;workerUnavailable=true;stopWorker(Error('Video frame worker message failed'));};
  return worker;
 }catch{workerUnavailable=true;return null;}
}
function captureBitmap(video){
 if(typeof createImageBitmap!=='function')return Promise.reject(Error('ImageBitmap unavailable'));
 // A JS timeout cannot cancel a native capture. Keep the single shared
 // native lane occupied until the real promise settles, including after a
 // timeout. Other videos use the existing direct Canvas2D fallback instead
 // of accumulating unresolved full-size native frame allocations.
 if(nativeBitmapPending)return Promise.reject(Error('Previous ImageBitmap capture still pending'));
 nativeBitmapPending++;
 return new Promise((resolve,reject)=>{
  let done=false;const timer=setTimeout(()=>{done=true;reject(Error('ImageBitmap capture timed out'));},5000);
  Promise.resolve().then(()=>createImageBitmap(video)).then(bitmap=>{nativeBitmapPending--;if(done){bitmap.close();return;}done=true;clearTimeout(timer);resolve(bitmap);},error=>{nativeBitmapPending--;if(done)return;done=true;clearTimeout(timer);reject(error);});
 });
}
function postFrame(w,source,width,height){
 if(w!==worker){source.close?.();return Promise.reject(Error('Video worker retired'));}
 const id=++serial;workerScratchAt=performance.now();
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{jobs.delete(id);reject(Error('Video frame worker timed out'));if(w===worker){workerUnavailable=true;stopWorker(Error('Video frame worker timed out'));}},5000);
  jobs.set(id,{resolve,reject,timer});
  try{w.postMessage({id,source,width,height},[source]);}
  catch(error){jobs.delete(id);clearTimeout(timer);source.close?.();reject(error);}
 });
}
const captureObsolete=(s,generation)=>s.disposed||s.initCurrent?.()===false||(generation!==undefined&&(!s.copyVisible||s.generation!==generation));
async function workerPixels(s,width,height,generation){
 const w=frameWorker();if(!w)throw Error('Offscreen worker unavailable');
 if(s.sourceKind!=='bitmap'&&typeof VideoFrame==='function'){
  try{const pixels=await postFrame(w,new VideoFrame(s.video),width,height);s.sourceKind='videoFrame';return pixels;}catch(error){if(captureObsolete(s,generation)||w!==worker)throw error;s.sourceKind='bitmap';}
 }
 const source=await captureBitmap(s.video);if(captureObsolete(s,generation)){source.close();throw Error('Video frame superseded');}
 const pixels=await postFrame(w,source,width,height);s.sourceKind='bitmap';return pixels;
}
export function flipVideoRows(pixels,width,height,scratch=null){
 const stride=width*4,row=scratch?.length===stride?scratch:new Uint8Array(stride);
 for(let y=0;y<Math.floor(height/2);y++){const a=y*stride,b=(height-1-y)*stride;row.set(pixels.subarray(a,a+stride));pixels.copyWithin(a,b,b+stride);pixels.set(row,b);}
 return new Uint8Array(pixels.buffer,pixels.byteOffset,pixels.byteLength);
}
// Fallback for older browsers: capture asynchronously when possible, and
// execute any Canvas2D work in a separate task, never inside arena.render.
async function fallbackPixels(s,width,height,generation){
 if(captureObsolete(s,generation))throw Error('Video frame superseded');
 let bitmap=null;
 // On Apple WebKit the fallback canvas already reads the decoded video.
 // Avoid a second full-resolution native ImageBitmap alongside that canvas.
 if(!useStablePaintPixels()&&typeof createImageBitmap==='function'){try{bitmap=await captureBitmap(s.video);}catch{}}
 try{
  await new Promise(resolve=>setTimeout(resolve,0));
  if(captureObsolete(s,generation))throw Error('Video frame superseded');
  const scratch=fallbackScratch,canvas=scratch.canvas??=document.createElement('canvas');
  // Reuse a backing surface whenever the requested rectangle fits. V208's
  // exact-size resizing recreated it every time unequal videos alternated.
  // Zero one dimension first to avoid an intermediate oversized allocation.
  if(canvas.width<width||canvas.height<height){
   const w=Math.max(canvas.width,width),h=Math.max(canvas.height,height);
   // Bound extra scratch to 25% of the larger native frame. Avoid alternating
   // reallocations for fitting mixed sizes without retaining huge surfaces.
   const fit=w*h<=1.25*Math.max(width*height,canvas.width*canvas.height);
   canvas.width=0;canvas.height=fit?h:height;canvas.width=fit?w:width;
  }
  const ctx=scratch.ctx??=canvas.getContext('2d',{alpha:true,willReadFrequently:true});
  if(!ctx)throw Error('Video fallback canvas unavailable');
  scratch.lastUsed=performance.now();
  // Draw directly in the DataTexture's existing bottom-up row order.
  // Integer reflection preserves the native dimensions and avoids a full RGBA
  // row-swap pass. Retain the old CPU path for contexts without setTransform.
  const reflected=typeof ctx.setTransform==='function';
  ctx.globalCompositeOperation='copy';
  if(reflected)ctx.setTransform(1,0,0,-1,0,height);
  ctx.drawImage(bitmap||s.video,0,0,width,height);
  bitmap?.close();bitmap=null;
  const pixels=ctx.getImageData(0,0,width,height).data;
  if(reflected){scratch.row=null;return new Uint8Array(pixels.buffer,pixels.byteOffset,pixels.byteLength);}
  if(scratch.row?.length!==width*4)scratch.row=new Uint8Array(width*4);
  return flipVideoRows(pixels,width,height,scratch.row);
 }finally{bitmap?.close();}
}
async function readPixelsNow(s,width,height,generation){
 if(s.route!=='fallback'){
  try{const pixels=await workerPixels(s,width,height,generation);s.route='worker';return pixels;}
  catch(error){if(captureObsolete(s,generation))throw error;s.route='fallback';}
 }
 return fallbackPixels(s,width,height,generation);
}
function drainExtractions(){
 if(activeExtractions||!extractionQueue.length)return;
 const job=extractionQueue.shift();activeExtractions++;peakExtractions=Math.max(peakExtractions,activeExtractions);
 Promise.resolve().then(()=>{if(captureObsolete(job.s,job.generation))throw Error('Video frame superseded');return readPixelsNow(job.s,job.width,job.height,job.generation);}).then(job.resolve,job.reject).finally(()=>{activeExtractions--;drainExtractions();});
}
function cancelQueuedExtractions(s){
 // A hidden/deleted owner must not be retained behind another decoder's
 // native promise. Cancel metadata jobs only; never interrupt live pixels.
 for(let i=extractionQueue.length-1;i>=0;i--)if(extractionQueue[i].s===s){const [job]=extractionQueue.splice(i,1);cancelledExtractions++;job.reject(Error('Video frame superseded'));}
}
function readPixels(s,width,height,generation){
 return new Promise((resolve,reject)=>{extractionQueue.push({s,width,height,generation,resolve,reject});drainExtractions();});
}
export async function createArtworkVideo(root,video,read=readPixels,isCurrent=()=>true){
 const state={video,width:video.videoWidth,height:video.videoHeight,canvas:null,ctx:null,texture:null,wanted:false,copyVisible:false,request:null,playPending:null,capture:null,ready:null,generation:0,dirty:false,decoded:false,lastFrame:null,lastTime:null,retryAt:0,disposed:false,gpuDormant:false,copies:0,copyFailures:0,maxCopyMs:0,error:null,route:'auto',read,initCurrent:isCurrent};
 // Keep the original URL lease until the artwork is disposed. Detaching a
 // paused source lets the browser reclaim decoder surfaces independently
 // of the last full-resolution RGBA frame used by the gallery.
 if(video.src)state.mobileSource=video.src;
 owners++;registerRenderOwner(state,'video');artworkVideoOwners.set(root,state);
 try{
  if(!Number.isSafeInteger(state.width)||!Number.isSafeInteger(state.height)||state.width<=0||state.height<=0||!Number.isSafeInteger(state.width*state.height*4)||!isCurrent())throw Error('Video first frame context interrupted');
  const pixels=await read(state,state.width,state.height);
  if(captureObsolete(state)||video.videoWidth!==state.width||video.videoHeight!==state.height||pixels?.byteLength!==state.width*state.height*4)throw Error('Video first frame context interrupted');
  state.initCurrent=null;
  const texture=new THREE.DataTexture(pixels,state.width,state.height,THREE.RGBAFormat,THREE.UnsignedByteType);
  texture.colorSpace=THREE.SRGBColorSpace;texture.flipY=false;texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
  texture.userData.templeArtworkVideo=true;state.texture=texture;state.copies=1;state.lastTime=video.currentTime;state.lastFrame=video.getVideoPlaybackQuality?.().totalVideoFrames??null;return texture;
 }catch(error){releaseArtworkVideo(root);throw error;}
}
function cancelFrame(s){if(s.request!==null){try{s.video.cancelVideoFrameCallback?.(s.request);}catch{}s.request=null;}}
function observeFrame(s){
 if(s.disposed||!s.wanted||!s.copyVisible||s.request!==null||typeof s.video.requestVideoFrameCallback!=='function')return;
 try{s.request=s.video.requestVideoFrameCallback(()=>{s.request=null;if(s.disposed||!s.wanted||!s.copyVisible)return;s.dirty=true;s.decoded=true;scheduleCapture(s);observeFrame(s);});}
 catch{s.callbackFailed=true;}
}
// One source/gain per opted-in video, sharing the game's audio context.
export function artworkVideoGain(distanceSquared,radius,volume){
 if(!(radius>0)||!(volume>0)||distanceSquared>=radius*radius)return 0;
 const t=1-Math.sqrt(Math.max(0,distanceSquared))/radius;
 return Math.min(1,Math.max(0,volume))*t*t*(3-2*t);
}
// Cache stable coordinates and GM controls. An idle player near an idle
// exhibit does not perform another distance calculation or gain write.
export function sampleArtworkVideoAudio(s,listener,x,y,z,radius,volume){
 const lx=listener.x,ly=listener.y,lz=listener.z;
 if(s.audioX===x&&s.audioY===y&&s.audioZ===z&&s.listenerX===lx&&s.listenerY===ly&&s.listenerZ===lz&&s.audioRadius===radius&&s.audioVolume===volume)return s.desiredAudio;
 s.audioX=x;s.audioY=y;s.audioZ=z;s.listenerX=lx;s.listenerY=ly;s.listenerZ=lz;s.audioRadius=radius;s.audioVolume=volume;
 s.desiredAudio=artworkVideoGain((lx-x)**2+(ly-y)**2+(lz-z)**2,radius,volume);
 s.audioDistanceSamples=(s.audioDistanceSamples||0)+1;
 return s.desiredAudio;
}
export function setArtworkVideoAudio(s,gain,audio){
 if(!s||s.disposed)return false;
 gain=Math.round(Math.max(0,Math.min(1,gain))*1000)/1000;
 const ctx=audio?.context;
 if(gain>0&&!s.audioGain&&!s.audioError&&ctx?.state==='running'&&audio.master){
  try{
   const node=ctx.createGain();node.gain.value=0;
   const source=ctx.createMediaElementSource(s.video);
   source.connect(node);node.connect(audio.master);
   s.audioSource=source;s.audioGain=node;s.audioLevel=0;
  }catch(error){s.audioError=String(error.message||error);}
 }
 if(!s.audioGain){if(!s.video.muted)s.video.muted=true;return false;}
 if(gain!==s.audioLevel){s.audioGain.gain.setTargetAtTime(gain,ctx.currentTime,.06);s.audioLevel=gain;}
 if(s.video.muted&&!s.unlockAudio&&gain>0)s.video.muted=false;
 return gain>0;
}
// Only parked, inactive decoders may drop their shared encoded Blob lease.
// CacheStorage retains the immutable original and the DataTexture retains the
// exact frame. Active/visible playback never waits for pressure reclamation.
export function releaseParkedArtworkVideoSource(s){
 if(!s?.parked||s.disposed||s.wanted||s.audible||!s.cachedSource?.lease)return false;
 const lease=s.cachedSource.lease;s.cachedSource.lease=null;
 s.mobileSource=null;lease.release();return true;
}
function cancelSourceRequest(s){
 const request=s.sourceRequest;if(request){s.sourceRequest=null;request.abort();}
}
function requestParkedSource(s){
 if(s.sourceRequest||!s.cachedSource)return;
 const controller=new AbortController(),generation=s.generation;s.sourceRequest=controller;
 const valid=()=>s.sourceRequest===controller&&!controller.signal.aborted&&!s.disposed&&s.wanted&&s.parked&&s.generation===generation;
 s.cachedSource.open(controller.signal).then(lease=>{
  if(!valid()){lease.release();return;}
  s.cachedSource.lease=lease;s.mobileSource=lease.url;attachSource(s);
  setArtworkVideoPlaying(s,true,performance.now());
 },()=>{if(valid())s.retryAt=performance.now()+1000;}).finally(()=>{if(s.sourceRequest===controller)s.sourceRequest=null;});
}
export function parkArtworkVideo(s){
 if(!s?.mobileSource||s.parked||s.disposed||s.wanted||s.audible)return false;
 const v=s.video;
 if(v.readyState>=2&&!v.seeking)s.resumeAt=v.currentTime;
 s.parked=true;s.generation++;s.ready=null;s.playPending=null;
 cancelFrame(s);cancelQueuedExtractions(s);
 v.onloadedmetadata=null;v.pause();v.removeAttribute('src');v.load();
 return true;
}
function attachSource(s){
 const v=s.video;if(s.parked)s.reattached=false;s.parked=false;s.dirty=true;s.decoded=true;
 v.onloadedmetadata=()=>{
  v.onloadedmetadata=null;
  if(!s.disposed&&!s.parked&&s.resumeAt>0&&s.resumeAt<v.duration){
   try{v.currentTime=s.resumeAt;}catch{}
  }
 };
 v.src=s.mobileSource;
}
function retryMuted(s,error){
 if(error?.name!=='NotAllowedError'||s.video.muted)return false;
 s.video.muted=true;
 if(!s.unlockAudio&&s.audioGain&&globalThis.document?.addEventListener){
  s.unlockAudio=()=>{
   s.unlockAudio=null;
   if(!s.disposed&&s.wanted&&s.audioLevel>0)s.video.muted=false;
  };
  document.addEventListener('pointerdown',s.unlockAudio,{once:true,capture:true});
 }
 return true;
}
export function setArtworkVideoPlaying(s,wanted,now){
 if(!s||s.disposed)return;const v=s.video;
 if(!wanted){
  cancelSourceRequest(s);
  if(s.wanted||!v.paused){s.wanted=false;cancelFrame(s);v.pause();}
  if(s.mobileSource&&!s.parked){
   s.idleAt??=now;
   if(globalThis.document?.hidden||now-s.idleAt>=1800)parkArtworkVideo(s);
  }
  return;
 }
 s.idleAt=null;cancelParkedArchive(s);
 if(!s.wanted){s.wanted=true;s.dirty=true;}
 if(now<s.retryAt)return;
 if(s.parked){if(!s.mobileSource){requestParkedSource(s);return;}attachSource(s);}
 if(s.playPending||!v.paused)return;
 let result;try{result=v.play();}catch(error){s.retryAt=now+(retryMuted(s,error)?0:1000);return;}
 const pending=Promise.resolve(result);s.playPending=pending;
 pending.then(()=>{if(s.disposed||!s.wanted)v.pause();else if(s.playPending===pending)s.reattached=false;},error=>{
  if(s.playPending!==pending||s.disposed||!s.wanted)return;
  if(retryMuted(s,error))return;
  s.retryAt=performance.now()+1000;
  if(v.error&&s.mobileSource&&!s.reattached){s.reattached=true;attachSource(s);}
 }).finally(()=>{if(s.playPending===pending)s.playPending=null;});
}
// One asynchronous extraction and one completed frame per artwork maximum.
// No frame rate or resolution limit; obsolete frames are never queued.
function scheduleCapture(s){
 if(s.disposed||s.parked||s.video.seeking||!s.copyVisible||s.capture||s.ready||!s.dirty||s.video.readyState<2)return;
 const v=s.video,decoded=s.decoded,width=v.videoWidth,height=v.videoHeight,time=v.currentTime,frame=v.getVideoPlaybackQuality?.().totalVideoFrames??null;
 s.dirty=false;s.decoded=false;
 if(!width||!height||(!decoded&&width===s.width&&height===s.height&&time===s.lastTime&&(frame===null||frame===s.lastFrame)))return;
 const start=performance.now(),generation=s.generation;
 // Defer even the transferable-frame construction out of the render call.
 const task=new Promise(resolve=>setTimeout(resolve,0)).then(()=>{if(captureObsolete(s,generation))return null;return s.read(s,width,height,generation);});
 s.capture=task;
 task.then(pixels=>{
  if(!pixels||s.disposed||!s.copyVisible||generation!==s.generation)return;
  if(pixels.byteLength!==width*height*4)throw Error('Unexpected video frame dimensions');
  s.ready={pixels,width,height};s.lastTime=time;s.lastFrame=frame;s.error=null;
 },error=>{if(!captureObsolete(s,generation)){s.copyFailures++;s.error=String(error.message||error);}}).catch(error=>{if(!captureObsolete(s,generation)){s.copyFailures++;s.error=String(error.message||error);}}).finally(()=>{
  s.maxCopyMs=Math.max(s.maxCopyMs,performance.now()-start);if(s.capture===task)s.capture=null;
 });
}
export function updateArtworkVideoFrame(s,visible,manager=null){
 if(!s||s.disposed)return false;const was=s.copyVisible;s.copyVisible=visible;
 if(!visible){if(was||s.request!==null)cancelFrame(s);if(was){s.generation++;s.ready=null;s.lastTime=null;s.lastFrame=null;cancelQueuedExtractions(s);}return false;}
 manager?.cancelSceneRetirement?.(s);cancelParkedArchive(s);s.parkedArchiveTried=false;s.scratchFarSince=null;s.textureFarSince=null;
 if(!was){s.dirty=true;if(s.generation)s.decoded=true;}
 const v=s.video;if(s.wanted)observeFrame(s);else cancelFrame(s);
 // Some decoders stop delivering frame callbacks after a seek or a
 // background/foreground transition. A moving clock with no fresh copy
 // can still supply the current frame through the existing single lane.
 const stalled=s.wanted&&s.mobileSource&&!s.parked&&!s.capture&&!s.ready&&
  s.lastTime!=null&&Math.abs(v.currentTime-s.lastTime)>.25;
 if(v.readyState>=2&&(stalled||typeof v.requestVideoFrameCallback!=='function'||s.callbackFailed)){
  const frame=v.getVideoPlaybackQuality?.().totalVideoFrames??null,time=v.currentTime;
  if(s.wanted&&(stalled||(frame!==null&&frame>0?frame!==s.lastFrame:time!==s.lastTime)))s.dirty=true;
 }
 // The render loop is the consumer: while GPU submission is backpressured,
 // retain a single ready frame rather than repeatedly allocating replacements
 // which can never be presented. Resume immediately when consumed.
 if(s.gpuDormant){s.gpuDormant=false;s.texture.needsUpdate=true;manager?.recordWake('videoTexture');}
 const ready=s.ready;
 if(ready){
  s.ready=null;
  if(ready.width!==s.width||ready.height!==s.height){s.texture.dispose();s.width=ready.width;s.height=ready.height;}
  const image=s.texture.image;image.data=ready.pixels;image.width=s.width;image.height=s.height;s.texture.needsUpdate=true;s.copies++;
 }
 scheduleCapture(s);return !!ready;
}
// A region jump may need both the old and new full-resolution video
// textures in the same frame. Release only confirmed invisible, distant
// outgoing GPU allocations. Retained native pixels are unchanged.
export function retireOutgoingArtworkVideoTexture(s){
 if(!s||s.disposed||s.copyVisible||s.capture||!s.texture||s.gpuDormant)return false;
 s.texture.dispose();s.gpuDormant=true;return true;
}
// Retire only redundant extraction scratch and invisible GPU allocations,
// never the retained native pixels, decoder clock or visible GPU texture.
export function retireArtworkVideoScratch(s,now,manager,textureFar=true,coldMs=15000){
 if(!s||s.disposed||s.copyVisible){if(s){cancelParkedArchive(s);s.scratchFarSince=s.textureFarSince=null;}return false;}
 if(!textureFar||coldMs>5000)cancelParkedArchive(s);
 if(s.scratchFarSince==null)s.scratchFarSince=now;
 if(textureFar){if(s.textureFarSince==null)s.textureFarSince=now;}
 else{s.textureFarSince=null;if(manager?.sceneRetirements?.get(s)?.kind==='videoTexture')manager.cancelSceneRetirement(s);}
 if(s.capture||now-s.scratchFarSince<coldMs)return false;
 if(s.canvas){
  if(manager?.deferSceneRetirement&&manager.renewSceneRetirement?.(s,'videoScratch'))return false;
  const retire=()=>{s.canvas.width=s.canvas.height=0;s.canvas=null;s.ctx=null;};
  if(manager?.deferSceneRetirement){manager.queueSceneRetirement(s,'videoScratch',retire,()=>!s.disposed&&!s.copyVisible&&!s.capture&&!!s.canvas);return false;}
  if(manager)return manager.retire('videoScratch',retire);
  retire();return true;
 }
 // Identical to image residency: release only an invisible GPU allocation.
 // Keep native pixels and playback clock; the next visible draw reuploads.
 if(!textureFar||now-s.textureFarSince<coldMs||!s.texture){cancelParkedArchive(s);return false;}
 if(s.gpuDormant){
  // Pressure-only, already parked decoder and GPU handle. Retain precisely
  // the last native RGBA frame, but in lossless compressed backing. Do not
  // compete with visible video extraction or add a second maintenance loop.
  if(coldMs>5000||!s.parked||s.wanted||s.audible||s.parkedArchiveTried){cancelParkedArchive(s);return false;}
  if(parkedArchiveOwner&&parkedArchiveOwner!==s)return false;
  const valid=()=>!s.disposed&&!s.copyVisible&&!s.capture&&!s.wanted&&!s.audible&&s.parked&&s.gpuDormant&&s.textureFarSince!=null;
  const step=()=>{if(!valid()){cancelParkedArchive(s);return;}parkedArchiveOwner=s;
   const result=stepParkedVideoFrameArchive(s.texture,s.parkedArchiveWork);
   if(result.done){s.parkedArchiveTried=true;cancelParkedArchive(s);if(result.saved)globalThis.templeIphoneDiag?.rare('video-frame-archived',result.saved,s.width,s.height);}
   else s.parkedArchiveWork=result.work;
  };
  if(manager?.deferSceneRetirement){if(!manager.renewSceneRetirement?.(s,'videoFrameArchive'))manager.queueSceneRetirement(s,'videoFrameArchive',step,valid);return false;}
  if(manager)return manager.retire('videoFrameArchive',step);
  return false;
 }
 if(manager?.deferSceneRetirement&&manager.renewSceneRetirement?.(s,'videoTexture'))return false;
 const retire=()=>{s.texture.dispose();s.gpuDormant=true;};
 if(manager?.deferSceneRetirement){manager.queueSceneRetirement(s,'videoTexture',retire,()=>!s.disposed&&!s.copyVisible&&!s.capture&&!s.gpuDormant&&s.textureFarSince!=null&&!!s.texture);return false;}
 if(manager)return manager.retire('videoTexture',retire);
 retire();return true;
}
export function retireVideoWorkerScratch(now,manager){
 let retired=false;
 if(activeExtractions||extractionQueue.length)return false;
 if(fallbackScratch.lastUsed!=null&&now-fallbackScratch.lastUsed>=15000){
  if(manager)retired=manager.retire('videoFallbackScratch',clearFallbackScratch);
  else{clearFallbackScratch();retired=true;}
 }
 if(worker&&jobs.size===0&&workerScratchAt!=null&&now-workerScratchAt>=15000){
  const retire=()=>{worker.postMessage({retireScratch:true});workerScratchAt=null;};
  if(manager)retired=manager.retire('videoWorkerScratch',retire)||retired;
  else{retire();retired=true;}
 }
 return retired;
}
export function releaseArtworkVideo(root){
 const s=artworkVideoOwners.get(root);if(!s)return null;
 artworkVideoOwners.delete(root);
 releaseWearable(s,()=>{
  if(s.unlockAudio)document.removeEventListener('pointerdown',s.unlockAudio,true);
  cancelSourceRequest(s);s.cachedSource?.lease?.release();s.cachedSource=null;
  s.video.onloadedmetadata=null;s.mobileSource=null;s.unlockAudio=null;
  s.disposed=true;s.wanted=false;cancelFrame(s);cancelQueuedExtractions(s);s.video.pause();s.ready=null;
  s.audioSource?.disconnect();s.audioGain?.disconnect();s.audioSource=s.audioGain=null;s.video.muted=true;
  cancelParkedArchive(s);if(s.texture)forgetStaticTexture(s.texture);
  s.texture?.dispose();if(s.texture)s.texture.image={data:null,width:0,height:0};
  if(s.canvas)s.canvas.width=s.canvas.height=0;s.canvas=null;s.ctx=null;
  if(--owners===0){stopWorker(Error('No remaining video artworks'));clearFallbackScratch();workerUnavailable=false;}
 });
 return s.texture;
}
