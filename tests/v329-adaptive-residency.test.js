import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {nativeMipDemand,createMipDemandSnapshot,triangleMipLowerBound} from '../src/artwork-mip-demand.js';
test('V329 face elimination ignores non-drawing UV-degenerate triangles and invalidates on material change',()=>{
 const camera=new T.PerspectiveCamera(55,1,.1,200);camera.position.z=30;camera.updateMatrixWorld(true);
 const matrix=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),view={matrix,frustum:new T.Frustum().setFromProjectionMatrix(matrix)};
 const front=new T.Mesh(new T.PlaneGeometry(3,3),new T.MeshBasicMaterial()),back=new T.Mesh(new T.PlaneGeometry(3,3),new T.MeshBasicMaterial({side:T.BackSide})),hidden=new T.Mesh();hidden.visible=false;
 back.geometry.attributes.uv.array.fill(0);
 const depth={front,back,side:hidden},report={};
 assert.equal(nativeMipDemand(depth,view,800,800,4096,4096,2,1,report),true);
 const check=createMipDemandSnapshot(depth,4096,4096,2);assert.equal(check(view,800,800),true);
 back.material.side=T.DoubleSide;assert.equal(check(view,800,800),false);
 back.material.side=T.BackSide;back.scale.x=-1;assert.equal(check(view,800,800),true);
 back.rotation.y=Math.PI;assert.equal(check(view,800,800),false);
});
test('V329 insufficient projected footprint retains full original and records reason',()=>{
 const camera=new T.PerspectiveCamera(55,1,.1,200);camera.position.z=2;camera.updateMatrixWorld(true);
 const matrix=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),front=new T.Mesh(new T.PlaneGeometry(3,3)),hidden=new T.Mesh();hidden.visible=false;const report={};
 assert.equal(nativeMipDemand({front,back:hidden,side:hidden},{matrix},800,800,2048,1632,2,1,report),false);
 assert.equal(report.reason,4);assert.equal(report.part,0);assert.ok(report.bound<8);
});
test('V329 vector certificate preserves affine result and captures rotated UV footprints',()=>{
 const c=Math.SQRT1_2;
 assert.equal(triangleMipLowerBound([0,0,1,0,0,100,0,1,1600,0,0,100,1,0,1600]),16);
 assert.ok(Math.abs(triangleMipLowerBound([0,0,1,0,0,100,0,1,1600*c,1600*c,0,100,1,-1600*c,1600*c])-16)<1e-10);
});
