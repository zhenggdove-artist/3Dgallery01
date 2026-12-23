import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,tickWorld,advanceCombatContacts,damagePlayer,worldView} from '../src/shared/temple-rules.js';
import {balancedBossDamage} from '../src/shared/combat-balance.js';
import {applyElementalHit} from '../src/shared/combat-status.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';

const now=20000000, rng=()=>.7;
function fixture(skills=['giraffe','goldfish','saber-5'],level=20,modules={createInitialWorld,ensureProfile,applyAction,tickWorld,advanceCombatContacts}){
 const w=modules.createInitialWorld(now),gm={key:'gm',name:'GM',role:'fighter',admin:true,position:[75,0,0],color:'#ffffff'},player={...gm,key:'player',name:'Player',admin:false,position:[75,0,0]};
 const p=modules.ensureProfile(w,player.key,player.name,player.color,now);modules.ensureProfile(w,gm.key,gm.name,gm.color,now,true);p.spawnProtectedUntil=0;
 const act=(actor,action,data={})=>modules.applyAction(w,actor,{action,...data},{now,actors:[gm,player],rng});
 const drawing=name=>({media:{type:'image/webp',id:crypto.randomUUID()},paper:{name,wild:false,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1}});
 p.monsterScrolls=1;const gr=act(player,'redeem-monster-scroll',drawing('Guard'));assert.ok(gr.guardSummoned,gr.error);
 act(gm,'gm-boss-scroll',{targetKey:player.key});const br=act(player,'redeem-boss-scroll',drawing('Boss'));assert.ok(br.monsterId,br.error);
 const boss=w.monsters.find(m=>m.id===br.monsterId),guard=w.monsters.find(m=>m.id===gr.monsterId);
 boss.level=level;boss.maxHp=boss.hp=(350+20*(level-1))*10*3;boss.damage=(10+(level-1)/2)*10;boss.paperBrain.skills=skills;boss.paperBrain.drive=75;
 // Place both targets outside sanctuary and disable unrelated mobs. Neither
 // target dodges; this is intentionally the most punishing stationary case.
 boss.position=[75,0,0];guard.position=[77.5,0,0];player.position=[77.5,0,0];
 guard.nextAttackAt=now+999999;boss.nextAttackAt=now+1800;
 w.monster.active=false;w.monster.nextSpawnAt=now+999999;
 for(const m of w.monsters)if(m!==guard&&m!==boss){m.active=false;m.nextSpawnAt=now+999999;}
 const events=[];
 const tick=t=>modules.tickWorld(w,{now:now+t,actors:[player],activeFighters:1,rng,emitPaperAttack:e=>events.push(e)});
 return {w,p,player,gm,guard,boss,events,tick,act};
}

test('BOSS simultaneous contact allowance is bounded across skills, statuses, seconds, persistence and each target',()=>{
 for(const [guardian,burst,rate] of [[false,.18,.045],[true,.10,.028]]){
  const maxHp=guardian?350:100;let target={maxHp,level:1},loss=0;
  for(let i=0;i<50;i++)loss+=balancedBossDamage(target,1e6,now,20,guardian);
  assert.ok(loss<=maxHp*burst+1e-8);assert.ok(loss>maxHp*burst-.1);
  target=structuredClone(target); // The actual combat snapshot stores the budget.
  for(let t=100;t<=10000;t+=100)for(let i=0;i<4;i++)loss+=balancedBossDamage(target,1e6,now+t,20,guardian);
  assert.ok(loss<=maxHp*(burst+rate*10)+1e-6);assert.ok(loss>maxHp*burst);
  const second={maxHp,level:1};assert.ok(balancedBossDamage(second,1e6,now,20,guardian)>0);
 }
 const weak={maxHp:100,level:1},strong={maxHp:100,level:1};
 assert.ok(balancedBossDamage(strong,10,now,20)>balancedBossDamage(weak,10,now,1));
});

test('authoritative damage distinguishes BOSS and wild from other sources, and shields still absorb',()=>{
 const {w,p,player,boss}=fixture();
 const hit=()=>damagePlayer(w,null,player,10000,now,'monster',boss.position,'normal',null,false,false,false,false,boss);
 const max=p.maxHp;
 for(let i=0;i<3;i++)hit();assert.ok(p.hp>=max*.82-1e-8&&p.hp<max);
 const copy=forkCombatWorld(encodeCombatWorld(w)),cp=copy.profiles.player;
 damagePlayer(copy,null,player,10000,now,'monster',boss.position,'normal',null,false,false,false,false,boss);
 assert.equal(cp.hp,p.hp);assert.equal(worldView(copy,player.key,now).profile.bossDamageBudget,undefined);
 delete p.bossDamageBudget;p.hp=max;
 p.equipment.shield='shield-1';
 const shielded=hit();assert.ok(p.shield&&p.shield.hp<p.shield.maxHp,'shield absorbs bounded BOSS damage');assert.ok(shielded.damage<=max*.18);
 delete p.equipment.shield;delete p.bossDamageBudget;p.hp=max;
 const other={...boss,boss:false};damagePlayer(w,null,player,10000,now,'monster',boss.position,'normal',null,false,false,false,false,other);
 assert.ok(p.hp>=max*.92-1e-8&&p.hp<max,'ordinary drawn wild attacks have a lower cap');
 delete p.wildDamageBudget;p.hp=max;
 damagePlayer(w,null,player,10000,now,'monster',boss.position);
 assert.equal(p.hp,0,'unrelated native damage retains its old rule');
});

for(const skills of [['giraffe','goldfish','saber-5'],['ember-5','frost-5','pan-5'],['telephone','jellybrella','swatter-5']]){
 test('real triple-cast swept contacts preserve combat survival: '+skills.join(','),()=>{
  const {w,p,player,guard,boss,events,tick}=fixture(skills);
  const playerMax=p.maxHp,guardMax=guard.maxHp;
  boss.aggroTarget=guard.id;boss.aggroUntil=now+60000;
  // Preserve stationary target coordinates at each tick; keep actual attack
  // selection, casting, collisions, status effects and damage events.
  let first=0,playerLow=playerMax,guardLow=guardMax;
  for(let t=100;t<=12000;t+=100){
   guard.position=[77.5,0,0];player.position=[77.5,0,0];boss.position=[75,0,0];
   for(const m of w.monsters)if(m!==guard&&m!==boss){m.position=[-77,0,-10];m.nextAttackAt=now+999999;m.skills=[];}
   tick(t);
   if(events.filter(e=>e.owner==='paper:'+boss.id).length>=3&&!first)first=t;
   playerLow=Math.min(playerLow,p.hp);guardLow=Math.min(guardLow,guard.hp);
   assert.ok(p.hp>0,'healthy player died within 12s');assert.ok(guard.active&&guard.hp>0,'guardian died within 12s');
  }
  const count=events.filter(e=>e.owner==='paper:'+boss.id).length;assert.ok(first&&count>=3,'BOSS must retain real three-skill casts');
  assert.ok(playerLow<playerMax||guardLow<guardMax,'real spells must still land');
  assert.ok(guardLow>=guardMax*(1-.10-.028*12)-.1,'guardian effective loss exceeds sustained budget');
  assert.ok(playerLow>=playerMax*(1-.18-.045*12)-.1,'player effective loss exceeds sustained budget');
  console.log('BOSS_SURVIVAL',skills.join('+'),{castCount:count,playerHp:playerLow,playerMax,guardianHp:guardLow,guardianMax:guardMax});
 });
}

test('late BOSS status ticks are bounded after caster recall, and normal source remains unscaled',()=>{
 const {w,p,player,guard,boss,act}=fixture();
 const src={key:'paper:'+boss.id,name:boss.name,bossCasterLevel:20};
 applyElementalHit(guard,src,{family:'fire'},now);assert.equal(guard.effects.burn.drawnBossLevel,20);
 guard.effects.burn.power=1000;
 assert.ok(!act({key:'gm',name:'GM',role:'fighter',admin:true,position:[75,0,0]},'gm-wild-monster-recall',{id:boss.wildSpawnId}).error);
 const before=guard.hp,copy=forkCombatWorld(encodeCombatWorld(w)),g=copy.monsters.find(m=>m.id===guard.id);
 tickWorld(copy,{now:now+1000,actors:[player],activeFighters:0,rng});
 assert.ok(g.hp<before&&g.hp>=before*.9-1e-8,'late status must use BOSS balance');
 assert.equal(worldView(copy,player.key,now+1000).monsters.find(m=>m.id===g.id).bossDamageBudget,undefined);
});

test('a guardian in attack mode can keep fighting the BOSS after owner retreats',()=>{
 const {w,p,player,guard,boss,events,tick,act}=fixture(['giraffe','goldfish','saber-5']);
 guard.paperBrain.combatTarget=boss.id;
 assert.equal(act(player,'guard-command-attack').notice,'Guardians: attack mode.');
 guard.paperBrain.skills=['saber-1'];guard.nextAttackAt=now+1300;
 boss.aggroTarget=guard.id;boss.aggroUntil=now+60000;
 const bossHp=boss.hp,guardHp=guard.maxHp;
 player.position=[0,0,0];
 for(let t=100;t<=28000;t+=100){
  if(!guard.active)break;
  guard.position=[77.5,0,0];boss.position=[75,0,0];player.position=[0,0,0];
  for(const m of w.monsters)if(m!==guard&&m!==boss){m.position=[-77,0,-10];m.nextAttackAt=now+999999;m.skills=[];}
  tick(t);
 }
 assert.ok(guard.active&&guard.hp>0,'guardian must not be killed by BOSS alone in under 28 seconds');
 assert.ok(guard.hp<guardHp&&boss.hp<bossHp,'both sides must exchange actual damage');
 assert.ok(events.some(e=>e.owner==='paper:'+guard.id));assert.ok(events.some(e=>e.owner==='paper:'+boss.id));
 assert.equal(p.hp,p.maxHp,'retreating owner stays out of combat');
 console.log('BOSS_GUARD_DUEL_28S',{guardHp:guard.hp,guardMax:guardHp,bossHp:boss.hp,bossMax:bossHp});
});
