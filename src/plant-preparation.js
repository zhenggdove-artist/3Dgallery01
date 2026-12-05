// At most one in-flight or prepared plant. No cache, independent timer, or GPU context.
export class PlantPreparation{
 constructor(workerFactory=()=>{const url=new URL('./plant-data-worker.js',import.meta.url);url.search=new URL(import.meta.url).search;return new Worker(url,{type:'module'});}){
  this.workerFactory=workerFactory;this.serial=0;this.job=null;this.worker=null;this.unavailable=false;
 }
 request(record,growStart){
  if(this.job)return false;
  const job=this.job={id:record.id,seed:record.text||record.id,serial:++this.serial,growStart,ready:false,obsolete:false};
  if(!this.unavailable&&!this.worker){
   try{
    const worker=this.worker=this.workerFactory();
    worker.onmessage=({data:result})=>{
     if(this.worker!==worker||this.job?.serial!==result.serial)return;
     if(result.error){this.fail(worker);return;}
     if(this.job.obsolete){this.job=null;return;}
     this.job.data=result.data;this.job.buildMs=result.buildMs;this.job.ready=true;
    };
    worker.onerror=()=>this.fail(worker);
    worker.onmessageerror=()=>this.fail(worker);
   }catch{this.unavailable=true;this.worker=null;}
  }
  if(this.unavailable){job.ready=true;return true;}
  try{this.worker.postMessage({serial:job.serial,seed:job.seed});}
  catch{this.fail(this.worker);}
  return true;
 }
 fail(worker){
  if(this.worker!==worker)return;
  worker?.terminate();this.worker=null;this.unavailable=true;
  if(this.job?.obsolete)this.job=null;
  else if(this.job)this.job.ready=true;
 }
 retain(wanted){
  const job=this.job;if(!job)return;
  const record=wanted.get(job.id);
  if(record&&(record.text||record.id)===job.seed&&!job.obsolete)return;
  job.obsolete=true;
  if(job.ready)this.job=null;
 }
 take(wanted){
  this.retain(wanted);const job=this.job;
  if(!job?.ready||job.obsolete)return null;
  this.job=null;return job;
 }
 dispose(){this.worker?.terminate();this.worker=null;this.job=null;this.serial++;}
}
