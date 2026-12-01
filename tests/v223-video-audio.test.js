import test from 'node:test';
import assert from 'node:assert/strict';
import {artworkVideoGain,sampleArtworkVideoAudio,setArtworkVideoAudio,createArtworkVideo,releaseArtworkVideo,artworkVideoOwners} from '../src/artwork-video-view.js';
import {RenderMemoryManager} from '../src/render-residency.js';
test('V223 distance gain is smooth, bounded and zero at radius',()=>{
 assert.equal(artworkVideoGain(0,20,.8),.8);assert.equal(artworkVideoGain(100,20,.8),.4);assert.equal(artworkVideoGain(400,20,1),0);assert.equal(artworkVideoGain(500,20,1),0);
});
test('V223 shared context, no redundant writes, release both nodes',async()=>{
 let sources=0,writes=0,disconnects=0;
 const video={videoWidth:1,videoHeight:1,currentTime:0,muted:true,pause(){}},root={};
 await createArtworkVideo(root,video,async()=>new Uint8Array(4));
 const s=artworkVideoOwners.get(root);
 const ctx={state:'running',currentTime:0,createGain:()=>({gain:{value:0,setTargetAtTime(){writes++;}},connect(){},disconnect(){disconnects++;}}),createMediaElementSource:()=>{sources++;return {connect(){},disconnect(){disconnects++;}};}};
 const audio={context:ctx,master:{}};
 assert.equal(setArtworkVideoAudio(s,0,audio),false);assert.equal(sources,0);
 for(let i=0;i<100;i++)setArtworkVideoAudio(s,.5,audio);
 assert.equal(sources,1);assert.equal(writes,1);assert.equal(video.muted,false);
 setArtworkVideoAudio(s,0,audio);assert.equal(writes,2);releaseArtworkVideo(root);assert.equal(disconnects,2);
});
test('V223 retirement candidates survive skipped frames and clear at next visibility pass',()=>{
 const m=new RenderMemoryManager({mobile:true,deferSceneRetirement:true}),key={};let released=0;
 m.queueSceneRetirement(key,'video',()=>released++,()=>true);
 for(let i=0;i<200;i++)m.beginFrame();
 assert.equal(m.advanceSceneRetirement(1),1);assert.equal(released,1);
 m.queueSceneRetirement(key,'video',()=>released++,()=>true);m.beginVisibilityPass();assert.equal(m.advanceSceneRetirement(1),0);
});

test('V223 half-hour stationary audio sample does not recompute distance',()=>{const s={},p={x:10,y:0,z:0};for(let i=0;i<18000;i++)assert.equal(sampleArtworkVideoAudio(s,p,0,0,0,20,1),.5);assert.equal(s.audioDistanceSamples,1);p.x=20;assert.equal(sampleArtworkVideoAudio(s,p,0,0,0,20,1),0);assert.equal(s.audioDistanceSamples,2);});
