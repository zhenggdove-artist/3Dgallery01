import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {drawBoss,renderOriginalBossAtlas} from '../src/boss-reward-art.js';
import {restorePaperAtlas} from '../src/paper-editor.js';

function atlasFixture(){
 const atlas=new Uint8ClampedArray(1024*512*4);
 const pix=(tile,x,y,rgba)=>atlas.set(rgba,4*((y+(tile>>2)*256)*1024+x+(tile%4)*256));
 pix(0,0,0,[8,2,4,30]);pix(3,0,0,[255,2,4,220]);pix(7,0,0,[1,2,3,220]);
 pix(6,255,255,[90,80,70,255]);pix(2,30,40,[12,34,56,128]);
 return atlas;
}
function mockCanvas(){
 const strokes=new Uint8ClampedArray(256*256*4);let output,reads=0;
 const ctx={createImageData:()=>({data:new Uint8ClampedArray(strokes.length)}),
  clearRect:()=>strokes.fill(0),drawImage:(image,sx,sy,sw,sh,dx,dy,dw,dh)=>{
   assert.deepEqual([sw,sh,dx,dy,dw,dh],[256,256,0,0,256,256]);
   for(let y=0;y<256;y++)strokes.set(image.pixels.subarray(4*((sy+y)*1024+sx),4*((sy+y)*1024+sx+256)),4*y*256);
  },getImageData:()=>{reads++;return {data:strokes};},putImageData:image=>{output=image.data.slice();}};
 return {getContext:()=>ctx,isConnected:true,output:()=>output,reads:()=>reads};
}
test('original artwork remains pixel-exact including overlapping alpha, never allocates large scratch',()=>{
 const pixels=atlasFixture(),canvas=mockCanvas();
 renderOriginalBossAtlas(canvas,{naturalWidth:1024,naturalHeight:512,pixels});
 assert.deepEqual(canvas.output(),restorePaperAtlas(pixels));assert.equal(canvas.reads(),8);
 assert.throws(()=>renderOriginalBossAtlas(canvas,{naturalWidth:256,naturalHeight:256}),/Invalid BOSS drawing atlas/);
 assert.throws(()=>renderOriginalBossAtlas(canvas,{naturalWidth:1024,naturalHeight:512,pixels:new Uint8ClampedArray(1024*512*4)}),/Empty BOSS drawing atlas/);
});
test('direct Image onload does not depend on decode API; single refetch only if direct image fails',async()=>{
 const previous={Image:globalThis.Image,fetch:globalThis.fetch};let requests=0,sourceRequests=0,fail=false,blank=false;
 class ImageMock {
  set src(value){this.url=value;sourceRequests++;queueMicrotask(()=>{
   if(fail&&value.startsWith('https:'))this.onerror?.();else{
    this.naturalWidth=1024;this.naturalHeight=512;this.pixels=blank&&value.startsWith('https:')?new Uint8ClampedArray(1024*512*4):atlasFixture();this.onload?.();
   }
  });}
  removeAttribute(){this.url='';}
 }
 try{
  globalThis.Image=ImageMock;globalThis.fetch=async(url,options)=>{
   requests++;assert.equal(options.cache,'reload');return {ok:true,blob:async()=>new Blob(['atlas'])};
  };
  const id='00000000-0000-4000-8000-000000000000',canvas=mockCanvas(),controller=new AbortController();
  await drawBoss(canvas,'https://example.test',id,controller.signal);
  assert.equal(requests,0);assert.equal(sourceRequests,1);assert.deepEqual(canvas.output(),restorePaperAtlas(atlasFixture()));
  fail=true;await drawBoss(canvas,'https://example.test',id,controller.signal);
  assert.equal(requests,1);assert.equal(sourceRequests,3);assert.deepEqual(canvas.output(),restorePaperAtlas(atlasFixture()));
  fail=false;blank=true;await drawBoss(canvas,'https://example.test',id,controller.signal);
  assert.equal(requests,2);assert.equal(sourceRequests,5);assert.deepEqual(canvas.output(),restorePaperAtlas(atlasFixture()));
  controller.abort();await assert.rejects(drawBoss(canvas,'https://example.test',id,controller.signal),/Original art unavailable/);
  assert.equal(sourceRequests,5);
 }finally{globalThis.Image=previous.Image;globalThis.fetch=previous.fetch;}
});
test('spotlight never replaces the user-provided backdrop when original art load fails',()=>{
 const source=readFileSync(new URL('../src/boss-spotlight.js',import.meta.url),'utf8');
 assert.ok(source.includes("imageArea.append(message)"));assert.ok(!source.includes("imageArea.textContent="));
});
