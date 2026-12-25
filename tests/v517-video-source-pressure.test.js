import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createArtworkVideo,artworkVideoOwners,parkArtworkVideo,releaseParkedArtworkVideoSource,setArtworkVideoPlaying,releaseArtworkVideo} from '../src/artwork-video-view.js';
import {acquireCachedArtworkVideoURL,releaseArtworkAssets} from '../src/artwork-media-cache.js';
globalThis.matchMedia??=()=>({matches:true});
const {TempleArena}=await import('../src/arena-view.js');
const flush=()=>new Promise(resolve=>setTimeout(resolve,0));

function mediaFixture(src='blob:test'){
 const root=new THREE.Group(),video={src,paused:true,currentTime:4.25,duration:60,readyState:2,videoWidth:4,videoHeight:2,
  pause(){this.paused=true;},play(){this.paused=false;return Promise.resolve();},
  load(){this.currentTime=0;this.readyState=0;this.loads=(this.loads||0)+1;},removeAttribute(k){delete this[k];}};
 return {root,video};
}
async function fixture(src){
 const {root,video}=mediaFixture(src);
 const original=Uint8Array.from({length:32},(_,i)=>i);
 const texture=await createArtworkVideo(root,video,async()=>original);
 return {root,video,state:artworkVideoOwners.get(root),texture,original};
}
test('parked cached source lease is released only after decoder detaches, wakes at same time and retains every original pixel',async()=>{
 const {root,video,state,texture,original}=await fixture();let releases=0,opens=0,finish;
 state.cachedSource={lease:{url:video.src,release(){assert.equal(video.src,undefined);releases++;}},
  open(){opens++;return new Promise(resolve=>{finish=resolve;});}};
 try{
  assert.equal(releaseParkedArtworkVideoSource(state),false);
  state.wanted=true;assert.equal(parkArtworkVideo(state),false);
  state.wanted=false;assert.equal(parkArtworkVideo(state),true);
  assert.equal(releaseParkedArtworkVideoSource(state),true);assert.equal(releaseParkedArtworkVideoSource(state),false);
  assert.equal(releases,1);assert.equal(state.mobileSource,null);assert.equal(texture.image.data,original);
  setArtworkVideoPlaying(state,true,100);setArtworkVideoPlaying(state,true,101);assert.equal(opens,1);
  assert.equal(video.src,undefined);finish({url:'blob:reacquired',release(){releases++;}});
  await flush();assert.equal(video.src,'blob:reacquired');assert.equal(video.paused,false);
  video.readyState=2;video.onloadedmetadata();assert.equal(video.currentTime,4.25);
  assert.equal(texture.image.data,original);assert.deepEqual([...texture.image.data],[...original]);
 }finally{releaseArtworkVideo(root);}
 assert.equal(releases,2);
});
test('a stale async source cannot attach after player leaves or artwork is deleted',async()=>{
 const {root,video,state}=await fixture();let finish,abortSignal,releases=0;
 state.cachedSource={lease:{release(){releases++;}},open(signal){abortSignal=signal;return new Promise(resolve=>{finish=resolve;});}};
 parkArtworkVideo(state);releaseParkedArtworkVideoSource(state);
 setArtworkVideoPlaying(state,true,10);setArtworkVideoPlaying(state,false,11);
 assert.equal(abortSignal.aborted,true);
 finish({url:'blob:obsolete',release(){releases++;}});await flush();
 assert.equal(video.src,undefined);assert.equal(releases,2);assert.equal(state.parked,true);
 setArtworkVideoPlaying(state,true,20);releaseArtworkVideo(root);
 assert.equal(abortSignal.aborted,true);finish({url:'blob:deleted',release(){releases++;}});await flush();
 assert.equal(video.src,undefined);assert.equal(releases,3);
});
test('actual shared cached Blob lease preserves another media owner and byte-exact persistent cache when one parks',async()=>{
 const previousCache=globalThis.caches,media='https://example.invalid/api/art-media/exact-test',bytes=new Uint8Array([0,12,33,255,44,93]);let reads=0;
 globalThis.caches={open:async()=>({match:async url=>{assert.equal(url,media);reads++;return new Response(bytes);}})};
 try{
  const a={},b={},first=await acquireCachedArtworkVideoURL(a,media),second=await acquireCachedArtworkVideoURL(b,media);
  assert.equal(first,second);assert.equal(reads,1);
  releaseArtworkAssets(a);assert.deepEqual(new Uint8Array(await (await fetch(second)).arrayBuffer()),bytes);
  releaseArtworkAssets(b);await assert.rejects(fetch(first));
  const c={},third=await acquireCachedArtworkVideoURL(c,media);assert.notEqual(third,first);assert.equal(reads,2);
  assert.deepEqual(new Uint8Array(await (await fetch(third)).arrayBuffer()),bytes);releaseArtworkAssets(c);
 }finally{if(previousCache===undefined)delete globalThis.caches;else globalThis.caches=previousCache;}
});
test('actual arena admission reclaims definitively cold paused source only, preserves active/audible/nearby video',async()=>{
 const list=await Promise.all(Array.from({length:5},()=>fixture()));
 const releases=[];
 for(let i=0;i<list.length;i++){const {root,state}=list[i];root.position.set(i===3?1:50,0,0);root.userData.record={audioEnabled:i===4};state.cachedSource={lease:{release(){releases.push(i);}}};}
 list[1].state.wanted=true;list[2].state.audible=true;
 try{
  const arena={artworkCamera:{position:new THREE.Vector3()},artworks:new Map(list.map((x,i)=>[i,x.root]))};
  assert.equal(TempleArena.prototype.releaseInactiveArtworkVideoSources.call(arena),1);
  assert.deepEqual(releases,[0]);
  assert.equal(list[0].state.parked,true);assert.equal(list[0].texture.image.data,list[0].original);
  for(let i=1;i<list.length;i++){assert.equal(list[i].state.parked,undefined);assert.ok(list[i].state.cachedSource.lease);}
 }finally{for(const {root} of list)releaseArtworkVideo(root);}
});
