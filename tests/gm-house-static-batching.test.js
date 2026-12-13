import test from 'node:test';
import assert from 'node:assert/strict';
import {createGmHouseMesh,disposeGmHouseMesh} from '../src/build-style.js';
import {GM_HOUSE_DEFAULT,gmHouseBlocked} from '../src/shared/arena.js';

const withoutSigns={...GM_HOUSE_DEFAULT,signs:0,bladeCount:0,roofCount:0};
function compareSolid(root,reference){
 for(let slot=0;slot<root.userData.gmHouseMaterials.length;slot++){
  const meshes=(r)=>r.children.filter(m=>m.isMesh&&m.material===r.userData.gmHouseMaterials[slot]);
  const actual=meshes(root),expected=meshes(reference);
  const stream=(parts)=>{
   const p=[],n=[],uv=[],index=[];let offset=0;
   for(const mesh of parts){
    const g=mesh.geometry,a=g.attributes.position;
    for(let i=0;i<a.count;i++)p.push(a.getX(i)+mesh.position.x,a.getY(i)+mesh.position.y,a.getZ(i)+mesh.position.z);
    n.push(...g.attributes.normal.array);uv.push(...g.attributes.uv.array);
    for(const i of g.index.array)index.push(i+offset);offset+=a.count;
   }
   return {p,n,uv,index};
  };
  const a=stream(actual),b=stream(expected);
  assert.equal(a.p.length,b.p.length);
  assert.ok(a.p.every((v,i)=>Math.abs(v-b.p[i])<0.00001),'vertex locations differ at material '+slot);
  assert.deepEqual(a.n,b.n);
  assert.deepEqual(a.uv,b.uv);
  assert.deepEqual(a.index,b.index);
  assert.equal(root.userData.gmHouseMaterials[slot].color.getHex(),reference.userData.gmHouseMaterials[slot].color.getHex());
  assert.equal(root.userData.gmHouseMaterials[slot].transparent,false);
  assert.equal(reference.userData.gmHouseMaterials[slot].opacity,.86);
 }
}
for(const [name,spec] of [
 ['default',withoutSigns],
 ['maximal',{...withoutSigns,width:24,depth:24,height:40,floors:12,windows:8}],
 ['minimal',{...withoutSigns,width:2,depth:2,height:2,floors:1,windows:0,pipes:false,metal:false}],
 ['pipes only',{...withoutSigns,windows:0,metal:false}],
 ['windows only',{...withoutSigns,metal:false,pipes:false}]
]){
 test('GM house preserves original opaque geometry: '+name,()=>{
  const root=createGmHouseMesh(spec),reference=createGmHouseMesh(spec,{preview:true});
  try{
   compareSolid(root,reference);
   assert.ok(root.children.length<=6);
   if(name==='default')assert.equal(reference.children.length,68);
   if(name==='maximal')assert.equal(reference.children.length,616);
  }finally{disposeGmHouseMesh(root);disposeGmHouseMesh(reference);}
 });
}
test('GM signs remain separately hideable and materials have independent ownership',()=>{
 const a=createGmHouseMesh(GM_HOUSE_DEFAULT,{seed:42}),b=createGmHouseMesh(GM_HOUSE_DEFAULT,{seed:42});let released=false;
 try{
  const signs=a.children.filter(c=>c.userData.houseSignId),other=b.children.filter(c=>c.userData.houseSignId);
  assert.ok(signs.length>0);
  assert.deepEqual(signs.map(c=>c.userData.houseSignId),other.map(c=>c.userData.houseSignId));
  signs[0].visible=false;assert.equal(other[0].visible,true);
  assert.notEqual(a.userData.gmHouseMaterials[0],b.userData.gmHouseMaterials[0]);
  assert.equal(a.userData.gmHouseMaterials[0].map,b.userData.gmHouseMaterials[0].map);
  const solid=a.children.find(c=>c.isMesh);let disposed=0;
  solid.geometry.addEventListener('dispose',()=>disposed++);
  disposeGmHouseMesh(a);released=true;assert.equal(disposed,1);
 }finally{if(!released)disposeGmHouseMesh(a);disposeGmHouseMesh(b);}
});

test('GM house broad-phase preserves exact rotated collisions',()=>{
 const original=(structures,x,z,y,margin=.22)=>{
  for(const s of structures){if(!s.gmHouse||!s.house||s.hp<=0||y<s.position[1]-.2||y>=s.position[1]+s.house.height+.14)continue;
   const dx=x-s.position[0],dz=z-s.position[2],c=Math.cos(s.rotation||0),q=Math.sin(s.rotation||0);
   if(Math.abs(dx*c-dz*q)<s.house.width/2+margin&&Math.abs(dx*q+dz*c)<s.house.depth/2+margin)return true;
  }return false;
 };
 let seed=32019;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let j=0;j<64;j++){
  const s={gmHouse:true,hp:j%9?240:0,position:[random()*400-200,random()*5,random()*400-200],rotation:random()*Math.PI*2-Math.PI,house:{width:2+random()*22,depth:2+random()*22,height:2+random()*38}};
  const structures=[s];
  for(let i=0;i<256;i++){
   const x=s.position[0]+random()*64-32,z=s.position[2]+random()*64-32,y=s.position[1]+random()*(s.house.height+1)-.5;
   for(const margin of [.218,.22,.35])assert.equal(gmHouseBlocked(structures,x,z,y,margin),original(structures,x,z,y,margin));
  }
 }
});
