import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {wantedPage,wantedArtworks} from '../src/shared/wanted-list.js';
import {ReletterPresentation} from '../src/reletter-presentation.js';
test('exhibiting artists fill seeded first page before empty profiles, every page remains unique',()=>{
 const profiles={},customArtworks=[];
 for(let i=0;i<20;i++){const key='p'+i;profiles[key]={key,wanted:{name:'Artist '+i,createdAt:i+1,hidden:i===19}};if(i>=8&&i<19)customArtworks.push({id:'art'+i,owner:key});}
 const world={profiles,customArtworks,removedArtworkIds:['art18']};
 for(const seed of [1,2,123,456]){
  const first=wantedPage(world,0,seed),all=Array.from({length:first.pages},(_,i)=>wantedPage(world,i,seed).entries).flat();
  assert.equal(first.entries.length,6);assert.ok(first.entries.every(p=>p.hasArtwork));assert.equal(all.length,19);assert.equal(new Set(all.map(p=>p.key)).size,19);
  assert.ok(all.slice(0,10).every(p=>p.hasArtwork));assert.ok(all.slice(10).every(p=>!p.hasArtwork));
  for(const p of all)assert.deepEqual(p.artworkIds,wantedArtworks(world,p.key).map(a=>a.id));
 }
 world.removedArtworkIds=customArtworks.slice(2).map(a=>a.id);
 const few=wantedPage(world,0,123);assert.deepEqual(few.entries.slice(0,2).map(p=>p.key),['p8','p9']);assert.ok(few.entries.slice(2).every(p=>!p.hasArtwork));
});
test('pose restore reuses snapshots without aliasing, restores in reverse order and releases actor references',()=>{
 const p=Object.assign(Object.create(ReletterPresentation.prototype),{restore:[],restorePool:{position:[],quaternion:[]}}),o=new THREE.Object3D();
 o.position.set(1,2,3);p.savePose(o,'position');o.position.set(4,5,6);p.savePose(o,'position');o.position.set(7,8,9);
 p.beforeAnimation();assert.deepEqual(o.position.toArray(),[1,2,3]);assert.equal(p.restorePool.position.length,2);assert.ok(p.restorePool.position.every(e=>e[0]===null));
 const entries=new Set(p.restorePool.position);p.savePose(o,'position');assert.ok(entries.has(p.restore[0]));p.beforeAnimation();
});
