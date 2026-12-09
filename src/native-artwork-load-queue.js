// One native allocation lane. Mandatory visible-image restores may bypass
// suspended media waits; verified-headroom guard jobs may use the otherwise
// idle lane, but never delay a ready suspended job.
// The suspended job must reacquire the lane before touching textures or scene.
export const VISIBLE_ARTWORK_PRIORITY=3;
export class NativeArtworkLoadQueue {
 constructor(){this.pending=[];this.running=null;this.waiting=null;}
 get active(){return this.running!==null;}
 enqueue(id,run,priority=false,canBypassMedia=null,livePriority=null){
  return new Promise((resolve,reject)=>{
   const job={id,run,resolve,reject,priority:priority===true?2:Number(priority)||0,canBypassMedia,livePriority};
   this.pending.push(job);this.drain();
  });
 }
 prioritize(id,priority=2){const job=this.pending.find(j=>j.id===id);if(job){job.priority=Math.max(job.priority,priority===true?2:Number(priority)||0);this.drain();}}
 // Only call this at a direct await boundary before allocating GPU pixels.
 // Do not yield an in-flight texture upload, shared decode, or install.
 waitForMedia(job,work,{transportOnly=false}={}){
  if(this.running!==job||this.waiting||job.priority>=VISIBLE_ARTWORK_PRIORITY)return Promise.resolve().then(work);
  return new Promise((resolve,reject)=>{
   const wait={job,ready:false,resume:null,transportOnly};this.waiting=wait;this.running=null;
   globalThis.templeIphoneDiag?.mark('native-media-wait-begin',this.pending.length);
   Promise.resolve().then(work).then(value=>{wait.resume=()=>resolve(value);},error=>{wait.resume=()=>reject(error);}).finally(()=>{wait.ready=true;this.drain();});
   this.drain();
  });
 }
 effectivePriority(job){try{return job.livePriority?Number(job.livePriority())||0:job.priority;}catch{return 0;}}
 drain(){
  if(this.running)return;
  let index=-1,best=-Infinity;
  for(let i=0;i<this.pending.length;i++){
   const job=this.pending[i],priority=this.effectivePriority(job);
   if(this.waiting&&priority<VISIBLE_ARTWORK_PRIORITY&&(this.waiting.ready||!this.waiting.transportOnly||priority<=0||!job.canBypassMedia?.()))continue;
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
   if(this.waiting&&priority<VISIBLE_ARTWORK_PRIORITY&&(this.waiting.ready||!this.waiting.transportOnly||priority<=0||!job.canBypassMedia?.())){
    this.running=null;this.pending.push(job);this.drain();return;
   }
   if(this.waiting)globalThis.templeIphoneDiag?.mark(priority>=VISIBLE_ARTWORK_PRIORITY?'native-visible-bypass':'native-guard-bypass',this.pending.length);
   return Promise.resolve(job.run((work,options)=>this.waitForMedia(job,work,options),{priority,nativeWait:!!this.waiting&&!this.waiting.transportOnly})).then(value=>finish(true,value),error=>finish(false,error));
  }).catch(error=>finish(false,error));
 }
}
