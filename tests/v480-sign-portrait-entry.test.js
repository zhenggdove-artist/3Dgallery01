import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const signModule=new URL('../src/sign-art.js',import.meta.url);
test('sign atlas uses exact baked pre-multiplication RGBA and never waits for an image event',async()=>{
 const previous={document:globalThis.document,Image:globalThis.Image},rows=[];
 globalThis.Image=class {constructor(){throw Error('Network image must not be constructed');}};
 globalThis.document={createElement(type){assert.equal(type,'canvas');return {width:0,height:0,getContext(){return {createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(p){rows.push(Buffer.from(p.data));}};}}}};
 try{
  const {loadSignPortraits}=await import(signModule+'?fixture=success');
  const first=loadSignPortraits();assert.equal(rows.length,20);assert.strictEqual(first,loadSignPortraits());assert.equal(await first,true);
  const original=Buffer.concat(rows.filter((_,i)=>i%2===0));
  assert.equal(original.length,1067180);assert.equal(createHash('sha256').update(original).digest('hex'),'aaf59a95970f9560da7cfd9ec11bee35a223a5db939fedf050f663db417a2d53');
  const webp=readFileSync(new URL('../art/sign-portraits.webp',import.meta.url));
  assert.equal(createHash('sha256').update(webp).digest('hex'),'9f58a2c82848b264cdfedfe869766fd17459f9985f540793724306fa0bded2f8');
  for(let i=0;i<20;i+=2){const expected=new Uint8ClampedArray(rows[i]);for(let k=0;k<expected.length;k+=4){const lum=.2126*expected[k]+.7152*expected[k+1]+.0722*expected[k+2];expected[k]=(expected[k]+lum)*.5;expected[k+1]=(expected[k+1]+lum)*.5;expected[k+2]=(expected[k+2]+lum)*.5;}assert.deepEqual(rows[i+1],Buffer.from(expected));}
 }finally{globalThis.document=previous.document;globalThis.Image=previous.Image;}
});
test('unavailable Canvas2D resolves promptly rather than deadlocking entry',async()=>{
 const previous=globalThis.document;globalThis.document={createElement(){return {getContext(){return null;}}}};
 try{const {loadSignPortraits}=await import(signModule+'?fixture=no-canvas');assert.equal(await loadSignPortraits(),false);}
 finally{globalThis.document=previous;}
});
