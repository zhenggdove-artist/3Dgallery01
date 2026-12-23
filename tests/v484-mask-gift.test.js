import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,worldView,migrateWorld} from '../src/shared/temple-rules.js';
import {grantWelcomeMonster,grantWelcomeMask} from '../src/shared/collect-reward.js';
const now=20000000;
const actor=(key,admin=false)=>({key,name:key,color:'#abcdef',role:'fighter',position:[75,0,0],admin});
test('GM mask gifts: only real GM, online guests or saved accounts; no NPCs; exact receipt and no wing/monster changes',()=>{
 const w=createInitialWorld(now),gm=actor('gm',true),user=actor('firebase:artist'),guest=actor('guest:live'),gone=actor('guest:gone'),npc=actor('npc');
 for(const a of [gm,user,guest,gone,npc])ensureProfile(w,a.key,a.name,a.color,now,a.admin);
 w.profiles.npc.ambientNpc=true;
 const act=(a,data)=>applyAction(w,a,{action:'gm-mask-scroll',...data},{now,activeProfileKeys:new Set([guest.key])});
 assert.ok(act(user,{targetKey:user.key}).error);assert.ok(act(gm,{targetKey:gone.key}).error);assert.ok(act(gm,{targetKey:npc.key}).error);
 assert.ok(!act(gm,{targetKey:user.key}).error);assert.ok(!act(gm,{targetKey:guest.key}).error);
 for(const a of [user,guest]){const v=worldView(w,a.key,now).profile;assert.equal(v.maskScrolls,1);assert.equal(v.wingDesignCredits,0);assert.equal(v.monsterScrolls,0);assert.equal(v.lastWingCanvasGrant.reward,'mask');}
 const r=act(gm,{allPlayers:true});assert.equal(r.distribution.delivered,3);
 assert.equal(w.profiles[user.key].maskScrolls,2);assert.equal(w.profiles[guest.key].maskScrolls,2);assert.equal(w.profiles[gone.key].maskScrolls,0);assert.equal(w.profiles[npc.key].maskScrolls,0);
 w.profiles[user.key].maskScrolls=Number.MAX_SAFE_INTEGER;assert.ok(act(gm,{targetKey:user.key}).error);
 const restored=migrateWorld(JSON.parse(JSON.stringify(w)),now+1);assert.equal(restored.profiles[guest.key].maskScrolls,2);
});
test('new account grants exactly three each, reconnect cannot replenish used scrolls; existing profiles keep balances',()=>{
 for(const key of ['firebase:a','guest:a']){
  const p={key,monsterScrolls:0,maskScrolls:0};
  assert.ok(grantWelcomeMonster(p,true));assert.ok(grantWelcomeMask(p,true));assert.equal(p.monsterScrolls,3);assert.equal(p.maskScrolls,3);
  const reloaded=JSON.parse(JSON.stringify(p));reloaded.monsterScrolls=0;reloaded.maskScrolls=0;assert.equal(grantWelcomeMonster(reloaded,true),false);assert.equal(grantWelcomeMask(reloaded,true),false);assert.equal(reloaded.monsterScrolls,0);assert.equal(reloaded.maskScrolls,0);
 }
 const existing={key:'firebase:b',monsterScrolls:8,maskScrolls:0};assert.equal(grantWelcomeMask(existing,false),false);assert.equal(grantWelcomeMonster(existing,false),false);assert.deepEqual([existing.monsterScrolls,existing.maskScrolls],[8,0]);
});
