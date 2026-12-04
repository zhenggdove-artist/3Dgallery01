import test from 'node:test';
import assert from 'node:assert/strict';
import {parseArtworkGif,prepareGifPlayback,GifCompositor,GIF_PREPARED_INDEX_BYTES} from '../src/shared/artwork-gif.js';
import {prepareEncodedArtwork} from '../src/artwork-encoded-preparation.js';
import {prepareEncodedArtworkOnce,prepareGifPlaybackOnce} from '../src/artwork-upload-task.js';
function fixture(){
 const header=[...Buffer.from('GIF89a'),2,0,2,0,0x80,0,0,0,0,0,255,255,255];
 const frame=(flags,pixels,interlace=0)=>{
  let bits=0,shift=0,bytes=[];
  for(const code of [...pixels.flatMap(p=>[4,p]),5]){
   bits|=code<<shift;shift+=3;
   if(shift>=8){bytes.push(bits&255);bits>>=8;shift-=8;}
  }
  if(shift)bytes.push(bits&255);
  return [0x21,0xf9,4,flags,3,0,0,0,0x2c,0,0,0,0,2,0,2,0,interlace,2,bytes.length,...bytes,0];
 };
 return Uint8Array.from([...header,...frame(5,[0,1,1,0]),...frame(9,[1,0,0,1],64),...frame(13,[1,1,0,0]),0x3b]);
}
test('compiled GIF uses exact same RGBA, disposal, interlace and repeated reset',()=>{
 const input=fixture(),original=parseArtworkGif(input),prepared=prepareGifPlayback(input);
 assert.ok(prepared.frames.every(f=>f.indices&&!f.data));
 assert.equal(prepared.frames[0].indices.buffer.byteLength,12);
 const a=new GifCompositor(original,new Uint8ClampedArray(16)),b=new GifCompositor(prepared,new Uint8ClampedArray(16));
 assert.equal(b.scratch,null);
 for(let repeat=0;repeat<3;repeat++){a.reset();b.reset();for(let i=0;i<3;i++)assert.deepEqual(b.draw(i),a.draw(i));}
});
test('large GIF retains streaming format rather than allocating an unbounded index archive',()=>{
 const header=[...Buffer.from('GIF89a'),0,2,0,2,0x80,0,0,0,0,0,255,255,255];
 const frame=[0x2c,0,0,0,0,0,2,0,2,0,2,2,0x44,1,0];
 const input=Uint8Array.from([...header,...frame,...frame,...frame,0x3b]);
 assert.ok(3*512*512>GIF_PREPARED_INDEX_BYTES);
 const gif=prepareGifPlayback(input);
 assert.ok(gif.frames.every(f=>f.data&&!f.indices));
});
test('GIF upload remains byte identical and invalid data is rejected',async()=>{
 const file=new Blob([fixture()],{type:'image/gif'});
 const out=await prepareEncodedArtwork(file,'gif',2097152);
 assert.equal(out.type,'image/gif');assert.deepEqual(new Uint8Array(await out.arrayBuffer()),fixture());
 await assert.rejects(prepareEncodedArtwork(new Blob([new Uint8Array([1])]),'gif',2097152),/Invalid/);
});
function fakeWorker(reply){
 return {terminated:0,posts:0,terminate(){this.terminated++;},postMessage(payload){this.posts++;queueMicrotask(()=>reply(this,payload));}};
}
test('worker returns prepared blob once and releases worker',async()=>{
 const file=new Blob([fixture()]),blob=new Blob([file],{type:'image/gif'});
 const worker=fakeWorker(w=>w.onmessage?.({data:{blob}}));
 assert.equal(await prepareEncodedArtworkOnce(file,'gif',2097152,()=>worker),blob);
 assert.equal(worker.posts,1);assert.equal(worker.terminated,1);assert.equal(worker.onmessage,null);
});
test('validation rejection never silently retries',async()=>{
 const worker=fakeWorker(w=>w.onmessage?.({data:{error:'rejected by validation'}}));
 await assert.rejects(prepareEncodedArtworkOnce(new Blob([fixture()]),'gif',2097152,()=>worker),/rejected by validation/);
 assert.equal(worker.posts,1);assert.equal(worker.terminated,1);
});
test('unavailable module worker falls back to identical encoded validation',async()=>{
 const worker=fakeWorker(w=>w.onerror?.());
 const out=await prepareEncodedArtworkOnce(new Blob([fixture()]),'gif',2097152,()=>worker);
 assert.deepEqual(new Uint8Array(await out.arrayBuffer()),fixture());
 assert.equal(worker.terminated,1);
});
test('deleting GIF during preparation immediately terminates worker',async()=>{
 const worker=fakeWorker(()=>{}),controller=new AbortController();
 const pending=prepareGifPlaybackOnce(fixture(),controller.signal,()=>worker);
 controller.abort(Error('removed'));
 await assert.rejects(pending,/removed/);assert.equal(worker.terminated,1);
});
test('prepared GIF returned by worker retains typed palette indices',async()=>{
 const gif=prepareGifPlayback(fixture()),worker=fakeWorker(w=>w.onmessage?.({data:{gif}}));
 assert.equal(await prepareGifPlaybackOnce(fixture(),undefined,()=>worker),gif);
 assert.equal(worker.terminated,1);
});
