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

import {createInitialWorld,ensureProfile,applyAction,worldView} from '../src/shared/temple-rules.js';
import {addArtwork} from '../src/shared/artwork-library.js';
import {publishArtBomb} from '../src/shared/art-bomb.js';
test('V223 uploader opt-in, GM-only audio settings and authoritative snapshot persistence',()=>{
 const world=createInitialWorld(),now=Date.now(),gm={key:'gm-audio',name:'GM',color:'#abcdef',admin:true,role:'fighter'},user={key:'user-audio',name:'User',color:'#abcdef',admin:false,role:'fighter'};
 const profile=ensureProfile(world,gm.key,gm.name,gm.color,now,true);ensureProfile(world,user.key,user.name,user.color,now,false);
 const first=addArtwork(world,world.profiles[gm.key],gm,{artwork:{title:'Sound',position:[12,2,0],audioEnabled:true,appearance:{}},verifiedArtMedia:{id:'video-one',type:'video/mp4'}},now);
 assert.ok(!first.error,first.error);assert.equal(first.artwork.audioEnabled,true);
 const second=publishArtBomb(world,world.profiles[user.key],user,{artwork:{title:'Silent',position:[12,2,0],appearance:{}},verifiedArtMedia:{id:'video-two',type:'video/webm'},size:1},now);
 assert.ok(!second.error,second.error);assert.equal(second.artwork.audioEnabled,false);
 assert.ok(applyAction(world,user,{action:'gm-video-audio',value:30}).error);
 assert.ok(applyAction(world,gm,{action:'gm-video-audio',value:81}).error);
 assert.ok(applyAction(world,gm,{action:'gm-video-audio',id:'unknown',value:.3}).error);
 assert.ok(!applyAction(world,gm,{action:'gm-video-audio',value:30}).error);
 assert.ok(!applyAction(world,gm,{action:'gm-video-audio',id:first.artwork.id,value:.4}).error);
 assert.deepEqual(worldView(world,user.key).audioSettings.artworkVideo,{distance:30,volumes:{[first.artwork.id]:.4}});
});
