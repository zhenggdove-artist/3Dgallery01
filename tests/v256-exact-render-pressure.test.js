import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CitySplinterField} from '../src/city-splinter-field.js';
import {markMergedUpdateRange} from '../src/visible-spans.js';
test('pending ranges never accumulate across thousands of unsubmitted combat updates',()=>{
 const attr=new THREE.BufferAttribute(new Float32Array(512),1);
 const covered=new Uint8Array(512);
 let seed=17;
 for(let i=0;i<10000;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const start=seed%500,count=1+(seed%12);
  covered.fill(1,start,start+count);markMergedUpdateRange(attr,start,count);
 }
 const actual=new Uint8Array(512);
 for(const {start,count} of attr.updateRanges)actual.fill(1,start,start+count);
 assert.deepEqual(actual,covered);
 assert.ok(attr.updateRanges.length<=256);
 attr.clearUpdateRanges();markMergedUpdateRange(attr,0,512);markMergedUpdateRange(attr,20,4);
 assert.deepEqual(attr.updateRanges,[{start:0,count:512}]);
});
test('live city splinters keep all authored trajectories, slot order and lifetime while zero slots never draw',()=>{
 const field=new CitySplinterField(new THREE.Group(),true);
 assert.equal([...field.items.values()].reduce((n,p)=>n+p.mesh.count,0),0);
 const lot={index:2,x:3,z:4,height:10},temp=new THREE.Object3D();
 for(let frame=0;frame<300;frame++){
  if(frame<100&&frame%2===0)field.burst(lot,frame%10,null,frame+7);
  field.update(1/60);
  for(const p of field.items.values()){
   const live=p.records.filter(Boolean);
   assert.equal(p.mesh.count,live.length);assert.equal(p.mesh.visible,live.length>0);
   for(let i=0;i<live.length;i++){
    const r=live[i];temp.position.set(r.x,r.y,r.z);temp.rotation.set(r.rx,r.ry,r.rz);temp.scale.setScalar(r.scale);temp.updateMatrix();
    assert.deepEqual(Array.from(p.mesh.instanceMatrix.array.subarray(i*16,i*16+16)),Array.from(new Float32Array(temp.matrix.elements)));
   }
  }
 }
 for(let i=0;i<220;i++)field.update(1/60);
 assert.equal(field.active,0);assert.ok([...field.items.values()].every(p=>!p.mesh.visible&&p.mesh.count===0));
 field.reset();field.dispose();assert.equal(field.items.size,0);
});
