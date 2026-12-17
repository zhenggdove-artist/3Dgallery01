import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createInitialWorld,createProfile,damagePlayer,advanceCombatContacts,tickWorld} from '../src/shared/temple-rules.js';
import {prepareAmbientNpcs,ambientActors,ambientSnapshot,attachAmbientProfiles,detachAmbientProfiles,stepAmbientNpcs,AMBIENT_BEHAVIOR_VERSION} from '../cloudflare/ambient-npcs.js';
import {acceptAmbientSample,sampleAmbientMotion} from '../src/ambient-motion.js';
const now=10000000;
function rng(seed=123){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
test('new and migrated rooms spawn diverse names and distributed NPCs outside central art perimeter',()=>{
 for(let seed=1;seed<=12;seed++){
  const w=createInitialWorld(now);
  w.ambientNpcs={agents:[],lastStepAt:0};
  assert.equal(prepareAmbientNpcs(w,true,now,[],rng(seed*107)),true);
  assert.equal(w.ambientNpcs.behaviorVersion,AMBIENT_BEHAVIOR_VERSION);
  const list=ambientSnapshot(w);
  assert.ok(list.length>=5&&list.length<=10);
  assert.ok(list.every(a=>Math.hypot(a.state.position[0],a.state.position[2])>=52));
  assert.ok(list.some(a=>Math.hypot(a.state.position[0],a.state.position[2])>145));
  assert.ok(new Set(list.map(a=>Math.floor((Math.atan2(a.state.position[2],a.state.position[0])+Math.PI)/(Math.PI/2)))).size>=3);
  assert.equal(new Set(list.map(a=>a.name)).size,list.length);
  assert.ok(list.some(a=>/[\u4e00-\u9fff]/.test(a.name))&&list.some(a=>/^[\x00-\x7f]+$/.test(a.name)));
  for(let i=0;i<list.length;i++)for(let j=0;j<i;j++)assert.ok(Math.hypot(list[i].state.position[0]-list[j].state.position[0],list[i].state.position[2]-list[j].state.position[2])>=25.99);
  assert.equal(Object.keys(w.profiles).length,0);
 }
});
function combatFixture(personality){
 const w=createInitialWorld(now);prepareAmbientNpcs(w,true,now,[],rng());
 const a=w.ambientNpcs.agents[0];a.position.splice(0,3,75,0,0);a.home=a.position.slice();a.personality=personality;a.mode='paint';a.nextThink=now+100000;a.nextStep=0;a.nextAttack=now+100000;
 a.profile.equipment={weapon:'tide-2',head:null,outfit:null,wings:null,shield:null};a.profile.inventory=['tide-2'];a.profile.fusion={};
 for(const other of w.ambientNpcs.agents.slice(1))other.nextStep=now+100000;
 const human=createProfile('real','Real','#ffffff',now);w.profiles.real=human;
 attachAmbientProfiles(w);const target={key:'real',name:'Real',role:'fighter',position:[75,0,3.5]},actor=ambientActors(w)[0];
 return {w,a,human,target,actor,actors:[actor,target]};
}
test('a passive painter immediately switches to retaliation on authoritative hit and uses normalized valid attacks',()=>{
 const {w,a,human,target,actor,actors}=combatFixture(1);
 assert.ok(damagePlayer(w,human,actor,5,now,'pvp',target.position).damage>0);
 assert.equal(a.profile.ambientAggro.key,'real');
 let events=[];
 for(let t=500;t<=5500;t+=500){events.push(...stepAmbientNpcs(w,actors,now+t,()=>.4).attacks);for(let k=0;k<500;k+=50)advanceCombatContacts(w,actors,now+t+k,()=>.5);}
 assert.equal(a.target,'real');assert.ok(events.length>0,'AI must send actual accepted weapon events at more than 1.5 metres');
 assert.ok(events.every(e=>Math.abs(Math.hypot(...e.direction)-1)<.01));
 assert.ok(human.hp<human.maxHp,'authoritative simulated NPC retaliation must damage human');
 detachAmbientProfiles(w);
});
test('aggressive NPC proactively targets a nearby human and cannot attack Focus mode',()=>{
 const {w,a,human,target,actors}=combatFixture(0);
 a.nextThink=now;a.nextAttack=now;
 const result=stepAmbientNpcs(w,actors,now+500,()=>.4);
 assert.equal(a.target,'real');assert.ok(result.attacks.length>0);
 human.focusMode=true;a.nextAttack=now+1000;
 assert.equal(stepAmbientNpcs(w,actors,now+1000,()=>.4).attacks.length,0);
});
test('interpolation spreads displacement across whole snapshot interval, duplicates do not restart, respawn snaps',()=>{
 let m=acceptAmbientSample(null,{position:[0,0,0],rotation:0,animation:'idle',sampleAt:1000,spawnAt:1},0);
 m=acceptAmbientSample(m,{position:[2,0,0],rotation:1,animation:'walk',sampleAt:1500,spawnAt:1},500);
 const out=[0,0,0];for(let t=500;t<=1000;t+=50){sampleAmbientMotion(m,t,out);assert.ok(Math.abs(out[0]-(t-500)/250)<.0001);}
 assert.equal(m.animation,'idle');
 m=acceptAmbientSample(m,{position:[4,0,0],rotation:1,animation:'walk',sampleAt:2000,spawnAt:1},1000);
 const old=m;assert.equal(acceptAmbientSample(m,{position:[4,0,0],rotation:1,animation:'walk',sampleAt:2000,spawnAt:1},1200),old);
 sampleAmbientMotion(m,1250,out);assert.equal(out[0],3);
 m=acceptAmbientSample(m,{position:[80,0,80],rotation:0,animation:'idle',sampleAt:2500,spawnAt:2},1500);
 sampleAmbientMotion(m,1500,out);assert.deepEqual(out,[80,0,80]);
});
test('no public NPC suffix and no hidden NPC skeletal rendering',()=>{
 const ui=readFileSync(new URL('../src/ui.js',import.meta.url),'utf8'),main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 assert.doesNotMatch(ui,/p\.npc\?' · NPC'/);
 assert.match(main,/if\(!record\|\|ambientRoots\.has\(key\)\|\|!ambientInView/);
 assert.match(main,/if\(!root\.userData\.ambientOffscreen\)statusVisuals\.clear\(root\)/);
});
