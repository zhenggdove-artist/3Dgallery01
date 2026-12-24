import test from 'node:test';
import assert from 'node:assert/strict';
import {HistoricalRubblePreparation} from '../src/city-rubble-preparation.js';
import {CITY_LOTS} from '../src/shared/city-layout.js';
const job=()=>({lot:CITY_LOTS[0],step:0,descriptions:[[0,1,0,4,3,2,'#aabbcc']]});
test('historical CPU lane admits one transferable piece, cancels obsolete camera work and never installs a late result',()=>{
 let clock=0,posts=[],terminated=0;
 const worker={postMessage:m=>posts.push(m),terminate:()=>terminated++};
 const prep=new HistoricalRubblePreparation({createWorker:()=>worker,clock:()=>clock}),a=job(),b=job();
 assert.equal(prep.request(a,true),true);assert.equal(prep.request(a,true),true);assert.equal(posts.length,1);assert.equal(prep.take(a),null);
 prep.cancel(a);worker.onmessage({data:{id:posts[0].id,attrs:{old:1}}});assert.equal(prep.take(b),null);
 assert.equal(prep.request(b,true),true);const id=posts[1].id;
 worker.onmessage({data:{id:id-1,attrs:{stale:1}}});assert.equal(prep.take(b),null);
 worker.onmessage({data:{id,attrs:{current:1}}});assert.deepEqual(prep.take(b).attrs,{current:1});
 assert.equal(prep.pending,null);prep.dispose();assert.equal(terminated,1);
});
test('unsupported worker or timeout falls back to original construction without retaining an orphan',()=>{
 let clock=0,terminated=0;
 const worker={postMessage(){},terminate(){terminated++;}};
 let prep=new HistoricalRubblePreparation({createWorker:()=>worker,clock:()=>clock}),a=job();
 prep.request(a,true);clock=16000;assert.equal(prep.take(a),null);assert.equal(prep.failed,true);assert.equal(prep.request(a,true),false);assert.equal(terminated,1);
 prep=new HistoricalRubblePreparation({createWorker:()=>worker,clock:()=>clock});prep.request(a,true);worker.onmessage({data:{id:prep.pending.id,unsupported:true}});assert.equal(prep.take(a),null);assert.equal(prep.failed,true);assert.equal(prep.pending,null);
});
