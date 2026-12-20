import test from 'node:test';
import assert from 'node:assert/strict';
import {applyAction,createInitialWorld,ensureProfile,reconcileGuardPresence,tickWorld,worldView,MAX_ACTIVE_GUARDS} from '../src/shared/temple-rules.js';
import {spawnGmTestMonster} from '../src/shared/monster-pack.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';
import {translateUi} from '../src/ui-language.js';

function setup(){
 const now=20000000,w=createInitialWorld(now);
 const owner={key:'user:owner',name:'Owner',color:'#123456',role:'fighter',position:[0,0,0]};
 const friend={...owner,key:'user:friend',name:'Friend',position:[20,0,0]};
 for(const a of [owner,friend])ensureProfile(w,a.key,a.name,a.color,now).monsterScrolls=6;
 const live=(world=w,key=owner.key)=>world.monsters.filter(m=>m.active&&m.paperBrain?.owner===key);
 const draw=(actor=owner,at=now,scale=1)=>applyAction(w,actor,{action:'redeem-monster-scroll',media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:'same drawing',quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:scale,sy:scale,path:'direct'}},{now:at,actors:[owner,friend],rng:()=>.5});
 const act=(action,guardId,actor=owner,at=now)=>applyAction(w,actor,{action,guardId},{now:at,actors:[owner,friend]});
 const tick=at=>tickWorld(w,{now:now+at,actors:[owner],activeFighters:1,rng:()=>.5});
 return {now,w,owner,friend,live,draw,act,tick};
}
const distance=(a,b)=>Math.hypot(a.position[0]-b.position[0],a.position[2]-b.position[2]);
function minimumPairDistance(guards){
 return Math.min(distance(guards[0],guards[1]),distance(guards[0],guards[2]),distance(guards[1],guards[2]));
}
test('creation beyond three stores the original drawing; fourth equip cannot consume or duplicate it',()=>{
 const {w,now,owner,friend,live,draw,act}=setup(),p=w.profiles[owner.key];
 assert.equal(MAX_ACTIVE_GUARDS,3);
 const first=draw(),second=draw(),third=draw();assert.ok([first,second,third].every(r=>r.guardSummoned));
 const before=p.monsterScrolls;
 const fourth=draw();assert.equal(fourth.guardStored,true);assert.equal(p.monsterScrolls,before-1);
 assert.equal(live().length,3);const stored=p.guardStorage.find(g=>g.id===fourth.monsterId);
 assert.ok(stored?.paper?.media);assert.equal(stored.level,fourth.level);assert.equal(stored.hp,stored.maxHp);
 assert.equal(worldView(w,owner.key,now).profile.guards.find(g=>g.id===stored.id).equipped,false);
 assert.match(act('guard-equip',stored.id).error,/up to 3/);assert.ok(p.guardStorage.includes(stored));
 assert.match(act('guard-equip',stored.id,friend).error,/守護怪物/);
 assert.ok(draw(friend).guardSummoned);assert.equal(live(w,friend.key).length,1);
 assert.equal(act('guard-stow',first.monsterId).guardId,first.monsterId);
 assert.equal(act('guard-equip',stored.id).guardId,stored.id);assert.equal(live().length,3);
 assert.equal(live().find(g=>g.id===stored.id).paper.media,stored.paper.media);
 assert.equal(p.guardStorage.some(g=>g.id===stored.id),false);
 assert.equal(translateUi(fourth.notice,'zh-Hant'),'目前已有 3 隻守護怪物，新怪物已儲存至背包。');
});
test('legacy active excess and reconnect retain each original but resume at most three',()=>{
 const {w,now,owner,live,draw}=setup(),p=w.profiles[owner.key];
 for(let n=0;n<3;n++)assert.ok(draw().guardSummoned);
 // Inject old deployment live excess to exercise the presence migration.
 const exemplar=live()[0],copy=structuredClone(exemplar);
 const {monster:extra}=spawnGmTestMonster(w,owner.position,now);
 Object.assign(extra,{paper:copy.paper,paperBrain:copy.paperBrain,name:'legacy fourth',level:7,xp:13,hp:101});
 assert.equal(live().length,4);
 assert.equal(reconcileGuardPresence(w,[owner],now+1),true);
 assert.equal(live().length,3);
 const original=p.guardStorage.find(g=>g.id===extra.id);
 assert.equal(original.name,'legacy fourth');assert.equal(original.xp,13);assert.equal(original.hp,101);assert.deepEqual(original.paper,copy.paper);
 assert.equal(original.resumeOnReturn,undefined);
 const ids=live().map(m=>m.id).sort();
 reconcileGuardPresence(w,[],now+2);
 assert.equal(live().length,0);assert.equal(p.guardStorage.length,4);
 // Persist/restore also handles pre-cap saves with a fourth pending record.
 original.resumeOnReturn=true;
 const persisted=forkCombatWorld(encodeCombatWorld(w)),after=persisted.profiles[owner.key];
 // Auto resume first three, never discard the fourth.
 assert.equal(reconcileGuardPresence(persisted,[owner],now+3),true);
 assert.equal(live(persisted).length,3);assert.equal(after.guardStorage.length,1);
 assert.equal(after.guardResumePending,undefined);assert.equal(after.guardStorage[0].resumeOnReturn,undefined);
 assert.deepEqual([...live(persisted).map(m=>m.id),after.guardStorage[0].id].sort(),[...ids,extra.id].sort());
 assert.equal(reconcileGuardPresence(persisted,[owner],now+4),false);
});
test('three identical guards separate on spawn, idle, legacy overlap and moving-owner route',()=>{
 const {now,owner,live,draw,tick}=setup();
 // Same timestamp, RNG, scale, path and score: all three have identical
 // combat movement traits, as in the reported overlapping companions.
 for(let n=0;n<3;n++)assert.ok(draw(owner,now,1).guardSummoned);
 const guards=live();assert.equal(new Set(guards.map(g=>g.paperBrain.pace)).size,1);
 assert.ok(minimumPairDistance(guards)>3,minimumPairDistance(guards));
 for(const g of guards)g.position=[3.5,0,0]; // previous deployment stack
 let independentIdle=false,hadRest=false;
 for(let t=100;t<=18000;t+=100){
  tick(t);
  if(t>=4000)assert.ok(minimumPairDistance(guards)>2.5,'stacked again at '+t+': '+minimumPairDistance(guards));
  if(guards.some(g=>g.patrolling)&&guards.some(g=>!g.moving))independentIdle=true;
  if(guards.every(g=>!g.moving))hadRest=true;
  if(t===6500)owner.position=[8,0,0];
  if(t===11000)owner.position=[8,0,8];
 }
 assert.ok(independentIdle);assert.ok(hadRest);
 for(const g of guards)assert.ok(distance(g,owner)<6,'did not follow owner');
});
test('large companions also hold different positions near one owner',()=>{
 const {now,owner,draw,live,tick}=setup();
 for(let n=0;n<3;n++)assert.ok(draw(owner,now,2).guardSummoned);
 const guards=live();
 assert.ok(minimumPairDistance(guards)>7,minimumPairDistance(guards));
 for(let t=100;t<=8000;t+=100){
  tick(t);if(t===4000)owner.position=[7,0,0];
  assert.ok(minimumPairDistance(guards)>4.8,t+': '+minimumPairDistance(guards));
 }
});
