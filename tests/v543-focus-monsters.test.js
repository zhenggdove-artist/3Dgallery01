import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,tickWorld,advanceCombatContacts,damagePlayer,worldView} from '../src/shared/temple-rules.js';
import {distance2d,insideArtSanctuary} from '../src/shared/arena.js';

function fixture(position=[110,0,0]){
 const now=20_000_000,w=createInitialWorld(now),author={key:'p',name:'Painter',color:'#fff',role:'fighter',admin:false,position:[...position],rotation:0},other={...author,key:'q',name:'Other',position:[110,0,5]};
 for(const a of [author,other]){const p=ensureProfile(w,a.key,a.name,a.color,now,false);p.spawnProtectedUntil=0;p.monsterScrolls=3;p.bossScrolls=3;p.inventory.push('ember-1');p.equipment.weapon='ember-1';}
 const p=w.profiles.p,q=w.profiles.q,events=[];
 const action=(actor,action,args={},t=0)=>applyAction(w,actor,{action,...args},{now:now+t,actors:[author,other],rng:()=>.45});
 const draw=(wild,boss=false)=>{const result=action(author,boss?'redeem-boss-scroll':'redeem-monster-scroll',{media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:boss?'Boss':wild?'Wild':'Guardian',wild,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1}});assert.ok(result.monsterId,result.error||result.notice);return w.monsters.find(m=>m.id===result.monsterId);};
 const tick=(t,actors=[author,other])=>tickWorld(w,{now:now+t,actors,activeFighters:actors.length,rng:()=>.65,emitPaperAttack:e=>events.push(e)});
 return {w,author,other,p,q,now,action,draw,tick,events};
}
test('new Focus guardians follow their living owner both inside and outside art sanctuary, without attacks',()=>{
 for(const start of [[0,0,0],[110,0,0]]){
  const {w,author,other,p,action,draw,tick,events}=fixture(start);
  assert.equal(action(author,'focus-mode',{enabled:true}).focusMode,true);
  const guards=[draw(false),draw(false),draw(false)],first=guards.map(m=>[...m.position]);
  author.position=[start[0],0,start[2]+16];other.position=[start[0]+1,0,start[2]+16];
  for(let t=500;t<=6500;t+=500)tick(t);
  for(let i=0;i<guards.length;i++){
   const m=guards[i];assert.ok(distance2d(m.position,first[i])>6,'guardian follows rather than freezes');
   assert.ok(distance2d(m.position,author.position)<8);assert.equal(m.hp,m.maxHp);assert.equal(m.skills.length,0);
   assert.equal(events.some(e=>e.owner==='paper:'+m.id&&!e.stop),false);
  }
  assert.ok(action(author,'guard-command-attack',{},7000).error);
  assert.equal(p.focusMode,true);
 }
});
test('Focus protection excludes owned guards from real projectile and status hits; normal damage resumes on exit',()=>{
 const {w,author,other,action,draw,tick,now}=fixture();
 const m=draw(false);m.position=[110,0,4];other.position=[110,0,0];author.position=[110,0,9];
 // Freeze and a pre-existing damaging effect cannot pin a protected companion.
 m.effects={freeze:{owner:other.key,until:now+10000},burn:{owner:other.key,power:2,until:now+10000,next:now+500}};
 m.tidePush={time:now,durationMs:2000,vector:[1,0,0],distance:10,progress:0};
 const hp=m.hp;action(author,'focus-mode',{enabled:true},100);
 assert.equal(m.effects,undefined);assert.equal(m.tidePush,undefined);assert.equal(worldView(w,other.key,now+100).monsters.find(v=>v.id===m.id).focusProtected,true);
 const shot=action(other,'attack',{direction:[0,0,1]},1000);assert.ok(shot.attackEvent,shot.error);
 for(let t=1000;t<=1800;t+=100)advanceCombatContacts(w,[author,other],now+t,()=>.45);
 assert.equal(m.hp,hp);assert.equal(m.lastHitAt,undefined);assert.equal(m.effects,undefined);
 assert.equal(action(author,'focus-mode',{enabled:false},2500).focusMode,false);assert.equal(worldView(w,other.key,now+2500).monsters.find(v=>v.id===m.id).focusProtected,undefined);
 const shot2=action(other,'attack',{direction:[0,0,1]},3000);assert.ok(shot2.attackEvent,shot2.error);
 for(let t=3000;t<=3800;t+=100)advanceCombatContacts(w,[author,other],now+t,()=>.45);
 assert.ok(m.hp<hp,'normal guardian damage resumes');
});
test('entering Focus cancels active guardian casts, locks, offensive statuses and queued contact before next tick',()=>{
 const {w,author,other,q,now,action,draw}=fixture();
 const m=draw(false),owner='paper:'+m.id;
 m.paperBrain.channel='prism-1';m.paperBrain.until=now+2000;m.paperBrain.commandMode='attack';m.paperBrain.commandLockedTarget=other.key;
 w.persistentAttacks=[{owner,kind:'projectile'},{owner:other.key,kind:'projectile'}];
 w.prismLocks={[owner]:{targetKey:other.key}};w.tidalLocks={[owner]:{targets:[]}};
 q.effects={burn:{owner,drawnOwner:author.key,until:now+3000,next:now+500,power:10},slow:{owner:'other',until:now+3000}};
 const result=action(author,'focus-mode',{enabled:true},100);
 assert.deepEqual(result.guardStops,[{owner,time:now+100,stop:true}]);
 assert.equal(m.paperBrain.channel,null);assert.equal(m.paperBrain.commandMode,'back');
 assert.equal(w.prismLocks[owner],undefined);assert.equal(w.tidalLocks[owner],undefined);
 assert.equal(q.effects.burn,undefined);assert.ok(q.effects.slow);
 assert.deepEqual(w.persistentAttacks,[{owner:other.key,kind:'projectile'}]);
 const hp=q.hp;assert.equal(damagePlayer(w,null,other,50,now+200,'status',other.position,'normal',null,false,false,false,true,owner,author.key).immune,true);assert.equal(q.hp,hp);
});
for(const boss of [false,true])test((boss?'Focus-drawn BOSS':'Focus-drawn wild')+' leaves sanctuary on foot and attacks non-Focus players only',()=>{
 const {w,author,other,p,q,action,draw,tick,events}=fixture([45,0,0]);
 action(author,'focus-mode',{enabled:true});
 const m=draw(true,boss);assert.equal(m.paperBrain.owner,undefined);
 let t=500;
 for(;t<30000&&insideArtSanctuary(m.position);t+=500){
  const prev=[...m.position];tick(t,[author]);assert.ok(distance2d(prev,m.position)<=1.60001);assert.ok(!events.some(e=>e.owner==='paper:'+m.id&&!e.stop));
 }
 assert.equal(insideArtSanctuary(m.position),false,'exits art sanctuary even when only Focus author is online');
 author.position=[m.position[0]+1,0,m.position[2]];
 other.position=[m.position[0]+3,0,m.position[2]];
 const hp=p.hp,otherHp=q.hp;
 // Isolate this exact hostile drawing from unrelated roaming NPCs.
 w.monster.active=false;w.monster.nextSpawnAt=w.monster.spawnedAt+1e9;
 for(const native of w.monsters)if(native!==m&&!native.gmTest){native.position=[-100,0,0];native.patrolTarget=null;native.aggroTarget=null;native.skills=[];}
 assert.equal(worldView(w,other.key).monsters.find(v=>v.id===m.id).focusProtected,undefined);
 // Force a deterministic ordinary attack in the actual AI after the
 // authentic creation/exit path (BOSS retains its three-slot cast).
 m.paperBrain.skills=boss?['ember-1','ember-1','ember-1']:['swipe'];
 m.nextAttackAt=0;
 for(let end=t+12000;t<=end;t+=250){tick(t);if(q.hp<otherHp)break;}
 assert.equal(p.hp,hp);assert.ok(q.hp<otherHp,'non-Focus fighter is attacked');assert.ok(m.attackCount>0,'the selected drawing actually attacked');
});
