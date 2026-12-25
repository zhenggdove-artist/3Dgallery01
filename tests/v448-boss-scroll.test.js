import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,tickWorld,worldView,damagePlayer} from '../src/shared/temple-rules.js';
import {ENEMY_HEIGHT,ENEMY_RADIUS} from '../src/shared/island-combat.js';
import {isChannelStaff} from '../src/shared/weapon-abilities.js';
import {itemById} from '../src/shared/catalog.js';
import {applyElementalHit} from '../src/shared/combat-status.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';
import {Texture} from 'three';
import {createPaperModel} from '../src/paper-model.js';

function fixture(){
 const now=20000000,w=createInitialWorld(now);
 const gm={key:'gm',name:'GM',role:'fighter',admin:true,position:[75,0,0],color:'#ffffff'};
 const player={...gm,admin:false,key:'visitor',position:[77,0,0]};
 for(const a of [gm,player])ensureProfile(w,a.key,a.name,a.color,now,a.admin);
 const body={action:'redeem-boss-scroll',media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:'Ink boss',wild:false,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1.6,sy:2}};
 const act=(actor,action,data={},at=now,world=w)=>applyAction(world,actor,{...data,action},{now:at,actors:[gm,player],rng:()=>.45});
 return {w,gm,player,body,now,act};
}
test('separate authenticated targeted BOSS grant, invalid redeem keeps credit, server-owned scale/HP/skills',async()=>{
 const {w,gm,player,body,now,act}=fixture(),p=w.profiles.visitor;
 p.monsterScrolls=1;
 assert.ok(act(player,'redeem-boss-scroll',body).error);
 assert.ok(act(player,'gm-boss-scroll',{targetKey:player.key}).error);
 assert.ok(act({...gm,admin:false},'gm-boss-scroll',{targetKey:player.key}).error);
 assert.ok(act(gm,'gm-boss-scroll',{allPlayers:true,targetKey:player.key}).error);
 assert.ok(act(gm,'gm-boss-scroll',{targetKey:'missing'}).error);
 assert.ok(!act(gm,'gm-boss-scroll',{targetKey:player.key}).error);
 assert.equal(p.bossScrolls,1);assert.equal(p.monsterScrolls,1);
 assert.equal(worldView(w,player.key,now).profile.bossScrolls,1);
 assert.equal(worldView(w,player.key,now).profile.bossHpMultiplier,undefined);
 assert.ok(act(player,'redeem-boss-scroll',{...body,paper:{...body.paper,sx:3}}).error);
 assert.equal(p.bossScrolls,1);
 const r=act(player,'redeem-boss-scroll',body);assert.ok(r.monsterId,r.error);
 const m=w.monsters.find(x=>x.id===r.monsterId),entry=w.wildMonsterSpawns[0];
 assert.equal(p.bossScrolls,0);assert.equal(p.monsterScrolls,1);
 assert.ok(act(player,'redeem-boss-scroll',body).error);
 assert.equal(m.boss,true);assert.equal(m.paperBrain.owner,undefined);assert.equal(entry.boss,true);
 assert.equal(m.paper.sx,body.paper.sx*1.5);assert.equal(m.paper.sy,3);
 assert.equal(m.bodyHeight,ENEMY_HEIGHT*3);assert.equal(m.bodyRadius,ENEMY_RADIUS*m.paper.sx);
 assert.equal(m.maxHp,(350+20*(m.level-1))*10*3);
 assert.equal(new Set(m.paperBrain.skills).size,3);
 assert.ok(m.paperBrain.skills.every(id=>!isChannelStaff(itemById(id))||itemById(id).family==='ice'));
 const view=worldView(w,player.key,now),pub=view.monsters.find(x=>x.id===m.id);
 assert.equal(pub.boss,true);assert.equal(pub.wild,true);assert.equal(pub.xp,undefined);assert.equal(view.paperRigs[m.id].sy,3);
 const root=await createPaperModel(view.paperRigs[m.id],ENEMY_HEIGHT,()=>new Texture());
 assert.deepEqual(root.userData.pivot.scale.toArray(),[body.paper.sx*1.5,3,1.5]);root.releasePaper();
 const copy=forkCombatWorld(encodeCombatWorld(w));assert.equal(copy.monsters.find(x=>x.id===m.id).boss,true);
 assert.equal(copy.wildMonsterSpawns[0].paper.media,body.media.id);
});
test('same BOSS cast tick creates three independent authentic skill events and trajectories without channels',()=>{
 const {w,gm,player,body,now,act}=fixture();
 act(gm,'gm-boss-scroll',{targetKey:player.key});
 const r=act(player,'redeem-boss-scroll',body);const m=w.monsters.find(x=>x.id===r.monsterId);
 // Three independent persistent release skills with distinct real VFX paths.
 m.paperBrain.skills=['giraffe','goldfish','saber-1'];
 player.position=[m.position[0]+3.1,m.position[1],m.position[2]];
 const events=[],tick=t=>tickWorld(w,{now:now+t,actors:[player],activeFighters:1,rng:()=>.7,emitPaperAttack:e=>events.push(e)});
 tick(2000);
 for(const mob of [w.monster,...w.monsters])if(mob!==m){mob.position=[-77,0,-10];mob.nextAttackAt=now+99999;}
 const castAt=m.nextAttackAt-now;assert.ok(castAt>2000);
 tick(castAt+5);
 const cast=events.filter(e=>e.owner==='paper:'+m.id);
 assert.equal(cast.length,3,JSON.stringify(cast));
 assert.deepEqual(new Set(cast.map(e=>e.weapon)),new Set(m.paperBrain.skills));
 assert.equal(new Set(cast.map(e=>e.time)).size,1);
 assert.ok(cast.every(e=>e.charge===1));
 assert.equal(new Set(cast.map(e=>e.id)).size,3);
 const trajectories=w.persistentAttacks.filter(f=>f.owner==='paper:'+m.id);
 assert.equal(trajectories.length,3);
 assert.equal(new Set(trajectories.map(f=>f.id)).size,3);
 assert.ok(trajectories.every(f=>!f.channel));
 assert.equal(m.bodyHeight,ENEMY_HEIGHT*m.paper.sy);
 tick(castAt+10);assert.equal(events.filter(e=>e.owner==='paper:'+m.id).length,3);
});
test('GM changes BOSS HP while preserving damage ratio; recall preserves original, clears attacks and re-enables',()=>{
 const {w,gm,player,body,now,act}=fixture();
 act(gm,'gm-boss-scroll',{targetKey:player.key});
 const r=act(player,'redeem-boss-scroll',body);let m=w.monsters.find(x=>x.id===r.monsterId);
 const entry=w.wildMonsterSpawns[0],oldHp=m.maxHp,owner='paper:'+m.id;
 m.hp=oldHp/2;
 assert.ok(act(player,'gm-boss-hp-multiplier',{multiplier:6}).error);
 for(const multiplier of [0,NaN,101,'3'])assert.ok(act(gm,'gm-boss-hp-multiplier',{multiplier}).error);
 assert.equal(act(gm,'gm-boss-hp-multiplier',{multiplier:6}).bossHpMultiplier,6);
 assert.equal(m.maxHp,oldHp*2);assert.equal(m.hp,oldHp);
 const view=worldView(w,gm.key,now);assert.equal(view.profile.bossHpMultiplier,6);assert.equal(view.profile.wildMonsterSpawns[0].boss,true);
 w.persistentAttacks=[{owner,id:'owned'},{owner:'other',id:'other'}];
 w.prismLocks={[owner]:{},other:{}};w.tidalLocks={[owner]:{},other:{}};
 const stored=structuredClone(entry.paper),drops=w.groundDrops.length,xp=w.profiles.visitor.xp;
 assert.ok(act(player,'gm-wild-monster-recall',{id:entry.id}).error);
 assert.ok(!act(gm,'gm-wild-monster-recall',{id:entry.id}).error);
 assert.equal(w.monsters.some(x=>x.id===m.id),false);assert.equal(entry.enabled,false);assert.equal(entry.nextSpawnAt,0);
 assert.deepEqual(entry.paper,stored);assert.equal(w.groundDrops.length,drops);assert.equal(w.profiles.visitor.xp,xp);
 assert.deepEqual(w.persistentAttacks.map(f=>f.id),['other']);assert.equal(w.prismLocks[owner],undefined);assert.equal(w.tidalLocks[owner],undefined);
 w.prismLocks={};w.tidalLocks={};w.persistentAttacks=[];
 const copy=forkCombatWorld(encodeCombatWorld(w));tickWorld(copy,{now:now+1000000,activeFighters:0,rng:()=>.7});
 assert.equal(copy.monsters.some(x=>x.wildSpawnId===entry.id),false);
 assert.ok(!act(gm,'gm-wild-monster-settings',{id:entry.id,enabled:true,respawnSeconds:10},now+1000001,copy).error);
 const revived=act(gm,'gm-wild-monster-respawn',{id:entry.id},now+1000002,copy);assert.ok(revived.monsterId,revived.error);
 m=copy.monsters.find(x=>x.id===revived.monsterId);assert.deepEqual(m.paper,stored);assert.equal(m.maxHp,oldHp*2);
});
test('GM can safely recall unmanaged legacy wild only and preserve recovery original',()=>{
 const {w,gm,player,body,now,act}=fixture();
 const r=act(gm,'gm-enemy-spawn',body),m=w.monsters.find(x=>x.id===r.monsterId);assert.ok(m);
 const paper=structuredClone(m.paper);
 assert.ok(act(player,'gm-wild-monster-recall',{id:m.id}).error);
 assert.ok(!act(gm,'gm-wild-monster-recall',{id:m.id}).error);
 assert.equal(m.active,false);assert.equal(m.recalledAt,now);assert.deepEqual(m.paper,paper);
 assert.ok(m.hp>0);assert.equal(m.paperBrain.owner,undefined);
 tickWorld(w,{now:now+100000,activeFighters:1,actors:[player],rng:()=>.7});
 assert.equal(m.active,false);assert.ok(w.monsters.includes(m));
});

test('named BOSS fatal spell reaches the actual death payload and kill feed (not Paper)',()=>{
 const {w,gm,player,body,now,act}=fixture();
 body.paper.name='小勞贖';
 act(gm,'gm-boss-scroll',{targetKey:player.key});
 const r=act(player,'redeem-boss-scroll',body),m=w.monsters.find(x=>x.id===r.monsterId);
 assert.ok(m);m.paperBrain.skills=['giraffe','goldfish','saber-1'];
 player.position=[m.position[0]+3.1,m.position[1],m.position[2]];
 const p=w.profiles[player.key];p.hp=1;p.spawnProtectedUntil=0;
 for(const other of [w.monster,...w.monsters])if(other!==m){other.position=[-77,0,-10];other.nextAttackAt=now+99999;}
 const events=[],tick=t=>tickWorld(w,{now:now+t,actors:[player],activeFighters:1,rng:()=>.7,emitPaperAttack:e=>events.push(e)});
 tick(2000);
 const castAt=m.nextAttackAt-now;
 for(let t=castAt+5;t<=castAt+4000&&p.hp>0;t+=20)tick(t);
 assert.ok(events.some(e=>e.owner==='paper:'+m.id));
 assert.equal(p.hp,0);
 assert.equal(worldView(w,player.key,now+castAt+4000).profile.lastKilledBy.name,'小勞贖');
 assert.equal(w.killEvents.at(-1).killerName,'小勞贖');
 assert.equal(w.killEvents.at(-1).killerKey,'paper:'+m.id);
});

test('BOSS burn retains its name even after GM recall and world persistence',()=>{
 const {w,gm,player,body,now,act}=fixture();
 body.paper.name='小勞贖';act(gm,'gm-boss-scroll',{targetKey:player.key});
 const r=act(player,'redeem-boss-scroll',body),m=w.monsters.find(x=>x.id===r.monsterId);
 const p=w.profiles[player.key];p.hp=1;p.spawnProtectedUntil=0;
 // Elemental application is the same routine used by projectile contacts.
 applyElementalHit(p,{key:'paper:'+m.id,name:m.name},{family:'fire'},now);
 assert.equal(p.effects.burn.drawnName,'小勞贖');
 assert.ok(!act(gm,'gm-wild-monster-recall',{id:m.wildSpawnId},now+10).error);
 const copy=forkCombatWorld(encodeCombatWorld(w));
 tickWorld(copy,{now:now+1000,actors:[player],activeFighters:0,rng:()=>.7});
 assert.equal(worldView(copy,player.key,now+1000).profile.lastKilledBy.name,'小勞贖');
 assert.equal(copy.killEvents.at(-1).killerName,'小勞贖');
});

test('direct drawn monster hit uses full authored name; unrelated Art Master and player labels remain unchanged',()=>{
 const {w,gm,player,now}=fixture();
 const name='長名字'.repeat(10);
 const kill=(source,cause,drawn=null)=>{
  const p=w.profiles[player.key];p.hp=1;p.deadUntil=0;p.spawnProtectedUntil=0;
  assert.ok(damagePlayer(w,source,player,100,now,cause,player.position,'normal',null,false,false,true,false,drawn)?.defeated);
  return p.lastKilledBy.name;
 };
 assert.equal(kill(null,'monster',{name,paperBrain:{}}),name);
 assert.equal(kill(null,'monster'),'Art Master');
 assert.equal(kill(null,'collector'),'COLLECTOR');
 assert.equal(kill(w.profiles[gm.key],'pvp'),'GM');
});

for(const [level,roll,tier,layer,coins] of [[1,0,2,1,9999],[6,.99,3,1,49600],[11,.1,4,2,13999],[20,.999999,5,1,50000],[20,.1,5,2,13999]]){
 test('BOSS loot: Lv'+level+' rng '+roll+' awards exactly one scroll, grade '+tier+' and +'+layer,()=>{
  const {w,gm,player,body,now,act}=fixture();
  act(gm,'gm-boss-scroll',{targetKey:player.key});
  const r=act(player,'redeem-boss-scroll',body),m=w.monsters.find(x=>x.id===r.monsterId);
  assert.ok(m);m.level=level;m.hp=1;
  player.position=[...m.position];const p=w.profiles[player.key],before=p.bossScrolls;
  m.effects={burn:{owner:player.key,power:10,next:now,until:now+1000}};
  const initialDrops=new Set(w.groundDrops.map(d=>d.id));
  tickWorld(w,{now,actors:[player],activeFighters:0,rng:()=>roll});
  const added=w.groundDrops.filter(d=>!initialDrops.has(d.id));
  assert.equal(added.length,2);assert.equal(added.find(d=>d.kind==='coin').amount,coins);
  const gear=added.find(d=>d.kind==='equipment');assert.equal(itemById(gear.itemId).tier,tier);
  assert.equal(gear.materials.length,layer);assert.ok(gear.materials.every(id=>itemById(id).tier===tier));
  assert.equal(p.bossScrolls,before+1);assert.equal(p.lastWingCanvasGrant.source,'boss-defeat');assert.equal(p.lastWingCanvasGrant.reward,'boss');
  assert.ok(!w.monsters.includes(m));
  tickWorld(w,{now:now+100,actors:[player],activeFighters:0,rng:()=>roll});assert.equal(p.bossScrolls,before+1);
  const copy=forkCombatWorld(encodeCombatWorld(w));assert.equal(copy.profiles[player.key].bossScrolls,before+1);
  assert.ok(!act(player,'pickup-drop',{dropId:gear.id},now+200,copy).error);
  const cp=copy.profiles[player.key],uid=cp.inventoryInstances.at(-1).uid;
  assert.equal(cp.fusionByInstance[uid].layer,layer);
  assert.ok(act(player,'pickup-drop',{dropId:gear.id},now+210,copy).error);
  const amount=cp.wallet;assert.ok(!act(player,'pickup-drop',{dropId:added.find(d=>d.kind==='coin').id},now+220,copy).error);
  assert.equal(cp.wallet,amount+coins);
 });
}
test('BOSS guardian burn credits the player even after guardian is packed; recall never grants rewards',()=>{
 const {w,gm,player,body,now,act}=fixture();act(gm,'gm-boss-scroll',{targetKey:player.key});
 const r=act(player,'redeem-boss-scroll',body),m=w.monsters.find(x=>x.id===r.monsterId);
 const p=w.profiles[player.key],before=p.bossScrolls;
 assert.ok(!act(gm,'gm-wild-monster-settings',{id:m.wildSpawnId,enabled:true,respawnSeconds:10}).error);
 m.level=1;m.hp=1;player.position=[...m.position];
 m.effects={burn:{owner:'paper:packed-guardian',drawnOwner:player.key,guardHit:true,power:10,next:now,until:now+1000}};
 tickWorld(w,{now,actors:[player],activeFighters:0,rng:()=>.2});assert.equal(p.bossScrolls,before+1);
 const respawn=act(gm,'gm-wild-monster-respawn',{id:m.wildSpawnId},now+10000);assert.ok(respawn.monsterId,respawn.error);
 assert.ok(!act(gm,'gm-wild-monster-recall',{id:m.wildSpawnId},now+10001).error);
 assert.equal(p.bossScrolls,before+1);
});
test('boss loot respects delisted weapons and does not alter ordinary wild drops',()=>{
 const {w,gm,player,body,now,act}=fixture();
 act(gm,'gm-boss-scroll',{targetKey:player.key});
 const r=act(player,'redeem-boss-scroll',body),m=w.monsters.find(x=>x.id===r.monsterId);
 m.level=1;m.hp=1;player.position=[...m.position];
 // Delist the first green weapon; the drop must select another green one.
 w.delistedShopItems['tide-2']=now;
 m.effects={burn:{owner:player.key,power:10,next:now,until:now+1000}};
 tickWorld(w,{now,actors:[player],activeFighters:0,rng:()=>0});
 const gear=w.groundDrops.find(d=>d.materials);
 assert.equal(itemById(gear.itemId).tier,2);
 assert.notEqual(gear.itemId,'tide-2');assert.ok(!gear.materials.includes('tide-2'));
 const p=w.profiles[player.key],before=p.bossScrolls;
 p.monsterScrolls=1;const wild=act(player,'redeem-monster-scroll',{...body,paper:{...body.paper,wild:true}},now+50);
 assert.ok(wild.monsterId,wild.error);
 const mob=w.monsters.find(x=>x.id===wild.monsterId);mob.hp=1;player.position=[...mob.position];
 mob.effects={burn:{owner:player.key,power:10,next:now+100,until:now+1000}};
 tickWorld(w,{now:now+100,actors:[player],activeFighters:0,rng:()=>.85});
 const ordinary=w.groundDrops.filter(d=>d.createdAt===now+100);
 assert.equal(ordinary.find(d=>d.materials).materials.length,3);
 assert.ok(ordinary.find(d=>d.kind==='coin').amount<9999);assert.equal(p.bossScrolls,before);
});

test('drawn wild respawn defaults are 60 seconds and BOSS defaults 300 seconds; saved GM intervals survive',()=>{
 for(const boss of [false,true])for(const configured of [undefined,300,127,null]){
  const {w,gm,player,body,now,act}=fixture(),p=w.profiles.visitor;
  p.monsterScrolls=1;p.bossScrolls=1;
  const action=boss?'redeem-boss-scroll':'redeem-monster-scroll';
  const r=act(player,action,{...body,paper:{...body.paper,wild:true}});
  assert.ok(r.monsterId,r.error);
  const entry=w.wildMonsterSpawns[0],expectedDefault=boss?300:60;
  assert.equal(entry.respawnSeconds,expectedDefault);
  if(configured===null)delete entry.respawnSeconds; // legacy incomplete record
  else if(configured!==undefined)assert.ok(!act(gm,'gm-wild-monster-settings',{id:entry.id,enabled:true,respawnSeconds:configured}).error);
  const seconds=configured??expectedDefault;
  const m=w.monsters.find(x=>x.id===r.monsterId);
  assert.equal(worldView(w,gm.key,now).profile.wildMonsterSpawns[0].respawnSeconds,seconds);
  m.hp=1;m.effects={burn:{owner:player.key,power:20,next:now+1,until:now+3000}};
  player.position=[...m.position];
  const tick=(world,t)=>tickWorld(world,{now:now+t,actors:[player],activeFighters:1,rng:()=>.8});
  tick(w,1);
  assert.ok(!w.monsters.some(m=>m.id===r.monsterId));
  assert.equal(entry.nextSpawnAt,now+1+seconds*1000);
  const restored=forkCombatWorld(encodeCombatWorld(w)),saved=restored.wildMonsterSpawns[0];
  assert.equal(saved.respawnSeconds,configured===null?undefined:seconds);
  assert.equal(worldView(restored,gm.key,now).profile.wildMonsterSpawns[0].respawnSeconds,seconds);
  tick(restored,seconds*1000);
  assert.ok(!restored.monsters.some(m=>m.wildSpawnId===entry.id));
  tick(restored,1+seconds*1000);
  assert.ok(restored.monsters.some(m=>m.wildSpawnId===entry.id&&m.active));
 }
});
