import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {triangleMipLowerBound,nativeMipDemand,artworkDepthMayDraw,classifyArtworkDepth} from '../src/artwork-mip-demand.js';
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

test('V334 unified sphere and box classification preserves 240 exact camera poses',()=>{
 const root=new T.Group(),parent=new T.Group();parent.add(root);
 const make=()=>{const m=new T.MeshBasicMaterial();m.userData.flatArtwork=true;const p=new T.Mesh(new T.PlaneGeometry(4,2),m);root.add(p);return p;};
 const depth={front:make(),back:make(),side:make()};depth.back.position.z=-.1;depth.side.rotation.y=Math.PI/2;
 const cam=new T.PerspectiveCamera(55,1.3,.1,200),frustum=new T.Frustum(),matrix=new T.Matrix4();
 for(let i=0;i<240;i++){parent.position.set(Math.sin(i)*3,0,Math.cos(i*.3)*5);root.position.set(Math.cos(i*.19)*18,2,-10);root.rotation.y=i*.37;root.scale.set(i%7===0?-2:1,1,.8);depth.back.visible=i%3!==0;depth.side.material.visible=i%5!==0;depth.front.frustumCulled=i%13!==0;cam.position.set(Math.cos(i*.7)*9,3,Math.sin(i*.7)*9);cam.lookAt(Math.sin(i*.2)*10,2,-8);cam.updateMatrixWorld(true);frustum.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));root.updateWorldMatrix(true,true);const sphere=Object.values(depth).some(p=>p.visible&&frustum.intersectsObject(p));assert.equal(classifyArtworkDepth(root,depth,frustum),sphere?(artworkDepthMayDraw(root,depth,frustum)?2:1):0,'pose '+i);}
});
test('V334 first drawable sphere checked once',()=>{const root=new T.Group(),m=new T.MeshBasicMaterial();m.userData.flatArtwork=true;const front=new T.Mesh(new T.PlaneGeometry(4,2),m),back=new T.Mesh(),side=new T.Mesh();root.add(front,back,side);back.visible=side.visible=false;const cam=new T.PerspectiveCamera(60,1,.1,100);cam.position.z=10;cam.updateMatrixWorld(true);const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));const hit=frustum.intersectsObject.bind(frustum);let calls=0;frustum.intersectsObject=p=>{calls++;return hit(p);};assert.equal(classifyArtworkDepth(root,{front,back,side},frustum),2);assert.equal(calls,1);});
