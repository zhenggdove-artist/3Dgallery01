import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,createProfile,damagePlayer,applyAction,advanceCombatContacts} from '../src/shared/temple-rules.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';
import {prepareAmbientNpcs,ambientActors,ambientSnapshot,attachAmbientProfiles,detachAmbientProfiles,stepAmbientNpcs,isAmbientKey,MAX_NPC_HOUSES} from '../cloudflare/ambient-npcs.js';
import {recordRuin,pendingRuins} from '../src/shared/ruin-record.js';
import {CITY_LOTS,cityWallPoint,cityBlocked} from '../src/shared/city-layout.js';
const now=10000000;
function rng(seed=123){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
test('empty rooms are inert; one bounded bilingual roster has no account profiles',()=>{
 const w=createInitialWorld(now),r=rng();assert.equal(prepareAmbientNpcs(w,false,now,[],r),false);assert.equal(w.ambientNpcs,undefined);
 assert.equal(prepareAmbientNpcs(w,true,now,[],r),true);
 const list=ambientSnapshot(w);assert.ok(list.length>=5&&list.length<=10);assert.equal(new Set(list.map(a=>a.name)).size,list.length);assert.ok(list.some(a=>/[\u4e00-\u9fff]/.test(a.name)));assert.ok(list.some(a=>/^[\x00-\x7f]+$/.test(a.name)));
 assert.ok(list.every(a=>a.npc&&isAmbientKey(a.key)&&a.profile.equipment.weapon&&a.profile.equipment.head&&a.profile.equipment.outfit&&a.profile.equipment.wings));
 assert.equal(Object.keys(w.profiles).length,0);assert.equal(prepareAmbientNpcs(w,true,now+1000,[],r),false);
 attachAmbientProfiles(w);assert.equal(Object.keys(w.profiles).length,list.length);detachAmbientProfiles(w);assert.equal(Object.keys(w.profiles).length,0);
 const cache=encodeCombatWorld(w),copy=forkCombatWorld(cache);assert.equal(ambientSnapshot(copy).length,list.length);
 assert.equal(prepareAmbientNpcs(copy,false,now+2000,[],r),true);assert.equal(copy.ambientNpcs,undefined);
 assert.equal(Object.keys(copy.profiles).length,0);assert.equal(ambientSnapshot(w).length,list.length);
});
test('NPC damage respects safe zone and Focus; bot kills cannot mint XP or gold',()=>{
 const w=createInitialWorld(now);prepareAmbientNpcs(w,true,now,[],rng());attachAmbientProfiles(w);
 const bot=w.ambientNpcs.agents[0],human=createProfile('real','Real','#ffffff',now);w.profiles.real=human;
 const actor={key:'real',name:'Real',role:'fighter',position:[40,0,0]};
 const safe=damagePlayer(w,bot.profile,{...actor,position:[0,0,0]},20,now,'player',bot.position);assert.equal(safe.immune,true);
 human.focusMode=true;assert.equal(damagePlayer(w,bot.profile,actor,20,now,'player',bot.position).immune,true);human.focusMode=false;
 const result=damagePlayer(w,bot.profile,actor,20,now,'player',bot.position);assert.ok(result.damage>0);assert.ok(human.hp<human.maxHp);
 const xp=human.xp,wallet=human.wallet;damagePlayer(w,human,{key:bot.key,name:bot.profile.name,role:'fighter',position:bot.position},9999,now,'player',actor.position,'normal',null,true);
 assert.equal(human.xp,xp);assert.equal(human.wallet,wallet);assert.equal(bot.profile.wallet,0);detachAmbientProfiles(w);assert.deepEqual(Object.keys(w.profiles),['real']);
});
test('real directional weapon action can hit a human from a server NPC',()=>{
 const w=createInitialWorld(now);prepareAmbientNpcs(w,true,now,[],rng());attachAmbientProfiles(w);
 const bot=w.ambientNpcs.agents[0];bot.position.splice(0,3,75,0,0);bot.profile.equipment={weapon:'saber-2',head:null,outfit:null,wings:null,shield:null};bot.profile.inventory=['saber-2'];bot.profile.fusion={};
 const human=createProfile('real','Real','#ffffff',now);w.profiles.real=human;const target={key:'real',name:'Real',role:'fighter',position:[75,0,1]};
 const actor=ambientActors(w)[0],actors=[actor,target],result=applyAction(w,actor,{action:'attack',charge:0,direction:[0,0,1]},{now:now+1000,actors,rng:()=>.5});
 assert.ok(result.attackEvent,result.error);
 for(let t=1050;t<=2000;t+=50)advanceCombatContacts(w,actors,now+t,()=>.5);
 assert.ok(human.hp<human.maxHp,'NPC attack must do authoritative damage');
 detachAmbientProfiles(w);assert.deepEqual(Object.keys(w.profiles),['real']);
});
test('bounded cadence: ambient decisions run on existing ticks, move and persist independently of real profiles',()=>{
 const w=createInitialWorld(now),r=rng();prepareAmbientNpcs(w,true,now,[],r);attachAmbientProfiles(w);
 const actors=ambientActors(w),before=ambientSnapshot(w).map(a=>a.state.position.slice());
 for(let t=500;t<=12000;t+=500){const result=stepAmbientNpcs(w,actors,now+t,r);assert.ok(result.attacks.length<=2);assert.equal(stepAmbientNpcs(w,actors,now+t+1,r).changed,false);}
 assert.ok(ambientSnapshot(w).some((a,i)=>a.state.position.some((n,j)=>n!==before[i][j])));
 detachAmbientProfiles(w);assert.equal(Object.keys(w.profiles).length,0);
});
test('paint decision edits only selected frozen archive wall and persists a real paint stroke',()=>{
 const w=createInitialWorld(now),r=rng();prepareAmbientNpcs(w,true,now,[],r);
 const original=encodeCombatWorld(w),copy=forkCombatWorld(original);attachAmbientProfiles(copy);
 const a=copy.ambientNpcs.agents[0];let chosen;
 for(const lot of CITY_LOTS.slice(0,80)){for(const wall of ['front','back','right','left']){const v=.82,p=cityWallPoint(lot,wall,.5,v,4);p[1]=0;if(!cityBlocked(p[0],p[2],.01,{},.32)){chosen={lotId:lot.id,wall,u:.5,v,goal:p};break;}}if(chosen)break;}
 assert.ok(chosen);a.position.splice(0,3,...chosen.goal);a.mode='paint';a.paint=chosen;a.goal=chosen.goal;a.nextThink=now+100000;a.nextStep=0;copy.ambientNpcs.nextPaintAt=now;
 for(const other of copy.ambientNpcs.agents.slice(1))other.nextStep=now+100000;
 stepAmbientNpcs(copy,ambientActors(copy),now+1000,()=>.2);
 assert.equal(copy.wallPaint[chosen.lotId][chosen.wall][0].owner,a.key);
 assert.equal(w.wallPaint[chosen.lotId],undefined);detachAmbientProfiles(copy);
});

test('NPCs build bounded uneven clusters and real roof stacks, even under quiet or combat-prone rolls',()=>{
 for(const seed of [1,123,317,436,571,992]){
  const w=createInitialWorld(now),r=rng(seed);prepareAmbientNpcs(w,true,now,[],r);attachAmbientProfiles(w);
  const houses=()=>w.structures.filter(h=>h.kind==='house'&&h.hp>0&&isAmbientKey(h.owner));
  let before=0;
  for(let t=500;t<=300000;t+=500){
   stepAmbientNpcs(w,ambientActors(w),now+t,r);
   const count=houses().length;assert.ok(count-before<=1);assert.ok(count<=MAX_NPC_HOUSES);before=count;
  }
  const placed=houses();
  assert.ok(placed.length>=8,`seed ${seed} only built ${placed.length}`);
  assert.ok(placed.filter(h=>h.position[1]>0).length>=2,'some builds must actually be above ground');
  assert.ok(placed.filter(a=>placed.some(b=>a!==b&&Math.hypot(a.position[0]-b.position[0],a.position[2]-b.position[2])<14)).length>=placed.length*.65,'houses should form clusters, not a uniform distribution');
  for(const h of placed){
   const [x,y,z]=h.position;if(y<=0)continue;
   assert.ok(placed.some(base=>base!==h&&base.position[1]<y&&Math.hypot(x-base.position[0],z-base.position[2])<2),'roof must have nearby support');
  }
  w.structures=w.structures.filter(h=>!placed.slice(0,5).includes(h));const after=houses().length;
  for(let t=300500;t<=369000;t+=500)stepAmbientNpcs(w,ambientActors(w),now+t,r);
  assert.ok(houses().length>after,`seed ${seed} did not replace removed houses`);
  detachAmbientProfiles(w);
 }
});

test('only sixty standing NPC houses use slots; ruin records and other structures do not',()=>{
 const w=createInitialWorld(now),r=rng(317);prepareAmbientNpcs(w,true,now,[],r);attachAmbientProfiles(w);
 const owner=w.ambientNpcs.agents[0].key;
 const houses=()=>w.structures.filter(h=>h.kind==='house'&&h.hp>0&&isAmbientKey(h.owner));
 const fixture=(i,overrides={})=>({id:'quota-fixture-'+i,owner,kind:'house',hp:220,maxHp:220,
  position:[(i%10)*3-14,0,Math.floor(i/10)*3-8],rotation:0,seed:1,stuff:true,...overrides});
 assert.equal(MAX_NPC_HOUSES,60);
 // Seed quota records in the protected centre, away from eligible construction sites.
 w.structures.push(...Array.from({length:60},(_,i)=>fixture(i)));
 w.structures.push(fixture(60,{owner:'human-builder'}),fixture(61,{kind:'cube'}),fixture(62,{hp:0}));
 for(let i=63;i<100;i++)recordRuin(w,fixture(i,{hp:0}));
 const run=(from,to)=>{for(let t=from;t<=to;t+=500){
  stepAmbientNpcs(w,ambientActors(w),now+t,r);
  assert.ok(houses().length<=60);
 }};
 run(500,30000);
 assert.equal(houses().length,60);
 assert.ok(houses().every(h=>h.id.startsWith('quota-fixture-')),'must not add a sixty-first house');
 const [removed,...standing]=w.structures;w.structures=standing;recordRuin(w,{...removed,hp:0});
 assert.equal(houses().length,59);
 run(30500,120000);
 assert.equal(houses().length,60,'an archived ruin must free one slot for an actual build');
 assert.equal(houses().filter(h=>!h.id.startsWith('quota-fixture-')).length,1);
 assert.equal(pendingRuins(w).length,38,'refill must not delete the existing ruin archive');
 detachAmbientProfiles(w);
});

test('human seats retire NPCs without sacrificing held artworks or building records',()=>{
 const w=createInitialWorld(now),r=rng(123);
 prepareAmbientNpcs(w,true,now,[],r);attachAmbientProfiles(w);
 const room=w.ambientNpcs,first=room.agents[0],build={id:'npc-existing-house',kind:'house',owner:first.key,hp:220,position:[44,0,44]};
 const art='npc-seat-carry';
 for(const a of room.agents){a.mode='fight';a.holding=true;}
 first.artId=art;w.artworks[art]={holder:first.key};
 room.builderKey=first.key;room.builderUntil=now+10000;
 w.structures.push(build);
 w.persistentAttacks=[{owner:first.key},{owner:'a-real-player'}];
 assert.equal(prepareAmbientNpcs(w,true,now+500,[],r,23),true);
 assert.equal(w.ambientNpcs.agents.length,2);
 assert.equal(w.artworks[art].holder,null);
 assert.equal(w.profiles[first.key],undefined);
 assert.equal(w.ambientNpcs.builderKey,null);
 assert.deepEqual(w.persistentAttacks,[{owner:'a-real-player'}]);
 assert.ok(w.structures.includes(build));
 assert.equal(prepareAmbientNpcs(w,true,now+1000,[],r,25),true);
 assert.equal(w.ambientNpcs,undefined);
 assert.equal(Object.keys(w.profiles).length,0);
 assert.equal(prepareAmbientNpcs(w,true,now+1500,[],r,25),false);
 assert.equal(prepareAmbientNpcs(w,true,now+2000,[],r,24),true);
 assert.equal(w.ambientNpcs.agents.length,1);
 assert.ok(w.structures.includes(build));
});
