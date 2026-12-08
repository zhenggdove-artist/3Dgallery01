import test from 'node:test';
import assert from 'node:assert/strict';
import {packColdLabelPixels,unpackColdLabelPixels} from '../src/paint-texture-source.js';
import {meadowFarOffset} from '../src/grass-field.js';
import {StableSpanStream} from '../src/visible-spans.js';
import * as THREE from 'three';
test('sparse title pixels compress losslessly with arbitrary RGBA and reject incompressible data',()=>{
 const data=new Uint8Array(1024*320*4),words=new Uint32Array(data.buffer);
 words.fill(0x78123456,1234,1422);words.fill(0xff102030,4333,4511);words[words.length-1]=0x05040302;
 const packed=packColdLabelPixels(data);assert.ok(packed.byteLength<data.byteLength/2);
 assert.deepEqual(unpackColdLabelPixels(packed,data.byteLength),data);
 const noisy=new Uint8Array(256);const n=new Uint32Array(noisy.buffer);for(let i=0;i<n.length;i++)n[i]=i;
 assert.equal(packColdLabelPixels(noisy),null);
});
test('far stream retains fitting address while preserving complete instance values',()=>{
 const capacity=600,attr=new THREE.BufferAttribute(new Float32Array(capacity),1),stream=new StableSpanStream(),dirty=[];
 const a=new Float32Array(60).fill(1),b=new Float32Array(30).fill(2),c=new Float32Array(30).fill(3);
 let start=meadowFarOffset(capacity,300,90,stream.start);
 stream.pack(attr,[a,b],start,dirty);dirty.length=0;
 let next=meadowFarOffset(capacity,300,60,start);assert.equal(next,start);
 stream.pack(attr,[a],next,dirty);assert.equal(dirty.length,0);
 next=meadowFarOffset(capacity,300,90,next);assert.equal(next,start);stream.pack(attr,[a,c],next,dirty);
 assert.deepEqual(attr.array.slice(next,next+90),Float32Array.from([...a,...c]));
 next=meadowFarOffset(capacity,510,90,next);assert.equal(next,510);stream.pack(attr,[a,c],next,dirty);
 assert.deepEqual(Array.from(attr.array.slice(next,next+90)).sort(),Array.from([...a,...c]).sort());
});
