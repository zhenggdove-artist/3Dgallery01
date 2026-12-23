import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createInitialWorld,createProfile,applyAction,advanceCombatContacts,recordNpcHouseBuilt,npcMayRaid,npcHouseHp,NPC_MAX_STANDING_HOUSES} from '../src/shared/temple-rules.js';
import {OuterCity} from '../src/outer-city.js';
import {prepareAmbientNpcs,ambientActors,attachAmbientProfiles} from '../cloudflare/ambient-npcs.js';
const npc='ambient-npc:1',human='human-player',now=1000000;
test('ambient house construction gives exactly one demolition per two successful builds, bounded, and never restricts real players',()=>{
 const w={ambientNpcs:{nextBuildAt:now+20000},structures:[]};
 assert.equal(npcHouseHp(w,10,0,npc,null,now),1);assert.equal(npcMayRaid(w),false);
 recordNpcHouseBuilt(w);assert.equal(npcHouseHp(w,10,0,npc,null,now),1);
 recordNpcHouseBuilt(w);assert.equal(npcMayRaid(w),true);
 assert.equal(npcHouseHp(w,10,0,npc,null,now),0);assert.equal(npcMayRaid(w),false);
 assert.equal(w.ambientNpcs.nextBuildAt,now+2500);
 assert.equal(npcHouseHp(w,5,0,npc,human,now),1);
 assert.equal(npcHouseHp(w,5,0,human,npc,now),0);
 for(let i=0;i<500;i++)recordNpcHouseBuilt(w);
 assert.equal(w.ambientNpcs.houseBuildCredit,2);
 assert.equal(npcHouseHp(w,10,0,npc,null,now),0);assert.equal(npcHouseHp(w,10,0,npc,null,now),1);
});
test('the sixty house ceiling still allows one NPC-owned house to be destroyed and replaced, never a human or city house without credit',()=>{
 const w={ambientNpcs:{nextBuildAt:now+20000,houseAtCap:true},structures:Array.from({length:NPC_MAX_STANDING_HOUSES},()=>({kind:'house',hp:10,owner:npc}))};
 assert.equal(npcHouseHp(w,10,0,npc,human,now),1);assert.equal(npcHouseHp(w,10,0,npc,null,now),1);
 assert.equal(npcHouseHp(w,10,0,npc,npc,now),0);assert.equal(w.ambientNpcs.houseAtCap,false);w.structures.pop();
 assert.equal(npcHouseHp(w,10,0,npc,npc,now),1);
 assert.equal(w.structures.length,59);
});
test('authoritative direct house damage honors credits on NPC lethal hits and allows unrestricted human destruction',()=>{
 const w=createInitialWorld(now);prepareAmbientNpcs(w,true,now,[],()=>.5);attachAmbientProfiles(w);
 const actor=ambientActors(w)[0];actor.position=[65,0,0];actor.rotation=0;
 w.profiles[actor.key].lastAttackAt=0;
 const house=(id)=>({id,kind:'house',hp:1,maxHp:220,owner:human,position:[65,0,2],rotation:0,stuff:true,seed:42});
 w.structures.push(house('one'),house('two'));
 const action=(id,t)=>applyAction(w,actor,{action:'destroy',structureId:id},{now:now+t,actors:[actor],rng:()=>.5});
 let a=action('one',1000);assert.equal(a.structureDestroyed,null);assert.equal(w.structures[0].hp,1);assert.equal(a.structureHit.damage,0);
 recordNpcHouseBuilt(w);recordNpcHouseBuilt(w);a=action('one',100000);assert.ok(a.structureDestroyed);assert.equal(w.ruinCount,1);
 a=action('two',200000);assert.equal(a.structureDestroyed,null);assert.ok(w.structures.find(s=>s.id==='two'));
 const person=createProfile(human,'Human','#fff',now);person.starterChoicePending=false;person.lastAttackAt=0;w.profiles[human]=person;
 const real={key:human,role:'fighter',position:[65,0,0],rotation:0};
 const b=applyAction(w,real,{action:'destroy',structureId:'two'},{now:now+300000,actors:[real],rng:()=>.5});
 assert.ok(b.structureDestroyed,b.error);assert.equal(w.ruinCount,2);
});
test('settled rubble discards motion records and freezes local matrices without changing geometry, world transforms or bounds',()=>{
 const parent=new THREE.Group(),root=new THREE.Group(),geo=new THREE.BoxGeometry(),material=new THREE.MeshBasicMaterial(),mesh=new THREE.Mesh(geo,material);root.add(mesh);
 const lot={index:7,width:8,depth:5},pieces=[{mesh,home:new THREE.Vector3(4,0,9),h:3,velocity:new THREE.Vector3(),spin:new THREE.Vector3()}],effect={root,pieces};
 const city=Object.assign(Object.create(OuterCity.prototype),{root:parent,chunks:new Map(),preparedChunks:new Map()});
 city.activatePreparedChunks(lot,effect);
 assert.equal(effect.pieces.length,0);assert.equal(root.children[0],mesh);assert.equal(mesh.geometry,geo);assert.equal(mesh.matrixAutoUpdate,false);
 const matrix=mesh.matrixWorld.clone(),bounds=new THREE.Box3().setFromObject(root);
 assert.ok(bounds.equals(effect.worldBounds));for(let i=0;i<5;i++)parent.updateMatrixWorld(true);
 assert.ok(mesh.matrixWorld.equals(matrix));
 city.disposePreparedChunks(effect);assert.equal(root.parent,null);
});

test('real delayed projectile contacts cannot spend the same NPC demolition credit twice',()=>{
 const w=createInitialWorld(now);prepareAmbientNpcs(w,true,now,[],()=>.5);attachAmbientProfiles(w);
 const actor=ambientActors(w)[0],profile=w.profiles[actor.key];actor.position=[75,0,0];actor.rotation=0;profile.equipment.weapon='ember-5';profile.inventory=['ember-5'];profile.lastAttackAt=0;profile.spawnProtectedUntil=0;
 w.monster.active=false;w.monsters=[];
 const house={id:'contact-house',owner:human,kind:'house',gmHouse:true,house:{width:4,height:4,depth:4},position:[75,0,8],rotation:0,hp:1,maxHp:220};
 w.structures=[house];
 const fire=at=>{const shot=applyAction(w,actor,{action:'attack',direction:[0,0,1],charge:0},{now:at,actors:[actor],rng:()=>.5});assert.ok(shot.attackEvent,shot.error);advanceCombatContacts(w,[actor],at+shot.attackEvent.flightMs,()=>.5);};
 fire(now+1000);assert.equal(house.hp,1);
 recordNpcHouseBuilt(w);recordNpcHouseBuilt(w);fire(now+100000);
 assert.ok(!w.structures.includes(house));assert.equal(w.ambientNpcs.houseBuildCredit,0);
});
