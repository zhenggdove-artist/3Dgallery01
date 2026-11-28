import test from 'node:test';
import assert from 'node:assert/strict';
import {loadGifArtwork,artworkGifOwners,tickGif,retireGif,resumeGif,releaseGifArtwork} from '../src/artwork-gif-view.js';
const bytes=Uint8Array.from([71,73,70,56,57,97,1,0,1,0,128,0,0,255,0,0,0,0,255,33,255,11,78,69,84,83,67,65,80,69,50,46,48,3,1,0,0,0,33,249,4,4,10,0,0,0,44,0,0,0,0,1,0,1,0,0,2,2,68,1,0,33,249,4,4,20,0,0,0,44,0,0,0,0,1,0,1,0,0,2,2,76,1,0,59]);
test('GIF owner retires canvas and decoder, wakes and releases once without retaining frames',async()=>{
 const priorFetch=globalThis.fetch,priorDocument=globalThis.document;
 const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};
 globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
 globalThis.fetch=async()=>new Response(bytes);
 try{
  const root={},res=await loadGifArtwork(root,'https://test/gif'),s=artworkGifOwners.get(root);let disposed=0;
  res.texture.addEventListener('dispose',()=>disposed++);
  const rgba=s.image.data;tickGif(s,0,true);tickGif(s,100,true);assert.equal(s.image.data,rgba);assert.deepEqual([...rgba],[0,0,255,255]);
  tickGif(s,200,false);assert.equal(s.nextAt,null);
  retireGif(s);assert.equal(disposed,1);assert.equal(s.canvas.width,0);assert.equal(s.compositor,null);assert.equal(s.image,null);retireGif(s);assert.equal(disposed,1);
  resumeGif(s);assert.equal(s.canvas.width,1);assert.deepEqual([...s.image.data],[255,0,0,255]);releaseGifArtwork(root);releaseGifArtwork(root);assert.equal(disposed,2);assert.equal(s.gif,null);assert.equal(artworkGifOwners.has(root),false);
 }finally{globalThis.fetch=priorFetch;if(priorDocument===undefined)delete globalThis.document;else globalThis.document=priorDocument;}
});
