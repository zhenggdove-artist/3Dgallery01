import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,tickWorld,damagePlayer,worldView,migrateWorld} from '../src/shared/temple-rules.js';
import {balancedWildDamage,balancedBossDamage} from '../src/shared/combat-balance.js';
import {applyElementalHit} from '../src/shared/combat-status.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';

const now=20_000_000, rng=()=>.7;
function fixture(){
 const w=createInitialWorld(now),gm={key:'gm',name:'GM',role:'fighter',admin:true,position:[85,0,0],color:'#ffffff'},player={...gm,key:'player',name:'Player',admin:false,position:[85,0,0]};
 const p=ensureProfile(w,player.key,player.name,player.color,now);ensureProfile(w,gm.key,gm.name,gm.color,now,true);p.spawnProtectedUntil=0;
 const act=(actor,action,data={})=>applyAction(w,actor,{action,...data},{now,actors:[gm,player],rng});
 const drawing=(name,wild=false)=>({media:{type:'image/webp',id:crypto.randomUUID()},paper:{name,wild,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1}});
 p.monsterScrolls=2;
 const gr=act(player,'redeem-monster-scroll',drawing('Guard'));assert.ok(gr.guardSummoned,gr.error);
 const wr=act(player,'redeem-monster-scroll',drawing('Wild',true));assert.ok(wr.monsterId,wr.error);
 act(gm,'gm-boss-scroll',{targetKey:player.key});
 // Move the artist so initial wild and BOSS searches both have space.
 player.position=[-85,0,0];
 const br=act(player,'redeem-boss-scroll',drawing('Boss'));assert.ok(br.monsterId,br.error);
 const boss=w.monsters.find(m=>m.id===br.monsterId),guard=w.monsters.find(m=>m.id===gr.monsterId),wild=w.monsters.find(m=>m.id===wr.monsterId);
 return {w,p,player,gm,guard,wild,boss,act};
}
test('wild HP/attack below BOSS at default and minimum multiplier, and existing high-level wilds migrate losslessly',()=>{
 const {w,p,player,gm,guard,wild,boss,act}=fixture();
 assert.equal(wild.level,guard.level);assert.equal(boss.level,wild.level);
 assert.equal(wild.maxHp,guard.maxHp*2);assert.equal(boss.maxHp,guard.maxHp*30);
 assert.equal(wild.damage,guard.damage*1.5);assert.equal(boss.damage,guard.damage*10);
 assert.equal(act(gm,'gm-boss-hp-multiplier',{multiplier:1}).error,undefined);
 assert.equal(boss.maxHp,guard.maxHp*10);assert.ok(wild.maxHp<=boss.maxHp*.2);
 // Simulate a persisted pre-476 level-20 wild at half health, plus an
 // unmanaged wild and a weaker legacy GM drawing. Only excessive stats drop.
 wild.level=20;wild.maxHp=(350+20*19)*10;wild.hp=wild.maxHp*.5;wild.damage=(10+19/2)*10;
 const oldAtlas=structuredClone(wild.paper),oldBrain=structuredClone(wild.paperBrain),oldEntry=structuredClone(w.wildMonsterSpawns);
 const legacy={...structuredClone(wild),id:'legacy',wildSpawnId:undefined};
 const weaker={...structuredClone(legacy),id:'weak-legacy',maxHp:700,hp:600,damage:12};
 const dead={...structuredClone(legacy),id:'dead-legacy',hp:0,active:false};
 w.monsters.push(legacy,weaker,dead);
 const copy=forkCombatWorld(encodeCombatWorld(w)),before=copy.revision;
 migrateWorld(copy,now);
 const m=copy.monsters.find(m=>m.id===wild.id),oldGuard=copy.monsters.find(m=>m.id===guard.id),oldBoss=copy.monsters.find(m=>m.id===boss.id);
 assert.equal(m.maxHp,1460);assert.equal(m.hp,730);assert.equal(m.damage,29.25);
 assert.deepEqual(m.paper,oldAtlas);assert.deepEqual(m.paperBrain,oldBrain);assert.deepEqual(copy.wildMonsterSpawns,oldEntry);
 assert.equal(copy.monsters.find(m=>m.id==='legacy').maxHp,1460);
 assert.equal(copy.monsters.find(m=>m.id==='weak-legacy').maxHp,700);
 assert.equal(copy.monsters.find(m=>m.id==='dead-legacy').maxHp,7300);
 assert.equal(oldGuard.maxHp,guard.maxHp);assert.equal(oldBoss.maxHp,boss.maxHp);
 const rev=copy.revision;assert.ok(rev>before);migrateWorld(copy,now+1);assert.equal(copy.revision,rev);
});
test('wild and boss use independent bounded allowances; small wild hits are smaller even at equal raw power',()=>{
 for(const [guardian,burst,rate] of [[false,.08,.018],[true,.045,.012]]){
  const target={maxHp:1000,level:1};let loss=0;
  for(let i=0;i<50;i++)loss+=balancedWildDamage(target,1e6,now,20,guardian);
  assert.ok(loss<=target.maxHp*burst+1e-8&&loss>=target.maxHp*burst-.1);
  assert.ok(balancedBossDamage(target,1e6,now,20,guardian)>loss);
  const copy=structuredClone(target);
  for(let t=100;t<=10000;t+=100)for(let i=0;i<4;i++)loss+=balancedWildDamage(copy,1e6,now+t,20,guardian);
  assert.ok(loss<=target.maxHp*(burst+rate*10)+1e-6);
  const fresh={maxHp:1000,level:1};
  assert.ok(balancedWildDamage(fresh,10,now,20,guardian)<balancedBossDamage(fresh,10,now,20,guardian));
 }
});
test('wild headshots and fixed damage cannot instantly kill, shield still absorbs',()=>{
 const {w,p,player,wild}=fixture();
 player.position=[85,0,0];const max=p.maxHp;
 const hit=()=>damagePlayer(w,null,player,10000,now,'monster',wild.position,'headshot',null,true,false,false,false,wild);
 hit();hit();assert.ok(p.hp>=max*.92-1e-8&&p.hp<max);
 p.hp=max;delete p.wildDamageBudget;p.equipment.shield='shield-1';
 const shielded=damagePlayer(w,null,player,10000,now,'monster',wild.position,'normal',null,false,false,false,false,wild);
 assert.ok(p.shield&&p.shield.hp<p.shield.maxHp);assert.ok(shielded.damage<=max*.08);
 assert.equal(worldView(w,player.key,now).profile.wildDamageBudget,undefined);
});
test('late ordinary wild poison/burn retains lower cap after recall and persistence',()=>{
 const {w,guard,wild,player,gm,act}=fixture();
 guard.position=[85,0,0];
 applyElementalHit(guard,{key:'paper:'+wild.id,name:wild.name,wildCasterLevel:20},{family:'fire'},now);
 assert.equal(guard.effects.burn.drawnWildLevel,20);
 guard.effects.burn.power=10000;
 assert.ok(!act(gm,'gm-wild-monster-recall',{id:wild.wildSpawnId}).error);
 const copy=forkCombatWorld(encodeCombatWorld(w)),g=copy.monsters.find(m=>m.id===guard.id),before=g.hp;
 tickWorld(copy,{now:now+1000,actors:[player],activeFighters:0,rng});
 assert.ok(g.hp<before&&g.hp>=before-g.maxHp*.045-.1);
 const pub=worldView(copy,player.key,now+1000).monsters.find(m=>m.id===g.id);
 assert.equal(pub.wildDamageBudget,undefined);assert.equal(pub.effects.burn.drawnWildLevel,undefined);
});
for(const weapon of ['giraffe','prism-1','tide-1','black-cat']){
 test('actual high-level wild '+weapon+' contact remains dangerous but bounded over 15s',()=>{
  const {w,p,player,guard,wild,boss}=fixture();
  wild.level=20;wild.maxHp=wild.hp=1460;wild.damage=29.25;wild.paperBrain.skills=[weapon];wild.paperBrain.drive=75;wild.paperBrain.cursor=0;
  player.position=[87.5,0,0];guard.position=[87.5,0,0];wild.position=[85,0,0];
  guard.nextAttackAt=now+999999;wild.nextAttackAt=now+1800;boss.active=false;boss.nextSpawnAt=now+999999;
  w.monster.active=false;w.monster.nextSpawnAt=now+999999;
  wild.aggroTarget=guard.id;wild.aggroUntil=now+60000;
  const events=[],playerMax=p.maxHp,guardMax=guard.maxHp;
  for(let t=100;t<=15000;t+=100){
   player.position=[87.5,0,0];guard.position=[87.5,0,0];wild.position=[85,0,0];
   for(const m of w.monsters)if(m!==guard&&m!==wild){m.position=[-85,0,-10];m.nextAttackAt=now+999999;m.skills=[];}
   tickWorld(w,{now:now+t,actors:[player],activeFighters:1,rng,emitPaperAttack:e=>events.push(e)});
   assert.ok(p.hp>0&&guard.active&&guard.hp>0,'healthy player/guardian survived sustained fight');
  }
  assert.ok(events.some(e=>e.owner==='paper:'+wild.id),'real skill cast');
  assert.ok(p.hp<playerMax||guard.hp<guardMax,'real damage');
  assert.ok(p.hp>=playerMax*(1-.08-.018*15)-.1);
  assert.ok(guard.hp>=guardMax*(1-.045-.012*15)-.1);
 });
}
