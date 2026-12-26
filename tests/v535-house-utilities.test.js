import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {stuffPlan} from '../src/shared/arena.js';
import {seededParts,seededStreetKit,stuffBatch,poseHome,disposeStuffUtility} from '../src/stuff-house.js';

const home=(seed,x=0)=>({id:'h'+seed,kind:'house',stuff:true,seed,hp:220,maxHp:220,position:[x,0,0],rotation:Math.PI/4});
test('exact seed classes: 75% of generated houses have one or two poles, every house has side blade, original facade unchanged',()=>{
 let wired=0,double=0;
 for(let seed=0;seed<4096;seed++){
  const s=home(seed),plan=stuffPlan(seed),kit=seededStreetKit(s,plan),again=seededStreetKit(s,plan);
  assert.deepEqual(kit,again);
  if(kit.poles.length)wired++;
  if(kit.poles.length===2)double++;
  assert.ok(kit.poles.length<=2);
  assert.equal(kit.parts.length,3+2*kit.poles.length);
  assert.ok(kit.parts.length<=7,'only 7 possible added solid instances per house');
  const sign=kit.parts.find(p=>p.slot===-5);assert.ok(sign&&Math.abs(sign.x)-sign.w/2>plan.width/2);
  assert.ok(seededParts(s,plan).length<=44,'unchanged original solid-core budget');
  assert.deepEqual(seededStreetKit({...s,ruin:true},plan),{parts:[],poles:[]},'historical compact ruins are not expanded');
 }
 assert.equal(wired,3072);assert.equal(double,1024);
});
test('60 houses retain a single original face batch, one shared cable line and borrowed atlas; no per-house materials or geometry',()=>{
 const list=Array.from({length:60},(_,i)=>home(i,i*9)),map=new T.Texture(),cityWire=new T.LineBasicMaterial({color:'#29271e',transparent:true,opacity:.85});
 const signs={material:{map},userData:{stuffSignTiles:[0],stuffBladeTiles:[32*72+1],stuffSignHeight:280}};
 const mesh=stuffBatch(list,()=>0,null,signs,cityWire),line=mesh.userData.utilityWires;
 assert.equal(mesh.children.length,1);assert.ok(line.isLineSegments);assert.equal(mesh.geometry.index.count,36);
 const core=list.reduce((n,s)=>n+seededParts(s).length,0),poles=list.reduce((n,s)=>n+seededStreetKit(s).poles.length,0);
 assert.equal(mesh.count,core+list.length*3+poles*2);
 assert.equal(line.geometry.attributes.position.count,poles*4*5*2);
 assert.equal(line.geometry.attributes.position.array.byteLength,poles*4*5*2*12);
 assert.ok(line.geometry.attributes.position.array.every(Number.isFinite));
 assert.notEqual(line.material,cityWire);assert.equal(line.material.color.getHex(),cityWire.color.getHex());
 assert.equal(mesh.userData.parts.filter(p=>p.slot===-5).length,60);
 const slots=mesh.geometry.attributes.bay.array;for(let i=0;i<mesh.count;i++)if(mesh.userData.parts[i].slot===-5)assert.equal(slots[i],1024+32*72+1);
 const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};mesh.material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.uStuffSigns.value,map);assert.match(shader.vertexShader,/bay>=1024/);
 let g=0,m=0,borrow=0;line.geometry.addEventListener('dispose',()=>g++);line.material.addEventListener('dispose',()=>m++);cityWire.addEventListener('dispose',()=>borrow++);
 disposeStuffUtility(mesh);disposeStuffUtility(mesh);assert.deepEqual([g,m,borrow],[1,1,0]);assert.equal(mesh.children.length,0);
 mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();map.dispose();cityWire.dispose();
});
test('only a collapsing house moves its connected wires and poles, never its untouched neighbour; no dense ruins growth',()=>{
 const mesh=stuffBatch([home(3),home(7,18)],()=>0),a=mesh.userData.homes.get('h3'),b=mesh.userData.homes.get('h7'),line=mesh.userData.utilityWires,attr=line.geometry.attributes.position;
 a.mesh=b.mesh=mesh;
 mesh.userData.pristineMatrices=Array.from({length:mesh.count},(_,i)=>{const m=new T.Matrix4();mesh.getMatrixAt(i,m);return m;});
 mesh.userData.baseMatrices=mesh.userData.pristineMatrices.map(m=>m.clone());
 const pi=mesh.userData.parts.findIndex(p=>p.utilityPoleZ!==undefined),mat=new T.Matrix4();
 const original=attr.array.slice(),initial=mesh.userData.pristineMatrices[pi].clone();
 const untouched=attr.array.slice(b.wireStart*3,b.wireEnd*3);
 poseHome(a,8.5);mesh.getMatrixAt(pi,mat);
 assert.ok(Math.abs(mat.elements[5])<Math.abs(initial.elements[5])*.5,'pole tilts visibly as the house crumbles');
 assert.notDeepEqual(attr.array.slice(a.wireStart*3,a.wireEnd*3),original.slice(a.wireStart*3,a.wireEnd*3));
 assert.deepEqual(attr.array.slice(b.wireStart*3,b.wireEnd*3),untouched);
 poseHome(a,10);mesh.getMatrixAt(pi,mat);assert.equal(mat.elements[0],0);assert.equal(mat.elements[5],0);
 for(let k=a.wireStart*3;k<a.wireEnd*3;k+=3)assert.deepEqual(Array.from(attr.array.slice(k,k+3)),[a.x,a.y,a.z]);
 poseHome(a,0);assert.deepEqual(attr.array,original);mesh.getMatrixAt(pi,mat);assert.deepEqual(mat.elements,initial.elements);
 disposeStuffUtility(mesh);mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();
});
