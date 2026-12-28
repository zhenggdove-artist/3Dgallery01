import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {stuffPlan} from '../src/shared/arena.js';
import {seededHouseStairs,appendHouseFoliage,stuffBatch,queueHouseBirths,animateHouseBirths,poseHome,disposeStuffUtility,syncHomeTiers} from '../src/stuff-house.js';
const h=(seed,offset=0)=>({seed,id:'h'+seed,kind:'house',stuff:true,position:[offset,0,0],rotation:.7,hp:220,maxHp:220});
const boot=mesh=>{mesh.userData.pristineMatrices=Array.from({length:mesh.count},(_,i)=>{const m=new T.Matrix4();mesh.getMatrixAt(i,m);return m;});mesh.userData.baseMatrices=mesh.userData.pristineMatrices.map(m=>m.clone());syncHomeTiers(mesh);};
test('deterministic alternating flights and bounded natural foliage; archived ruins remain unchanged',()=>{
 let stair=0,foliage=0;
 for(let seed=0;seed<300;seed++){
  const s=h(seed),p=stuffPlan(seed),parts=seededHouseStairs(s,p),pos=[],colors=[];
  assert.deepEqual(parts,seededHouseStairs(s,p));assert.ok(parts.length<=36);
  if(parts.length){stair++;assert.equal(parts.length,p.floors*12);const rails=parts.filter(p=>p.roll);for(let i=2;i<rails.length;i+=2)assert.equal(Math.sign(rails[i].roll),-Math.sign(rails[i-2].roll));}
  appendHouseFoliage(s,p,pos,colors);assert.equal(pos.length,colors.length);assert.ok(pos.length<=288*9&&pos.every(Number.isFinite));
  if(pos.length)foliage++;
  assert.deepEqual(seededHouseStairs({...s,ruin:true}),[]);appendHouseFoliage({...s,ruin:true},p,pos,colors);
 }
 assert.ok(stair>150&&stair<250);assert.ok(foliage>150&&foliage<280);
});
test('initial join remains instant, new assembly is bounded, exact final matrix, no steady-state writes',()=>{
 const old=stuffBatch([h(1)],()=>0);boot(old);
 queueHouseBirths(old,null,100,false);assert.equal(old.userData.births,undefined);
 const mesh=stuffBatch([h(1),h(2,12),h(3,24),h(4,36),h(5,48)],()=>0);
 queueHouseBirths(mesh,old,100,true);boot(mesh);
 assert.equal(mesh.userData.births.size,3);const lot=mesh.userData.homes.get('h2'),m=new T.Matrix4(),oldLot=mesh.userData.homes.get('h1');
 animateHouseBirths(mesh,new Map(),100);mesh.getMatrixAt(lot.first,m);assert.ok(m.elements[5]<.001);
 mesh.getMatrixAt(oldLot.first,m);assert.deepEqual(m.elements,mesh.userData.baseMatrices[oldLot.first].elements);
 animateHouseBirths(mesh,new Map(),490);mesh.getMatrixAt(lot.first,m);assert.ok(m.elements[5]>.01);
 animateHouseBirths(mesh,new Map(),880);assert.equal(mesh.userData.births.size,0);
 mesh.getMatrixAt(lot.first,m);assert.deepEqual(m.elements,mesh.userData.baseMatrices[lot.first].elements);
 const version=mesh.instanceMatrix.version;animateHouseBirths(mesh,new Map(),1000);assert.equal(mesh.instanceMatrix.version,version);
 for(const b of [old,mesh]){disposeStuffUtility(b);b.dispose();b.geometry.dispose();b.material.dispose();}
});
test('foliage uses one static batch, independently disappears and follows support collapse',()=>{
 const mesh=stuffBatch(Array.from({length:16},(_,i)=>h(i,i*10)),()=>0);boot(mesh);
 const foliage=mesh.userData.houseFoliage,lot=[...mesh.userData.homes.values()].find(l=>l.foliageEnd>l.foliageFirst);
 assert.ok(foliage&&lot);assert.equal(mesh.children.filter(c=>c.isMesh).length,1);
 const attr=foliage.geometry.index,previous=attr.array.slice(),start=lot.foliageFirst,end=lot.foliageEnd;
 poseHome(lot,8);assert.ok(attr.array.slice(start,end).every(i=>i===start));assert.deepEqual(attr.array.slice(end),previous.slice(end));
 poseHome(lot,0);assert.deepEqual(attr.array,previous);
 disposeStuffUtility(mesh);assert.equal(mesh.children.length,0);mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();
});
