import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {PlayerController} from '../src/player-controller.js';

test('Wanted jump prioritizes a close artwork view in portrait and landscape',()=>{
 for(const aspect of [.45,1.7]){
  const camera=new THREE.PerspectiveCamera(50,aspect,.1,500);
  const root=new THREE.Group();root.position.set(0,0,0);
  const body=new THREE.Mesh(new THREE.BoxGeometry(30,30,30));root.add(body);
  const art=new THREE.Box3(new THREE.Vector3(-5,0,5),new THREE.Vector3(5,10,6));
  const controller={camera,root,enabled:false,role:'fighter'};
  PlayerController.prototype.frameWantedArtwork.call(controller,art,0);
  PlayerController.prototype.updateCamera.call(controller,1,true);
  camera.updateMatrixWorld(true);
  assert.ok(camera.position.z>root.position.z&&camera.position.z<art.min.z,'camera is in front of the fighter and outside the artwork');
  const p=art.getCenter(new THREE.Vector3()).project(camera);
  assert.ok(Math.abs(p.x)<1e-6&&Math.abs(p.y)<1e-6&&Math.abs(p.z)<1);
  assert.equal(controller.distance,7,'normal camera does not inherit a distant zoom');
  controller.enabled=true;PlayerController.prototype.updateCamera.call(controller,1,true);
  assert.ok(controller.wantedArtworkView,'closing panel does not reset the framing until player moves');
 }
});
test('Wanted jump caps front clearance even for a distant landing or large model',()=>{
 for(const heading of [0,Math.PI/2,Math.PI]){
  const camera=new THREE.PerspectiveCamera(50,.45,.1,500);
  const root=new THREE.Group(),back=new THREE.Vector3(-Math.sin(heading),0,-Math.cos(heading));
  root.position.copy(back).multiplyScalar(100);
  const art=new THREE.Box3(new THREE.Vector3(-15,0,-15),new THREE.Vector3(15,30,15));
  const controller={camera,root};
  PlayerController.prototype.frameWantedArtwork.call(controller,art,heading);
  const view=controller.wantedArtworkView;
  assert.ok(!art.containsPoint(view.position));
  const depth=15*(Math.abs(back.x)+Math.abs(back.z));
  const gap=view.position.clone().sub(view.center).dot(back)-depth;
  assert.ok(gap>=2-1e-9&&gap<=8+1e-9);
  assert.equal(controller.distance,7);
 }
});
