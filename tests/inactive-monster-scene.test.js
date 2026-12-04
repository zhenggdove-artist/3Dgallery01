import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {IslandEnemies} from '../src/island-enemies.js';

test('inactive prewarmed rigs leave the scene and reattach with the same resources',()=>{
 const scene=new THREE.Scene(),initial=new THREE.Group(),other=new THREE.Group(),extra=new THREE.Group();
 const state={scene,models:new Map([['initial',initial],['other',other]]),current:null,
  extraModels:[extra],syncTestModels(){}};
 const sync=(model,active)=>IslandEnemies.prototype.sync.call(state,
  model?{id:model,model,active:true,position:[1,0,2]}:null,
  [{id:'extra',active,position:[4,0,5]}]);
 sync('initial',true);
 assert.deepEqual(scene.children,[initial,extra]);
 sync('other',false);
 assert.deepEqual(scene.children,[other]);
 assert.equal(initial.visible,false);
 assert.equal(extra.parent,null);
 sync('initial',true);
 assert.deepEqual(scene.children,[initial,extra]);
 assert.deepEqual(extra.position.toArray(),[4,0,5]);
});
