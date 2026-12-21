import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,tickWorld,worldView,advanceCombatContacts} from '../src/shared/temple-rules.js';
import {insideArtSanctuary,distance2d} from '../src/shared/arena.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';

function fixture(position=[0,0,0]){
 const now=20000000,w=createInitialWorld(now);
 const gm={key:'gm',name:'GM',role:'fighter',admin:true,position:[-80,0,0],color:'#ffffff'};
 const author={...gm,admin:false,key:'visitor',position:[...position],rotation:0};
 for(const a of [gm,author])ensureProfile(w,a.key,a.name,a.color,now,a.admin);
 const body={action:'redeem-boss-scroll',media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:'Nearby boss',wild:false,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1}};
 const act=(actor,action,data={},at=now,world=w,actors=[gm,author])=>applyAction(world,actor,{...data,action},{now:at,actors,rng:()=>.45});
 const grant=()=>act(gm,'gm-boss-scroll',{targetKey:author.key});
 const draw=()=>act(author,'redeem-boss-scroll',body);
 const tick=(t,world=w,actors=[author],emitPaperAttack)=>tickWorld(world,{now:now+t,actors,activeFighters:actors.length,rng:()=>.65,emitPaperAttack});
 return {w,gm,author,body,now,act,grant,draw,tick};
}
test('initial outside sanctuary BOSS uses accepted author location nearby, subsequent revival uses old perimeter rule',()=>{
 const {w,gm,author,now,act,grant,draw}=fixture([110,0,0]);
 grant();const r=draw();assert.ok(r.monsterId,r.error);
 const initial=w.monsters.find(m=>m.id===r.monsterId);
 assert.ok(distance2d(author.position,initial.position)<=18);
 assert.ok(distance2d(author.position,initial.position)>=6);
 assert.equal(initial.bossSanctuaryRevealUntil,undefined);
 assert.equal(insideArtSanctuary(initial.position),false);
 assert.match(r.notice,/附近/);
 const entry=w.wildMonsterSpawns[0];assert.equal(entry.initialBossAuthor,undefined);
 assert.ok(!act(gm,'gm-wild-monster-recall',{id:entry.id}).error);
 assert.ok(!act(gm,'gm-wild-monster-settings',{id:entry.id,enabled:true,respawnSeconds:10}).error);
 author.position=[110,0,0];const respawn=act(gm,'gm-wild-monster-respawn',{id:entry.id},now+1000);
 assert.ok(respawn.monsterId,respawn.error);
 const revived=w.monsters.find(m=>m.id===respawn.monsterId);assert.ok(distance2d(author.position,revived.position)>18);
 assert.equal(revived.bossSanctuaryRevealUntil,undefined);
});
test('central author sees BOSS in front, it walks immediately and cannot fight until outside',()=>{
 const {w,author,now,grant,draw,tick}=fixture();
 grant();const result=draw();assert.ok(result.monsterId,result.error);
 const boss=w.monsters.find(m=>m.id===result.monsterId),initial=[...boss.position];
 assert.ok(distance2d(author.position,initial)<=18);
 assert.ok(initial[2]>0&&Math.abs(initial[0])<1e-8,'front-facing spawn');
 assert.equal(boss.bossSanctuaryRevealUntil,now);
 const view=worldView(w,author.key,now);
 assert.equal(view.monsters.find(m=>m.id===boss.id).active,true);
 assert.ok(view.paperRigs[boss.id]);
 const events=[];const emit=e=>events.push(e),hp=boss.hp;
 const step=(time)=>tick(time,w,[author],emit);
 step(500);assert.ok(distance2d(initial,boss.position)>0,'moves on the first tick');
 // A pre-existing projectile from outside the protected center cannot touch
 // the still-visible staging boss; it must not generate damage/status.
 w.persistentAttacks.push({id:'outside-projectile',owner:author.key,weapon:'white-cat',kind:'projectile',origin:[boss.position[0],1.16,boss.position[2]],direction:[1,0,0],range:5,radius:3,charge:0,createdAt:now+500,lastAt:now+500,expiresAt:now+2500,flightMs:350,hitTimes:{},damage:10000});
 step(1000);assert.equal(boss.hp,hp);
 let previous=[...boss.position],exited=false;
 for(let t=1500;t<=35000;t+=500){
  step(t);
  assert.ok(distance2d(boss.position,previous)<=1.60001,'walk, never teleport');
  previous=[...boss.position];
  if(!insideArtSanctuary(boss.position)){exited=true;break;}
  assert.equal(boss.hp,hp);
  assert.equal(events.filter(e=>e.owner==='paper:'+boss.id).length,0);
 }
 assert.ok(exited,'eventually exits sanctuary on open map');
 assert.equal(boss.bossSanctuaryRevealUntil,undefined);
});
test('obstructed initial BOSS preserves design and retries only near current authenticated author',()=>{
 const {w,gm,author,body,now,grant,draw,tick}=fixture();
 grant();
 // Deliberately block every nearby point. A pending authored design is
 // retained, but the creature must not appear elsewhere on the map.
 w.structures=[{id:'blocker',kind:'house',gmHouse:true,hp:300,position:[0,0,0],house:{width:24,depth:24,height:6}}];
 const r=draw();assert.equal(r.monsterId,undefined,r.notice);
 assert.match(r.notice,/附近暫無安全空位/);assert.equal(w.profiles[author.key].bossScrolls,0);
 const entry=w.wildMonsterSpawns[0];assert.equal(entry.paper.media,body.media.id);assert.equal(entry.initialBossAuthor,author.key);
 const copy=forkCombatWorld(encodeCombatWorld(w));copy.structures=[];
 tick(5000,copy,[gm]);
 assert.equal(copy.monsters.some(m=>m.wildSpawnId===entry.id),false,'never creates at unrelated player');
 assert.equal(copy.wildMonsterSpawns[0].nextSpawnAt,now+10000);
 author.position=[25,0,0];tick(10000,copy,[author]);
 const boss=copy.monsters.find(m=>m.wildSpawnId===entry.id);assert.ok(boss);
 assert.ok(distance2d(author.position,boss.position)<=18);assert.equal(copy.wildMonsterSpawns[0].initialBossAuthor,undefined);
});

test('staging BOSS backs out around a blocked outward corridor, then takes real damage',()=>{
 const {w,author,now,grant,draw,tick}=fixture();
 grant();const result=draw();assert.match(result.notice,/出區後即可攻擊/);
 const boss=w.monsters.find(m=>m.id===result.monsterId),id=boss.id,initial=[...boss.position],hp=boss.hp;
 // A U-shaped pocket with an inward opening. The old outward-only search
 // cannot leave this pocket, even when the world keeps ticking.
 w.structures=[[0,0,15],[-8,0,9],[8,0,9]].map((position,i)=>({id:'house'+i,kind:'house',gmHouse:true,hp:300,position,house:{width:6,depth:6,height:6}}));
 let retreated=false,time=500;
 for(;time<=45000&&insideArtSanctuary(boss.position);time+=500){
  const before=[...boss.position];
  tick(time);
  assert.ok(distance2d(before,boss.position)<=1.60001,'no teleport or skipped wall');
  retreated ||= boss.position[2]<initial[2]-1;
  assert.equal(boss.hp,hp);
 }
 assert.ok(retreated,'found the inward opening');
 assert.equal(boss.bossSanctuaryRevealUntil,undefined);
 assert.equal(insideArtSanctuary(boss.position),false);
 assert.equal(boss.id,id,'original design and live entity are preserved');
 // Exercise the same ranged hit path used in combat, from outside the zone.
 const yaw=Math.atan2(boss.position[2],boss.position[0]),dir=[-Math.cos(yaw),0,-Math.sin(yaw)];
 author.position=[boss.position[0]-dir[0]*4,0,boss.position[2]-dir[2]*4];
 const p=w.profiles[author.key];p.inventory.push('ember-1');p.equipment.weapon='ember-1';
 const shot=applyAction(w,author,{action:'attack',direction:dir},{now:now+time,actors:[author],rng:()=>.45});
 assert.ok(shot.attackEvent,shot.error);
 for(let jt=0;jt<=800&&boss.hp===hp;jt+=100)advanceCombatContacts(w,[author],now+time+jt,()=>.45);
 assert.ok(boss.hp<hp,'it can take server-authoritative damage once outside');
});
