import test from 'node:test';
import assert from 'node:assert/strict';
import {createArtworkVideo,artworkVideoOwners,setArtworkVideoPlaying,updateArtworkVideoFrame,releaseArtworkVideo,flipVideoRows} from '../src/artwork-video-view.js';
const flush=()=>new Promise(r=>setTimeout(r,10));
async function fixture(native=true){
 let id=0,callbacks=new Map(),reads=0;
 const video={videoWidth:4,videoHeight:2,readyState:2,currentTime:0,paused:true,frames:0,plays:0,pauses:0,getVideoPlaybackQuality(){return {totalVideoFrames:this.frames};},play(){this.plays++;this.paused=false;return Promise.resolve();},pause(){this.pauses++;this.paused=true;}};
 if(native){video.requestVideoFrameCallback=fn=>{callbacks.set(++id,fn);return id;};video.cancelVideoFrameCallback=id=>callbacks.delete(id);}
 function decode(time){video.currentTime=time;video.frames++;for(const [i,fn] of [...callbacks]){callbacks.delete(i);fn();}}
 const root={},texture=await createArtworkVideo(root,video,async(s,w,h)=>{reads++;return new Uint8Array(w*h*4).fill(reads);});
 return {root,video,texture,state:artworkVideoOwners.get(root),decode,callbacks,reads:()=>reads};
}
test('video renderer only consumes completed full-size raw RGBA, never a live media surface',async()=>{
 const x=await fixture(),s=x.state;assert.equal(x.texture.isDataTexture,true);assert.equal(x.texture.image.width,4);assert.equal(x.texture.generateMipmaps,false);
 setArtworkVideoPlaying(s,true,0);updateArtworkVideoFrame(s,true);x.decode(.04);const before=x.reads();assert.equal(updateArtworkVideoFrame(s,true),false);assert.equal(x.reads(),before);
 await flush();assert.equal(updateArtworkVideoFrame(s,true),true);assert.equal(x.reads(),before+1);assert.equal(updateArtworkVideoFrame(s,true),false);
 updateArtworkVideoFrame(s,false);assert.equal(x.callbacks.size,0);x.decode(.08);await flush();assert.equal(x.reads(),before+1);assert.equal(x.video.paused,false);releaseArtworkVideo(x.root);
});
test('single capture in flight; cancellation releases textures and drops late frames',async()=>{
 const x=await fixture(false);const s=x.state;setArtworkVideoPlaying(s,true,0);updateArtworkVideoFrame(s,true);
 let finish,calls=0;s.read=()=>{calls++;return new Promise(r=>finish=r);};x.decode(.04);updateArtworkVideoFrame(s,true);await flush();x.decode(.08);updateArtworkVideoFrame(s,true);assert.equal(calls,1);
 let disposed=0;x.texture.addEventListener('dispose',()=>disposed++);releaseArtworkVideo(x.root);finish(new Uint8Array(32));await flush();assert.equal(s.ready,null);assert.equal(disposed,1);assert.equal(x.video.paused,true);assert.equal(artworkVideoOwners.has(x.root),false);
});
test('native dimensions change without downscaling; row flip preserves original orientation',async()=>{
 const x=await fixture();setArtworkVideoPlaying(x.state,true,0);updateArtworkVideoFrame(x.state,true);x.video.videoWidth=8;x.video.videoHeight=4;x.decode(.04);await flush();assert.equal(updateArtworkVideoFrame(x.state,true),true);assert.equal(x.texture.image.width,8);assert.equal(x.texture.image.height,4);releaseArtworkVideo(x.root);
 const data=Uint8Array.from([1,2,3,4,5,6,7,8]);assert.deepEqual([...flipVideoRows(data,1,2)],[5,6,7,8,1,2,3,4]);
});

test('native callback at repeated clock precision still publishes a new decoded frame',async()=>{
 const x=await fixture(),s=x.state;setArtworkVideoPlaying(s,true,0);updateArtworkVideoFrame(s,true);
 const cb=[...x.callbacks.values()][0];x.callbacks.clear();cb();await flush();assert.equal(updateArtworkVideoFrame(s,true),true);assert.equal(x.reads(),2);releaseArtworkVideo(x.root);
});
test('late playback promise cannot restart a paused artwork',async()=>{
 const x=await fixture();let resolve;x.video.play=()=>{x.video.paused=false;return new Promise(r=>resolve=r);};
 setArtworkVideoPlaying(x.state,true,0);setArtworkVideoPlaying(x.state,false,1);x.video.paused=false;resolve();await Promise.resolve();assert.equal(x.video.paused,true);releaseArtworkVideo(x.root);
});
test('re-entering view drops obsolete in-flight capture and recovers current frame',async()=>{
 const x=await fixture(false),s=x.state;setArtworkVideoPlaying(s,true,0);updateArtworkVideoFrame(s,true);
 let finish;s.read=()=>new Promise(r=>finish=r);x.decode(.04);updateArtworkVideoFrame(s,true);await flush();updateArtworkVideoFrame(s,false);updateArtworkVideoFrame(s,true);finish(new Uint8Array(32));await flush();assert.equal(s.ready,null);
 s.read=async()=>new Uint8Array(32);updateArtworkVideoFrame(s,true);await flush();assert.equal(updateArtworkVideoFrame(s,true),true);releaseArtworkVideo(x.root);
});
