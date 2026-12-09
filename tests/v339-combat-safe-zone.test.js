import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,tickTidalChannels,advanceCombatContacts,damagePlayer,tickWorld} from '../src/shared/temple-rules.js';
const T=10000000,actor=(key,position)=>({key,name:key,role:'fighter',position,color:'#abcdef',admin:false});
function setup(weapon,sourcePosition,targetPosition){
 const world=createInitialWorld(T),source=actor('source',sourcePosition),target=actor('target',targetPosition);
 const p=ensureProfile(world,source.key,source.name,source.color,T),q=ensureProfile(world,target.key,target.name,target.color,T);
 p.inventory.push(weapon);p.equipment.weapon=weapon;p.spawnProtectedUntil=q.spawnProtectedUntil=0;
 world.monster.active=false;world.monsters=[];
 const actors=[source,target],attack=(now,body)=>applyAction(world,source,{action:'attack',direction:[0,0,1],...body},{now,actors,rng:()=>.5});
 return {world,source,target,p,q,actors,attack};
}
test('Tide locks and damages another fighter between the 9m WRITE zone and 60m art perimeter',()=>{
 const {world,source,target,p,q,actors,attack}=setup('tide-1',[24,0,0],[24,0,5]);
 assert.equal(attack(T+1000,{phase:'charge'}).charging,true);
 assert.equal(attack(T+4000,{phase:'channel-start'}).channeling,true);
 assert.equal(attack(T+4100,{phase:'channel',charge:1}).error,undefined);
 tickTidalChannels(world,actors,T+4150,()=>.5);
 assert.ok(world.tidalLocks[source.key].targets.some(t=>t.targetKey===target.key));
 const hp=q.hp;tickTidalChannels(world,actors,T+4400,()=>.5);assert.ok(q.hp<hp);
 source.position=[0,0,0];const after=q.hp;
 tickTidalChannels(world,actors,T+4650,()=>.5);
 assert.equal(q.hp,after);assert.equal(world.tidalLocks[source.key],undefined);
});
test('Goldfish school homes behind its caster and hits another fighter inside the art perimeter',()=>{
 const {world,source,target,p,q,actors,attack}=setup('goldfish',[24,0,0],[24,0,-5]);
 assert.equal(attack(T+1000,{phase:'charge'}).charging,true);
 const cast=attack(T+4500,{charge:1});
 assert.equal(cast.error,undefined);
 const fish=world.persistentAttacks.find(fx=>fx.id===cast.attackEvent.persistentAttackId);
 assert.ok(fish);const hp=q.hp,sourceHp=p.hp;
 advanceCombatContacts(world,actors,T+4600,()=>.5);
 assert.equal(fish.targetId,target.key);assert.ok(fish.position[2]<0);
 for(let time=T+4700;time<=T+6900;time+=100)advanceCombatContacts(world,actors,time,()=>.5);
 assert.ok(q.hp<hp);assert.equal(p.hp,sourceHp);
});
test('central WRITE protects incoming fixed and lethal damage and outgoing projectile contacts',()=>{
 const {world,source,target,p,q,actors,attack}=setup('ember-1',[8,0,0],[8,0,5]);
 assert.equal(damagePlayer(world,q,source,100,T,'pvp',target.position,'normal',null,true).immune,true);
 assert.equal(damagePlayer(world,null,source,50,T,'collector',source.position,'collector-shot',null,false,false,true).immune,true);
 const hp=q.hp;
 assert.equal(attack(T+1000,{}).error,undefined);
 assert.ok(world.persistentAttacks.some(fx=>fx.hubCast));
 source.position=[10,0,0];advanceCombatContacts(world,actors,T+1500,()=>.5);
 assert.equal(q.hp,hp);
});
test('existing delayed poison from a source standing in WRITE does not damage another fighter',()=>{
 const {world,source,target,p,q,actors}=setup('ember-1',[0,0,0],[12,0,0]);
 q.effects={burn:{owner:source.key,power:1,until:T+5000,next:T+1000}};
 const hp=q.hp;tickWorld(world,{now:T+1000,actors,activeFighters:0,rng:()=>.5});
 assert.equal(q.hp,hp);
 source.position=[12,0,4];tickWorld(world,{now:T+2000,actors,activeFighters:0,rng:()=>.5});
 assert.ok(q.hp<hp);
});
