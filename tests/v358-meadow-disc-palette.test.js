import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {GrassField} from '../src/grass-field.js';
import {discFacePalette,originalDiscMaterial} from '../src/display-platforms.js';
import {terrainStyle,setTerrainStyle,TERRAIN_DEFAULTS} from '../src/shared/terrain-style.js';

test('new settings are independent, authorized, validated atomically and backward compatible',()=>{
 const world={environment:{skyBaseColor:'#123456',terrain:{grassLength:1.7}},revision:8};
 const initial=JSON.stringify(world);
 assert.equal(terrainStyle(world.environment).grassCoverage,1);
 for(const patch of [{grassCoverage:1.51},{grassCoverage:.99},{discTopColor:'red'},{discBottomColor:'#12345'}]){
  assert.ok(setTerrainStyle(world,true,patch).error);assert.equal(JSON.stringify(world),initial);
 }
 const change={grassCoverage:1.35,discTopColor:'#ff0000',discSideColor:'#00ff00',discBottomColor:'#0000ff'};
 assert.ok(setTerrainStyle(world,false,change).error);assert.equal(JSON.stringify(world),initial);
 const result=setTerrainStyle(world,true,change);
 assert.deepEqual(result.environment.terrain,{...TERRAIN_DEFAULTS,grassLength:1.7,...change});
 assert.equal(result.environment.skyBaseColor,'#123456');assert.equal(world.revision,9);
 assert.equal(setTerrainStyle(world,true,{discSideColor:'#AABBCC'}).environment.terrain.discTopColor,'#ff0000');
});
test('coverage edits retain instance data, flower behavior and shared distant geometry',()=>{
 const scene=new THREE.Scene(),field=new GrassField(scene,{mobile:true,count:12000,lod:true,stable:true,distantMeadow:true,groupedMeadow:true});
 try{
  const camera=new THREE.PerspectiveCamera(55,1,.1,400);camera.position.set(0,3,28);camera.lookAt(0,1,80);
  field.update(2,new Map([['p',{visible:true,position:new THREE.Vector3(0,0,30)}]]));field.prepareVisibility(camera,null,390);
  const batches=field.visibilityPairs.map(([mesh,d])=>({mesh,d,buffer:d.buffer,array:d.buffer.array,packed:d.packed,geometry:mesh.geometry,material:mesh.material,capacity:d.count}));
  const oldPad=field.innerVisibility.lastPad,oldFade=field.meadowFade.value.toArray(),children=scene.children.length;
  field.setTerrainStyle({terrain:{grassCoverage:1.35}});field.prepareVisibility(camera,null,390);
  assert.equal(field.mesh.material.uniforms.uNearCoverage.value,1.35);
  assert.equal(field.flowerMesh.material.uniforms.uNearCoverage.value,1);
  assert.ok(field.innerVisibility.lastPad>oldPad);
  assert.deepEqual(field.meadowFade.value.toArray(),oldFade);
  assert.equal(scene.children.length,children);
  for(const b of batches){assert.equal(b.d.buffer,b.buffer);assert.equal(b.d.buffer.array,b.array);assert.equal(b.d.packed,b.packed);assert.equal(b.mesh.geometry,b.geometry);assert.equal(b.mesh.material,b.material);assert.equal(b.d.count,b.capacity);}
  assert.ok(field.innerVisibility.boxes.filter(t=>t.pushes).every(t=>!t.lod));
  field.setTerrainStyle({});field.prepareVisibility(camera,null,390);
  assert.equal(field.innerVisibility.lastPad,oldPad);
 }finally{field.dispose();}
});
test('disc palette uniforms change in place, independently, without material rebuild',()=>{
 for(const material of [originalDiscMaterial(),new THREE.MeshBasicMaterial({map:new THREE.Texture()})]){
  const set=discFacePalette(material),shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <emissivemap_fragment>'};
  set(TERRAIN_DEFAULTS);material.onBeforeCompile(shader);
  const u=shader.uniforms,version=material.version,key=material.customProgramCacheKey();
  assert.deepEqual(u.uDiscOverrides.value.toArray(),[0,0,0]);
  set({...TERRAIN_DEFAULTS,discTopColor:'#ff0000',discBottomColor:'#0000ff'});
  assert.deepEqual(u.uDiscOverrides.value.toArray(),[0,1,1]);
  assert.equal(u.uDiscTop.value.getHexString(),'ff0000');assert.equal(u.uDiscBottom.value.getHexString(),'0000ff');
  assert.match(shader.vertexShader,/normal\.y/);assert.match(shader.fragmentShader,/discOverride/);
  set(TERRAIN_DEFAULTS);assert.deepEqual(u.uDiscOverrides.value.toArray(),[0,0,0]);
  assert.equal(material.version,version);assert.equal(material.customProgramCacheKey(),key);
  material.map?.dispose();material.dispose();
 }
});
