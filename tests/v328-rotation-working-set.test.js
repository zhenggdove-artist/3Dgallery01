import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createMipDemandSnapshot,regionalMipCandidate,createRegionalMipSnapshot,nativeMipDemand} from '../src/artwork-mip-demand.js';
import {sharedIslandClips} from '../src/reletter/island-actors.js';
import {packRubble,packedRubbleMaterial} from '../src/city-ruins-vfx.js';
test('V328 exact view cache invalidates on projection, transforms, geometry and resolution',()=>{
 const root=new T.Group(),front=new T.Mesh(new T.PlaneGeometry(3,3)),hidden=new T.Mesh();hidden.visible=false;root.add(front);
 const depth={front,back:hidden,side:hidden},camera=new T.PerspectiveCamera(60,1,.1,200),check=createMipDemandSnapshot(depth,4096,4096,2);
 const view=()=>{camera.updateMatrixWorld(true);const matrix=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);return {matrix,frustum:new T.Frustum().setFromProjectionMatrix(matrix)};};
 camera.position.z=20;assert.equal(check(view(),800,800),true);assert.equal(check(view(),800,800),true);
 root.scale.setScalar(10);assert.equal(check(view(),800,800),false);root.scale.setScalar(1);assert.equal(check(view(),800,800),true);
 assert.equal(check(view(),6400,6400),false);
 camera.position.z=2;assert.equal(check(view(),800,800),false);
 camera.position.z=20;assert.equal(check(view(),800,800),true);
 front.geometry.attributes.uv.array.fill(0);front.geometry.attributes.uv.needsUpdate=true;assert.equal(check(view(),800,800),false);
});
test('V328 regional candidate is yaw independent and rejects near or enlarged artwork',()=>{
 const front=new T.Mesh(new T.PlaneGeometry(3,3)),hidden=new T.Mesh();hidden.visible=false;
 const depth={front,back:hidden,side:hidden},camera=new T.PerspectiveCamera(55,1,.1,200);
 camera.position.z=100;const check=()=>regionalMipCandidate(depth,camera,390,390,4096,4096,2);
 assert.equal(check(),true);for(let i=0;i<20;i++){camera.rotation.y=i*Math.PI/10;assert.equal(check(),true);}
 camera.position.z=2;assert.equal(check(),false);camera.position.z=100;front.scale.setScalar(20);assert.equal(check(),false);
});
test('V328 shared monster tracks retain exact previous filter and independent actions',()=>{
 const clip=new T.AnimationClip('Walk',1,[new T.VectorKeyframeTrack('hips.position',[0,1],[0,0,0,1,1,1]),new T.NumberKeyframeTrack('.rotation[x]',[0,1],[0,1])]),asset={animations:[clip]};
 const a=sharedIslandClips(asset),b=sharedIslandClips(asset);assert.equal(a,b);assert.equal(a[0].tracks.length,1);assert.equal(clip.tracks.length,2);
 assert.deepEqual(a[0].tracks[0].values,clip.tracks[1].values);
 const r1=new T.Object3D(),r2=new T.Object3D(),m1=new T.AnimationMixer(r1),m2=new T.AnimationMixer(r2);
 const x=m1.clipAction(a[0]).play(),y=m2.clipAction(b[0]).play();m1.update(.3);m2.update(.7);assert.notEqual(x.time,y.time);assert.notEqual(r1.rotation.x,r2.rotation.x);
});
test('V328 indexed city scrap reconstructs exact original triangle attributes',()=>{
 const root=new T.Group(),source=new T.BoxGeometry(1,2,3),mat=new T.MeshStandardMaterial({color:'#aabbcc',roughness:.92});const child=new T.Mesh(source,mat);root.add(child);child.position.set(1,2,3);root.updateMatrixWorld(true);
 const p=source.attributes.position,n=source.attributes.normal,idx=source.index,v=new T.Vector3(),normalMatrix=new T.Matrix3().getNormalMatrix(child.matrixWorld);
 const expected={position:[],normal:[],color:[],rubbleLocal:[],rubbleSurface:[]};
 for(let i=0;i<idx.count;i++){const k=idx.getX(i);v.fromBufferAttribute(p,k);expected.rubbleLocal.push(...v.toArray());v.applyMatrix4(child.matrixWorld);expected.position.push(...v.toArray());v.fromBufferAttribute(n,k).applyNormalMatrix(normalMatrix);expected.normal.push(...v.toArray());expected.color.push(mat.color.r,mat.color.g,mat.color.b);expected.rubbleSurface.push(-1,mat.metalness);}
 const packed=packRubble(root,packedRubbleMaterial()),g=packed.geometry;
 assert.ok(g.index);assert.ok(g.attributes.position.count<idx.count);
 for(const [key,values] of Object.entries(expected)){const a=g.getAttribute(key),actual=[];for(let i=0;i<g.index.count;i++){const k=g.index.getX(i)*a.itemSize;for(let j=0;j<a.itemSize;j++)actual.push(a.array[k+j]);}assert.deepEqual(new Float32Array(actual),new Float32Array(values),key);}
 g.dispose();packed.material.dispose();
});

test('V328 spatial envelope rejects an otherwise safe mip when any orbit position can approach',()=>{
 const front=new T.Mesh(new T.PlaneGeometry(3,3)),hidden=new T.Mesh();hidden.visible=false;
 const depth={front,back:hidden,side:hidden},camera=new T.PerspectiveCamera(55,1,.1,200),center=new T.Vector3(0,0,100),check=createRegionalMipSnapshot(depth,4096,4096,2);
 for(let i=0;i<20;i++){camera.position.copy(center).add(new T.Vector3(7*Math.sin(i),0,7*Math.cos(i)));camera.lookAt(0,0,0);assert.equal(check(camera,390,390,center,7),true);}
 assert.equal(check(camera,390,390,center,99),false);
});
