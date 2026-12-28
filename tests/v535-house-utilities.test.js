import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {stuffPlan} from '../src/shared/arena.js';
import {seededParts,seededStreetKit,seededHouseStairs,stuffBatch,poseHome,disposeStuffUtility,syncHomeTiers,groundUtilityPreview,STREET_POLE_PARTS,STREET_POLE_VERTICES,NEIGHBOR_VERTICES} from '../src/stuff-house.js';

const home=(seed,x=0)=>({id:'h'+seed,kind:'house',stuff:true,seed,hp:220,maxHp:220,position:[x,0,0],rotation:Math.PI/4});
test('exact seed classes: 75% of generated houses have one or two poles, every house has side blade, original facade unchanged',()=>{
 let wired=0,double=0;
 for(let seed=0;seed<4096;seed++){
  const s=home(seed),plan=stuffPlan(seed),kit=seededStreetKit(s,plan),again=seededStreetKit(s,plan);
  assert.deepEqual(kit,again);
  if(kit.poles.length)wired++;
  if(kit.poles.length===2)double++;
  assert.ok(kit.poles.length<=2);
  assert.equal(kit.parts.length,3+STREET_POLE_PARTS*kit.poles.length);
  assert.ok(kit.parts.length<=21,'maximum 21 additional solid instances in the same batch');
  const sign=kit.parts.find(p=>p.slot===-5);assert.ok(sign&&Math.abs(sign.x)-sign.w/2>plan.width/2);
  assert.ok(seededParts(s,plan).length<=44,'unchanged original solid-core budget');
  assert.deepEqual(seededStreetKit({...s,ruin:true},plan),{parts:[],poles:[]},'historical compact ruins are not expanded');
 }
 assert.equal(wired,3072);assert.equal(double,1024);
});
test('60 houses retain a single original face batch, one shared cable line, one foliage batch and borrowed atlas; no per-house materials or geometry',()=>{
 const list=Array.from({length:60},(_,i)=>home(i,i*9)),map=new T.Texture(),cityWire=new T.LineBasicMaterial({color:'#29271e',transparent:true,opacity:.85});
 const signs={material:{map},userData:{stuffSignTiles:[0],stuffBladeTiles:[32*72+1],stuffSignHeight:280}};
 const mesh=stuffBatch(list,()=>0,null,signs,cityWire),line=mesh.userData.utilityWires;
 assert.equal(mesh.children.length,2);assert.ok(mesh.userData.houseFoliage.isMesh);assert.ok(line.isLineSegments);assert.equal(mesh.geometry.index.count,36);
 const core=list.reduce((n,s)=>n+seededParts(s).length,0),poles=list.reduce((n,s)=>n+seededStreetKit(s).poles.length,0);
 assert.equal(mesh.count,core+list.length*3+poles*STREET_POLE_PARTS+list.reduce((n,s)=>n+seededHouseStairs(s).length,0));
 assert.equal(line.geometry.attributes.position.count,poles*STREET_POLE_VERTICES+mesh.userData.neighbors.length*NEIGHBOR_VERTICES);
 assert.equal(line.geometry.attributes.position.array.byteLength,(poles*STREET_POLE_VERTICES+mesh.userData.neighbors.length*NEIGHBOR_VERTICES)*12);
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


test('V536 seed variety has both close and distant poles with two levels, ceramic details and independent wire arcs',()=>{
 const gaps=[],depth=new Set(),anchorHeights=new Set();
 for(let seed=0;seed<512;seed++){
  const s=home(seed),kit=seededStreetKit(s);
  for(const p of kit.poles){
   gaps.push(p.gap);depth.add(p.z.toFixed(1));assert.equal(p.links.length,8);
   assert.equal(p.links.filter(w=>w.local).length,2);
   assert.ok(new Set(p.links.slice(0,6).map(w=>w.ey)).size>=2);
   for(const w of p.links.slice(0,6))anchorHeights.add(w.ay.toFixed(1));
  }
 }
 assert.ok(Math.min(...gaps)<1.5);assert.ok(Math.max(...gaps)>10);
 assert.ok(depth.size>40&&anchorHeights.size>25);
});
test('V536 tall stacked house pole feet stay on world ground, including support collapse, tilted pole and the build ghost',()=>{
 const s={...home(3),position:[20,18,-5]},mesh=stuffBatch([s],()=>0),lot=mesh.userData.homes.get(s.id),mat=new T.Matrix4();
 const shafts=mesh.userData.parts.flatMap((p,i)=>p.utilityShaft?[i]:[]);
 assert.equal(shafts.length,2);
 mesh.userData.pristineMatrices=Array.from({length:mesh.count},(_,i)=>{const m=new T.Matrix4();mesh.getMatrixAt(i,m);return m;});
 mesh.userData.baseMatrices=mesh.userData.pristineMatrices.map(m=>m.clone());
 const check=()=>{for(const i of shafts){mesh.getMatrixAt(i,mat);assert.ok(Math.abs(mat.elements[13]-mat.elements[5]/2)<.0001,'shaft bottom on ground');}};
 syncHomeTiers(mesh);check();
 const original=mesh.userData.utilityWires.geometry.attributes.position.array.slice();
 // Simulate foundation height changing in place without a new mesh/geometry.
 mesh.userData.records=mesh.userData.records.map(r=>({...r,position:[20,5,-5]}));
 syncHomeTiers(mesh);check();
 assert.notDeepEqual(mesh.userData.utilityWires.geometry.attributes.position.array,original);
 poseHome(lot,8.5);
 for(const i of shafts){mesh.getMatrixAt(i,mat);const foot=new T.Vector3(0,-.5,0).applyMatrix4(mat);assert.ok(Math.abs(foot.y)<.0001,'tilt pivots at ground, not roof');}
 poseHome(lot,0);check();
 const ghostMat=new T.MeshStandardMaterial(),ghost=stuffBatch([{...s,position:[0,0,0]}],()=>0,ghostMat);
 groundUtilityPreview(ghost,18);
 for(const i of shafts){ghost.getMatrixAt(i,mat);assert.ok(Math.abs(mat.elements[13]-mat.elements[5]/2+18)<.0001);}
 const version=ghost.instanceMatrix.version;groundUtilityPreview(ghost,18);assert.equal(ghost.instanceMatrix.version,version);
 groundUtilityPreview(ghost,4);for(const i of shafts){ghost.getMatrixAt(i,mat);assert.ok(Math.abs(mat.elements[13]-mat.elements[5]/2+4)<.0001);}
 disposeStuffUtility(ghost);ghost.dispose();ghost.geometry.dispose();ghostMat.dispose();
 disposeStuffUtility(mesh);mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();
});
