import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createInitialWorld,ensureProfile,applyAction,tickArtworkFlights,tickWorld,worldView,migrateWorld} from '../src/shared/temple-rules.js';
import {spawnMonsterPack,MONSTER_PACK_SIZE,MAX_GM_TEST_MONSTERS} from '../src/shared/monster-pack.js';
import {IslandEnemies} from '../src/island-enemies.js';
const now=90_000_000;
const gm={key:'gm',name:'GM',color:'#abcdef',role:'fighter',admin:true,position:[75,0,20]};
const create=()=>{const world=createInitialWorld(now);ensureProfile(world,gm.key,gm.name,gm.color,now,true);return world;};
const spawn=(world,actor=gm)=>applyAction(world,actor,{action:'gm-enemy-spawn'},{now});
test('V232 GM command is authoritative, uses exact current pose, adds one entity and has no respawn schedule',()=>{
 const w=create();ensureProfile(w,'visitor','Visitor','#abcdef',now,false);
 assert.match(spawn(w,{...gm,key:'visitor'}).error,/GM only/);
 assert.ok(spawn(w,{...gm,role:'spectator'}).error);assert.ok(spawn(w,{...gm,position:[NaN,0,0]}).error);
 assert.equal(w.monsters.length,0);
 const a=spawn(w);assert.ok(a.monsterId);assert.equal(w.monsters.length,1);
 const mob=w.monsters[0];assert.deepEqual(mob.position,gm.position);assert.notEqual(mob.position,gm.position);assert.equal(mob.gmTest,true);assert.equal(mob.nextSpawnAt,undefined);assert.equal(mob.slot,undefined);
 assert.equal(worldView(w,'gm',now).monsters[0].id,a.monsterId);
 spawnMonsterPack(w,now+1,()=>.35);assert.equal(w.monsters.length,MONSTER_PACK_SIZE+1);assert.equal(w.monsters.at(-1).id,a.monsterId);
 const natural=w.monsters.slice(0,MONSTER_PACK_SIZE).map(m=>m.id);
 const b=spawn(w);assert.notEqual(a.monsterId,b.monsterId);assert.equal(w.monsters.length,MONSTER_PACK_SIZE+2);
 for(let i=0;i<8;i++)spawnMonsterPack(w,now+2+i,()=>.35);
 assert.deepEqual(w.monsters.slice(0,MONSTER_PACK_SIZE).map(m=>m.id),natural);
 assert.equal(w.monsters.filter(m=>m.gmTest).length,2);
});
test('V232 death removes the actual test entity and subsequent ticks and persisted reload never recreate it',()=>{
 const w=create();spawnMonsterPack(w,now,()=>.35);const result=spawn(w),mob=w.monsters.at(-1);mob.hp=1;
 const event={owner:'gm',origin:[70,1,20],direction:[1,0,0],power:1,time:now};
 w.pendingArtworkFlights.push({event,landing:{time:.1,position:[75,1,20]},lastAt:now});
 tickArtworkFlights(w,[gm],now+100,()=>.9);
 assert.ok(w.monsterDeathEvents.some(e=>e.monsterId===result.monsterId));assert.equal(w.monsters.some(m=>m.id===result.monsterId),false);
 assert.equal(w.monsters.length,MONSTER_PACK_SIZE);assert.equal(mob.nextSpawnAt,undefined);
 const saved=JSON.parse(JSON.stringify(w));migrateWorld(saved,now+1000);
 for(let i=0;i<4;i++)tickWorld(saved,{now:now+1000+i*1000,activeFighters:1,actors:[gm],rng:()=>.35});
 assert.equal(saved.monsters.length,MONSTER_PACK_SIZE);assert.ok(saved.monsters.every(m=>!m.gmTest&&m.id!==result.monsterId));
 saved.monsters[0].active=false;const old=saved.monsters[0].id;spawnMonsterPack(saved,now+6000,()=>.35);assert.notEqual(saved.monsters[0].id,old);
});
test('V232 safe area test entity stays at GM location, without bypassing sanctuary AI or creating a patrol loop',()=>{
 const w=create(),center={...gm,position:[4,0,3]};const result=spawn(w,center);const mob=w.monsters[0];tickWorld(w,{now:now+4000,activeFighters:1,actors:[center],rng:()=>.35});
 assert.equal(w.monsters.at(-1).id,result.monsterId);assert.deepEqual(mob.position,center.position);assert.equal(mob.skills.length,0);assert.equal(mob.patrolTarget,undefined);
});
test('V232 bounded test entities are additive, no natural slots overwritten',()=>{
 const w=create();for(let i=0;i<MAX_GM_TEST_MONSTERS;i++)assert.ok(spawn(w).monsterId);
 assert.match(spawn(w).error,/limit/);spawnMonsterPack(w,now+1,()=>.35);assert.equal(w.monsters.length,MONSTER_PACK_SIZE+MAX_GM_TEST_MONSTERS);
});
test('V232 presentation creates models only for test IDs, avoids duplicate loads, and retires dead or late-arriving clones',async()=>{
 const scene=new THREE.Scene(),pending=[],retired=[],materials=[];let count=0;
 const view=new IslandEnemies(scene,{loadTestModel:()=>{count++;return new Promise(resolve=>pending.push(resolve));}});
 view.onTestRemoved=root=>retired.push(root);
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 const root=()=>{const r=new THREE.Group(),material=new THREE.MeshBasicMaterial();material.addEventListener('dispose',()=>materials.push(material));r.userData.materials=[[material]];return r;};
 const w=create();spawnMonsterPack(w,now,()=>.35);view.sync(null,w.monsters);await flush();assert.equal(count,0);
 const id=spawn(w).monsterId,mob=w.monsters.at(-1);
 view.sync(null,w.monsters);view.sync(null,w.monsters);await flush();assert.equal(count,1);
 const r=root();pending.shift()(r);await flush();assert.equal(r.parent,scene);assert.equal(view.extraLive.find(e=>e.state.id===id)?.root,r);assert.deepEqual(r.position.toArray(),gm.position);
 w.monsters.pop();view.sync(null,w.monsters);assert.equal(r.parent,null);assert.equal(view.testModels.size,0);assert.equal(materials.length,1);
 spawn(w);view.sync(null,w.monsters);await flush();w.monsters.pop();view.sync(null,w.monsters);const late=root();pending.shift()(late);await flush();assert.equal(late.parent,null);assert.equal(view.testModels.size,0);assert.equal(materials.length,2);assert.equal(retired.length,2);
});
