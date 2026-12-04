import test from 'node:test';
import assert from 'node:assert/strict';
import {GifCompositor} from '../src/shared/artwork-gif.js';
import {createArtworkVideo,artworkVideoOwners,releaseArtworkVideo,setArtworkVideoPlaying,updateArtworkVideoFrame,videoScratchDiagnostics} from '../src/artwork-video-view.js';
import {RenderMemoryManager} from '../src/render-residency.js';

test('packed GIF pixels equal unaligned reference for transparency, interlace, background and previous disposal',()=>{
 // Encode independent one-pixel LZW indices with clear/pixel pairs; code size stays three.
 const encode=indices=>{const codes=indices.flatMap(i=>[4,i]);codes.push(5);const bytes=new Uint8Array(Math.ceil(codes.length*3/8));for(let i=0;i<codes.length;i++){const bit=i*3;bytes[bit>>3]|=codes[i]<<(bit&7);if((bit&7)>5)bytes[(bit>>3)+1]|=codes[i]>>(8-(bit&7));}return bytes;};
 const colors=Uint8Array.from([255,11,23,18,255,72,3,33,255,255,255,0]);
 const frames=Array.from({length:12},(_,i)=>{const w=3,h=5;return {x:i%3,y:i%2,w,h,colors,minCode:2,data:encode(Array.from({length:w*h},(_,j)=>(j+i)%4)),interlace:!!(i%2),transparent:i%3===0?0:-1,disposal:i%4,delay:20};});
 const gif={width:7,height:7,global:colors,background:2,frames};
 const aligned=new Uint8ClampedArray(7*7*4),unaligned=new Uint8ClampedArray(new ArrayBuffer(7*7*4+1),1,7*7*4);
 const fast=new GifCompositor(gif,aligned),reference=new GifCompositor(gif,unaligned);
 assert.ok(fast.words);assert.equal(reference.words,null);
 for(let repeat=0;repeat<3;repeat++){fast.reset();reference.reset();assert.deepEqual(aligned,unaligned);for(let i=0;i<frames.length;i++){fast.draw(i);reference.draw(i);assert.deepEqual(aligned,unaligned);}}
});
test('failed scene retirement is isolated, records cost and does not block later owners',()=>{
 const manager=new RenderMemoryManager({mobile:true,deferSceneRetirement:true});manager.maintenanceMs=Infinity;
 const broken={},good={};let attempts=0,released=0;
 manager.beginVisibilityPass();manager.queueSceneRetirement(broken,'videoTexture',()=>{attempts++;throw Error('native dispose fault');},()=>true);
 manager.queueSceneRetirement(good,'artwork',()=>released++,()=>true);manager.endVisibilityPass();
 assert.equal(manager.advanceSceneRetirement(),1);assert.equal(attempts,1);assert.equal(released,1);
 assert.equal(manager.snapshot().pendingSceneRetirements,0);assert.equal(manager.snapshot().retirementCosts.videoTexture.failures,1);
 assert.equal(manager.snapshot().retired.videoTexture,undefined);assert.equal(manager.snapshot().retired.artwork,1);
 assert.equal(manager.snapshot().lastRetirementError.message,'native dispose fault');
 manager.beginVisibilityPass();assert.equal(manager.queueSceneRetirement(broken,'videoTexture',()=>attempts++,()=>true),false);manager.endVisibilityPass();
});
const turn=()=>new Promise(r=>setTimeout(r,0));
test('removed or hidden video metadata jobs are cancelled before native extraction',async()=>{
 const prior={document:globalThis.document,createImageBitmap:globalThis.createImageBitmap};
 let blocked=false,finish,drawn,started=0;
 globalThis.document={createElement(){return {width:0,height:0,getContext(){return {drawImage(source){drawn=source;},getImageData(x,y,w,h){return {data:new Uint8ClampedArray(w*h*4).fill(drawn.fill)};}};}};}};
 globalThis.createImageBitmap=async video=>{started++;if(blocked)await new Promise(r=>finish=r);return {fill:video.fill,close(){}};};
 const rootA={},rootB={},video=fill=>({videoWidth:2,videoHeight:2,fill,readyState:2,currentTime:0,paused:false,pause(){this.paused=true;}});
 const a=video(11),b=video(22);
 try{
  await createArtworkVideo(rootA,a);await createArtworkVideo(rootB,b);
  const sa=artworkVideoOwners.get(rootA),sb=artworkVideoOwners.get(rootB);
  blocked=true;setArtworkVideoPlaying(sa,true,0);setArtworkVideoPlaying(sb,true,0);
  a.currentTime=1;b.currentTime=1;updateArtworkVideoFrame(sa,true);updateArtworkVideoFrame(sb,true);
  for(let i=0;i<30&&(!finish||videoScratchDiagnostics().queuedExtractions!==1);i++)await turn();
  assert.ok(finish);assert.equal(videoScratchDiagnostics().queuedExtractions,1);
  updateArtworkVideoFrame(sb,false);assert.equal(videoScratchDiagnostics().queuedExtractions,0);
  assert.ok(videoScratchDiagnostics().cancelledExtractions>=1);assert.equal(started,3);
  await assert.rejects(sb.capture,/Video frame superseded/);await turn();assert.equal(sb.ready,null);assert.equal(sb.copyFailures,0);
  blocked=false;finish();await sa.capture;await turn();assert.equal(updateArtworkVideoFrame(sa,true),true);
  assert.equal(sa.texture.image.data[0],11);assert.equal(started,3);
 }finally{finish?.();releaseArtworkVideo(rootA);releaseArtworkVideo(rootB);for(const [k,value] of Object.entries(prior)){if(value===undefined)delete globalThis[k];else globalThis[k]=value;}}
});
test('video wake cancels pending retirement and preserves every retained pixel',async()=>{
 const root={},v={videoWidth:2,videoHeight:2,currentTime:0,readyState:2,paused:false,pause(){this.paused=true;}};
 const manager=new RenderMemoryManager({deferSceneRetirement:true});
 try{const texture=await createArtworkVideo(root,v,async()=>new Uint8Array(16).fill(77)),s=artworkVideoOwners.get(root),pixels=texture.image.data;
  s.gpuDormant=true;manager.beginVisibilityPass();manager.queueSceneRetirement(s,'videoTexture',()=>assert.fail('visible video disposed'),()=>true);
  updateArtworkVideoFrame(s,true,manager);assert.equal(texture.image.data,pixels);assert.equal(s.gpuDormant,false);
  assert.equal(manager.snapshot().wakes.videoTexture,1);assert.equal(manager.snapshot().pendingSceneRetirements,0);
 }finally{releaseArtworkVideo(root);}
});
