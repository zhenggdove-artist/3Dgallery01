// Non-blocking WebGL2 backpressure. Never queue unlimited full-resolution frames
// behind a busy mobile GPU. Simulation/network remain independent of this gate.
export class GPUFrameQueue {
 constructor(gl,enabled=true,limit=2,clock=()=>performance.now(),{stallTimeoutMs=1000,onStall=null}={}){
  this.gl=gl;this.limit=limit;this.pending=[];this.skipped=0;this.peak=0;this.failures=0;
  this.clock=clock;this.stallTimeoutMs=stallTimeoutMs;this.onStall=onStall;this.stallActive=false;this.stallEpisodes=0;this.stallCallbackFailures=0;this.requested=enabled;this.pendingTimes=[];this.recoveries=0;this.skipStreak=0;this.maxSkipStreak=0;this.maxPendingMs=0;this.restore(gl);
 }
 // Idle maintenance can reap already-completed commands without recording
 // a skipped frame, advancing stall evidence or disabling backpressure.
 reapCompleted(){
  if(!this.enabled||this.gl.isContextLost())return 0;
  const gl=this.gl;let n=0;
  try{while(this.pending.length){const status=gl.clientWaitSync(this.pending[0],0,0);if(status!==gl.ALREADY_SIGNALED&&status!==gl.CONDITION_SATISFIED)break;this.maxPendingMs=Math.max(this.maxPendingMs,this.clock()-this.pendingTimes[0]);gl.deleteSync(this.pending.shift());this.pendingTimes.shift();this.failureStreak=0;n++;}}catch{}
  if(this.pending.length<this.limit){this.stallActive=false;this.interruptObservation();}return n;
 }
 canSubmit(){
  const gl=this.gl;
  if(this.supported&&gl.isContextLost())return false;
  if(!this.enabled)return true;
  try{
   while(this.pending.length){
    this.maxPendingMs=Math.max(this.maxPendingMs,this.clock()-this.pendingTimes[0]);
    const status=gl.clientWaitSync(this.pending[0],0,0);
    if(status===gl.TIMEOUT_EXPIRED)break;
    if(status!==gl.ALREADY_SIGNALED&&status!==gl.CONDITION_SATISFIED){if(this.stallActive)return false;this.disable();return true;}
    gl.deleteSync(this.pending.shift());this.pendingTimes.shift();this.failureStreak=0;
   }
   if(this.pending.length>=this.limit){
    this.skipped++;this.skipStreak++;this.maxSkipStreak=Math.max(this.maxSkipStreak,this.skipStreak);
    // A timeout is not a completion; retain outstanding commands until a real signal or context loss.
    // Fence age includes unobserved background time. Only credit bounded gaps
    // between consecutive full-queue timeout observations in the foreground.
    const now=this.clock();
    if(this.lastTimeoutPoll!==null)this.observedStallMs+=Math.min(100,Math.max(0,now-this.lastTimeoutPoll));
    this.lastTimeoutPoll=now;
    if(!this.stallActive&&this.observedStallMs>=this.stallTimeoutMs&&this.skipStreak>=3){
     this.stallActive=true;this.stallEpisodes++;
     try{this.onStall?.(this.diagnostics());}catch{this.stallCallbackFailures++;}
    }
    return false;
   }
   this.stallActive=false;this.interruptObservation();return true;
  }catch{if(this.stallActive)return false;this.disable();return true;}
 }
 submitted(){
  // Transient fence faults previously disabled backpressure forever. Retry
  // fence probes only; do not change authored animation or logic cadence.
  if(!this.enabled&&this.supported&&this.clock()>=this.retryAt){this.enabled=true;this.recoveries++;}
  if(!this.enabled)return;
  try{
   if(this.gl.isContextLost())return;
   const fence=this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE,0);
   if(!fence){this.disable();return;}
   this.pending.push(fence);this.pendingTimes.push(this.clock());this.peak=Math.max(this.peak,this.pending.length);
   this.gl.flush();
  }catch{this.disable();}
 }
 restore(gl=this.gl){this.reset();this.gl=gl;this.supported=!!(this.requested&&gl&&typeof gl.fenceSync==='function'&&typeof gl.clientWaitSync==='function');this.enabled=this.supported;this.retryAt=Infinity;this.failureStreak=0;}
 interruptObservation(){this.lastTimeoutPoll=null;this.observedStallMs=0;this.skipStreak=0;}
 reset(){
  for(const fence of this.pending){try{this.gl.deleteSync(fence);}catch{}}
  this.pending.length=0;this.pendingTimes.length=0;this.interruptObservation();this.stallActive=false;
 }
 disable(){this.failures++;this.failureStreak++;this.reset();this.enabled=false;this.retryAt=this.clock()+(this.failureStreak>1?1000:0);}
 diagnostics(){return {enabled:this.enabled,supported:this.supported,failures:this.failures,recoveryAttempts:this.recoveries,pending:this.pending.length,oldestPendingMs:this.pendingTimes.length?Math.max(0,this.clock()-this.pendingTimes[0]):0,maxPendingMs:this.maxPendingMs,skipStreak:this.skipStreak,observedStallMs:this.observedStallMs,maxSkipStreak:this.maxSkipStreak,stallActive:this.stallActive,stallEpisodes:this.stallEpisodes,stallCallbackFailures:this.stallCallbackFailures};}
}
