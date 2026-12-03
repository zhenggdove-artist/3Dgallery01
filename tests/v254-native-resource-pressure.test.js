import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {NativeArtworkLoadQueue} from '../src/native-artwork-load-queue.js';
import {snapshotLabelTexture} from '../src/paint-texture-source.js';
test('one shared native artwork installation lane prioritizes explicit requests and drains after failures',async()=>{
 const queue=new NativeArtworkLoadQueue(),order=[];let active=0,peak=0,release;
 const run=id=>async()=>{active++;peak=Math.max(peak,active);order.push(id);try{if(id==='first')await new Promise(r=>{release=r;});if(id==='priority')throw Error('decode failed');return id;}finally{active--;}};
 const a=queue.enqueue('first',run('first')),b=queue.enqueue('background',run('background')),c=queue.enqueue('priority',run('priority'));
 queue.prioritize('priority');const failed=assert.rejects(c,/decode failed/);await Promise.resolve();release();
 assert.equal(await a,'first');await failed;assert.equal(await b,'background');assert.equal(peak,1);assert.deepEqual(order,['first','priority','background']);
});
test('native label snapshots preserve NPOT dimensions and all RGBA pixels while releasing canvas',()=>{
 const src=new Uint8ClampedArray([1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24]);
 const canvas={width:3,height:2,getContext:()=>({getImageData:()=>({data:src})})};
 const texture=snapshotLabelTexture(THREE,canvas,true);
 assert.equal(texture.isDataTexture,true);assert.equal(texture.image.width,3);assert.equal(texture.image.height,2);assert.deepEqual([...texture.image.data],[...src.slice(12),...src.slice(0,12)]);assert.equal(texture.flipY,false);assert.equal(texture.generateMipmaps,true);assert.equal(texture.minFilter,THREE.LinearMipmapLinearFilter);assert.equal(canvas.width,0);assert.equal(canvas.height,0);
});
test('failed native readback retains original CanvasTexture rather than losing the artwork',()=>{
 const canvas={width:3,height:2,getContext:()=>({getImageData(){throw Error('unavailable');}})};
 const texture=snapshotLabelTexture(THREE,canvas,true);assert.equal(texture.isCanvasTexture,true);assert.equal(texture.image,canvas);assert.equal(canvas.width,3);
});
