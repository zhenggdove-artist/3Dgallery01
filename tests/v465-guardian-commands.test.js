import test from 'node:test';
import assert from 'node:assert/strict';
import {applyAction,createInitialWorld,ensureProfile,reconcileGuardPresence,tickWorld} from '../src/shared/temple-rules.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';
function setup(){
 const now=20000000,w=createInitialWorld(now);
 const owner={key:'user:owner',name:'Owner',color:'#123456',role:'fighter',position:[90,0,0]};
 const opponent={...owner,key:'user:opponent',name:'Opponent',position:[97,0,0]};
 const other={...owner,key:'user:other',name:'Other',position:[105,0,0]};
 for(const a of [owner,opponent,other]){const p=ensureProfile(w,a.key,a.name,a.color,now);p.monsterScrolls=2;p.spawnProtectedUntil=0;}
 const draw=actor=>applyAction(w,actor,{action:'redeem-monster-scroll',media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:'Ink',quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1,path:'direct'}},{now,actors:[owner,opponent,other],rng:()=>.5});
 const result=draw(owner),otherResult=draw(other);assert.ok(result.guardSummoned&&otherResult.guardSummoned);
 const g=w.monsters.find(m=>m.id===result.monsterId),untouched=w.monsters.find(m=>m.id===otherResult.monsterId);
 g.position=[93,0,0];g.nextAttackAt=now+60000;
 const actors=[owner,opponent,other];
 const order=(action,at=now,actor=owner)=>applyAction(w,actor,{action},{now:at,actors});
 const tick=at=>tickWorld(w,{now:at,actors,activeFighters:3,rng:()=>.5});
 const record=(at,target=opponent.key)=>{(w.damageEvents??=[]).push({time:at,owner:owner.key,target,amount:1,kind:'normal'});};
 return {w,now,owner,opponent,other,g,untouched,order,tick,record};
}
test('attack locks the actual opponent beyond journal expiry and owner retreat, not another owner',()=>{
 const {w,now,owner,opponent,g,untouched,order,tick,record}=setup();
 record(now+50);tick(now+100);assert.equal(g.paperBrain.combatTarget,opponent.key);
 assert.equal(order('guard-command-attack',now+120).notice,'Guardians: attack mode.');
 assert.equal(g.paperBrain.commandLockedTarget,opponent.key);assert.equal(untouched.paperBrain.commandMode,undefined);
 const rev=w.revision;assert.equal(order('guard-command-attack',now+121).guardCommandUnchanged,true);assert.equal(w.revision,rev);
 owner.position=[0,0,0];tick(now+12000);
 assert.equal(g.paperBrain.commandLockedTarget,opponent.key);assert.equal(g.paperBrain.assist,opponent.key);assert.equal(g.aggroTarget,opponent.key);
 opponent.position=[0,0,0];tick(now+12200);
 assert.equal(g.paperBrain.commandMode,'back');assert.equal(g.paperBrain.commandLockedTarget,undefined);assert.equal(g.aggroTarget,null);
});
test('back cancels casts, ignores old combat, allows a fresh owner hit',()=>{
 const {w,now,owner,opponent,g,untouched,order,tick,record}=setup();
 record(now+50);tick(now+100);order('guard-command-attack',now+120);
 const caster='paper:'+g.id,otherCaster='paper:'+untouched.id;
 g.paperBrain.channel='nova-1';g.paperBrain.until=now+99999;g.paperBrain.started=now+120;g.paperBrain.lockStats={};g.paperAim={id:'weapon'};g.skills=[{}];
 (w.persistentAttacks??=[]).push({owner:caster},{owner:otherCaster});w.prismLocks={[caster]:{},[otherCaster]:{}};w.tidalLocks={[caster]:{}};
 const r=order('guard-command-back',now+200);assert.deepEqual(r.guardStops,[{owner:caster,time:now+200,stop:true}]);
 assert.equal(g.paperBrain.commandMode,'back');assert.equal(g.paperBrain.channel,null);assert.equal(g.paperBrain.started,0);assert.equal(g.paperBrain.lockStats,undefined);assert.equal(g.paperAim,undefined);assert.equal(g.skills.length,0);assert.equal(g.aggroTarget,null);
 assert.ok(!w.persistentAttacks.some(v=>v.owner===caster));assert.ok(w.persistentAttacks.some(v=>v.owner===otherCaster));assert.equal(w.prismLocks[caster],undefined);assert.equal(w.tidalLocks[caster],undefined);
 assert.equal(order('guard-command-back',now+201).guardCommandUnchanged,true);
 w.persistentAttacks=[];w.prismLocks={};w.tidalLocks={};tick(now+300);
 assert.equal(g.paperBrain.commandMode,'back');assert.equal(g.aggroTarget,null);
 record(now+400);tick(now+410);assert.equal(g.paperBrain.commandMode,undefined);assert.equal(g.paperBrain.assist,opponent.key);
 assert.equal(order('guard-command-attack',now+500,{...owner,role:'spectator'}).error,'請先進入遊戲');
});
test('arming without target locks first engagement; reconnect restores original drawing without stale orders',()=>{
 const {w,now,owner,opponent,other,g,order,tick,record}=setup();
 order('guard-command-attack',now+20);assert.equal(g.paperBrain.commandLockedTarget,undefined);
 record(now+50);tick(now+100);assert.equal(g.paperBrain.commandLockedTarget,opponent.key);
 const saved=forkCombatWorld(encodeCombatWorld(w));assert.equal(saved.monsters.find(m=>m.id===g.id).paperBrain.commandLockedTarget,opponent.key);
 assert.equal(reconcileGuardPresence(saved,[other,opponent],now+200),true);assert.equal(saved.monsters.some(m=>m.id===g.id),false);
 assert.equal(saved.profiles[owner.key].guardStorage.find(m=>m.id===g.id).paperBrain.commandMode,undefined);
 assert.equal(reconcileGuardPresence(saved,[owner,other,opponent],now+300),true);assert.equal(saved.monsters.find(m=>m.id===g.id).paperBrain.commandLockedTarget,undefined);
});
