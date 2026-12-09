import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {triangleMipLowerBound,nativeMipDemand} from '../src/artwork-mip-demand.js';
import {nativeMipTailSize,exactImplicitMipLevel} from '../src/artwork-native-mip-pages.js';
test('V326 derivative certificate handles affine, perspective and degenerate triangles',()=>{
 assert.equal(triangleMipLowerBound([0,0,1,0,0,100,0,1,1600,0,0,100,1,0,1600]),16);
 assert.equal(triangleMipLowerBound([0,0,1,0,0,100,0,1,400,0,0,100,1,0,400]),4);
 assert.equal(triangleMipLowerBound([0,0,1,0,0,0,0,1,400,0,0,100,1,0,400]),0);
 assert.equal(triangleMipLowerBound([0,0,.0001,0,0,1,0,1,400,0,0,1,1,0,400]),0);
});
test('V326 uses actual projection and viewport, rejects close and enlarged art',()=>{
 const camera=new T.PerspectiveCamera(60,1,.1,200),mesh=new T.Mesh(new T.PlaneGeometry(3,3),new T.MeshBasicMaterial()),root=new T.Group();root.add(mesh);
 const hidden=new T.Mesh();hidden.visible=false;const depth={front:mesh,back:hidden,side:hidden};
 const view=()=>{camera.updateMatrixWorld(true);const matrix=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);return {matrix,frustum:new T.Frustum().setFromProjectionMatrix(matrix)};};
 camera.position.z=20;assert.equal(nativeMipDemand(depth,view(),800,800,4096,4096),true);
 camera.position.z=2;assert.equal(nativeMipDemand(depth,view(),800,800,4096,4096),false);
 camera.position.z=20;root.scale.setScalar(10);assert.equal(nativeMipDemand(depth,view(),800,800,4096,4096),false);
 root.scale.setScalar(1);assert.equal(nativeMipDemand(depth,view(),6400,6400,4096,4096),false);
});
test('V326 tail storage contains every remaining exact NPOT mip level',()=>{
 const t=nativeMipTailSize(3947,2219,2);assert.deepEqual([t.width,t.height,t.level],[986,554,2]);assert.ok(t.bytes<3947*2219*4/10);
});

test('V326 only exact integral native mip footprints may use original implicit sampler',()=>{assert.equal(exactImplicitMipLevel(2048,2048),2);assert.equal(exactImplicitMipLevel(3074,2050),1);assert.equal(exactImplicitMipLevel(3073,2049),0);assert.equal(exactImplicitMipLevel(2048,1357),0);});
