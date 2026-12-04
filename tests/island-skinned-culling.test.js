import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {installIslandSkinBounds} from '../src/reletter/island-actors.js';

test('island rig bounds contain every vertex through weighted bone poses and scale',()=>{
 const g=new THREE.BufferGeometry(),mat=new THREE.MeshBasicMaterial();
 g.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,0,1,0,0,0,1,1,0,2,-1],3));
 g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(new Array(4).fill([0,1,0,0]).flat(),4));
 g.setAttribute('skinWeight',new THREE.Float32BufferAttribute([1,0,0,0,0,1,0,0,.5,.5,0,0,.1,.9,0,0],4));
 const mesh=new THREE.SkinnedMesh(g,mat),a=new THREE.Bone(),b=new THREE.Bone();
 a.add(b);b.position.y=1;mesh.add(a);mesh.updateMatrixWorld(true);
 mesh.bind(new THREE.Skeleton([a,b]));
 assert.equal(installIslandSkinBounds(mesh),true);
 const point=new THREE.Vector3();
 for(let i=0;i<24;i++){
  a.rotation.z=i*.4;b.rotation.x=i*.37;b.position.set(i*.05,1,i*.12);
  b.scale.set(1.6,.55,1.2);mesh.position.set(8,2,-9);mesh.updateMatrixWorld(true);
  mesh.computeBoundingSphere();
  for(let j=0;j<4;j++)assert.ok(mesh.boundingSphere.containsPoint(mesh.getVertexPosition(j,point)),`pose ${i}, vertex ${j}`);
 }
 const camera=new THREE.PerspectiveCamera(55,1,.1,100);
 camera.updateMatrixWorld(true);
 const frustum=new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
 for(const [x,visible] of [[600,false],[0,true]]){
  mesh.position.set(x,0,-20);mesh.updateMatrixWorld(true);
  mesh.boundingSphere=null;
  assert.equal(frustum.intersectsObject(mesh),visible);
 }
 mesh.skeleton.dispose();g.dispose();mat.dispose();
});
