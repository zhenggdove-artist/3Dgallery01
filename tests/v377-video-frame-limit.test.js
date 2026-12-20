import test from 'node:test';
import assert from 'node:assert/strict';
import {frameLimitGate,loadFrameLimit,saveFrameLimit} from '../src/graphics-quality.js';
import {createArtworkVideo,artworkVideoOwners,parkArtworkVideo,setArtworkVideoPlaying,
 releaseArtworkVideo,updateArtworkVideoFrame} from '../src/artwork-video-view.js';

test('30/60 use the same RAF phase on common refresh rates without catch-up bursts',()=>{
 for(const hz of [60,90,120,144])for(const rate of [30,60]){
  const gate=frameLimitGate(rate);let count=0;
  for(let i=0;i<hz*10;i++)if(gate.due(i*1000/hz))count++;
  assert.equal(count,rate*10);
  assert.ok(gate.due(20000));
  assert.equal(gate.due(20001),false);
  gate.set(60);assert.ok(gate.due(20002));
 }
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 assert.equal(loadFrameLimit(storage),60);
 assert.equal(saveFrameLimit('30',storage),30);assert.equal(loadFrameLimit(storage),30);
 assert.equal(saveFrameLimit(0,storage),60);assert.equal(loadFrameLimit(storage),60);
 assert.equal(loadFrameLimit({getItem(){throw Error('private mode');}}),60);
});

async function fixture(src='blob:original'){
 const root={},video={src,paused:true,currentTime:4.25,duration:60,readyState:2,
  videoWidth:4,videoHeight:2,pause(){this.paused=true;},play(){this.paused=false;return Promise.resolve();},
  load(){this.currentTime=0;this.readyState=0;this.loads=(this.loads||0)+1;},removeAttribute(k){delete this[k];}};
 const texture=await createArtworkVideo(root,video,async()=>new Uint8Array(32).fill(19));
 const s=artworkVideoOwners.get(root);assert.equal(s.mobileSource,video.src);
 return {root,s,video,texture};
}

test('only idle decoders detach, keep original pixels, resume time and invalidate stale extractions',async()=>{
 const {root,s,video,texture}=await fixture();
 const pixels=texture.image.data;
 s.wanted=true;assert.equal(parkArtworkVideo(s),false);
 s.wanted=false;s.audible=true;assert.equal(parkArtworkVideo(s),false);s.audible=false;
 s.ready={width:4,height:2,pixels:new Uint8Array(32)};
 assert.equal(parkArtworkVideo(s),true);assert.equal(parkArtworkVideo(s),false);
 assert.equal(s.ready,null);assert.equal(video.loads,1);assert.equal(video.src,undefined);
 assert.equal(texture.image.data,pixels);assert.equal(s.resumeAt,4.25);
 setArtworkVideoPlaying(s,true,100);video.readyState=2;video.onloadedmetadata();
 assert.equal(video.src,'blob:original');assert.equal(video.currentTime,4.25);
 assert.equal(video.paused,false);assert.equal(s.parked,false);
 updateArtworkVideoFrame(s,true);
 releaseArtworkVideo(root);assert.equal(video.onloadedmetadata,null);
 assert.equal(s.mobileSource,null);assert.equal(texture.image.data,null);
});

test('short trips outside playback range do not reset the decoder',async()=>{
 const {root,s,video}=await fixture();
 const old=globalThis.document;globalThis.document={hidden:false};
 try{
  setArtworkVideoPlaying(s,false,100);setArtworkVideoPlaying(s,false,1000);
  assert.equal(video.loads,undefined);setArtworkVideoPlaying(s,true,1100);
  setArtworkVideoPlaying(s,false,1600);setArtworkVideoPlaying(s,false,3500);
  assert.equal(video.loads,1);assert.ok(s.parked);
 }finally{globalThis.document=old;releaseArtworkVideo(root);}
});

test('a rejected unmuted play falls back to video without losing artwork or looping requests',async()=>{
 const {root,s,video}=await fixture();video.muted=false;
 video.play=()=>video.muted?(video.paused=false,Promise.resolve()):Promise.reject(new DOMException('gesture','NotAllowedError'));
 setArtworkVideoPlaying(s,true,10);await new Promise(r=>setTimeout(r,0));
 assert.ok(video.muted);setArtworkVideoPlaying(s,true,30);
 assert.equal(video.paused,false);releaseArtworkVideo(root);
});

test('silent frame callback after a seek cannot freeze a playing mobile texture',async()=>{
 const {root,s,video}=await fixture();
 video.requestVideoFrameCallback=()=>17;
 setArtworkVideoPlaying(s,true,0);updateArtworkVideoFrame(s,true);
 video.currentTime+=.4;updateArtworkVideoFrame(s,true);
 await new Promise(r=>setTimeout(r,20));
 updateArtworkVideoFrame(s,true);assert.equal(s.copies,2);
 releaseArtworkVideo(root);
});

test('uncached desktop streams detach and resume repeatedly without replacing the poster',async()=>{
 const url='https://example.invalid/api/art-media/test';
 const {root,s,video,texture}=await fixture(url),pixels=texture.image.data;
 try{
  for(let i=1;i<=3;i++){
   video.currentTime=i;
   setArtworkVideoPlaying(s,false,i*3000);setArtworkVideoPlaying(s,false,i*3000+1801);
   assert.equal(video.src,undefined);assert.equal(texture.image.data,pixels);
   setArtworkVideoPlaying(s,true,i*3000+2000);video.readyState=2;video.onloadedmetadata();
   await Promise.resolve();
   assert.equal(video.src,url);assert.equal(video.currentTime,i);assert.equal(video.paused,false);
  }
 }finally{releaseArtworkVideo(root);}
});
