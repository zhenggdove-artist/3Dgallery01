import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,tickWorld,worldView} from '../src/shared/temple-rules.js';
import {createWorldPatch,applyWorldPatch} from '../src/shared/world-patch.js';
import {SHOP_ITEMS} from '../src/shared/catalog.js';
function setup(skills){
 const now=19000000,w=createInitialWorld(now);
 const gm={key:'gm',name:'GM',role:'fighter',admin:true,position:[75,0,0],color:'#ffffff'};
 const player={...gm,admin:false,key:'visitor',position:[77,0,0]};
 for(const a of [gm,player])ensureProfile(w,a.key,a.name,a.color,now,a.admin);
 const body={action:'gm-enemy-spawn',media:{type:'image/webp',id:crypto.randomUUID()},paper:{level:3,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),skills}};
 const act=a=>applyAction(w,a,body,{now,actors:[gm,player],rng:()=>.5});
 const events=[];
 const tick=t=>tickWorld(w,{now:now+t,actors:[player],activeFighters:1,emitPaperAttack:e=>events.push(e)});
 return {w,act,gm,player,events,tick,body,now};
}
test('GM paper validation and compact snapshot',()=>{
 const {w,act,gm,player,tick,body,now}=setup(['invalid']);
 assert.ok(act(player).error);assert.ok(act(gm).error);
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
 assert.equal(m.level,3);assert.ok(!m.paper);assert.ok(!m.paperBrain);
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
 const send=(actor,action,data)=>applyAction(w,actor,{...data,action},{actors:[gm,player],now});
 const redeem=()=>send(player,'redeem-monster-scroll',body);
 assert.ok(redeem().error);
 assert.ok(send(player,'gm-monster-scroll',{targetKey:player.key}).error);
 assert.ok(!send(gm,'gm-monster-scroll',{targetKey:player.key}).error);
 assert.equal(worldView(w,player.key,now).profile.monsterScrolls,1);
 body.paper.sx=3;assert.ok(redeem().error);
 Object.assign(body.paper,{sx:.8,sy:1.6,pace:1.2,path:'weave',drive:72});
 assert.ok(redeem().monsterId);
 assert.ok(redeem().error);assert.equal(w.profiles[player.key].monsterScrolls,0);
 const m=w.monsters.at(-1);assert.equal(m.paper.sx,.8);assert.equal(m.paperBrain.drive,72);
});

function guardScene(skill){
 const {w,gm,player,body,now}=setup([skill]);
 w.profiles.visitor.monsterScrolls=1;
 body.action='redeem-monster-scroll';
 Object.assign(body.paper,{guard:true,owner:'gm'});
 const spawn=applyAction(w,player,body,{now,actors:[gm,player]});
 assert.ok(spawn.monsterId,spawn.error);
 assert.ok(applyAction(w,player,{action:'guard-equip',guardId:spawn.monsterId},{now}).guardId);
 const m=w.monsters.at(-1);
 assert.equal(m.paperBrain.owner,player.key);
 assert.equal(w.profiles.visitor.monsterScrolls,0);
 assert.ok(!worldView(w,player.key,now).monsters.at(-1).paperBrain);
 const tick=(dt,actors=[player,gm])=>tickWorld(w,{now:now+dt,actors,activeFighters:actors.length,rng:()=>.5});
 tick(100);
 for(const v of [w.monster,...w.monsters])if(v!==m){v.position=[-80,0,0];v.nextAttackAt=now+99999;}
 return {w,gm,player,m,tick,now};
}
test('a scroll guard separates, follows, stops and never adopts a stranger',()=>{
 const {m,player,gm,tick}=guardScene('swipe');
 const distance=()=>Math.hypot(m.position[0]-player.position[0],m.position[2]-player.position[2]);
 player.position=[...m.position];
 tick(600);tick(1100);assert.ok(distance()>3);
 player.position=[65,0,0];const before=distance();
 for(let t=1600;t<=6100;t+=500)tick(t);
 assert.ok(distance()<before&&distance()>3&&distance()<5,distance());
 const stopped=[...m.position];
 tick(6600);tick(7100,[gm]);assert.deepEqual(m.position,stopped);
 assert.equal(m.skills.length,0);
});
test('guard attacks a nearby hostile monster without hitting its creator',()=>{
 const {m,w,tick,player}=guardScene('stomp');
 const mob=w.monsters[0];
 mob.position=[m.position[0]+1,0,m.position[2]];
 const hp=mob.hp,own=w.profiles[player.key].hp;
 tick(2000);tick(3000);tick(4200);
 assert.ok(mob.hp<hp);assert.equal(w.profiles[player.key].hp,own);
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
 assert.ok(w.profiles.gm.hp<hp);assert.equal(w.profiles.visitor.hp,own);
});

test('packed guard is private, preserves hp, cannot be duplicated or stolen',()=>{
 const {w,player,gm,body,now}=setup(['stomp']);
 const send=(actor,action,guardId)=>applyAction(w,actor,{action,guardId},{now});
 w.profiles.visitor.monsterScrolls=1;
 body.action='redeem-monster-scroll';body.paper.guard=true;
 const {monsterId:id}=applyAction(w,player,body,{now});
 const view=()=>worldView(w,player.key,now);
 assert.deepEqual(view().profile.guards,[{id,level:3,equipped:false}]);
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
test('hostile monster kills an equipped guard and removes its item permanently',()=>{
 const {w,m,tick,player,now}=guardScene('swipe');
 const enemy=w.monsters[0];
 enemy.position=[m.position[0]+1,0,m.position[2]];
 enemy.skills=[{id:'test',motion:'stomp',phase:'active',origin:[...enemy.position],aim:[...m.position],start:now,end:now+1500,damage:10}];
 m.hp=1;tick(1250);
 assert.ok(!w.monsters.some(a=>a.id===m.id));
 assert.ok(!worldView(w,player.key,now+1250).profile.guards?.length);
 for(const action of ['guard-pet','guard-stow','guard-equip'])
  assert.ok(applyAction(w,player,{action,guardId:m.id},{now:now+6000}).error);
});
test('charged paper weapon reports a ground aim before release and hides the private brain',()=>{
 const {w,gm,act,now,tick}=setup(['prism-1']);act(gm);tick(2000);
 const m=worldView(w,gm.key,now+2000).monsters.at(-1);
 assert.ok(m.drawn&&!m.paperBrain);
 assert.equal(m.paperAim.motion,'paper-aim');assert.ok(m.paperAim.end>now+2000);
});
test('other player weapon contact can remove a guard from the owner inventory',()=>{
 const {w,m,gm,player,now,tick}=guardScene('swipe');
 const p=w.profiles.gm;
 p.equipment.weapon='saber-2';p.inventory=['saber-2'];m.hp=1;
 gm.position=[m.position[0]-1.7,0,m.position[2]];
 const result=applyAction(w,gm,{action:'attack',origin:[gm.position[0],1.16,gm.position[2]],direction:[1,0,0],charge:0},{now:now+1000,actors:[gm,player],rng:()=>.5});
 assert.ok(result.attackEvent,result.error);
 for(let i=1050;i<1750&&m.active;i+=50)tick(i);
 assert.equal(m.active,false);
 assert.ok(!worldView(w,player.key,now+1800).profile.guards?.length);
});
