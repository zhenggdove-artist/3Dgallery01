import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {repackVisibleSpans} from '../src/visible-spans.js';
import {RenderMemoryManager,updateResidency,residencyView} from '../src/render-residency.js';
import {createArtworkVideo,artworkVideoOwners,releaseArtworkVideo,updateArtworkVideoFrame,retireArtworkVideoScratch} from '../src/artwork-video-view.js';
test('ordered city index copies coalesce contiguous source ranges without altering index order or pending dirty bytes',()=>{
 const source=Uint32Array.from({length:1200},(_,i)=>i),runs=Array.from({length:100},(_,i)=>source.subarray(i*12,(i+1)*12)),attr=new T.BufferAttribute(source.slice(),1);
 let copies=0;const set=attr.array.set.bind(attr.array);attr.array.set=(...args)=>{copies++;return set(...args);};
 const selected=runs.slice(20,80),stats={copiedBytes:0,dirtyBytes:0};assert.equal(repackVisibleSpans(attr,runs,selected,stats),720);assert.deepEqual([...attr.array.slice(0,720)],[...source.slice(240,960)]);assert.equal(copies,1);
 const next=[...runs.slice(20,30),...runs.slice(90,100),...runs.slice(45,55)];
 assert.equal(repackVisibleSpans(attr,selected,next,stats),360);assert.deepEqual([...attr.array.slice(0,360)],next.flatMap(r=>[...r]));assert.deepEqual(attr.updateRanges,[{start:0,count:720}]);
});
test('queued retirement reuses one job through observations and cancels on wake',()=>{
 const m=new RenderMemoryManager({deferSceneRetirement:true}),state={};let retires=0;
 const observe=(far,now)=>{m.beginVisibilityPass();updateResidency(state,far,now,()=>retires++,()=>{},true,m,'artwork',()=>true);m.endVisibilityPass();};
 observe(true,0);observe(true,15000);const job=m.sceneRetirements.get(state),dispose=job.dispose;for(let i=0;i<60;i++)observe(true,15001+i);
 assert.equal(m.sceneRetirements.get(state),job);assert.equal(job.dispose,dispose);assert.equal(m.retirementQueued,1);
 observe(false,16000);assert.equal(m.advanceSceneRetirement(),0);assert.equal(retires,0);
 observe(true,17000);observe(true,32000);assert.equal(m.advanceSceneRetirement(),1);assert.equal(retires,1);
});
test('near offscreen video retains native GPU texture; continuous far delay still retires and wakes identical pixels',async()=>{
 const root={},v={videoWidth:2,videoHeight:2,currentTime:0,readyState:2,paused:false,pause(){this.paused=true;}};
 const m=new RenderMemoryManager({deferSceneRetirement:true});
 try{const tex=await createArtworkVideo(root,v,async()=>new Uint8Array(16).fill(42)),s=artworkVideoOwners.get(root),pixels=tex.image.data;
  function observe(now,far){m.beginVisibilityPass();retireArtworkVideoScratch(s,now,m,far);m.endVisibilityPass();}
  observe(0,false);observe(20000,false);assert.equal(m.advanceSceneRetirement(),0);assert.equal(s.gpuDormant,false);
  observe(20001,true);observe(35000,true);assert.equal(m.advanceSceneRetirement(),0);
  observe(35001,true);assert.equal(m.sceneRetirements.size,1);
  observe(35002,false);assert.equal(m.advanceSceneRetirement(),0);
  observe(40000,true);observe(55000,true);assert.equal(m.advanceSceneRetirement(),1);assert.equal(s.gpuDormant,true);
  updateArtworkVideoFrame(s,true,m);assert.equal(s.gpuDormant,false);assert.equal(tex.image.data,pixels);
 }finally{releaseArtworkVideo(root);}
});
