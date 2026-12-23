import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,tickWorld,worldView,advanceCombatContacts} from '../src/shared/temple-rules.js';
import {insideArtSanctuary,distance2d} from '../src/shared/arena.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';
import {drawingUiMessage,setUiLanguage} from '../src/ui-language.js';

function fixture(position=[110,0,0]){
 const now=20000000,w=createInitialWorld(now);
 const gm={key:'gm',name:'GM',role:'fighter',admin:true,position:[-80,0,0],color:'#ffffff'};
 const author={...gm,admin:false,key:'visitor',position:[...position],rotation:0};
 for(const a of [gm,author])ensureProfile(w,a.key,a.name,a.color,now,a.admin);
 w.profiles[author.key].monsterScrolls=1;
 const body={action:'redeem-monster-scroll',media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:'My wild',wild:true,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1}};
 const act=(actor,action,data={},at=now,world=w,actors=[gm,author])=>applyAction(world,actor,{...data,action},{now:at,actors,rng:()=>.45});
 const draw=()=>act(author,'redeem-monster-scroll',{...body,position:[-90,0,0]});
 const tick=(t,world=w,actors=[author],emitPaperAttack)=>tickWorld(world,{now:now+t,actors,activeFighters:actors.length,rng:()=>.65,emitPaperAttack});
 return {w,gm,author,body,now,act,draw,tick};
}

test('first player wild follows server actor position, not supplied payload; ordinary respawn remains perimeter-based',()=>{
 const {w,gm,author,now,act,draw}=fixture();
 const r=draw();assert.ok(r.monsterId,r.error);
 const initial=w.monsters.find(m=>m.id===r.monsterId);
 assert.ok(distance2d(author.position,initial.position)<=18);
 assert.ok(distance2d(author.position,initial.position)>=6);
 assert.ok(initial.position[2]>0&&Math.abs(initial.position[0]-author.position[0])<1e-8,'front-facing placement');
 assert.ok(distance2d([-90,0,0],initial.position)>18);
 assert.equal(initial.wildSanctuaryRevealUntil,undefined);
 assert.equal(insideArtSanctuary(initial.position),false);
 assert.match(r.notice,/附近/);
 assert.equal(initial.paperBrain.skills.length,5);assert.ok(!initial.paperBrain.owner);assert.ok(!initial.boss);assert.equal(initial.xp,undefined);
 const entry=w.wildMonsterSpawns[0];assert.equal(entry.initialWildAuthor,undefined);
 assert.deepEqual(worldView(w,author.key,now).paperRigs[initial.id],initial.paper);
 assert.ok(!act(gm,'gm-wild-monster-recall',{id:entry.id}).error);
 assert.ok(!act(gm,'gm-wild-monster-settings',{id:entry.id,enabled:true,respawnSeconds:10}).error);
 const respawn=act(gm,'gm-wild-monster-respawn',{id:entry.id},now+1000);
 assert.ok(respawn.monsterId,respawn.error);
 const revived=w.monsters.find(m=>m.id===respawn.monsterId);assert.ok(distance2d(author.position,revived.position)>18);
 assert.equal(revived.wildSanctuaryRevealUntil,undefined);
 assert.deepEqual(revived.paper,initial.paper);assert.deepEqual(revived.paperBrain.skills,initial.paperBrain.skills);
});

test('pending wild retains exact artwork and only retries when its actual author is present',()=>{
 const {w,gm,author,body,now,act,draw,tick}=fixture([0,0,0]);
 w.structures=[{id:'blocker',kind:'house',gmHouse:true,hp:300,position:[0,0,0],house:{width:24,depth:24,height:6}}];
 const r=draw();assert.equal(r.monsterId,undefined,r.notice);assert.match(r.notice,/附近暫無安全空位/);
 assert.equal(w.profiles[author.key].monsterScrolls,0);
 const entry=w.wildMonsterSpawns[0];assert.equal(entry.paper.media,body.media.id);assert.equal(entry.initialWildAuthor,author.key);
 const copy=forkCombatWorld(encodeCombatWorld(w));copy.structures=[];
 tick(5000,copy,[gm]);
 assert.equal(copy.monsters.some(m=>m.wildSpawnId===entry.id),false);
 assert.equal(copy.wildMonsterSpawns[0].nextSpawnAt,now+10000);
 assert.ok(act(gm,'gm-wild-monster-respawn',{id:entry.id},now+6000,copy,[gm]).error);
 author.position=[25,0,0];tick(10000,copy,[author]);
 const mob=copy.monsters.find(m=>m.wildSpawnId===entry.id);assert.ok(mob);
 assert.ok(distance2d(author.position,mob.position)<=18);
 assert.equal(copy.wildMonsterSpawns[0].initialWildAuthor,undefined);
 assert.ok(mob.wildSanctuaryRevealUntil);
});

test('staging wild is visible, walks around a blocked path, and can only be hit after leaving protected zone',()=>{
 const {w,author,now,draw,tick}=fixture([0,0,0]);
 const result=draw();assert.match(result.notice,/出區後即可攻擊/);
 const mob=w.monsters.find(m=>m.id===result.monsterId),id=mob.id,initial=[...mob.position],hp=mob.hp;
 const view=worldView(w,author.key,now);assert.ok(view.monsters.find(m=>m.id===id).active);
 assert.ok(view.paperRigs[id]);
 // A U-shaped pocket with the inward opening from the existing BOSS regression.
 w.structures=[[0,0,15],[-8,0,9],[8,0,9]].map((position,i)=>({id:'house'+i,kind:'house',gmHouse:true,hp:300,position,house:{width:6,depth:6,height:6}}));
 const events=[],emit=e=>events.push(e);
 let retreated=false,time=500;
 for(;time<=45000&&insideArtSanctuary(mob.position);time+=500){
  const before=[...mob.position];
  tick(time,w,[author],emit);
  assert.ok(distance2d(before,mob.position)<=1.60001,'walk, never teleport');
  retreated ||= mob.position[2]<initial[2]-1;
  assert.equal(mob.hp,hp);
  assert.equal(events.filter(e=>e.owner==='paper:'+id).length,0);
  if(time===500)w.persistentAttacks.push({id:'outside-projectile',owner:author.key,weapon:'white-cat',kind:'projectile',origin:[mob.position[0],1.16,mob.position[2]],direction:[1,0,0],range:5,radius:3,charge:0,createdAt:now+500,lastAt:now+500,expiresAt:now+2500,flightMs:350,hitTimes:{},damage:10000});
 }
 assert.ok(retreated,'found inward opening');
 assert.equal(mob.wildSanctuaryRevealUntil,undefined);
 assert.equal(insideArtSanctuary(mob.position),false);
 assert.equal(mob.id,id);
 const yaw=Math.atan2(mob.position[2],mob.position[0]),dir=[-Math.cos(yaw),0,-Math.sin(yaw)];
 author.position=[mob.position[0]-dir[0]*4,0,mob.position[2]-dir[2]*4];
 const p=w.profiles[author.key];p.inventory.push('ember-1');p.equipment.weapon='ember-1';
 const shot=applyAction(w,author,{action:'attack',direction:dir},{now:now+time,actors:[author],rng:()=>.45});
 assert.ok(shot.attackEvent,shot.error);
 for(let jt=0;jt<=800&&mob.hp===hp;jt+=100)advanceCombatContacts(w,[author],now+time+jt,()=>.45);
 assert.ok(mob.hp<hp,'server-authoritative damage once outside');
});

test('new first-wild receipts use selected UI language',()=>{
 setUiLanguage('en');
 assert.equal(drawingUiMessage('野生怪物已在你附近生成'),'Wild monster spawned near you');
 assert.match(drawingUiMessage('野生怪物正離開藝術區，出區後即可攻擊'),/leaving the art zone/);
 assert.match(drawingUiMessage('野生怪物已儲存，附近暫無安全空位；等你附近有空位時將在身旁生成'),/spawn beside you/);
});
