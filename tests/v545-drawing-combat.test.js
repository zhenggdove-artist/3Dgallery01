import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createDamageNumbers} from '../src/reletter/damage-numbers.js';
import {GoldenBursts} from '../src/golden-burst.js';
import {IslandEnemies} from '../src/island-enemies.js';

test('drawing suspends damage DOM allocation, clears old hits and does not replay suppressed events',()=>{
 class Node{
  constructor(){this.children=[];this.style={};this.dataset={};this.hidden=false;}
  setAttribute(){}
  append(...nodes){for(const node of nodes){node.parentNode=this;this.children.push(node);}}
  replaceChildren(){this.children=[];}
 }
 globalThis.document={createElement:()=>new Node(),createTextNode:()=>new Node(),body:new Node(),head:new Node()};
 globalThis.matchMedia=()=>({matches:false});
 try{
  let calls=0;
  const numbers=createDamageNumbers(THREE,{labelPlacement:()=>{calls++;return {keepVisible:true};}});
  const event=id=>({id,time:100,kind:'critical',amount:123,position:[0,0,0]});
  numbers.receive([event(1)],100);assert.equal(numbers.count(),1);
  assert.equal(calls,1);
  numbers.setSuspended(true);assert.equal(numbers.layer.hidden,true);assert.equal(numbers.count(),0);
  const previous= numbers.layer.children.length;
  const hidden=Array.from({length:40},(_,i)=>event(i+2));
  numbers.receive(hidden,100,()=>{throw Error('unexpected visibility computation');});
  numbers.update(null,100,100);
  assert.equal(numbers.layer.children.length,previous);assert.equal(calls,1);
  numbers.setSuspended(false);
  numbers.receive(hidden,100);assert.equal(numbers.count(),0);
  numbers.receive([event(42)],100);assert.equal(numbers.count(),1);assert.equal(numbers.layer.hidden,false);
 }finally{delete globalThis.document;delete globalThis.matchMedia;}
});

test('drawing prevents new death effects and clears old burst meshes without replaying suppressed deaths',()=>{
 const scene=new THREE.Scene(),burst=new GoldenBursts(scene);
 burst.play([0,0,0],'previous');assert.equal(burst.active.length,1);
 burst.setSuspended(true);assert.equal(burst.active.length,0);
 burst.play([0,0,0],'hidden');assert.equal(burst.active.length,0);
 burst.setSuspended(false);burst.play([0,0,0],'hidden');assert.equal(burst.active.length,0);
 burst.play([0,0,0],'fresh');assert.equal(burst.active.length,1);
 burst.setSuspended(true);
});
test('monster skills are not constructed in the editor and existing effects are cleared',()=>{
 const enemies=new IslandEnemies(new THREE.Scene());
 let calls=0;
 enemies.attackEffects.sync=(states)=>{calls++;assert.equal(states.length,0);};
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());
 enemies.scene.add(mesh);enemies.spells.set('old',mesh);
 enemies.setCombatPresentationSuspended(true);
 assert.equal(enemies.spells.size,0);assert.equal(mesh.parent,null);assert.equal(calls,1);
 enemies.update(0,100,100,null);
 assert.equal(calls,1);
});

test('status effects remain current but do not create visual entries while drawing',async()=>{
 const {ElementalStatusVisuals}=await import('../src/elemental-status-visuals.js');
 const visuals=new ElementalStatusVisuals(),scene=new THREE.Scene(),root=new THREE.Group();scene.add(root);
 const expiry=Date.now()+10000;
 visuals.sync(root,{freeze:{until:expiry}});
 assert.equal(visuals.entries.size,1);
 visuals.setSuspended(true);assert.equal(visuals.entries.size,0);
 visuals.sync(root,{paralysis:{until:expiry}});
 assert.equal(visuals.entries.size,0);
 visuals.setSuspended(false);assert.equal(visuals.entries.get(root).active,'paralysis');
 visuals.clear(root);
});
