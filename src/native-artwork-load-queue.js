// One native allocation lane. Mandatory visible-image restores may bypass
// suspended media waits; verified-headroom guard jobs may use the otherwise
// idle lane, but never delay a ready suspended job.
// The suspended job must reacquire the lane before touching textures or scene.
export const VISIBLE_ARTWORK_PRIORITY=3;
export const STATIC_INSTALL_PRIORITY=2.5;
const PREEMPTED=Symbol('video-first-frame-preempted');
export class NativeArtworkLoadQueue {
 constructor(){this.pending=[];this.running=null;this.waiting=null;}
 get active(){return this.running!==null;}
 enqueue(id,run,priority=false,canBypassMedia=null,livePriority=null,{staticInstall=false,defer=null}={}){
  return new Promise((resolve,reject)=>{
   const job={id,run,resolve,reject,priority:priority===true?2:Number(priority)||0,canBypassMedia,livePriority,staticInstall,defer};
   this.pending.push(job);this.drain();
  });
 }
 prioritize(id,priority=2,{allowDeferred=false}={}){const job=this.pending.find(j=>j.id===id);if(job){job.priority=Math.max(job.priority,priority===true?2:Number(priority)||0);if(allowDeferred)job.defer=null;this.drain();}}
 // Only call this at a direct await boundary before allocating GPU pixels.
 // Do not yield an in-flight texture upload, shared decode, or install.
 async waitForMedia(job,work,options={}){
  // A new static installation may interrupt only a cancellable video first
  // frame wait. Resume the same job (not a second installation or retry).
  for(;;){try{return await this.suspendMedia(job,work,options);}catch(error){if(error!==PREEMPTED)throw error;}}
 }
 suspendMedia(job,work,{transportOnly=false,interruptible=false,allowStaticBypass=true}={}){
  if(this.running!==job||this.waiting||job.priority>=VISIBLE_ARTWORK_PRIORITY)return Promise.resolve().then(work);
  return new Promise((resolve,reject)=>{
   const controller=interruptible?new AbortController():null;
   const wait={job,ready:false,resume:null,transportOnly,allowStaticBypass,controller,interrupted:false};this.waiting=wait;this.running=null;
   globalThis.templeIphoneDiag?.mark('native-media-wait-begin',this.pending.length);
   Promise.resolve().then(()=>work(controller?.signal)).then(value=>{wait.interrupted=false;wait.resume=()=>resolve(value);},error=>{wait.resume=()=>reject(wait.interrupted&&controller.signal.reason===PREEMPTED?PREEMPTED:error);}).finally(()=>{wait.ready=true;this.drain();});
   this.drain();
  });
 }
 canPreemptVideo(job,priority){
  // Deferred installs cannot acquire the lane. Aborting for one would
  // restart the decoder in a microtask loop, starving the frame that
  // clears pressure. Use the same gate before and after abort cleanup.
  return priority>=VISIBLE_ARTWORK_PRIORITY||job.staticInstall&&priority>0&&!job.defer?.();
 }
 canDispatch(job,priority){
  const wait=this.waiting;
  if(wait?.controller&&!wait.transportOnly)return wait.ready&&wait.interrupted&&this.canPreemptVideo(job,priority);
  // Only a not-yet-started, offscreen installation may yield. Never defer a
  // visible restore or a suspended job reacquiring its already-owned lane.
  if(priority<VISIBLE_ARTWORK_PRIORITY&&job.defer?.())return false;
  if(!wait)return true;
  if(priority>=VISIBLE_ARTWORK_PRIORITY)return true;
  // Transport cannot allocate native pixels. An interrupted video wait may
  // yield only after its cleanup promise settles, never during decode.
  if(job.staticInstall&&priority>0&&(wait.transportOnly&&wait.allowStaticBypass&&!wait.ready||wait.interrupted&&wait.ready))return true;
  return !wait.ready&&wait.transportOnly&&priority>0&&!!job.canBypassMedia?.();
 }
 effectivePriority(job){try{return job.livePriority?Number(job.livePriority())||0:job.priority;}catch{return 0;}}
 drain(){
  if(this.running)return;
  const wait=this.waiting;
  if(wait?.controller&&!wait.transportOnly&&!wait.ready){
   if(!wait.interrupted&&this.pending.some(j=>this.canPreemptVideo(j,this.effectivePriority(j)))){
    wait.interrupted=true;globalThis.templeIphoneDiag?.mark('native-video-wait-interrupted',this.pending.length);wait.controller.abort(PREEMPTED);
   }
   // The decoder still owns its source. Its settlement calls drain again.
   return;
  }
  let index=-1,best=-Infinity;
  for(let i=0;i<this.pending.length;i++){
   const job=this.pending[i],priority=this.effectivePriority(job);
   if(!this.canDispatch(job,priority))continue;
   if(priority>best){index=i;best=priority;}
  }
  if(index<0){
   if(this.waiting?.ready){const wait=this.waiting;this.waiting=null;this.running=wait.job;globalThis.templeIphoneDiag?.mark('native-media-wait-end',this.pending.length);wait.resume();}
   return;
  }
  const job=this.pending.splice(index,1)[0];this.running=job;
  const finish=(ok,value)=>{if(this.running===job)this.running=null;if(ok)job.resolve(value);else job.reject(value);this.drain();};
  Promise.resolve().then(()=>{
   const priority=this.effectivePriority(job);
   // Revalidate at the execution boundary as well as queue selection.
   // A downgraded job must not keep the lane acquired as visible demand.
   // A whole synchronous visibility pass can enqueue an urgent visible
   // restore after selecting an earlier guard job but before it starts.
   // Re-arbitrate once at the real execution boundary; never interrupt an
   // already-running decode/upload or change FIFO ties.
   if(!this.canDispatch(job,priority)||job.livePriority&&priority<VISIBLE_ARTWORK_PRIORITY&&this.pending.some(next=>{const p=this.effectivePriority(next);return p>=VISIBLE_ARTWORK_PRIORITY&&this.canDispatch(next,p);})){
    this.running=null;this.pending.unshift(job);this.drain();return;
   }
   if(this.waiting)globalThis.templeIphoneDiag?.mark(priority>=VISIBLE_ARTWORK_PRIORITY?'native-visible-bypass':job.staticInstall?'native-static-bypass':'native-guard-bypass',this.pending.length);
   return Promise.resolve(job.run((work,options)=>this.waitForMedia(job,work,options),{priority,nativeWait:!!this.waiting&&!this.waiting.transportOnly})).then(value=>finish(true,value),error=>finish(false,error));
  }).catch(error=>finish(false,error));
 }
}
