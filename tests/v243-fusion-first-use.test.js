import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {NumberedWeaponEffects,REQUESTED_VFX,nativeWarmCopyPlan,budgetedNativeOptions} from '../src/numbered-weapon-effects.js';
const options=fusion=>({size:1,quality:1,detail:fusion?.55:1,density:fusion?.3:.5,speed:1});
test('every native asset can serve a main and both same-asset ingredient echoes without a cold acquire',()=>{
 const scene=new THREE.Scene(),view=new NumberedWeaponEffects(scene);
 const unique=new Map(Object.values(REQUESTED_VFX).map(s=>[s.asset,s]));
 for(const spec of unique.values()){
  const list=[],reserves=new Map();
  for(const fusion of nativeWarmCopyPlan(spec)){
   const o=budgetedNativeOptions(spec,options(fusion)),group=new THREE.Group();
   group.userData.templeNativeDetail=o.detail;group.userData.templeNativeDensity=o.density;
   const fx={group,reset(){},setOptions(){},dispose(){this.disposed=true;}};
   list.push(fx);const key=view.layoutKey(spec.asset,fx);reserves.set(key,(reserves.get(key)||0)+1);
  }
  view.prewarmed.set(spec.asset,list);view.warmReserve.set(spec.asset,reserves);
  view.create=()=>{throw Error('unexpected cold allocation for '+spec.asset);};
  const main=view.acquire(spec,options(false));
  if(spec.number===47){view.recycle(spec,main);continue;}
  const echoA=view.acquire(spec,options(true)),echoB=view.acquire(spec,options(true));
  assert.notEqual(echoA,echoB);assert.notEqual(main,echoA);assert.notEqual(main,echoB);
  for(const fx of [main,echoA,echoB])view.recycle(spec,fx);
  for(const [key,count] of reserves)assert.equal(list.filter(fx=>view.layoutKey(spec.asset,fx)===key).length,count);
 }
 assert.equal(view.acquisitionStats.misses,0);assert.equal(view.acquisitionStats.layoutFallbacks,0);
});
test('warm plan retains five main clam waves plus both echo starts, with bounded reserve',()=>{
 assert.deepEqual(nativeWarmCopyPlan({number:33,asset:'tidal-surge'}),[false,false,false,false,false,true,true]);
 assert.deepEqual(nativeWarmCopyPlan({number:47,asset:'dimensional-rend'}),[false]);
});
