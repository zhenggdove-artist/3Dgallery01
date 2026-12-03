// One native artwork decode/installation lane on Apple touch devices.
// Explicit user requests are prioritized over background gallery work,
// without changing resolution, upload content or the gameplay frame rate.
export class NativeArtworkLoadQueue {
 constructor(){this.pending=[];this.active=false;}
 enqueue(id,run,priority=false){
  return new Promise((resolve,reject)=>{
   const job={id,run,resolve,reject,priority};
   this.pending.push(job);this.drain();
  });
 }
 prioritize(id){const job=this.pending.find(j=>j.id===id);if(job)job.priority=true;}
 drain(){
  if(this.active||!this.pending.length)return;
  const index=this.pending.findIndex(j=>j.priority);
  const job=this.pending.splice(index<0?0:index,1)[0];this.active=true;
  Promise.resolve().then(job.run).then(job.resolve,job.reject).finally(()=>{this.active=false;this.drain();});
 }
}
