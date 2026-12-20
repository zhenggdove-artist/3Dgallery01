import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {initializeArtworkComments,initializeMonsterComments,monsterCommentsApi} from '../cloudflare/artwork-comments.js';
import {createInitialWorld,ensureProfile,applyAction,awardGuardXp,guardDetails,reconcileGuardPresence} from '../src/shared/temple-rules.js';
import {levelXpRequired} from '../src/shared/player-stats.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';
import {combatRows,writeCombatDelta,restoreCombatOverlay} from '../cloudflare/combat-persistence.js';

function fixture(t){
 const now=20000000,w=createInitialWorld(now);
 const alice={key:'user:alice',name:'Alice',color:'#123456',role:'fighter',position:[0,0,0]},bob={...alice,key:'user:bob',name:'Bob'};
 ensureProfile(w,alice.key,alice.name,alice.color,now).monsterScrolls=1;
 ensureProfile(w,bob.key,bob.name,bob.color,now);
 const draw=applyAction(w,alice,{action:'redeem-monster-scroll',media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:'Ink',quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1,path:'direct'}},{now,actors:[alice,bob],rng:()=>.5});
 assert.ok(draw.guardSummoned);
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const sql={exec(q,...args){const stmt=db.prepare(q);const rows=stmt.all(...args);return {toArray:()=>rows};}};
 initializeArtworkComments(sql);initializeMonsterComments(sql);initializeMonsterComments(sql);
 db.exec('CREATE TABLE combat_world_overlay (key TEXT PRIMARY KEY,payload TEXT)');
 const base=JSON.stringify(w);let current=w,rows=combatRows(w,encodeCombatWorld(w),true),broadcasts=0;
 const room={sql,combatStateCache:encodeCombatWorld(w),consumeRate:()=>true,readWorld:()=>current,combatWorld:()=>forkCombatWorld(room.combatStateCache),
  ctx:{storage:{transactionSync(fn){db.exec('BEGIN');try{fn();db.exec('COMMIT');}catch(err){db.exec('ROLLBACK');throw err;}}}},
  saveCombat(world,encoded,next){writeCombatDelta(sql,rows,next);},installCombat(world,encoded,next){current=world;room.combatStateCache=encoded;rows=next;},broadcastWorld(){broadcasts++;}};
 const url=new URL('https://example.test/api/monster-comments?id='+draw.monsterId);
 const call=(body,who=bob,target=url)=>monsterCommentsApi(room,new Request(target,{method:body?'POST':'GET',...(body?{body:JSON.stringify(body)}:{})}),{profile_key:who.key},target);
 const monster=()=>current.monsters.find(m=>m.id===draw.monsterId);
 return {now,alice,bob,room,db,call,url,monster,id:draw.monsterId,current:()=>current,broadcasts:()=>broadcasts,
  restored:()=>restoreCombatOverlay(JSON.parse(base),db.prepare('SELECT key,payload FROM combat_world_overlay').all())};
}

test('authenticated other-player comments increment only that monster’s permanent max HP once per submitted request',async t=>{
 const {alice,bob,room,db,call,monster,restored,broadcasts,url}=fixture(t);
 const hp=monster().maxHp,requestId=crypto.randomUUID();
 assert.equal((await call({text:'self review',requestId},alice)).status,404);
 assert.equal((await call({text:'',requestId})).status,400);
 assert.equal((await call({text:'x'.repeat(501),requestId})).status,400);
 assert.equal((await call({text:'spurious',requestId:'fake'})).status,400);
 assert.equal((await call({text:'not a monster',requestId},bob,new URL('https://example.test/api/monster-comments?id=platform-01'))).status,404);
 const first=await (await call({text:'<b>Nice linework</b>',requestId,author:'spoof',hpAdded:999})).json();
 assert.equal(first.comment.author,'Bob');assert.equal(first.count,1);assert.equal(first.hpAdded,10);assert.equal(monster().maxHp,hp+10);
 const retry=await (await call({text:'<b>Nice linework</b>',requestId})).json();
 assert.equal(retry.replayed,true);assert.equal(retry.comment.id,first.comment.id);assert.equal(monster().maxHp,hp+10);
 assert.equal((await call({text:'other text',requestId})).status,409);
 const second=await (await call({text:'Another review',requestId:crypto.randomUUID()})).json();
 assert.equal(second.count,2);assert.equal(monster().maxHp,hp+20);assert.equal(monster().hp,hp+20);assert.equal(broadcasts(),2);
 const got=await (await call()).json();assert.equal(got.count,2);assert.equal(got.maxHp,hp+20);assert.equal(got.comments.length,2);assert.equal(got.comments.find(v=>v.id===first.comment.id).text,'<b>Nice linework</b>');
 assert.ok(got.comments.every(c=>!('reviewer' in c)&&!('requestId' in c)));assert.equal(db.prepare('SELECT COUNT(*) AS n FROM artwork_credits').get().n,0);
 assert.equal(restored().monsters.find(m=>m.id===monster().id).maxHp,hp+20);
 // Simulate an atomic persistence failure; no comment or HP is committed.
 const save=room.saveCombat;room.saveCombat=()=>{throw Error('simulated persistence failure');};
 await assert.rejects(call({text:'will roll back',requestId:crypto.randomUUID()}),/simulated persistence failure/);
 room.saveCombat=save;assert.equal(db.prepare('SELECT COUNT(*) AS n FROM monster_comments').get().n,2);assert.equal(monster().maxHp,hp+20);
 room.consumeRate=()=>false;assert.equal((await call()).status,429);
});

test('review HP survives level up, stow, resummon and offline return; closed targets retain their comments',async t=>{
 const {alice,bob,now,call,monster,id,current}=fixture(t),hp=monster().maxHp;
 const posted=await call({text:'first',requestId:crypto.randomUUID()});assert.equal(posted.status,200);
 const w=current(),m=monster(),level=m.level;
 awardGuardXp(w,m,levelXpRequired(level),now);
 assert.equal(m.maxHp,hp+30);
 const act=(action,at=now)=>applyAction(w,alice,{action,guardId:id},{now:at,actors:[alice,bob]});
 assert.equal(act('guard-stow').guardId,id);assert.equal(guardDetails(w,alice.key,id).maxHp,hp+30);assert.equal((await call()).status,404);
 assert.equal(act('guard-equip').guardId,id);assert.equal(monster().maxHp,hp+30);
 reconcileGuardPresence(w,[],now+1);assert.equal(w.monsters.some(m=>m.id===id),false);
 reconcileGuardPresence(w,[alice],now+2);assert.equal(monster().maxHp,hp+30);
 assert.equal((await (await call()).json()).count,1);
});
