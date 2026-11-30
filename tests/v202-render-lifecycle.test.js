import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {NumberedWeaponEffects} from '../src/numbered-weapon-effects.js';
import {RenderMemoryManager} from '../src/render-residency.js';
import {repackVisibleSpans} from '../src/visible-spans.js';
import {CityVisibleIndices} from '../src/city-visible-indices.js';
import {TempleNetwork} from '../src/network.js';
test('native fusion and main reserve survives full pool and budgeted retirement',()=>{
 const v=new NumberedWeaponEffects(new THREE.Scene()),asset='arc-ray',spec={asset,number:8};
 let disposed=0;
 const make=(detail,density)=>({group:Object.assign(new THREE.Group(),{userData:{templeNativeDetail:detail,templeNativeDensity:density,templeIdleSince:0}}),reset(){},setOptions(){},dispose(){disposed++;}});
 const main=make(1,.5),fusion=make(.55,.3),list=[main,make(1,.5),make(1,.5),make(1,.5)];
 v.prewarmed.set(asset,list);v.warmReserve.set(asset,new Map([['1:0.5',1],['0.55:0.3',1]]));
 v.recycle(spec,fusion);assert.equal(disposed,1);assert.ok(list.includes(fusion));
 const mgr=new RenderMemoryManager();mgr.maintenanceMs=Infinity;mgr.sweepPools(v.idlePoolGroups(),performance.now()+31000);
 assert.ok(list.includes(main)&&list.includes(fusion));assert.equal(list.length,2);
 const chosen=v.acquire(spec,{detail:.55,density:.3});assert.equal(chosen,fusion);assert.equal(list[0],main);
 v.recycle(spec,chosen);v.dispose();
});
test('exact span repacking skips unchanged suffix at same offset',()=>{
 const a=new Uint32Array([1,2]),b=new Uint32Array([3,4]),c=new Uint32Array([5,6]);
 const attr=new THREE.BufferAttribute(new Uint32Array([1,2,5,6]),1);
 assert.equal(repackVisibleSpans(attr,[a,c],[b,c]),4);
 assert.deepEqual([...attr.array],[3,4,5,6]);
 assert.deepEqual(attr.updateRanges,[{start:0,count:2}]);
});
test('disjoint runs of same city lot perform one exact box test per lot',()=>{
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,1,0,0,0,1,0,10,0,0,11,0,0,10,1,0],3));
 geo.setAttribute('cityLotId',new THREE.Float32BufferAttribute([0,0,0,1,1,1],1));geo.setIndex([0,1,2,3,4,5,0,1,2]);
 const batch=new CityVisibleIndices(geo);let calls=0;batch.prepare({intersectsBox:()=>++calls===1});
 assert.equal(calls,2);assert.equal(geo.drawRange.count,6);assert.deepEqual([...geo.index.array.slice(0,6)],[0,1,2,0,1,2]);geo.dispose();
});
test('world recovery deduplicates within session and cancels stale reads',async()=>{
 const network=new TempleNetwork({backendUrl:'https://example.invalid'});network.token='old';
 network.request=(path,{abortController})=>new Promise((resolve,reject)=>{abortController.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true});});
 const a=network.world();const rejected=assert.rejects(a,/aborted/);assert.equal(network.world(),a);
 network.token='new';const b=network.world();const rejectedB=assert.rejects(b,/aborted/);
 assert.notEqual(a,b);await rejected;assert.equal(network.world(),b);
 network.token='';network.close();await rejectedB;assert.equal(network.worldRead,null);
});
