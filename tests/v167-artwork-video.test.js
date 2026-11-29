import test from 'node:test';
import assert from 'node:assert/strict';
import {createArtworkVideo,artworkVideoOwners,setArtworkVideoPlaying,updateArtworkVideoFrame,releaseArtworkVideo} from '../src/artwork-video-view.js';
function fixture(native=true){
 let draws=0,id=0,callbacks=new Map();const ctx={drawImage(){draws++;}},canvas={width:0,height:0,getContext:()=>ctx};
 const video={videoWidth:1920,videoHeight:1080,readyState:2,currentTime:0,paused:true,frames:0,plays:0,pauses:0,
  getVideoPlaybackQuality(){return {totalVideoFrames:this.frames};},play(){this.plays++;this.paused=false;return Promise.resolve();},pause(){this.pauses++;this.paused=true;}};
 if(native){video.requestVideoFrameCallback=fn=>{callbacks.set(++id,fn);return id;};video.cancelVideoFrameCallback=id=>callbacks.delete(id);}
 function decode(time){video.currentTime=time;video.frames++;for(const [i,fn] of [...callbacks]){callbacks.delete(i);fn();}}
 const root={},previous=globalThis.document;globalThis.document={createElement:()=>canvas};let texture;
 try{texture=createArtworkVideo(root,video);}finally{globalThis.document=previous;}
 return {root,video,canvas,texture,state:artworkVideoOwners.get(root),decode,callbacks,draws:()=>draws};
}
test('video uses native-resolution ordinary texture, one upload per decoded frame and no offscreen copies',async()=>{
 const x=fixture();const {state,video,texture,canvas}=x;
 assert.equal(canvas.width,1920);assert.equal(canvas.height,1080);assert.equal(texture.isVideoTexture,undefined);assert.equal(texture.generateMipmaps,false);
 setArtworkVideoPlaying(state,true,0);await Promise.resolve();updateArtworkVideoFrame(state,true);const first=x.draws(),version=texture.version;
 x.decode(.04);assert.equal(x.draws(),first);assert.equal(updateArtworkVideoFrame(state,true),true);assert.equal(x.draws(),first+1);assert.equal(texture.version,version+1);
 assert.equal(updateArtworkVideoFrame(state,true),false);assert.equal(x.draws(),first+1);
 updateArtworkVideoFrame(state,false);assert.equal(x.callbacks.size,0);x.decode(.08);assert.equal(updateArtworkVideoFrame(state,false),false);assert.equal(x.draws(),first+1);assert.equal(video.paused,false);
 assert.equal(updateArtworkVideoFrame(state,true),true);assert.equal(x.draws(),first+2);releaseArtworkVideo(x.root);
});
test('fallback decoded-frame counter and cancellation retain playback and release resources once',async()=>{
 const x=fixture(false);setArtworkVideoPlaying(x.state,true,0);await Promise.resolve();updateArtworkVideoFrame(x.state,true);const first=x.draws();
 x.decode(.1);assert.equal(updateArtworkVideoFrame(x.state,true),true);assert.equal(updateArtworkVideoFrame(x.state,true),false);assert.equal(x.draws(),first+1);
 setArtworkVideoPlaying(x.state,false,1);assert.equal(x.video.paused,true);
 let disposed=0;x.texture.addEventListener('dispose',()=>disposed++);releaseArtworkVideo(x.root);releaseArtworkVideo(x.root);assert.equal(disposed,1);assert.equal(x.canvas.width,0);assert.equal(artworkVideoOwners.has(x.root),false);
});
test('a late play resolution cannot restart a paused artwork',async()=>{
 const x=fixture();let resolve;x.video.play=()=>{x.video.paused=false;return new Promise(r=>resolve=r);};
 setArtworkVideoPlaying(x.state,true,0);setArtworkVideoPlaying(x.state,false,1);x.video.paused=false;resolve();await Promise.resolve();assert.equal(x.video.paused,true);releaseArtworkVideo(x.root);
});

test('native decoded-frame event is authoritative even when media clock precision repeats',async()=>{
 const x=fixture();setArtworkVideoPlaying(x.state,true,0);await Promise.resolve();updateArtworkVideoFrame(x.state,true);const first=x.draws();
 const callback=[...x.callbacks.values()][0];x.callbacks.clear();callback();
 assert.equal(updateArtworkVideoFrame(x.state,true),true);assert.equal(x.draws(),first+1);assert.equal(updateArtworkVideoFrame(x.state,true),false);releaseArtworkVideo(x.root);
});
test('full-resolution source is preserved if video dimensions change',async()=>{
 const x=fixture();setArtworkVideoPlaying(x.state,true,0);await Promise.resolve();updateArtworkVideoFrame(x.state,true);
 x.video.videoWidth=3840;x.video.videoHeight=2160;x.decode(.04);assert.equal(updateArtworkVideoFrame(x.state,true),true);assert.equal(x.canvas.width,3840);assert.equal(x.canvas.height,2160);releaseArtworkVideo(x.root);
});
