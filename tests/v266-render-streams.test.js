import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {StableSpanStream,repackVisibleSpans,flushStableRanges} from '../src/visible-spans.js';
import {residencyView} from '../src/render-residency.js';
import {CityVisibleIndices} from '../src/city-visible-indices.js';
test('retained V214 opaque stream copies and uploads fewer bytes for the same 360 rotating selections',()=>{
 const spans=Array.from({length:180},(_,i)=>new Float32Array((1000+(i*7919)%1800)*6).fill(i+1)),length=spans.reduce((n,s)=>n+s.length,0);
 const make=()=>{const a=new T.BufferAttribute(new Float32Array(length),1);let offset=0;for(const s of spans){a.array.set(s,offset);offset+=s.length;}return a;};
 const a=make(),b=make(),stable=new StableSpanStream(spans),oldStats={copiedBytes:0,dirtyBytes:0},newStats={copiedBytes:0,dirtyBytes:0},dirty=[];let previous=spans;
 for(let frame=0;frame<360;frame++){const angle=frame*Math.PI/90,next=spans.filter((_,i)=>Math.cos(i*2.399963-angle)>.35&&i%5!==0);const count=repackVisibleSpans(a,previous,next,oldStats);assert.equal(stable.pack(b,next,0,dirty,newStats),count);flushStableRanges(b,dirty,newStats);
  // Each record has a constant id. Counts verify identical submitted records,
  // not an order-sensitive comparison of opaque primitive packing.
  const histogram=arr=>{const counts=new Uint32Array(181);for(let i=0;i<count;i+=6)counts[arr[i]]++;return counts;};assert.deepEqual(histogram(a.array),histogram(b.array));previous=next;a.clearUpdateRanges();b.clearUpdateRanges();
 }
 assert.ok(newStats.copiedBytes<oldStats.copiedBytes*.2);assert.ok(newStats.dirtyBytes<oldStats.dirtyBytes*.2);
 console.log('V266 opaque stream comparison',JSON.stringify({oldStats,newStats}));
});
test('residency cache preserves exact camera projection and distance changes',()=>{
 const c=new T.PerspectiveCamera(55,1.5,.1,180);c.position.set(10,4,20);c.lookAt(0,1,0);
 for(let i=0;i<120;i++){if(i%3===0){c.position.x+=.4;c.lookAt(i,1,-20);}if(i%17===0){c.aspect+=.02;c.updateProjectionMatrix();}
  const distance=i%2?75:Infinity,v=residencyView(c,distance);const expected=new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);
  assert.ok(v.matrix.equals(expected));assert.equal(v.distance,Math.min(c.far,distance));assert.ok(v.eye.equals(c.position));
  const f=new T.Frustum().setFromProjectionMatrix(expected);for(let j=0;j<30;j++){const p=new T.Vector3(j*3-20,0,-30+j);assert.equal(v.frustum.containsPoint(p),f.containsPoint(p));}
 }
});
test('desktop native artwork guard follows camera turns without changing the infinite retirement range',()=>{
 const camera=new T.PerspectiveCamera(50,1,.1,180);
 camera.lookAt(0,0,-1);
 const v=residencyView(camera,Infinity,true);
 const back=new T.Vector3(5.5,0,-10),front=new T.Vector3(5.5,0,10);
 assert.equal(v.frustum.containsPoint(back),false);
 assert.equal(v.artworkGuardFrustum.containsPoint(back),true);
 assert.equal(v.artworkGuardFrustum.containsPoint(front),false);
 camera.lookAt(0,0,1);
 const rotated=residencyView(camera,Infinity,true);
 assert.equal(rotated.distance,camera.far);
 assert.equal(rotated.frustum.containsPoint(front),false);
 assert.equal(rotated.artworkGuardFrustum.containsPoint(front),true);
 assert.equal(rotated.artworkGuardFrustum.containsPoint(back),false);
});
