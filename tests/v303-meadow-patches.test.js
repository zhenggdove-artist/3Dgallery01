import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {GrassField,MEADOW_PATCH_RATIO,MEADOW_PATCH_WIDTH,meadowPatchSpan,useMeadowPatch} from '../src/grass-field.js';
test('grouped meadow spans borrow the exact selected buffer; no second instance array',()=>{
 for(let n=0;n<200;n++){const source=new Float32Array(n*6),p=meadowPatchSpan(source);assert.equal(p.buffer,source.buffer);assert.equal(p.length,Math.ceil(n/MEADOW_PATCH_RATIO)*6);}
 assert.equal(useMeadowPatch(70,20,0),true);assert.equal(useMeadowPatch(20,20,0),false);assert.equal(useMeadowPatch(70,50,0),false);assert.equal(useMeadowPatch(70,20,1),false);assert.equal(useMeadowPatch(33,40,0,true),true);
});
test('grouped far clumps reduce real submitted instances while near and affected tiles stay whole',()=>{
 const field=new GrassField(new THREE.Scene(),{mobile:true,count:12000,lod:true,stable:true,distantMeadow:true,groupedMeadow:true});
 const cam=new THREE.PerspectiveCamera(55,1,.1,400);cam.position.set(0,3,0);cam.lookAt(0,1,-80);
 try{
  field.setTerrainStyle({terrain:{grassDensity:1,flowerDensity:.8}});field.update(1,new Map());field.prepareVisibility(cam,null,390);
  const g=field.innerVisibility;const far=g.boxes.filter((t,i)=>g.active[i]&&t.lod&&t.selected.length),near=g.boxes.filter((t,i)=>g.active[i]&&!t.lod);
  assert.ok(far.length>0);assert.ok(near.length>0);
  assert.equal(g.geometry.instanceCount,near.reduce((n,t)=>n+t.selected.length/6,0));
  assert.equal(g.farMesh.geometry.instanceCount,far.reduce((n,t)=>n+Math.ceil(t.selected.length/6/4),0));
  assert.ok(g.farMesh.geometry.instanceCount<far.reduce((n,t)=>n+t.selected.length/6,0)*.4);
  const original=g.geometry.getAttribute('position'),patch=g.farMesh.geometry.getAttribute('position');assert.notEqual(original,patch);assert.equal(original.count,patch.count);
  for(let i=0;i<original.count;i++){assert.ok(Math.abs(patch.getX(i)-original.getX(i)*MEADOW_PATCH_WIDTH)<1e-6);assert.equal(patch.getY(i),original.getY(i));assert.ok(Math.abs(patch.getZ(i)-original.getZ(i)*MEADOW_PATCH_WIDTH)<1e-6);}
  const tile=far[0],player={visible:true,position:new THREE.Vector3((tile.minX+tile.maxX)/2,0,(tile.minZ+tile.maxZ)/2)};
  field.update(2,new Map([['p',player]]));field.prepareVisibility(cam,null,390);assert.ok(tile.pushes>0);assert.equal(tile.lod,0);
  for(const density of [0,.31,1]){field.setTerrainStyle({terrain:{grassDensity:density}});field.prepareVisibility(cam,null,390);for(const t of g.boxes)assert.equal(t.patch.length,Math.ceil(t.selected.length/6/4)*6);}
  assert.equal(field.flowerVisibility.grouped,false);assert.equal(field.outerFlowerVisibility.grouped,false);
 }finally{field.dispose();}
});
