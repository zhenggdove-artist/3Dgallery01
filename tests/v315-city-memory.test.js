import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {shareIdenticalRubbleBoxes,OuterCity} from '../src/outer-city.js';
test('identical boxes within one rubble owner reuse geometry without altering transforms or material',()=>{
 const a=new T.Mesh(new T.BoxGeometry(1,2,3),new T.MeshStandardMaterial({color:0x123456})),b=new T.Mesh(new T.BoxGeometry(1,2,3),new T.MeshStandardMaterial({color:0x654321})),c=new T.Mesh(new T.BoxGeometry(1,2,4));b.position.set(4,5,6);const root=new T.Group();root.add(a,b,c);
 const positions=b.geometry.attributes.position.array.slice(),mat=b.material;shareIdenticalRubbleBoxes(root,new Map());
 assert.equal(a.geometry,b.geometry);assert.notEqual(a.geometry,c.geometry);assert.deepEqual(b.geometry.attributes.position.array,positions);assert.equal(b.material,mat);assert.deepEqual(b.position.toArray(),[4,5,6]);assert.equal(root.children.length,3);
});
test('GPU city hiding stores only overwritten Y positions; reverse replay restores overlapping edits exactly',()=>{
 const mesh=new T.Mesh(new T.BufferGeometry());mesh.geometry.setAttribute('position',new T.Float32BufferAttribute([1,2,3,4,5,6,7,8,9,10,11,12],3));mesh.userData.hiddenPositionY=[];const original=mesh.geometry.attributes.position.array.slice();
 OuterCity.prototype.hideRange.call({},mesh,0,3);OuterCity.prototype.hideRange.call({},mesh,2,4);
 assert.deepEqual([...mesh.geometry.attributes.position.array],[1,-120,3,4,-120,6,7,-120,9,10,-120,12]);const edits=mesh.userData.hiddenPositionY;assert.equal(edits.reduce((n,e)=>n+e.values.byteLength,0),20);
 for(let j=edits.length-1;j>=0;j--){const {start,values}=edits[j];for(let i=0;i<values.length;i++)mesh.geometry.attributes.position.array[(start+i)*3+1]=values[i];}
 assert.deepEqual(mesh.geometry.attributes.position.array,original);
});
