import test from 'node:test';
import assert from 'node:assert/strict';
import {artworkVideoOwners,createArtworkVideo,releaseArtworkVideo,setArtworkVideoPlaying,updateArtworkVideoFrame,retireArtworkVideoScratch,videoScratchDiagnostics} from '../src/artwork-video-view.js';
import {RenderMemoryManager} from '../src/render-residency.js';

const drain=()=>new Promise(resolve=>setImmediate(resolve));
const fakeVideo=(width,height,fill=0)=>({
 videoWidth:width,videoHeight:height,fill,currentTime:0,readyState:2,paused:false,callback:null,serial:0,
 requestVideoFrameCallback(cb){this.callback=cb;return ++this.serial;},
 cancelVideoFrameCallback(){this.callback=null;},
 pause(){this.paused=true;},
 frame(time){this.currentTime=time;const cb=this.callback;this.callback=null;cb?.();}
});

test('GPU backpressure does not extract another frame while a completed one awaits submission',async()=>{
 const root={},v=fakeVideo(4,2);let reads=0;
 try{
  const texture=await createArtworkVideo(root,v,async()=>new Uint8Array(32).fill(++reads));
  const s=artworkVideoOwners.get(root);
  setArtworkVideoPlaying(s,true,0);updateArtworkVideoFrame(s,true);
  v.frame(1);await s.capture;await drain();
  assert.equal(reads,2);assert.equal(s.ready.pixels[0],2);assert.equal(s.capture,null);
  for(let i=2;i<20;i++)v.frame(i);
  await drain();assert.equal(reads,2,'unpresented frames must not allocate replacement RGBA buffers');
  assert.equal(updateArtworkVideoFrame(s,true),true);assert.equal(texture.image.data[0],2);
  await s.capture;await drain();assert.equal(reads,3);assert.equal(s.ready.pixels[0],3);
  assert.equal(updateArtworkVideoFrame(s,true),true);assert.equal(texture.image.data[0],3);
 }finally{releaseArtworkVideo(root);}
});

test('offscreen video releases GPU texture only after retirement delay and wakes with identical native pixels',async()=>{
 const root={},v=fakeVideo(4,2),manager=new RenderMemoryManager({mobile:true});
 try{
  const texture=await createArtworkVideo(root,v,async()=>new Uint8Array(32).fill(91));
  const s=artworkVideoOwners.get(root),pixels=texture.image.data;let disposed=0;
  texture.addEventListener('dispose',()=>disposed++);
  updateArtworkVideoFrame(s,true);assert.equal(retireArtworkVideoScratch(s,16000,manager),false);
  updateArtworkVideoFrame(s,false);assert.equal(retireArtworkVideoScratch(s,16000,manager),false);
  assert.equal(retireArtworkVideoScratch(s,30999,manager),false);
  assert.equal(retireArtworkVideoScratch(s,31000,manager),true);
  assert.equal(disposed,1);assert.equal(s.gpuDormant,true);assert.equal(texture.image.data,pixels);
  assert.equal(retireArtworkVideoScratch(s,32000,manager),false);
  const version=texture.version;updateArtworkVideoFrame(s,true);
  assert.equal(s.gpuDormant,false);assert.ok(texture.version>version);
  assert.equal(texture.image.data,pixels);assert.equal(texture.image.width,4);assert.equal(texture.image.height,2);
  assert.equal(manager.snapshot().retired.videoTexture,1);
 }finally{releaseArtworkVideo(root);}
});

test('shared fallback avoids concurrent native bitmap allocations and reuses fitting scratch at exact output dimensions',async()=>{
 const originals={document:globalThis.document,createImageBitmap:globalThis.createImageBitmap};
 let active=0,peak=0,closed=0,canvases=0,resizes=0,drawn;
 globalThis.document={createElement(){
  canvases++;let w=0,h=0;
  return {get width(){return w;},set width(value){w=value;resizes++;},get height(){return h;},set height(value){h=value;resizes++;},
   getContext(){return {drawImage(source){drawn=source;},getImageData(x,y,width,height){return {data:new Uint8ClampedArray(width*height*4).fill(drawn.fill)};}};}};
 }};
 globalThis.createImageBitmap=async video=>{active++;peak=Math.max(peak,active);await drain();active--;return {fill:video.fill,close(){closed++;}};};
 const roots=[{},{},{}];
 try{
  const textures=await Promise.all([createArtworkVideo(roots[0],fakeVideo(8,4,19)),createArtworkVideo(roots[1],fakeVideo(4,2,23)),createArtworkVideo(roots[2],fakeVideo(8,4,37))]);
  assert.equal(peak,1);assert.equal(closed,3);assert.equal(canvases,1);assert.equal(resizes,3);
  assert.deepEqual(textures.map(t=>t.image.data.length),[128,32,128]);
  assert.deepEqual(textures.map(t=>t.image.data[0]),[19,23,37]);
  assert.equal(videoScratchDiagnostics().activeExtractions,0);
  assert.equal(videoScratchDiagnostics().queuedExtractions,0);
  assert.equal(videoScratchDiagnostics().peakExtractions,1);
 }finally{
  for(const root of roots)releaseArtworkVideo(root);
  for(const [key,value] of Object.entries(originals)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
 }
});

test('native canvas reflection replaces row swapping without changing fallback pixels',async()=>{
 const originals={document:globalThis.document,createImageBitmap:globalThis.createImageBitmap};
 const transforms=[];let drawn,reflected=false;
 globalThis.document={createElement(){return {width:0,height:0,getContext(){return {
  setTransform(a,b,c,d,e,f){transforms.push([a,b,c,d,e,f]);reflected=d===-1;},
  drawImage(source){drawn=source;},
  getImageData(x,y,w,h){const data=new Uint8ClampedArray(w*h*4);for(let row=0;row<h;row++)data.fill(drawn.fill+(reflected?h-1-row:row),row*w*4,(row+1)*w*4);return {data};}
 };}};}};
 globalThis.createImageBitmap=async v=>({fill:v.fill,close(){}});
 const roots=[{},{}];
 try{
  const first=await createArtworkVideo(roots[0],fakeVideo(5,3,10)),second=await createArtworkVideo(roots[1],fakeVideo(3,2,20));
  assert.deepEqual(transforms,[[1,0,0,-1,0,3],[1,0,0,-1,0,2]]);
  assert.deepEqual([first.image.data[0],first.image.data[20],first.image.data[40]],[12,11,10]);
  assert.deepEqual([second.image.data[0],second.image.data[12]],[21,20]);
  assert.equal(first.flipY,false);assert.equal(second.flipY,false);
 }finally{for(const root of roots)releaseArtworkVideo(root);for(const [key,value] of Object.entries(originals)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}
});
