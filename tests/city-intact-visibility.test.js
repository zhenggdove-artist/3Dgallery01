import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {CityVisibilityTree,CityVisibleIndices} from '../src/city-visible-indices.js';

test('intact lots use tight bounds; displaced lots can enter the view before the camera moves',()=>{
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute([3,0,-5,3.5,0,-5,3,1,-5],3));
 geometry.setAttribute('cityLotId',new THREE.Float32BufferAttribute([42,42,42],1));
 geometry.setIndex([0,1,2]);
 const camera=new THREE.PerspectiveCamera(40,1,.1,100);
 camera.updateMatrixWorld();
 const vp=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
 const frustum=new THREE.Frustum().setFromProjectionMatrix(vp);
 const cull=new CityVisibleIndices(geometry);
 cull.prepare(frustum);
 assert.equal(geometry.drawRange.count,0);
 assert.equal(cull.markLotDeformed(42),true);
 cull.prepare(frustum);
 assert.equal(geometry.drawRange.count,3);
 assert.equal(cull.markLotDeformed(42),false);
 cull.resetLotBounds();
 cull.prepare(frustum);
 assert.equal(geometry.drawRange.count,0);
 geometry.dispose();
});

test('changing one lot refits its ancestor bounds without exposing other lots',()=>{
 const box=x=>new THREE.Box3(new THREE.Vector3(x,0,-5),new THREE.Vector3(x+1,1,-4));
 const boxes=Array.from({length:24},(_,i)=>box(50+i));
 const tree=new CityVisibilityTree(boxes,{mutable:true});
 const camera=new THREE.PerspectiveCamera(40,1,.1,100);
 const frustum=new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
 const visible=new Uint8Array(boxes.length);
 tree.mark(frustum,visible);
 assert.equal(visible.some(Boolean),false);
 tree.updateBox(23,box(0));
 tree.mark(frustum,visible);
 assert.deepEqual(Array.from(visible),boxes.map(box=>Number(frustum.intersectsBox(box))));
 assert.equal(visible[23],1);
 tree.updateBox(23,box(73));
 tree.mark(frustum,visible);
 assert.equal(visible.some(Boolean),false);
});
