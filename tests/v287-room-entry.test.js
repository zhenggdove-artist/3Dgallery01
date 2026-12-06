import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {AdventureView} from '../src/adventure-view.js';
import {createOddEffect} from '../src/reletter/odd-weapon-effects.js';

test('entry prepares the nearest 24 mature models and first playable update reuses them',async()=>{
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
 const view=Object.create(AdventureView.prototype);
 Object.assign(view,{scene,plants:new Map(),loot:new Map(),nextSync:0,
  world:{plants:Array.from({length:27},(_,i)=>({id:'plant-'+i,text:'庭院 '+i,position:[i,0,0],createdAt:1})),groundDrops:[],serverTime:100000}});
 await view.prepareEntryPlants(camera);
 assert.equal(view.plants.size,24);
 const original=[...view.plants.values()];
 assert.ok(original.every(o=>o.children[0].geometry.drawRange.count===o.children[0].userData.totalIdx));
 view.createRoomPlant=()=>{throw Error('unexpected first-frame construction');};
 view.update(.016,1,null,camera);
 assert.deepEqual([...view.plants.values()],original);
});

test('unshaped shot uses one immutable zero attribute for position and pigment',()=>{
 const f=createOddEffect(THREE,{charge:0,range:8,origin:[0,0,0],direction:[0,0,-1]},{pattern:'sniper',color:'#ffffff'});
 const geometry=f.root.geometry;
 assert.equal(geometry.getAttribute('position'),geometry.getAttribute('pigment'));
 assert.equal(geometry.getAttribute('position').count,2200);
 assert.ok(geometry.getAttribute('position').array.every(x=>x===0));
 assert.notEqual(geometry.getAttribute('seed'),geometry.getAttribute('position'));
 f.root.material.dispose();
});
