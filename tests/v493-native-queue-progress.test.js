import test from 'node:test';
import assert from 'node:assert/strict';
import {NativeArtworkLoadQueue,STATIC_INSTALL_PRIORITY,VISIBLE_ARTWORK_PRIORITY} from '../src/native-artwork-load-queue.js';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
function firstFrame(signal,counts){
 counts.starts++;
 return new Promise((resolve,reject)=>{
  const release=()=>{counts.aborts++;reject(signal.reason);};
  if(signal.aborted)return release();
  signal.addEventListener('abort',release,{once:true});
  counts.complete=()=>{signal.removeEventListener('abort',release);resolve();};
 });
}

test('V493 18 deferred static installs cannot spin a first-frame decoder or starve the next task',async()=>{
 const queue=new NativeArtworkLoadQueue(),counts={starts:0,aborts:0},installed=[];
 let busy=true;
 const video=queue.enqueue('video',async wait=>{
  await wait(signal=>firstFrame(signal,counts),{interruptible:true});
  installed.push('video');
 });
 await tick();
 // Bound even a broken scheduler: without the fuse, V492 never yields a task
 // and the next animation frame cannot clear the busy flag.
 const jobs=Array.from({length:18},(_,i)=>queue.enqueue(i,()=>installed.push(i),
  STATIC_INSTALL_PRIORITY,null,()=>STATIC_INSTALL_PRIORITY,
  {staticInstall:true,defer:()=>busy&&counts.aborts<512}));
 await tick();
 assert.equal(counts.aborts,0);
 assert.equal(counts.starts,1);
 assert.equal(queue.pending.length,18);
 assert.deepEqual(installed,[]);
 counts.complete();await video;
 busy=false;queue.drain();await Promise.all(jobs);
 assert.deepEqual(installed,['video',...jobs.map((_,i)=>i)]);
 assert.equal(queue.waiting,null);assert.equal(queue.active,false);
});

test('V493 pressure returning during decoder cleanup does not cancel the resumed frame again',async()=>{
 const q=new NativeArtworkLoadQueue(),counts={starts:0,aborts:0},order=[];
 let busy=false;
 const video=q.enqueue('video',async wait=>{
  await wait(signal=>{
   if(!counts.starts)signal.addEventListener('abort',()=>{busy=true;},{once:true});
   return firstFrame(signal,counts);
  },{interruptible:true});
  order.push('video');
 });
 await tick();
 const image=q.enqueue('cold',()=>order.push('cold'),STATIC_INSTALL_PRIORITY,null,null,
  {staticInstall:true,defer:()=>busy&&counts.aborts<32});
 await tick();assert.equal(counts.aborts,1);assert.equal(counts.starts,2);
 await q.enqueue('visible',()=>order.push('visible'),VISIBLE_ARTWORK_PRIORITY,null,null,{defer:()=>true});
 await tick();assert.equal(counts.aborts,2);assert.equal(counts.starts,3);
 busy=false;q.drain();await image;await tick();assert.equal(counts.aborts,3);
 counts.complete();await video;assert.deepEqual(order,['visible','cold','video']);
});
