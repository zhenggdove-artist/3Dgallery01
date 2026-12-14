import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {houseTop,houseFloor,houseBuildY,stuffPlan,gmHouseBlocked} from '../src/shared/arena.js';
import {CITY_LOTS} from '../src/shared/city-layout.js';
import {applyAction,validateState,createInitialWorld,ensureProfile} from '../src/shared/temple-rules.js';
import {recordRuin,pendingRuins,readRuin} from '../src/shared/ruin-record.js';
import {RuinView} from '../src/ruin-view.js';
globalThis.matchMedia??=()=>({matches:false});
const {TempleArena}=await import('../src/arena-view.js');
const home=(seed,y=0)=>({id:'h'+seed,kind:'house',seed,stuff:true,position:[70,y,0],hp:220,maxHp:220,rotation:.65});
function arena(world){
 const a=Object.create(TempleArena.prototype);
 Object.assign(a,{world,structureGroup:new THREE.Group(),artworkRenderDefinitions:()=>[]});a.syncStructures();
 return a;
}
function checkDeck(a,s){
 const m=a.stuffMesh,d=m.userData,lot=d.homes.get(s.id);
 const index=d.parts.findIndex((p,i)=>i>=lot.first&&i<lot.end&&p.y>lot.height-.5&&p.keep);
 const matrix=new THREE.Matrix4();m.getMatrixAt(index,matrix);
 assert.ok(Math.abs(matrix.elements[13]+matrix.elements[5]/2-houseTop(s))<.001);
}
test('rendered deck, physics and server agree at all 10 live tiers, including rounded movement packets',()=>{
 for(const seed of [20,0,24]){
  const h=home(seed),world={structures:[h],cityDamage:{}},a=arena(world);
  assert.equal(a.nearest([70,0,0]),null);
  for(let tier=0;tier<10;tier++){
   h.hp=220-22*tier;a.syncStructures();checkDeck(a,h);
   const roof=houseTop(h);
   let previous={position:[70,roof+.1,0],rotation:0};
   for(let frame=0;frame<80;frame++){
    const x=70+Math.sin(frame/10);
    const floor=a.groundHeight(x,0,+roof.toFixed(3));
    assert.equal(floor,roof);
    assert.equal(a.blocked(x,0,floor),false);
    const result=validateState(previous,{position:[x,floor,0],rotation:0},90,'fighter',null,null,1e8,world);
    assert.equal(result.error,undefined);previous=result.state;
   }
   assert.equal(a.groundHeight(70,0,0),0);
   assert.equal(gmHouseBlocked([h],70,0,roof-.11),true);
   assert.equal(houseFloor([h],77,0,roof),0);
  }
 }
});
test('three rotated storeys settle in build order, with no mesh replacement on a support hit',()=>{
 let now=1e8;
 const w=createInitialWorld(now),actor={key:'p',name:'p',color:'#ffffff',position:[65,0,0],role:'fighter'};
 const p=ensureProfile(w,actor.key,actor.name,actor.color,now);p.wallet=1e4;
 const action=body=>applyAction(w,actor,body,{now:now+=5000,actors:[]});
 const build=(seed,y)=>action({action:'build',kind:'house',stuff:true,position:[70,y,0],seed,rotation:.37});
 const bottom=build(24,0).structure;
 assert.ok(build(4,9).error);
 const middle=build(0,houseBuildY(w,70,0)).structure;
 const top=build(20,houseBuildY(w,70,0)).structure;
 assert.ok(Math.abs(top.position[1]-houseTop(middle))<=.0051);
 const a=arena(w),mesh=a.stuffMesh,start=top.position[1];checkDeck(a,top);
 for(let i=0;i<40&&w.structures.includes(bottom);i++){
  const result=action({action:'destroy',structureId:bottom.id});assert.ok(result.structureHit);
  a.syncStructures();
  if(bottom.hp>0)assert.equal(a.stuffMesh,mesh);
  assert.ok(Math.abs(top.position[1]-houseTop(middle))<=.0051);
  checkDeck(a,top);
 }
 assert.equal(middle.position[1],0);assert.ok(top.position[1]<start);
 assert.equal(w.structures.length,2);
 const lot=CITY_LOTS[0];assert.ok(houseBuildY(w,lot.x,lot.z)>0);
});
test('elevated GGR1 keeps the ten-byte stride, layer and seed while old records remain readable',()=>{
 const w={},scene=new THREE.Scene();
 for(const y of [0,3.12,17.94,61.1])recordRuin(w,{...home(999999999,y),rotation:-2.57});
 const blob=Buffer.concat(pendingRuins(w)),data=new DataView(blob.buffer,blob.byteOffset,blob.length);
 assert.equal(blob.length,40);
 for(const [i,y] of [0,3.12,17.94,61.1].entries()){
  const r=readRuin(data,i,i);assert.equal(r.seed,999999999);
  assert.ok(Math.abs(r.position[1]-y)<=.051);assert.ok(Math.abs(Math.sin(r.rotation+2.57))<.011);
 }
 const view=new RuinView(scene);view.append(data);assert.equal(view.layers.size,4);
 assert.ok(scene.children[0].instanceMatrix.array.some(v=>v>60&&v<69));
});
