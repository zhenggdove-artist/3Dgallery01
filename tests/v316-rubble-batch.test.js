import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {CITY_LOTS} from '../src/shared/city-layout.js';
import {buildBrokenStructure,packStaticRubblePiece,packedRubbleMaterial} from '../src/city-ruins-vfx.js';
import {OuterCity} from '../src/outer-city.js';
const meshes=root=>{const a=[];root.traverse(o=>{if(o.isMesh)a.push(o);});return a;};
function sourceTriangles(root){root.updateMatrixWorld(true);const inv=root.matrixWorld.clone().invert(),m=new T.Matrix4(),nmat=new T.Matrix3(),v=new T.Vector3(),n=new T.Vector3(),out=[];for(const o of meshes(root)){const g=o.geometry,a=g.attributes;m.multiplyMatrices(inv,o.matrixWorld);nmat.getNormalMatrix(m);for(let i=0;i<(g.index?.count||a.position.count);i++){const j=g.index?g.index.getX(i):i;v.fromBufferAttribute(a.position,j);const local=v.toArray();v.applyMatrix4(m);n.fromBufferAttribute(a.normal,j).applyNormalMatrix(nmat);out.push([...v.toArray(),...n.toArray(),...local,...o.material.color.toArray(),o.material.userData.cityScarSeed??-1,o.material.metalness]);}}return out;}
test('indexed static rubble preserves all source triangles, local scar coordinates, normals and materials',()=>{
 const lot=CITY_LOTS[3],root=buildBrokenStructure(lot,0,4,3,5,lot.color),mat=packedRubbleMaterial(),before=sourceTriangles(root),original=meshes(root);
 let disposed=0;for(const o of original)o.geometry.addEventListener('dispose',()=>disposed++);
 const packed=packStaticRubblePiece(root,mat);assert.ok(packed);assert.equal(meshes(root).length,1);assert.equal(packed.sourceMeshes,original.length);assert.equal(disposed,original.length);assert.equal(packed.triangles,before.length/3);
 const g=packed.mesh.geometry,a=g.attributes,actual=[];for(let i=0;i<g.index.count;i++){const j=g.index.getX(i),read=(name,n)=>Array.from(a[name].array.subarray(j*n,j*n+n));actual.push([...read('position',3),...read('normal',3),...read('rubbleLocal',3),...read('color',3),...read('rubbleSurface',2)]);}
 assert.equal(actual.length,before.length);for(let i=0;i<actual.length;i++)for(let j=0;j<actual[i].length;j++)assert.ok(Math.abs(actual[i][j]-before[i][j])<=Math.max(1e-6,Math.abs(before[i][j])*1e-6),`vertex ${i} field ${j}`);
 g.dispose();mat.dispose();
});
test('historical and live ruins use the same one-piece scheduler and do not dispose shared material on reset',()=>{
 const city=Object.create(OuterCity.prototype),lot=CITY_LOTS[2];Object.assign(city,{chunks:new Map(),preparedChunks:new Map(),preparingChunks:new Map(),chunkBuildQueue:[],root:new T.Group(),mobile:true,rubbleMaterial:packedRubbleMaterial()});
 let disposed=0;city.rubbleMaterial.addEventListener('dispose',()=>disposed++);
 city.createChunks(lot,3,false);const job=city.preparingChunks.get(lot.index);assert.equal(job.pieces.length,0);city.stepChunkPreparation();assert.equal(job.pieces.length,1);assert.equal(meshes(job.root).length,1);
 for(let i=1;i<lot.floors+5;i++)city.stepChunkPreparation();const effect=city.chunks.get(lot.index);
 assert.equal(effect.pieces.length,lot.floors+5);assert.equal(meshes(effect.root).length,effect.pieces.length);assert.ok(effect.pieces.every(p=>p.mesh.scale.y===.17&&p.settled&&!p.moving));assert.ok(city.rubblePacking.sourceMeshes>city.rubblePacking.pieces*5);
 city.disposePreparedChunks(effect);assert.equal(disposed,0);city.rubbleMaterial.dispose();assert.equal(disposed,1);
});
test('packing refuses incompatible transparent meshes without modifying source',()=>{
 const root=new T.Group();root.add(new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.92,transparent:true})),new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.92})));
 const mat=packedRubbleMaterial();assert.equal(packStaticRubblePiece(root,mat),null);assert.equal(root.children.length,2);mat.dispose();root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
});
