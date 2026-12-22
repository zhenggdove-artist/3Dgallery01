import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnMonsterPack} from '../src/shared/monster-pack.js';
import {createInitialWorld,ensureProfile,applyAction,tickWorld} from '../src/shared/temple-rules.js';

function fixture(boss,weapon="black-cat"){
 const now=20_000_000,w=createInitialWorld(now);
 const owner={key:'user:owner',name:'Owner',color:'#123456',role:'fighter',position:[85,0,0]};
 const gm={...owner,key:'gm',name:'GM',admin:true,position:[95,0,0]};
 ensureProfile(w,owner.key,owner.name,owner.color,now).monsterScrolls=1;
 ensureProfile(w,gm.key,gm.name,gm.color,now,true).monsterScrolls=1;
 const actors=[owner,gm];
 const paper=(name,wild=false)=>({media:{type:'image/webp',id:crypto.randomUUID()},paper:{name,wild,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1,path:'direct'}});
 const act=(actor,action,body={},t=now)=>applyAction(w,actor,{action,...body},{now:t,actors,rng:()=>.5});
 const r=act(owner,'redeem-monster-scroll',paper('Guardian'));assert.ok(r.guardSummoned,r.error);
 if(boss)assert.ok(!act(gm,'gm-boss-scroll',{targetKey:gm.key}).error);
 const enemy=act(gm,boss?'redeem-boss-scroll':'redeem-monster-scroll',paper('Wild',true));
 assert.ok(enemy.monsterId,JSON.stringify(enemy));
 const guard=w.monsters.find(v=>v.id===r.monsterId),wild=w.monsters.find(v=>v.id===enemy.monsterId);
 assert.ok(wild.wildSpawnId);assert.equal(!!wild.boss,boss);
 guard.position=[90,0,0];wild.position=[95,0,0];
 guard.paperBrain.skills=['black-cat'];guard.paperBrain.cursor=0;
 wild.paperBrain.skills=boss?['saber-1','giraffe','goldfish']:[weapon];wild.paperBrain.cursor=0;
 guard.nextAttackAt=now+150;
 wild.nextAttackAt=now+1200;
 guard.hp=guard.maxHp=50000;
 spawnMonsterPack(w,now,()=>.5);
 for(const m of [w.monster,...w.monsters])if(m&&m!==guard&&m!==wild){m.position=[-100,0,-10];m.nextAttackAt=now+99999;}
 // The owner hit the monster before ordering the guardian to continue.
 (w.damageEvents??=[]).push({time:now+10,owner:owner.key,target:wild.id,amount:1,kind:'normal'});
 wild.aggroTarget=owner.key;wild.aggroUntil=now+26_000;
 const events=[],tick=t=>tickWorld(w,{now:now+t,actors,activeFighters:2,rng:()=>.5,emitPaperAttack:e=>events.push(e)});
 tick(50);assert.equal(guard.paperBrain.combatTarget,wild.id);
 assert.equal(act(owner,'guard-command-attack',{},now+60).notice,'Guardians: attack mode.');
 owner.position=[0,0,0];gm.position=[0,0,0];
 return {w,now,owner,gm,guard,wild,tick,events};
}
for(const [boss,weapon] of [[false,'black-cat'],[false,'prism-1'],[false,'tide-1'],[true,'batch']])test((boss?'BOSS':'wild '+weapon)+' retaliates with actual damage after the owner retreats',()=>{
 const {w,guard,wild,tick,events}=fixture(boss,weapon);
 const health=guard.hp,enemyHP=wild.hp;
 let before,wildDamage=0,guardDamage=0;
 for(let t=100;t<=14000;t+=50){
  before=guard.hp;tick(t);if(guard.hp<before)wildDamage+=before-guard.hp;
  if(wild.hp<enemyHP)guardDamage=enemyHP-wild.hp;
  if(wildDamage>0&&guardDamage>0)break;
 }
 assert.ok(guardDamage>0,'Guardian must really damage wild opponent; events '+JSON.stringify(events.map(e=>e.owner)));
 assert.ok(wildDamage>0,'enemy casts did not actually hurt guardian; '+JSON.stringify({health,guardHp:guard.hp,wildHp:wild.hp,aggro:wild.aggroTarget,events:events.map(e=>({owner:e.owner,weapon:e.weapon}))}));
 assert.equal(wild.aggroTarget,guard.id);
 const casts=events.filter(e=>e.owner==='paper:'+wild.id);
 assert.ok(casts.length,'wild enemy must cast its own real skills');
 if(boss)assert.deepEqual(new Set(casts.map(e=>e.weapon)),new Set(wild.paperBrain.skills));
 assert.equal(guard.paperBrain.commandLockedTarget,wild.id);
});

test('BOSS prioritizes the attacking guardian even when owner retreats elsewhere outside the sanctuary',()=>{
 const {w,owner,guard,wild,tick}=fixture(true);
 owner.position=[-85,0,30];
 const hp=w.profiles[owner.key].hp,guardianHP=guard.hp;
 for(let t=100;t<=10000&&guard.hp===guardianHP;t+=50)tick(t);
 assert.equal(wild.aggroTarget,guard.id);
 assert.ok(guard.hp<guardianHP);
 assert.equal(w.profiles[owner.key].hp,hp);
});
test('guardians in the sanctuary remain immune to wild drawn retaliation',()=>{
 const {guard,owner,gm,wild,tick}=fixture(false,'prism-1');
 for(let t=100;t<=3500;t+=50)tick(t);
 owner.position=gm.position=[0,0,0];
 guard.position=[0,0,0];
 const hp=guard.hp;
 for(let t=3550;t<=6500;t+=50)tick(t);
 assert.equal(guard.hp,hp);
});
