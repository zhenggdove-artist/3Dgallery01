import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {WeaponParticleEffects} from '../src/weapon-particle-effects.js';
import {StableSpanStream,flushStableRanges} from '../src/visible-spans.js';
import {RenderMemoryManager} from '../src/render-residency.js';

test('V218 particle geometry leases preserve simultaneous emitters and release exactly once',()=>{
 const fx=new WeaponParticleEffects(new T.Scene()),item={id:'water',family:'water'};
 const a=fx.make('tidal',item,{amount:1200,range:16}),b=fx.make('tidal',item,{amount:1200,range:16}),c=fx.make('tidal',item,{amount:1200,range:18});
 assert.equal(a.geometry,b.geometry);assert.notEqual(a.geometry,c.geometry);
 assert.notEqual(a.material,b.material);assert.notEqual(a.material.uniforms,b.material.uniforms);
 a.material.uniforms.uAge.value=3;assert.equal(b.material.uniforms.uAge.value,0);
 let disposed=0;a.geometry.addEventListener('dispose',()=>disposed++);
 fx.disposeEntry(a);assert.equal(disposed,0);fx.disposeEntry(b);assert.equal(disposed,1);
 fx.disposeEntry(c);assert.equal(fx.particleGeometryLeases.size,0);
});
test('V218 pool discovery makes bounded progress during forced maintenance and respects live owners',()=>{
 const manager=new RenderMemoryManager({mobile:true});manager.maintenanceMs=Infinity;
 const list=Array.from({length:101},(_,i)=>({root:{parent:null},since:i}));const active=list[42],reserved=list[0];let disposed=[];
 const group={kind:'fx',list,keep:1,idleMs:1,root:e=>e.root,since:e=>e.since,dispose:e=>disposed.push(e)};
 manager.beginPoolScan([group],1000);
 assert.equal(manager.advancePoolScan(16),16);assert.ok(manager.hasPendingMaintenance());
 while(manager.poolScan)assert.ok(manager.advancePoolScan(16)<=16);
 active.root.parent={};
 while(manager.retireCandidates.length){manager.beginMaintenance();manager.advancePoolRetirement(1,16);}
 assert.equal(disposed.length,99);assert.ok(list.includes(active));assert.ok(list.includes(reserved));
});
test('V218 stable stream keeps its reusable metadata containers and correct pending uploads',()=>{
 const spans=Array.from({length:5},(_,i)=>Float32Array.from([i*3,i*3+1,i*3+2]));
 const a=new T.BufferAttribute(Float32Array.from(spans.flatMap(s=>[...s])),1),stream=new StableSpanStream(spans),dirty=[];
 const sets=new Set([stream.sources,stream.nextSources]),arrays=new Set([stream.segments,stream.nextSegments]);
 for(let i=0;i<50;i++){
  const list=spans.filter((_,j)=>(i+j)%3!==0);
  const n=stream.pack(a,list,0,dirty);flushStableRanges(a,dirty);
  assert.ok(sets.has(stream.sources));assert.ok(arrays.has(stream.segments));
  assert.deepEqual([...a.array.slice(0,n)].sort((a,b)=>a-b),list.flatMap(s=>[...s]).sort((a,b)=>a-b));
 }
});
