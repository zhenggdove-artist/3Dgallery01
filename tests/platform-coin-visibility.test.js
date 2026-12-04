import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

globalThis.matchMedia??=()=>({matches:false});
const {TempleArena}=await import('../src/arena-view.js');

test('platform coins retain their exact visible transforms after instance compaction',()=>{
 const geometry=new THREE.SphereGeometry(.5);
 const material=new THREE.MeshBasicMaterial();
 const mesh=new THREE.InstancedMesh(geometry,material,3);
 const visible=new THREE.Matrix4().makeTranslation(0,0,-5);
 const outside=new THREE.Matrix4().makeTranslation(40,0,-5);
 const availableButHidden=new THREE.Matrix4().makeTranslation(1,0,-5);
 const arena={coinMesh:mesh,platformCoinMatrices:[outside,availableButHidden,visible],platformCoinActive:new Uint8Array([1,0,1])};
 const camera=new THREE.PerspectiveCamera(60,1,.1,100);
 camera.updateMatrixWorld(true);
 const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 TempleArena.prototype.prepareCoinVisibility.call(arena,frustum);
 assert.equal(mesh.count,1);
 const rendered=new THREE.Matrix4();
 mesh.getMatrixAt(0,rendered);
 assert.ok(rendered.equals(visible));
 camera.position.set(40,0,0);camera.updateMatrixWorld(true);
 frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 TempleArena.prototype.prepareCoinVisibility.call(arena,frustum);
 assert.equal(mesh.count,1);
 mesh.getMatrixAt(0,rendered);
 assert.ok(rendered.equals(outside));
 geometry.dispose();material.dispose();mesh.dispose();
});
