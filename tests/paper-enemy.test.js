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
