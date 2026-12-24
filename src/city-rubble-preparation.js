import * as THREE from 'three';
import {installWorkerRubbleArchive} from './static-texture-archive.js';

// Exactly one outstanding piece and no GPU context in the worker. Results
// are attached by the original frame lane, never by an independent render loop.
export class HistoricalRubblePreparation{
 constructor({createWorker=()=>{const url=new URL('./city-rubble-worker.js',import.meta.url);url.search=new URL(import.meta.url).search;return new Worker(url,{type:'module'});},clock=()=>performance.now()}={}){this.createWorker=createWorker;this.clock=clock;this.serial=0;this.pending=null;this.failed=false;}
 request(job,archive){
  if(this.failed)return false;
  if(this.pending)return true;
  try{
   if(!this.worker){
    const worker=this.worker=this.createWorker();
    worker.onmessage=({data})=>{if(this.worker===worker&&this.pending?.id===data?.id){if(!this.pending.job)this.pending=null;else this.pending.result=data;}};
    worker.onerror=worker.onmessageerror=()=>{if(this.worker===worker)this.fail();};
   }
   const p=this.pending={id:++this.serial,job,step:job.step,started:this.clock(),result:null};
   const {lot}=job;const spec={index:lot.index,floors:lot.floors,height:lot.height,width:lot.width,depth:lot.depth,trim:lot.trim,detail:lot.detail};
   this.worker.postMessage({id:p.id,lot:spec,index:p.step,description:job.descriptions[p.step],archive});
   return true;
  }catch{this.fail();return false;}
 }
 take(job){
  const p=this.pending;if(!p)return null;
  if(!p.result&&this.clock()-p.started>15000){this.fail();return null;}
  if(!p.result)return null;
  this.pending=null;
  if(p.job!==job||p.step!==job.step)return null;
  if(p.result.unsupported){this.fail();return null;}
  return p.result;
 }
 cancel(job){if(this.pending?.job===job){if(this.pending.result)this.pending=null;else this.pending.job=null;}}
 fail(){this.failed=true;this.dispose();}
 dispose(){this.worker?.terminate();this.worker=null;this.pending=null;}
}
export function materializeHistoricalRubble(result,material){
 const root=new THREE.Group(),g=new THREE.BufferGeometry();let saved=0;
 for(const [name,data] of Object.entries(result.attrs)){
  const a=new THREE.BufferAttribute(data.array??new Float32Array(0),data.size);
  if(data.archive){a.count=data.archive.length/4/data.size;const n=installWorkerRubbleArchive(a,data.archive);if(!n)throw Error('Invalid rubble archive');saved+=n;}
  g.setAttribute(name,a);
 }
 if(result.interleaved){
  const data=result.interleaved,b=new THREE.InterleavedBuffer(data.array??new Float32Array(0),data.stride);
  if(data.archive){b.count=data.count;const n=installWorkerRubbleArchive(b,data.archive);if(!n)throw Error('Invalid interleaved rubble archive');saved+=n;}
  for(const [name,a] of Object.entries(data.layout))g.setAttribute(name,new THREE.InterleavedBufferAttribute(b,a.size,a.offset));
 }
 g.setIndex(new THREE.BufferAttribute(result.indices,1));g.computeBoundingSphere();g.computeBoundingBox();
 const mesh=new THREE.Mesh(g,material);mesh.name='Indexed static rubble piece';root.add(mesh);
 return {root,packed:{mesh,sourceMeshes:result.sourceMeshes,triangles:result.triangles,oldBytes:result.oldBytes,bytes:result.bytes},saved};
}
