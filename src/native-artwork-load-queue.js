// One native artwork decode/installation lane on Apple touch devices.
// Explicit user requests are prioritized over background gallery work,
// without changing resolution, upload content or the gameplay frame rate.
export class NativeArtworkLoadQueue {
 constructor(){this.pending=[];this.active=false;}
 enqueue(id,run,priority=false){
  return new Promise((resolve,reject)=>{
   const job={id,run,resolve,reject,priority:priority===true?2:Number(priority)||0};
   this.pending.push(job);this.drain();
  });
 }
 prioritize(id,priority=2){const job=this.pending.find(j=>j.id===id);if(job)job.priority=Math.max(job.priority,priority===true?2:Number(priority)||0);}
 drain(){
  if(this.active||!this.pending.length)return;
  let index=0;for(let i=1;i<this.pending.length;i++)if(this.pending[i].priority>this.pending[index].priority)index=i;
  const job=this.pending.splice(index,1)[0];this.active=true;
  Promise.resolve().then(job.run).then(job.resolve,job.reject).finally(()=>{this.active=false;this.drain();});
 }
}
