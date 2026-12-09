// One native allocation lane. Mandatory visible-image restores may bypass
// suspended media waits; verified-headroom guard jobs may use the otherwise
// idle lane, but never delay a ready suspended job.
// The suspended job must reacquire the lane before touching textures or scene.
export const VISIBLE_ARTWORK_PRIORITY=3;
export class NativeArtworkLoadQueue {
 constructor(){this.pending=[];this.running=null;this.waiting=null;}
 get active(){return this.running!==null;}
 enqueue(id,run,priority=false,canBypassMedia=null){
  return new Promise((resolve,reject)=>{
   const job={id,run,resolve,reject,priority:priority===true?2:Number(priority)||0,canBypassMedia};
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
 drain(){
  if(this.running)return;
  let index=-1;
  for(let i=0;i<this.pending.length;i++){
   if(this.waiting&&this.pending[i].priority<VISIBLE_ARTWORK_PRIORITY&&(this.waiting.ready||!this.waiting.transportOnly||!this.pending[i].canBypassMedia?.()))continue;
   if(index<0||this.pending[i].priority>this.pending[index].priority)index=i;
  }
  if(index<0){
   if(this.waiting?.ready){const wait=this.waiting;this.waiting=null;this.running=wait.job;globalThis.templeIphoneDiag?.mark('native-media-wait-end',this.pending.length);wait.resume();}
   return;
  }
  const job=this.pending.splice(index,1)[0];this.running=job;
  if(this.waiting)globalThis.templeIphoneDiag?.mark(job.priority>=VISIBLE_ARTWORK_PRIORITY?'native-visible-bypass':'native-guard-bypass',this.pending.length);
  const finish=(ok,value)=>{if(this.running===job)this.running=null;if(ok)job.resolve(value);else job.reject(value);this.drain();};
  Promise.resolve().then(()=>job.run((work,options)=>this.waitForMedia(job,work,options))).then(value=>finish(true,value),error=>finish(false,error));
 }
}
