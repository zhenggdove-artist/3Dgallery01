import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,tickWorld,worldView,damagePlayer,guardDetails} from '../src/shared/temple-rules.js';
import {createWorldPatch,applyWorldPatch} from '../src/shared/world-patch.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';
import {combatRows,restoreCombatOverlay} from '../cloudflare/combat-persistence.js';
import {SHOP_ITEMS} from '../src/shared/catalog.js';
// Representative evidence fixes initial combat stats independently of the
// weapon-drop RNG. Keep the older combat/XP fixtures at their original levels.
const LOW_DRAWING={version:1,trace:{activeMs:10000,slowMs:4000,fastMs:1000,steps:200,strokes:1,length:90,lengthSq:8100},pixels:{coverage:.02,grid:1,balance:.2,hues:1,dominant:1,edges:0}};
const MID_DRAWING={version:1,trace:{activeMs:73000,slowMs:29200,fastMs:7300,steps:1460,strokes:8,short:3,long:3,length:1000,lengthSq:160000,changes:3,colorChanges:2,sizeChanges:2,pauses:3},pixels:{coverage:.25,grid:7,balance:.8,hues:2,dominant:.6,edges:.045}};
const HIGH_DRAWING={version:1,trace:{activeMs:180000,slowMs:72000,fastMs:18000,pauses:12,strokes:32,short:13,long:9,length:4500,lengthSq:1100000,steps:3600,turns:40,fastTurns:3,peak:2,changes:14,colorChanges:6,sizeChanges:6,erasures:3,undos:3},pixels:{coverage:.42,grid:13,balance:.9,hues:6,dominant:.31,edges:.15}};
function setup(skills){
 const now=19000000,w=createInitialWorld(now);
 w.monsterDrawingLevelCap=20; // Pin legacy combat fixtures to their original starting levels.
 const gm={key:'gm',name:'GM',role:'fighter',admin:true,position:[75,0,0],color:'#ffffff'};
 const player={...gm,admin:false,key:'visitor',position:[77,0,0]};
 for(const a of [gm,player])ensureProfile(w,a.key,a.name,a.color,now,a.admin);
 const body={action:'gm-enemy-spawn',media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:"Ink",level:3,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),skills,evaluation:MID_DRAWING}};
 // Force a particular ability only in the combat fixture, after the server roll.
 const act=a=>{
  const result=applyAction(w,a,body,{now,actors:[gm,player],rng:()=>.5});
  if(result.monsterId)w.monsters.at(-1).paperBrain.skills=body.paper.skills;
  return result;
 };
 const events=[];
 const tick=t=>tickWorld(w,{now:now+t,actors:[player],activeFighters:1,emitPaperAttack:e=>events.push(e)});
 return {w,act,gm,player,events,tick,body,now};
}
test('GM paper validation and compact snapshot',()=>{
 const {w,act,gm,player,tick,body,now}=setup(['invalid']);
 assert.ok(act(player).error);body.paper.sx=5;assert.ok(act(gm).error);delete body.paper.sx;
 body.paper.skills=['swipe'];assert.ok(act(gm).monsterId);
 const before=worldView(w,gm.key,now);
 tick(2000);const after=worldView(w,gm.key,now+2000),m=after.monsters.at(-1);
 const patch=createWorldPatch(before,after);
 assert.ok(!JSON.stringify(patch).includes(body.media.id));
 assert.ok(!JSON.stringify(patch).includes('pivots'));
 assert.equal(applyWorldPatch(before,patch).paperRigs[m.id].media,body.media.id);
 w.monsters.pop();w.revision++;
 const removal=createWorldPatch(after,worldView(w,gm.key,now+2100));
 assert.equal(applyWorldPatch(after,removal).paperRigs,null);
 assert.equal(m.level,11);assert.ok(!m.paper);assert.ok(!m.paperBrain);
 assert.equal(m.skills[0]?.motion,'swipe');
});
test('store weapons cast via authoritative combat without registering a player',()=>{
 const missed=[];
 for(const weapon of SHOP_ITEMS.filter(i=>i.slot==='weapon'))for(const mode of weapon.id==='black-cat'?['']:['basic:','']){
  const {w,act,gm,tick,events}=setup([mode+weapon.id]);
  const result=act(gm);assert.ok(result.monsterId,result.error);
  tick(2000);tick(2000+(weapon.chargeMs||1500)+10);
  if(!events.length||events[0].weapon!==weapon.id||mode&&events[0].charge!==0)missed.push(mode+weapon.id);
  assert.equal(Object.keys(w.profiles).length,2);
 }
 assert.deepEqual(missed,[]);
});
for(const id of ['prism-1','tide-1'])test(id+' damages a player then drops lock',()=>{
 const {w,gm,act,tick,events,player}=setup([id]);act(gm);
 const t=2000+SHOP_ITEMS.find(w=>w.id===id).chargeMs;
 tick(2000);tick(t);const hp=w.profiles[player.key].hp;
 tick(t+100);tick(t+450);tick(t+940);
 assert.ok(w.profiles[player.key].hp<hp);
 tick(t+1501);assert.equal(events.at(-1).stop,true);
 assert.ok(!w.tidalLocks[events[0].owner]&&!w.prismLocks[events[0].owner]);
});
test('paper reuses one texture and releases once after last mesh',async()=>{
 const {createPaperModel}=await import('../src/paper-model.js');
 const {Texture}=await import('three');
 const {body}=setup(['swipe']);
 const texture=new Texture();let released=0,loads=0;
 texture.addEventListener('dispose',()=>released++);
 const spawn=()=>createPaperModel({...body.paper,media:body.media.id},9,()=>{loads++;return texture;});
 const a=spawn(),b=spawn();assert.equal(loads,1);
 const geo=a.userData.pivot.children[0].geometry;
 const old=geo.attributes.position.array.slice();
 a.paperPose({moving:true,skills:[{motion:'swipe',phase:'active',start:0,end:500}]},250);
 assert.notDeepEqual(geo.attributes.position.array,old);
 assert.equal(geo.index.count,48);
 a.releasePaper();a.releasePaper();assert.equal(released,0);
 b.releasePaper();assert.equal(released,1);
});
test('only a GM grants scrolls, failures keep the scroll, successful spawn consumes it once',()=>{
 const {w,gm,player,body,now}=setup(['swipe']);
 const send=(actor,action,data)=>applyAction(w,actor,{...data,action},{actors:[gm,player],now,rng:()=>.5});
 const redeem=()=>send(player,'redeem-monster-scroll',body);
 assert.ok(redeem().error);
 assert.ok(send(player,'gm-monster-scroll',{targetKey:player.key}).error);
 assert.ok(!send(gm,'gm-monster-scroll',{targetKey:player.key}).error);
 assert.equal(worldView(w,player.key,now).profile.monsterScrolls,1);
 body.paper.sx=3;assert.ok(redeem().error);
 Object.assign(body.paper,{sx:.8,sy:1.6,pace:1.2,path:'weave',drive:72});
 assert.ok(redeem().monsterId);
 assert.ok(redeem().error);assert.equal(w.profiles[player.key].monsterScrolls,0);
 const m=w.monsters.at(-1);assert.equal(m.paper.sx,.8);assert.equal(m.paperBrain.drive,55);
});

function guardScene(skill){
 const {w,gm,player,body,now}=setup([skill]);
 w.profiles.visitor.monsterScrolls=1;
 body.action='redeem-monster-scroll';
 body.paper.owner='gm';body.paper.evaluation=LOW_DRAWING;
 const spawn=applyAction(w,player,body,{now,rng:()=>.1,actors:[gm,player]});
 assert.ok(spawn.monsterId,spawn.error);
 assert.equal(spawn.guardSummoned,true);
 const m=w.monsters.at(-1);
 assert.equal(m.paperBrain.skills.length,1);m.paperBrain.skills=[skill];
 assert.equal(m.paperBrain.owner,player.key);
 assert.equal(w.profiles.visitor.monsterScrolls,0);
 assert.ok(!worldView(w,player.key,now).monsters.at(-1).paperBrain);
 const tick=(dt,actors=[player,gm])=>tickWorld(w,{now:now+dt,actors,activeFighters:actors.length,rng:()=>.5});
 tick(100);
 for(const v of [w.monster,...w.monsters])if(v!==m){v.position=[-80,0,0];v.nextAttackAt=now+99999;}
 return {w,gm,player,m,tick,now,body};
}
test('a scroll guard separates, follows, stops and never adopts a stranger',()=>{
 const {m,player,gm,tick}=guardScene('swipe');
 const distance=()=>Math.hypot(m.position[0]-player.position[0],m.position[2]-player.position[2]);
 player.position=[...m.position];
 tick(600);tick(1100);assert.ok(distance()>3);
 player.position=[65,0,0];const before=distance();
 for(let t=1600;t<=6100;t+=500)tick(t);
 assert.ok(distance()<before&&distance()>3&&distance()<5,distance());
 tick(6600);const stopped=[...m.position];
 tick(7100,[gm]);assert.deepEqual(m.position,stopped);
 assert.equal(m.skills.length,0);
});
test('guard attacks a nearby hostile monster without hitting its creator',()=>{
 const {m,w,tick,player}=guardScene('stomp');
 const mob=w.monsters[0];
 mob.position=[m.position[0]+1,0,m.position[2]];
 const hp=mob.hp,own=w.profiles[player.key].hp;
 tick(2000);tick(3000);tick(4200);
 assert.ok(mob.hp<hp);
 assert.ok(w.damageEvents.some(e=>e.target===mob.id&&e.guardHit));
 assert.equal(w.profiles[player.key].hp,own);
});
for(const skill of ['swipe','prism-1','tide-1'])test('guard retaliates with '+skill+' and excludes its owner',()=>{
 const {m,w,gm,player,tick,now}=guardScene(skill);
 w.profiles.gm.gmInvincible=false;
 gm.position=[m.position[0]+1,0,m.position[2]];
 const hp=w.profiles.gm.hp,own=w.profiles.visitor.hp;
 w.damageEvents=[{time:now+1500,owner:gm.key,target:player.key,amount:2}];
 tick(2000);
 const t=2000+(SHOP_ITEMS.find(w=>w.id===skill)?.chargeMs||480);
 tick(t);tick(t+100);tick(t+450);tick(t+940);
 assert.ok(w.profiles.gm.hp<hp);
 assert.ok(w.damageEvents.some(e=>e.target===gm.key&&e.guardHit));
 assert.equal(w.profiles.visitor.hp,own);
});

test('packed guard is private, preserves hp, cannot be duplicated or stolen',()=>{
 const {w,player,gm,body,now}=setup(['stomp']);
 const send=(actor,action,guardId)=>applyAction(w,actor,{action,guardId},{now});
 w.profiles.visitor.monsterScrolls=1;
 body.action='redeem-monster-scroll';body.paper.evaluation=LOW_DRAWING;
 const {monsterId:id}=applyAction(w,player,body,{now,rng:()=>.1});
 assert.equal(send(player,'guard-stow',id).guardId,id);
 const view=()=>worldView(w,player.key,now);
 assert.deepEqual(view().profile.guards,[{id,name:'Ink',artistName:w.profiles.visitor.name,media:body.media.id,level:3,xp:0,equipped:false,price:0,readyAt:0}]);
 assert.ok(!JSON.stringify(worldView(w,gm.key,now)).includes(id));
 assert.ok(!view().monsters.some(m=>m.id===id));
 assert.ok(send(gm,'guard-equip',id).error);
 assert.equal(send(player,'guard-equip',id).guardId,id);
 assert.ok(send(player,'guard-equip',id).error);
 const m=w.monsters.at(-1);m.hp=101;
 assert.ok(send(gm,'guard-stow',id).error);
 assert.ok(send(player,'guard-stow',id).guardId);
 assert.ok(!view().paperRigs?.[id]);
 assert.ok(send(player,'guard-stow',id).error);
 const copy=JSON.parse(JSON.stringify(w));
 assert.equal(applyAction(copy,player,{action:'guard-equip',guardId:id},{now}).guardId,id);
 assert.equal(copy.monsters.at(-1).hp,101);
 assert.equal(copy.monsters.at(-1).paper.media,body.media.id);
});
test('idle double tap heals only after three seconds and only by the creator',()=>{
 const {w,player,m,gm,now}=guardScene('swipe');
 const pet=(t,a=player)=>applyAction(w,a,{action:'guard-pet',guardId:m.id},{now:now+t});
 m.hp=100;m.lastHitAt=now;
 assert.ok(pet(2999).error);assert.ok(pet(3000,gm).error);
 m.moving=true;assert.ok(pet(3000).error);m.moving=false;
 m.paperBrain.lastCombat=now+1000;
 assert.ok(pet(3999).error);assert.ok(pet(4000).guardId);assert.equal(m.hp,120);
 assert.ok(pet(4050).error);
 assert.ok(pet(4500).guardId);assert.equal(m.hp,140);
 m.hp=m.maxHp-1;assert.ok(pet(5000).guardId);assert.equal(m.hp,m.maxHp);
 assert.ok(pet(5500).guardId);assert.equal(w.damageEvents.at(-1).kind,'guard-heart');
 assert.equal(w.damageEvents.at(-1).amount,0);
});
test('owners can heal idle guards in the sanctuary without bypassing distance or combat',()=>{
 const {w,player,m,gm,now}=guardScene('swipe');
 player.position=[0,0,0];m.position=[4,0,0];m.hp=100;
 m.moving=false;m.patrolling=false;m.lastHitAt=now;m.paperBrain.lastCombat=now;
 const pet=(t,actor=player)=>applyAction(w,actor,{action:'guard-pet',guardId:m.id},{now:now+t});
 assert.match(pet(2999).error,/脫離戰鬥/);
 assert.ok(pet(3000,gm).error);
 const restored=pet(3000);assert.equal(restored.guardId,m.id,restored.error);
 assert.equal(m.hp,120);
 assert.equal(pet(3050).error,'請稍候');
 w.profiles.visitor.focusMode=true;
 assert.equal(pet(3500).error,'請先關閉專心模式');
 w.profiles.visitor.focusMode=false;
 player.position=[0,0,13];m.position=[0,0,0];
 assert.equal(pet(3500).error,'請靠近守護怪物');
 assert.equal(m.hp,120);
});
test('equipped guard patrols, then rests near the owner',()=>{
 const {player,m,tick}=guardScene('swipe');
 let moved=false,rested=false;
 for(let t=200;t<9500;t+=200){
  tick(t,[player]);if(m.patrolling)moved=true;
  if(moved&&!m.moving)rested=true;
  const d=Math.hypot(m.position[0]-player.position[0],m.position[2]-player.position[2]);
  assert.ok(d>=3&&d<6,d);
 }
 assert.ok(moved&&rested);
});
test('hostile monster kills a listed guard, updates its sale and starts a one-minute cooldown',()=>{
 const {w,m,tick,player,now,gm}=guardScene('swipe');
 assert.ok(applyAction(w,player,{action:'artist-list',guardId:m.id,price:40},{now}).artistListedGuardId);
 const token=w.guardOffers[0].token;
 Object.freeze(w.guardOffers[0]);Object.freeze(w.guardOffers);
 const enemy=w.monsters[0];
 enemy.position=[m.position[0]+1,0,m.position[2]];
 enemy.skills=[{id:'test',motion:'stomp',phase:'active',origin:[...enemy.position],aim:[...m.position],start:now,end:now+1500,damage:10}];
 m.hp=1;tick(1250);
 assert.ok(!w.monsters.some(a=>a.id===m.id));
 const readyAt=now+1250+60_000;
 const encoded=encodeCombatWorld(w),packed=forkCombatWorld(encoded);
 const base=createInitialWorld(now);
 const cold=restoreCombatOverlay(base,[...combatRows(w,encoded,true)].map(([key,payload])=>({key,payload})));
 for(const saved of [packed,cold]){
  assert.equal(saved.profiles[player.key].guardStorage.filter(g=>g.id===m.id).length,1);
  assert.equal(worldView(saved,player.key,now+1250).profile.guards.find(g=>g.id===m.id)?.readyAt,readyAt);
  assert.deepEqual(saved.profiles[player.key].guardStorage.find(g=>g.id===m.id)?.paper,m.paper);
 }
 assert.equal(w.guardOffers[0].readyAt,readyAt);
 assert.notEqual(w.guardOffers[0].token,token);
 assert.ok(applyAction(w,gm,{action:'artist-buy',guardId:m.id,price:40,token},{now:now+1251}).error);
 assert.equal(worldView(w,player.key,now+1250).profile.guards[0].price,40);
 assert.equal(worldView(w,player.key,now+1250).profile.guards[0].readyAt,readyAt);
 const equip=t=>applyAction(w,player,{action:'guard-equip',guardId:m.id},{now:t});
 assert.ok(equip(readyAt-1).error);
 for(const action of ['guard-pet','guard-stow','guard-equip'])
  assert.ok(applyAction(w,player,{action,guardId:m.id},{now:now+6000}).error);
 assert.equal(equip(readyAt).guardId,m.id);
 assert.equal(w.monsters.at(-1).hp,m.maxHp);
 assert.ok(equip(readyAt).error);
});
test('charged paper weapon reports a ground aim before release and hides the private brain',()=>{
 const {w,gm,act,now,tick}=setup(['prism-1']);act(gm);tick(2000);
 const m=worldView(w,gm.key,now+2000).monsters.at(-1);
 assert.ok(m.drawn&&!m.paperBrain);
 assert.equal(m.paperAim.motion,'paper-aim');assert.ok(m.paperAim.end>now+2000);
});
test('other player weapon contact returns a defeated guard to inventory',()=>{
 const {w,m,gm,player,now,tick}=guardScene('swipe');
 const p=w.profiles.gm;
 p.equipment.weapon='saber-2';p.inventory=['saber-2'];m.hp=1;
 gm.position=[m.position[0]-1.7,0,m.position[2]];
 const result=applyAction(w,gm,{action:'attack',origin:[gm.position[0],1.16,gm.position[2]],direction:[1,0,0],charge:0},{now:now+1000,actors:[gm,player],rng:()=>.5});
 assert.ok(result.attackEvent,result.error);
 for(let i=1050;i<1750&&m.active;i+=50)tick(i);
 assert.equal(m.active,false);
 assert.ok(worldView(w,player.key,now+1800).profile.guards[0].readyAt>now+60_000);
});

test('blank names keep the scroll and verified drawing evidence reaches both level endpoints',()=>{
 for(const [rng,level] of [[0,1],[.99999,100]]){
  const {w,player,body,now}=setup(['swipe']);
  player.position=[0,0,0];
  delete w.monsterDrawingLevelCap; // Verify the new default, not the legacy fixture.
  w.profiles.visitor.monsterScrolls=1;
  body.action='redeem-monster-scroll';body.paper.level=999;body.paper.evaluation=level===100?HIGH_DRAWING:undefined;
  const submit=name=>{body.paper.name=name;return applyAction(w,player,body,{now,rng:()=>rng});};
  assert.ok(submit('  ').error);assert.ok(submit('a'.repeat(33)).error);
  assert.equal(w.profiles.visitor.monsterScrolls,1);
  assert.equal(submit('  夜  ').level,level);
  const m=w.monsters.at(-1);
  assert.equal(m.maxHp,350+20*(level-1));
  assert.equal(m.name,'夜');
  assert.equal(worldView(w,player.key,now).profile.guards[0].equipped,true);
 }
});
test('wild drawing has no owner or inventory entry and attacks creator and NPC',()=>{
 for(const npc of [false,true]){
  const {w,player,body,now,tick}=setup(['swipe']);
  w.profiles.visitor.monsterScrolls=1;
  body.action='redeem-monster-scroll';body.paper.wild=true;
  const result=applyAction(w,player,body,{now,rng:()=>.42});
  const m=w.monsters.at(-1);
  assert.ok(result.monsterId);assert.ok(!m.paperBrain.owner);
  assert.equal(new Set(m.paperBrain.skills).size,5);
  m.paperBrain.skills=['swipe'];
  assert.ok(!worldView(w,player.key,now).profile.guards?.length);
  const actor=npc?{...player,key:'ambient',ambientNpc:true}:player;
  if(npc){ensureProfile(w,actor.key,'Test',actor.color,now,false);w.profiles[actor.key].ambientNpc=true;}
  actor.position=[m.position[0]*.98,0,m.position[2]*.98];
  const hp=w.profiles[actor.key].hp;
  for(let t=2000;t<=3500;t+=100)tickWorld(w,{now:now+t,actors:[actor],activeFighters:1});
  assert.ok(w.profiles[actor.key].hp<hp);
  assert.ok(!w.damageEvents.some(e=>e.guardHit));
  assert.equal(m.active,true);
 }
});
test('assist pursues the owner’s distant hit instead of the closest mob',()=>{
 const {w,m,player,now,tick}=guardScene('stomp');
 const [near,far]=w.monsters;
 near.position=[78,0,0];far.position=[77,0,21];
 const hp=far.hp;
 w.damageEvents=[{time:now+200,owner:player.key,target:far.id,amount:1,kind:'normal'}];
 tick(250);assert.equal(m.aggroTarget,far.id);
 for(let t=350;t<7500;t+=100)tick(t);
 assert.ok(far.hp<hp);
});
test('guard sale is unique, preserves cooldown, pays once and invalidates stale offers',async()=>{
 const {guardMarketPage}=await import('../src/shared/artist-market.js');
 const {w,m,gm,player,now,tick}=guardScene('swipe');
 const send=(a,action,body={},dt=2000)=>applyAction(w,a,{action,guardId:m.id,...body},{now:now+dt,actors:[gm,player]});
 assert.ok(send(player,'artist-list',{price:0}).error);
 const enemy=w.monsters[0];
 enemy.position=[m.position[0]+1,0,m.position[2]];
 enemy.skills=[{id:'test',motion:'stomp',phase:'active',origin:[...enemy.position],aim:[...m.position],start:now,end:now+1500,damage:10}];
 m.hp=1;tick(1250);
 const list=()=>send(player,'artist-list',{price:42}),offer=()=>guardMarketPage(w,gm.key,0).items[0];
 assert.ok(list().artistListedGuardId);
 const old=offer();
 assert.ok(!old.own&&!old.owner&&!old.paperBrain);
 assert.ok(send(gm,'artist-list',{withdraw:true}).error);
 assert.ok(send(player,'artist-list',{withdraw:true}).artistListedGuardId);
 assert.ok(list().artistListedGuardId);
 assert.ok(send(player,'guard-equip',{},61249).error);
 const buy=o=>send(gm,'artist-buy',{token:o.token,price:42});
 w.profiles.gm.wallet=1;assert.ok(buy(offer()).error);
 w.profiles.gm.wallet=100;assert.ok(buy(old).error);
 const valid=offer(),copy=buy(valid).artistPurchasedGuardId;assert.ok(copy&&copy!==m.id);
 assert.ok(buy(valid).error);assert.equal(offer(),undefined);
 assert.equal(w.profiles.gm.wallet,58);
 assert.equal(w.profiles.visitor.guardStorage.length,1);
 assert.ok(send(gm,'guard-equip',{guardId:copy}).error);
 assert.equal(send(player,'guard-equip',{},61250).guardId,m.id);
 assert.equal(send(gm,'guard-equip',{guardId:copy},61250).guardId,copy);
 assert.equal(w.monsters.at(-1).paperBrain.owner,gm.key);
 const giftId=w.profiles.visitor.artistMarketPending.id;
 assert.equal(send(player,'artist-claim',{giftId}).artistClaim.coins,42);
 assert.ok(send(player,'artist-claim',{giftId}).error);
});
test('list active drawing in one transaction and inspect the same art after sale',async()=>{
 const {guardDetails}=await import('../src/shared/temple-rules.js');
 const {w,m,gm,player,now}=guardScene('swipe');
 const id=m.id,media=m.paper.media;
 const send=(a,action,body={})=>applyAction(w,a,{action,guardId:id,...body},{now:now+500,actors:[player,gm]});
 const bag=a=>worldView(w,a.key,now).profile.guards?.find(v=>v.id===id);
 assert.equal(bag(player).media,media);
 assert.equal(guardDetails(w,gm.key,id),null);
 assert.ok(send(gm,'artist-list',{price:60}).error);
 assert.ok(send(player,'artist-list',{price:-1}).error);
 assert.equal(bag(player).equipped,true);
 assert.equal(send(player,'artist-list',{price:60}).artistListedGuardId,id);
 assert.equal(bag(player).equipped,true);
 assert.equal(bag(player).price,60);
 assert.ok(w.monsters.includes(m));
 assert.ok(!worldView(w,gm.key,now).monsters.at(-1).artistListing);
 const {token}=w.guardOffers[0];
 assert.equal(w.guardOffers[0].media,media);
 assert.equal(guardDetails(w,gm.key,id,token).maxHp,m.maxHp);
 assert.equal(send(player,'guard-stow').guardId,id);
 assert.equal(bag(player).price,60);
 assert.equal(send(player,'guard-equip').guardId,id);
 const live=w.monsters.at(-1);
 w.profiles.gm.wallet=70;
 const copy=send(gm,'artist-buy',{price:60,token}).artistPurchasedGuardId;
 assert.ok(copy&&copy!==id);
 assert.equal(bag(player).price,0);assert.ok(bag(player).equipped);
 assert.ok(w.monsters.includes(live));
 const bought=w.profiles.gm.guardStorage[0];
 assert.equal(bought.name,'Ink');assert.equal(bought.paper.media,media);
 assert.notEqual(bought.paperBrain.skills,live.paperBrain.skills);
 assert.equal(guardDetails(w,gm.key,id,token),null);
 assert.deepEqual(guardDetails(w,gm.key,copy).skills,['swipe']);
 assert.equal(send(gm,'guard-equip',{guardId:copy}).guardId,copy);
 const other=w.monsters.at(-1);other.hp--;
 assert.notEqual(other.hp,live.hp);
 assert.equal(other.paperBrain.owner,gm.key);
 assert.equal(live.paperBrain.owner,player.key);
 assert.ok(send(player,'artist-list',{price:10}).artistListedGuardId);
 assert.ok(send(player,'artist-list',{withdraw:true}).artistListedGuardId);
 assert.equal(bag(player).equipped,true);
});
test('only the owner can name an old unnamed drawing once',()=>{
 const {w,m,gm,player,now}=guardScene('swipe');
 delete m.name;
 const name=(a,name)=>applyAction(w,a,{action:'guard-name',guardId:m.id,name},{now});
 assert.ok(name(gm,'Steal').error);assert.ok(name(player,' ').error);
 assert.ok(name(player,'Wolf').guardId);
 assert.ok(name(player,'Another').error);
 assert.equal(worldView(w,player.key,now).profile.guards[0].name,'Wolf');
});

test('bulk GM gifts cover saved players and live guests once, ignoring NPCs, bad prices and full bags',()=>{
 const {w,gm,player,now}=setup([]);
 for(const key of ['guest:live','guest:gone','saved','npc','full'])ensureProfile(w,key,key,gm.color,now,false);
 const p=w.profiles;p.npc.ambientNpc=true;p.full.inventory=Array(3000).fill('saber-1');
 const send=(a,action,props={})=>applyAction(w,a,{action,allPlayers:true,...props},{now,activeProfileKeys:new Set(['guest:live'])});
 const gift={itemId:'saber-3',qualityTier:3,quantity:2};
 assert.ok(send(player,'gm-monster-scroll').error);
 assert.ok(send(player,'gm-gift-item',gift).error);
 assert.ok(send(gm,'gm-gift-item',{...gift,quantity:0}).error);
 assert.ok(send(gm,'gm-gift-coins',{amount:100}).error);
 const old=p.saved.inventory.length;
 {const r=send(gm,'gm-gift-item',gift);assert.ok(!r.error,r.error);assert.deepEqual(r.distribution,{delivered:4,full:1});}
 assert.equal(p.saved.inventory.length,old+2);
 assert.deepEqual(p.saved.inventoryInstances.slice(-2).map(row=>row.shopTier),[3,3]);
 assert.equal(p.full.inventory.length,3000);
 for(const a of ['gm-monster-scroll','gm-wing-canvas'])assert.equal(send(gm,a).distribution.delivered,5);
 for(const key of Object.keys(p)){
  const expected=['npc','guest:gone'].includes(key)?0:1;
  assert.equal(p[key].monsterScrolls,expected,key);assert.equal(p[key].wingDesignCredits,expected,key);
 }
 assert.equal(p['guest:live'].gmGuestWingCredits,1);
});
test('server draws distinct skills, scales score-derived level and ignores client-selected abilities',()=>{
 for(const wild of [false,true]){
  const roll=r=>{
   const {w,player,body,now}=setup(['fake-weapon']);
   w.profiles.visitor.monsterScrolls=1;
   body.action='redeem-monster-scroll';body.paper.wild=wild;body.paper.evaluation=r>.5?HIGH_DRAWING:undefined;
   const result=applyAction(w,player,body,{now,rng:()=>r});
   assert.ok(result.monsterId,result.error);
   const mob=w.monsters.at(-1),skills=mob.paperBrain.skills;
   assert.equal(new Set(skills).size,wild?5:1);
   assert.ok(skills.every(id=>SHOP_ITEMS.some(i=>i.id===id&&i.slot==='weapon')));
   return mob;
  };
  const low=roll(0),high=roll(.99999);
  assert.ok(high.maxHp>low.maxHp&&high.damage>low.damage&&high.paperBrain.pace>low.paperBrain.pace);
  assert.notEqual(low.paperBrain.skills[0],high.paperBrain.skills[0]);
 }
});
for(const layer of [1,2,3])test('wild drop +'+layer+' survives pickup and fires all allowed echoes together',()=>{
 const {w,player,body,now}=setup([]);
 w.profiles.visitor.monsterScrolls=1;body.paper.wild=true;body.action='redeem-monster-scroll';
 assert.ok(applyAction(w,player,body,{now,rng:()=>.42}).monsterId);
 const m=w.monsters.at(-1);m.hp=1;
 player.position=[...m.position];
 m.effects={burn:{owner:player.key,power:1,next:now,until:now+1000}};
 const roll=[0,.10,.49,.85][layer];
 tickWorld(w,{now,actors:[player],activeFighters:1,rng:()=>roll});
 const drop=w.groundDrops.find(d=>d.materials);
 assert.ok(drop);assert.equal(drop.materials.length,layer);
 assert.ok(!w.monsters.includes(m));
 const send=(action,data,t)=>applyAction(w,player,{action,...data},{now:now+t,actors:[player],rng:()=>.5});
 assert.ok(!send('pickup-drop',{dropId:drop.id},100).error);
 assert.ok(send('pickup-drop',{dropId:drop.id},150).error);
 const p=w.profiles.visitor,idx=p.inventory.length-1,weapon=p.inventory[idx];
 const rec=p.fusionByInstance[p.inventoryInstances[idx].uid];
 assert.equal(rec.layer,layer);assert.equal(rec.sources.length,layer);
 assert.deepEqual(rec.effects,drop.materials.slice(0,2));
 if(p.equippedInstanceIds.weapon!==p.inventoryInstances[idx].uid)assert.ok(!send('equip',{itemId:weapon,inventoryIndex:idx},200).error);
 assert.ok(send('attack',{phase:'charge'},500).charging);
 const result=send('attack',{charge:1,origin:[77,1.16,0],direction:[1,0,0]},5000);
 assert.ok(result.attackEvent?.ultimate,result.error||weapon);
 assert.equal(result.attackEvent.fusionEchoes.length,Math.min(layer,2));
});

test('WRITE allows guard patrol, recall, crossing the boundary and returning without attacking',()=>{
 const {w,player,body,now}=setup([]);
 player.position=[0,0,0];w.profiles.visitor.monsterScrolls=1;
 const send=(action,guardId)=>applyAction(w,player,{...body,action,guardId},{now,actors:[player],rng:()=>.5});
 const id=send('redeem-monster-scroll').monsterId;assert.ok(id);
 const first=worldView(w,player.key,now),start=first.monsters.at(-1).position.slice();
 const tick=t=>tickWorld(w,{now:now+t,actors:[player],activeFighters:1,rng:()=>.5});
 tick(500);
 const mob=w.monsters.at(-1);
 assert.ok(mob.moving&&mob.patrolling);assert.notDeepEqual(mob.position,start);
 assert.equal(send('guard-stow',id).guardId,id);
 const bag=worldView(w,player.key,now+500);
 assert.equal(send('guard-equip',id).guardId,id);
 const after=worldView(w,player.key,now+501);
 const restored=applyWorldPatch(bag,createWorldPatch(bag,after));
 assert.deepEqual(restored.paperRigs[id],first.paperRigs[id]);
 assert.equal(restored.monsters.at(-1).name,'Ink');
 const m=w.monsters.at(-1);
 for(const v of [w.monster,...w.monsters])if(v!==m)v.position=[-90,0,0];
 player.position=[70,0,0];
 for(let t=1000;t<=11000;t+=500)tick(t);
 assert.ok(m.position[0]>60);
 player.position=[0,0,0];
 for(let t=11500;t<=21500;t+=500)tick(t);
 const gap=Math.hypot(m.position[0],m.position[2]);
 assert.ok(gap>2&&gap<7);assert.equal(m.skills.length,0);assert.ok(!m.paperAim);
});
test('wild scroll drawn in WRITE appears near the author, then leaves the protected area without combat',()=>{
 const {w,player,body,now,tick}=setup([]);
 player.position=[4,0,3];w.profiles.visitor.monsterScrolls=1;
 body.paper.wild=true;body.action='redeem-monster-scroll';
 const result=applyAction(w,player,body,{now});
 assert.ok(result.monsterId);assert.match(result.notice,/正離開藝術區/);
 const m=w.monsters.at(-1);
 assert.ok(Math.hypot(m.position[0]-4,m.position[2]-3)<=18);assert.ok(!m.paperBrain.owner);
 assert.equal(m.wildSanctuaryRevealUntil,now);
 const hp=m.hp;
 for(let t=500;t<=40000&&m.wildSanctuaryRevealUntil;t+=500){
  const p=[...m.position];tick(t);
  assert.ok(Math.hypot(m.position[0]-p[0],m.position[2]-p[2])<=1.60001);
  assert.equal(m.hp,hp);assert.equal(m.skills.length,0);
 }
 assert.ok(Math.hypot(m.position[0],m.position[2])>=60);
 assert.equal(m.wildSanctuaryRevealUntil,undefined);
});
test('atlas load retries only once and stow cancels late callbacks',async()=>{
 const {createPaperModel}=await import('../src/paper-model.js');
 const {body}=setup([]),images=[];
 const previous=globalThis.Image;
 globalThis.Image=class {constructor(){this.naturalWidth=1024;this.naturalHeight=512;images.push(this);}};
 try{
  const summon=()=>createPaperModel({...body.paper,media:body.media.id},9);
  const first=summon();images[0].onerror();assert.match(images[0].src,/recall=1/);
  first.releasePaper();assert.equal(images[0].onload,null);assert.equal(images[0].onerror,null);
  const second=summon();images[1].onerror();images[1].onload();
  assert.equal(second.userData.paperMesh.material.map.image,images[1]);
  second.releasePaper();
 }finally{if(previous)globalThis.Image=previous;else delete globalThis.Image;}
});

test('rotated limbs touch ground at painted pixels, with asymmetric padding, mirrored atlas rows and scaling',async()=>{
 const {contactEdges,createPaperModel}=await import('../src/paper-model.js');
 const {Texture}=await import('three');
 const atlas=new Uint8Array(1024*512*4),flipped=new Uint8Array(atlas.length);
 const dots=[[20,170],[50,130],[100,181],[124,162],[190,158],[200,112]];
 for(const [x,y] of dots){
  atlas[4*((256+y)*1024+256+x)+3]=255;
  flipped[4*((255-y)*1024+256+x)+3]=255;
 }
 const texture=new Texture();
 texture.contactEdges=contactEdges(atlas,false);
 assert.deepEqual(texture.contactEdges,contactEdges(flipped,true));
 const {body}=setup([]);
 const root=createPaperModel({...body.paper,media:body.media.id,sx:.6,sy:1.75},9,()=>texture);
 const pivot=root.userData.pivot;
 for(let t=0;t<2400;t+=17){
  root.paperPose({moving:true},t);
  const a=-.25*Math.sin(t*.009);
  const bottom=Math.max(...dots.map(([x,y])=>128+Math.sin(a)*(x-128)+Math.cos(a)*(y-128)));
  assert.ok(Math.abs(pivot.position.y+(256-bottom)*9/256*1.75)<1e-6);
 }
 root.releasePaper();
});
test('summoning while airborne does not keep the player jump height',()=>{
 const {w,player,body,now}=setup([]);
 w.profiles.visitor.monsterScrolls=1;
 player.position=[0,8,0];
 assert.ok(applyAction(w,player,{...body,action:'redeem-monster-scroll'},{now}).monsterId);
 assert.equal(w.monsters.at(-1).position[1],0);
 assert.equal(player.position[1],8);
});

test('failed 2D name allocation does not repeat every frame or leave an empty label',async()=>{
 const {createPaperModel}=await import('../src/paper-model.js');
 const {Texture,Group,Mesh}=await import('three');
 const {body}=setup([]),root=createPaperModel({...body.paper,media:body.media.id},9,()=>new Texture());
 const bar=new Group();bar.add(new Mesh());
 let attempts=0;
 const prior=globalThis.document;
 globalThis.document={createElement(){attempts++;return {getContext:()=>null};}};
 try{
  for(let i=0;i<3600;i++)root.paperName(bar,'Ink');
  assert.equal(attempts,1);assert.equal(bar.children.length,1);
  root.releasePaper();
 }finally{if(prior)globalThis.document=prior;else delete globalThis.document;}
});

test('drawn guardians gain victim-level XP using the player threshold and keep it when packed',()=>{
 const {w,gm,player,m,now}=guardScene('swipe');
 const victim=w.profiles.gm;victim.gmInvincible=false;victim.level=12;victim.hp=1;victim.spawnProtectedUntil=0;
 m.xp=299;
 const result=damagePlayer(w,null,gm,15,now+1000,'monster',m.position,'normal',null,true,false,false,true,m);
 assert.ok(result.defeated,JSON.stringify(result));assert.equal(m.level,4);assert.equal(m.xp,92);
 assert.equal(m.maxHp,410);
 const stats=guardDetails(w,player.key,m.id);
 assert.equal(stats.xp,92);assert.equal(stats.xpRequired,400);
 assert.equal(worldView(w,player.key,now+1100).profile.guards[0].xp,92);
 assert.ok(applyAction(w,player,{action:'guard-stow',guardId:m.id},{now:now+1500}).guardId);
 const persisted=JSON.parse(JSON.stringify(w));
 assert.equal(guardDetails(persisted,player.key,m.id).xp,92);
 assert.ok(applyAction(persisted,player,{action:'guard-equip',guardId:m.id},{now:now+1600}).guardId);
 assert.equal(persisted.monsters.at(-1).level,4);
 assert.equal(persisted.monsters.at(-1).xp,92);
});
test('a guard gets the finish for non-player kills, including a status applied before stowing',()=>{
 const {w,gm,player,m,body,now,tick}=guardScene('swipe');
 w.profiles.gm.monsterScrolls=1;
 const summon=()=>applyAction(w,gm,{...body,action:'redeem-monster-scroll',paper:{...body.paper,wild:false},media:{...body.media,id:crypto.randomUUID()}},{now:now+1200,rng:()=>.25});
 assert.ok(summon().monsterId);
 const target=w.monsters.at(-1);target.level=10;target.hp=1;target.position=[81,0,0];
 target.effects={burn:{owner:'paper:'+m.id,drawnOwner:player.key,guardHit:true,power:20,next:now+2000,until:now+4000}};
 assert.ok(applyAction(w,player,{action:'guard-stow',guardId:m.id},{now:now+1500}).guardId);
 tick(2000);
 assert.ok(!w.monsters.some(v=>v.id===target.id));
 assert.equal(w.profiles.gm.guardStorage[0].id,target.id);
 assert.equal(guardDetails(w,player.key,m.id).xp,174);
 tick(3000);
 assert.equal(guardDetails(w,player.key,m.id).xp,174);
});

test('the monster XP progress bar uses the player XP curve and shows the remaining amount',async()=>{
 const {renderDrawnMonsterProgress}=await import('../src/artist-market-ui.js');
 const before=globalThis.document,views={};
 const node={querySelector:tag=>views[tag],replaceChildren:(...children)=>{for(const child of children)views[child.tag]=child;}};
 globalThis.document={createElement:tag=>({tag,style:{},setAttribute(){}})};
 try{
  renderDrawnMonsterProgress(node,{level:8,xp:250});
  assert.equal(views.progress.max,800);
  assert.equal(views.progress.value,250);
  assert.match(views.small.textContent,/距下級 550/);
  const bar=views.progress;
  renderDrawnMonsterProgress(node,{level:9,xp:40});
  assert.equal(views.progress,bar);
  assert.equal(bar.max,900);
  assert.equal(bar.value,40);
  assert.match(views.small.textContent,/距下級 860/);
 }finally{globalThis.document=before;}
});

test('wild species preserve exact atlas and combat traits on respawn, have rebalanced wild base stats, and GM controls are private',()=>{
 const {w,body,now,player,gm}=setup([]);
 const playerProfile=w.profiles[player.key];
 playerProfile.monsterScrolls=2;
 const summon=wild=>applyAction(w,player,{...body,action:'redeem-monster-scroll',paper:{...body.paper,wild}},{now,rng:()=>.45});
 const wild=summon(true);assert.ok(wild.monsterId,wild.error);
 const instance=w.monsters.at(-1),guard=summon(false);assert.ok(guard.monsterId,guard.error);
 const tame=w.monsters.at(-1);
 assert.equal(instance.level,tame.level);assert.equal(instance.maxHp,tame.maxHp*2);assert.equal(instance.damage,tame.damage*1.5);
 const all=worldView(w,gm.key,now).profile.wildMonsterSpawns;
 assert.deepEqual(all,[{id:wild.wildSpawnId,name:'Ink',artistName:playerProfile.name,respawnSeconds:60,enabled:true,nextSpawnAt:0,active:true}]);
 assert.equal(worldView(w,player.key,now).profile.wildMonsterSpawns,undefined);
 const publicMob=worldView(w,player.key,now).monsters.find(m=>m.id===instance.id);
 assert.equal(publicMob.wild,true);assert.equal(publicMob.xp,undefined);
 const settings={action:'gm-wild-monster-settings',id:wild.wildSpawnId,enabled:true,respawnSeconds:10};
 assert.match(applyAction(w,player,settings,{now}).error,/GM/);
 for(const respawnSeconds of [0,9,10.5,86401])assert.ok(applyAction(w,gm,{...settings,respawnSeconds},{now}).error);
 assert.ok(!applyAction(w,gm,settings,{now}).error);
 assert.ok(applyAction(w,gm,{...settings,action:'gm-wild-monster-respawn'},{now}).error,'no duplicate live instance');
 player.position=[...instance.position];instance.hp=1;
 instance.effects={burn:{owner:player.key,power:20,next:now+1,until:now+3000}};
 const tick=(world,t,rng=()=>.8)=>tickWorld(world,{now:now+t,actors:[player],activeFighters:1,rng});
 tick(w,1);
 assert.equal(w.monsters.some(m=>m.id===instance.id),false);
 assert.equal(w.wildMonsterSpawns[0].nextSpawnAt,now+10001);
 assert.equal(playerProfile.xp,20);assert.equal(tame.xp,120);
 const reloaded=forkCombatWorld(encodeCombatWorld(w));
 tick(reloaded,10000);assert.ok(!reloaded.monsters.some(m=>m.wildSpawnId));
 tick(reloaded,10001);
 const reborn=reloaded.monsters.find(m=>m.wildSpawnId===wild.wildSpawnId);
 assert.ok(reborn?.active);assert.notEqual(reborn.id,instance.id);
 assert.notDeepEqual(reborn.position,instance.position);
 assert.deepEqual(reborn.paper,instance.paper);assert.deepEqual(reborn.paperBrain.skills,instance.paperBrain.skills);
 assert.equal(reborn.hp,instance.maxHp);assert.equal(reborn.xp,undefined);
 assert.ok(!applyAction(reloaded,gm,{...settings,enabled:false},{now:now+10100}).error);
 reborn.hp=1;reborn.effects={burn:{owner:player.key,power:20,next:now+10200,until:now+12000}};
 tick(reloaded,10200);tick(reloaded,200000);
 assert.ok(!reloaded.monsters.some(m=>m.wildSpawnId));
 assert.ok(applyAction(reloaded,gm,{...settings,action:'gm-wild-monster-respawn'},{now:now+200000}).error);
 assert.ok(!applyAction(reloaded,gm,settings,{now:now+200001}).error);
 assert.ok(applyAction(reloaded,gm,{...settings,action:'gm-wild-monster-respawn'},{now:now+200002,rng:()=>.65}).monsterId);
 assert.equal(reloaded.monsters.filter(m=>m.wildSpawnId).length,1);
});

test('player knockout awards the same XP to each active guardian, never a packed or wild drawing',()=>{
 const {w,body,now,player,gm}=setup([]);
 w.profiles[player.key].monsterScrolls=4;
 const summon=wild=>applyAction(w,player,{...body,action:'redeem-monster-scroll',paper:{...body.paper,wild}},{now,rng:()=>.15});
 const a=summon(false).monsterId,b=summon(false).monsterId,packed=summon(false).monsterId,wild=summon(true).monsterId;
 assert.ok(a&&b&&packed&&wild);
 assert.ok(applyAction(w,player,{action:'guard-stow',guardId:packed},{now:now+1}).guardId);
 const victim=w.profiles[gm.key];victim.gmInvincible=false;victim.hp=1;victim.spawnProtectedUntil=0;
 const result=damagePlayer(w,w.profiles[player.key],gm,15,now+1000,'pvp',gm.position,'normal',null,true);
 assert.ok(result.defeated);
 assert.equal(w.profiles[player.key].xp,60);
 assert.equal(guardDetails(w,player.key,a).xp,60);assert.equal(guardDetails(w,player.key,b).xp,60);
 assert.equal(guardDetails(w,player.key,packed).xp,0);
 assert.equal(w.monsters.find(m=>m.id===wild).xp,undefined);
});

test('managed wild patrol uses independent spacing and never gains player-kill XP',()=>{
 const {w,body,now,player,gm}=setup([]);
 w.profiles[player.key].monsterScrolls=2;
 const spawn=(rng)=>applyAction(w,player,{...body,action:'redeem-monster-scroll',paper:{...body.paper,wild:true}},{now,rng});
 const ids=[spawn(()=>.18).monsterId,spawn(()=>.7).monsterId];assert.ok(ids.every(Boolean));
 const managed=w.monsters.filter(m=>ids.includes(m.id)),positions=managed.map(m=>m.position.slice());
 const ds=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
 assert.ok(ds(...positions)>15);
 player.position=[0,0,0]; // a real fighter keeps world ticking, outside engagement range
 for(let t=500;t<=9000;t+=500){
  tickWorld(w,{now:now+t,actors:[player],activeFighters:1,rng:()=>.1});
  for(const mob of managed)for(const peer of [w.monster,...w.monsters]){
   if(peer.active&&peer!==mob&&!peer.paperBrain?.owner&&ds(mob.position,peer.position)<7)
    assert.ok(ds(mob.position,peer.position)>3,'no tight sticking or stacking');
  }
 }
 assert.ok(managed.some((m,i)=>ds(m.position,positions[i])>2),'a managed monster patrolled');
 gm.position=[...managed[0].position];const victim=w.profiles[gm.key];victim.gmInvincible=false;victim.hp=1;victim.spawnProtectedUntil=0;
 const oldLevel=managed[0].level;
 assert.ok(damagePlayer(w,null,gm,15,now+10000,'monster',gm.position,'normal',null,true,false,false,false,managed[0]).defeated);
 assert.equal(managed[0].level,oldLevel);assert.equal(managed[0].xp,undefined);
});

test('GM return checks original atlas creator and moves the same legacy drawing exactly once',()=>{
 const {w,gm,player,body,now}=setup(['swipe']);w.profiles[player.key].monsterScrolls=1;
 const {monsterId:id}=applyAction(w,player,{...body,action:'redeem-monster-scroll'},{now,rng:()=>.5});
 const live=w.monsters.find(m=>m.id===id);delete live.paperBrain.owner;live.hp-=9;
 const original=structuredClone(live),input={action:'gm-drawn-monster-return',id,expectedMonsterName:live.name,expectedOwnerName:w.profiles[player.key].name};
 const context={now:now+10,paperAtlasOwner:media=>media===body.media.id?player.key:null};
 assert.ok(applyAction(w,player,input,context).error);
 assert.ok(applyAction(w,gm,{...input,expectedOwnerName:'someone else'},context).error);
 assert.ok(applyAction(w,gm,input,{now}).error);
 live.wildSpawnId='managed';assert.ok(applyAction(w,gm,input,context).error);delete live.wildSpawnId;
 assert.equal(applyAction(w,gm,input,context).guardId,id);
 assert.equal(w.monsters.some(m=>m.id===id),false);
 const packed=w.profiles[player.key].guardStorage[0];
 for(const key of ['name','hp','maxHp','damage','level','paper'])assert.deepEqual(packed[key],original[key]);
 assert.deepEqual(packed.paperBrain.skills,original.paperBrain.skills);
 assert.equal(worldView(w,player.key,now+10).profile.guards[0].equipped,false);
 assert.ok(applyAction(w,gm,input,context).error);assert.equal(w.profiles[player.key].guardStorage.length,1);
});

test('drawn monsters derive pace and aggression from drawing evidence, not RNG or legacy client settings',()=>{
 const {w,gm,player,body,now}=setup([]);
 w.profiles[player.key].monsterScrolls=3;
 const draw=(rng,pace,drive,evaluation)=>applyAction(w,player,{...body,action:'redeem-monster-scroll',paper:{...body.paper,path:'weave',pace,drive,evaluation}},{now,rng});
 const first=draw(()=>.1,1.5,100,LOW_DRAWING),second=draw(()=>.9,.5,0,HIGH_DRAWING),
       same=draw(()=>.9,-1,900,LOW_DRAWING);
 for(const result of [first,second,same])assert.ok(result.monsterId,result.error);
 const lookup=id=>w.monsters.find(m=>m.id===id);
 const a=lookup(first.monsterId),b=lookup(second.monsterId),c=lookup(same.monsterId);
 assert.equal(a.paperBrain.drive,13);assert.equal(b.paperBrain.drive,100);
 assert.ok(a.paperBrain.pace<b.paperBrain.pace);assert.equal(a.paperBrain.path,'weave');
 assert.equal(a.paperBrain.pace,c.paperBrain.pace);assert.equal(a.paperBrain.drive,c.paperBrain.drive);
 const stats=[a.paperBrain.pace,a.paperBrain.drive,a.paperBrain.path];
 assert.ok(applyAction(w,player,{action:'guard-stow',guardId:a.id},{now:now+1}).guardId);
 assert.ok(applyAction(w,player,{action:'guard-equip',guardId:a.id},{now:now+2}).guardId);
 const restored=lookup(a.id);assert.deepEqual([restored.paperBrain.pace,restored.paperBrain.drive,restored.paperBrain.path],stats);
 assert.equal(w.profiles[player.key].monsterScrolls,0);
});

test('GM returns a retained defeated legacy original without reconstructing an absent one',()=>{
 const {w,gm,player,body,now}=setup(['swipe']);w.profiles[player.key].monsterScrolls=1;
 const {monsterId:id}=applyAction(w,player,{...body,action:'redeem-monster-scroll'},{now,rng:()=>.5});
 const dead=w.monsters.find(m=>m.id===id);delete dead.paperBrain.owner;
 w.profiles[player.key].name='PN';
 Object.assign(dead,{active:false,hp:0,defeatedAt:now+5,lastHitAt:now+5});
 const input={action:'gm-drawn-monster-return',id,expectedMonsterName:dead.name,expectedOwnerName:w.profiles[player.key].name};
 const context={now:now+15,paperAtlasOwner:media=>media===body.media.id?player.key:null};
 assert.equal(applyAction(w,gm,{...input,id:crypto.randomUUID(),paper:dead.paper},context).error,'找不到可驗證的原始怪物資料，未補發複製品');
 assert.ok(applyAction(w,gm,input,{...context,paperAtlasOwner:()=>gm.key}).error);
 assert.equal(applyAction(w,gm,input,context).guardId,id);
 assert.equal(w.monsters.some(m=>m.id===id),false);
 const [stored]=w.profiles[player.key].guardStorage;
 assert.deepEqual(stored.paper,dead.paper);
 for(const k of ['id','name','level','hp','maxHp','damage'])assert.equal(stored[k],dead[k]);
 for(const k of ['skills','pace','drive','path'])assert.deepEqual(stored.paperBrain[k],dead.paperBrain[k]);
 assert.equal(stored.readyAt,now+60005);
 assert.ok(applyAction(w,player,{action:'guard-equip',guardId:id},{now:now+60004}).error);
 assert.equal(applyAction(w,player,{action:'guard-equip',guardId:id},{now:now+60005}).guardId,id);
 const living=w.monsters.find(m=>m.id===id);assert.equal(living.hp,dead.maxHp);
 assert.ok(applyAction(w,gm,{...input,expectedMonsterName:'fake'},context).error);
});
