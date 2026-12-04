import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {GrassField} from '../src/grass-field.js';

test('stationary view reuses identical grass push envelopes while uniforms still move',()=>{
 const grass=new GrassField(new THREE.Scene(),{mobile:true,count:1800});
 const camera=new THREE.PerspectiveCamera(55,1.5,.1,575);
 camera.position.set(0,4,25);camera.lookAt(0,1,-25);
 const player=new THREE.Object3D();player.position.set(0,0,0);
 const roots=new Map([['p',player]]);
 try{
  grass.update(0,roots);grass.prepareVisibility(camera);
  const data=grass.innerVisibility,tree=data.tileTree;
  let marks=0;const mark=tree.mark.bind(tree);tree.mark=(...args)=>{marks++;return mark(...args);};
  const before=Array.from(data.pushCounts);
  player.position.x=1e-8;grass.update(1,roots);grass.prepareVisibility(camera);
  assert.deepEqual(Array.from(data.pushCounts),before);
  assert.equal(marks,0);
  assert.equal(grass.mesh.material.uniforms.uPlayers.value[0].x,1e-8);
  assert.equal(grass.mesh.material.uniforms.uTime.value,1);
  camera.lookAt(20,1,-25);grass.prepareVisibility(camera);
  assert.equal(marks,1,'actual camera turn must recompute immediately');
 }finally{grass.dispose();}
});
test('unchanged camera still refreshes changed grass push envelopes',()=>{
 const grass=new GrassField(new THREE.Scene(),{mobile:true,count:1800});
 const camera=new THREE.PerspectiveCamera(55,1.5,.1,575);
 camera.position.set(0,4,25);camera.lookAt(0,1,-25);
 const player=new THREE.Object3D();player.position.set(10000,0,10000);
 const roots=new Map([['p',player]]);
 try{
  grass.update(0,roots);grass.prepareVisibility(camera);
  const data=grass.innerVisibility,tree=data.tileTree,tile=data.boxes[0];
  let marks=0;const mark=tree.mark.bind(tree);tree.mark=(...args)=>{marks++;return mark(...args);};
  player.position.set(tile.minX,0,tile.minZ);grass.update(1,roots);grass.prepareVisibility(camera);
  assert.ok(data.pushCounts.some(n=>n>0));
  assert.equal(marks,1);
 }finally{grass.dispose();}
});
