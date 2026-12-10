import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,advanceCombatContacts} from '../src/shared/temple-rules.js';
const T=100000000,actor={key:'gm',name:'GM',role:'fighter',admin:true,color:'#ffffff',position:[75,0,0]};
function setup(position){
 const world=createInitialWorld(T),p=ensureProfile(world,actor.key,actor.name,actor.color,T,true);
 p.equipment.weapon='ember-5';p.inventory.push('ember-5');world.monster.active=false;
 const house={id:'house-test-building',owner:'gm',kind:'house',gmHouse:true,house:{width:4,height:4,depth:4},position,rotation:0,hp:220,maxHp:220};
 world.structures=[house];
 const shot=applyAction(world,actor,{action:'attack',direction:[0,0,1],charge:0},{now:T+1000,actors:[actor],rng:()=>.5});
 assert.ok(shot.attackEvent,shot.error);return {world,house,shot};
}
test('house is unchanged at launch and off-axis shots cannot hit it',()=>{
 const {world,house,shot}=setup([81,0,8]);assert.equal(house.hp,220);
 advanceCombatContacts(world,[actor],T+1000+shot.attackEvent.flightMs,()=>.5);assert.equal(house.hp,220);
});
test('house damage requires flight contact and is not duplicated',()=>{
 const {world,house,shot}=setup([75,0,8]);assert.equal(house.hp,220);
 advanceCombatContacts(world,[actor],T+1001,()=>.5);assert.equal(house.hp,220);
 advanceCombatContacts(world,[actor],T+1000+shot.attackEvent.flightMs,()=>.5);
 assert.ok(house.hp<220);const hp=house.hp;
 advanceCombatContacts(world,[actor],T+1001+shot.attackEvent.flightMs,()=>.5);assert.equal(house.hp,hp);
});

test('guided Tide uses the actual forward beam when no target is locked',()=>{const {world,house}=setup([81,0,8]);const p=world.profiles[actor.key],at=T+3000;p.equipment.weapon='tide-5';p.channelWeapon='tide-5';p.channelStartedAt=at-1000;p.lastChannelPulseAt=at;p.tidalChannelStats={range:12,direction:[0,0,1],housePulse:{at,origin:[75,1,0],damage:20,bonus:0,tuningRatio:1}};world.persistentAttacks=[];world.monster.active=false;world.monsters=[];advanceCombatContacts(world,[actor],at,()=>.5);assert.equal(house.hp,220);});
