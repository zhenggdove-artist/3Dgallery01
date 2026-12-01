import test from 'node:test';
import assert from 'node:assert/strict';
import {OuterCity} from '../src/outer-city.js';
test('V222 unchanged city damage records skip repeated part scans while changed records apply',()=>{
 const city=Object.create(OuterCity.prototype),lots=[{id:'a',index:0},{id:'b',index:1}];let reads=0,applied=0;
 Object.assign(city,{lots,damage:{},lastDamage:null,liveDamageRevisions:new Map(),collapseAnimations:new Map(),fireField:{setLot(){applied++;}},applyPredictedFacade(){},hidePart(){},collapseLot(){},createChunks(){}});
 const record=hp=>({hp,maxHp:100,get parts(){reads++;return {};}}),a=record(100),b=record(100);
 city.syncDamage({a,b},1);assert.equal(reads,2);assert.equal(applied,2);
 city.syncDamage({a,b:record(99)},2);assert.equal(reads,3);assert.equal(applied,3);
 // Simulate the invalidation performed before an authoritative hit updates
 // the local facade. A subsequent snapshot must reconcile even same object.
 city.appliedDamageRecords.delete('a');city.damage.a.hp=50;
 city.syncDamage({a,b:city.lastDamage.b},3);assert.equal(reads,4);assert.equal(city.damage.a.hp,100);
});
