import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CITY_LOTS} from '../src/shared/city-layout.js';
import {buildBrokenStructure,packStaticRubblePiece,packedRubbleMaterial} from '../src/city-ruins-vfx.js';

test('static ruins retain every original triangle, corner normal, local scar and material value',()=>{
 const mat=packedRubbleMaterial();
 for(const i of [0,1,2,3,4,5]){
  const root=buildBrokenStructure(CITY_LOTS[i],i,4,3,2,'#b3b4b5');
  root.updateMatrixWorld(true);
  const corners=[],p=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3();
  let raw=0;
  root.traverse(o=>{
   if(!o.isMesh)return;
   const g=o.geometry,m=o.material,a=g.attributes;
   nm.getNormalMatrix(o.matrixWorld);
   raw+=a.position.count;
   for(let j=0;j<(g.index?.count??a.position.count);j++){
    const k=g.index?g.index.getX(j):j;
    const local=p.fromBufferAttribute(a.position,k).toArray();
    corners.push([...p.applyMatrix4(o.matrixWorld).toArray(),...n.fromBufferAttribute(a.normal,k).applyNormalMatrix(nm).toArray(),
     ...m.color.toArray(),...local,m.userData.cityScarSeed??-1,m.metalness].map(Math.fround));
   }
  });
  const result=packStaticRubblePiece(root,mat),g=result.mesh.geometry;
  assert.equal(root.children.length,1);assert.equal(g.index.count,corners.length);
  assert.ok(g.attributes.position.count<raw);
  assert.equal(result.bytes,g.index.array.byteLength+Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0));
  for(let j=0;j<corners.length;j++){
   const k=g.index.getX(j),actual=[];
   for(const key of ['position','normal','color','rubbleLocal','rubbleSurface']){
    const a=g.attributes[key];actual.push(...a.array.subarray(k*a.itemSize,(k+1)*a.itemSize));
   }
   assert.deepEqual(actual,corners[j]);
  }
  g.dispose();
 }
 mat.dispose();
});
