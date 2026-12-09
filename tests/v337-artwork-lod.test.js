import test from 'node:test';
import assert from 'node:assert/strict';
import {LOD_LEVELS,LOD_MAX,lodDimensions,encodeArtworkLOD,inspectArtworkLOD} from '../src/shared/artwork-lod-format.js';
import {artworkLODNear,makeArtworkProxy,compactArtworkLOD} from '../src/artwork-lod.js';
import * as T from 'three';
const hash='a'.repeat(64);
test('V337 proxy pyramid retains source dimensions, alpha, hash and bounded bytes',()=>{
 const w=3695,h=2688,pixels=LOD_LEVELS.map(s=>{const d=lodDimensions(w,h,s);return new Uint8Array(d.width*d.height*4).fill(s-1);}),mask=new Uint8Array(2048).fill(17),b=encodeArtworkLOD(w,h,hash,mask,pixels),l=inspectArtworkLOD(b,hash);
 assert.equal(l.width,w);assert.equal(l.height,h);assert.ok(b.length<=LOD_MAX);assert.deepEqual(l.mask,mask);
 for(let i=0;i<4;i++)assert.deepEqual(l.levels[i].data,pixels[i]);assert.throws(()=>inspectArtworkLOD(b,'b'.repeat(64)));assert.throws(()=>inspectArtworkLOD(b.subarray(0,b.length-1)));
 const proxy=makeArtworkProxy(l,new T.Texture());assert.equal(proxy.size,128);assert.equal(proxy.texture.image.width,128);const compact=compactArtworkLOD(l);assert.ok(compact.bytes<l.bytes/3);assert.equal(compact.levels.length,3);assert.deepEqual(compact.mask,mask);assert.ok(proxy.bytes<1024*1024);assert.equal(makeArtworkProxy(l,new T.Texture(),1),null);proxy.texture.dispose();
});
test('V337 distance hysteresis is independent of camera yaw',()=>{assert.equal(artworkLODNear(5,false),false);assert.equal(artworkLODNear(4,false),true);assert.equal(artworkLODNear(5,true),true);assert.equal(artworkLODNear(7,true),false);assert.equal(artworkLODNear(100,false,true),true);});
