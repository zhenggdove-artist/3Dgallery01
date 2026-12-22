import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,reconcileGuardPresence,worldView} from '../src/shared/temple-rules.js';
import {MAX_GM_TEST_MONSTERS,spawnGmTestMonster} from '../src/shared/monster-pack.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';
import {TempleNetwork} from '../src/network.js';
const now=20000000;
function scene(){
 const w=createInitialWorld(now);
 const actors=Array.from({length:5},(_,i)=>({key:'user:'+i,name:'Artist '+i,role:'fighter',color:'#123456',position:[70+i*3,0,0]}));
 for(const a of actors)ensureProfile(w,a.key,a.name,a.color,now).monsterScrolls=8;
 const draw=(a)=>applyAction(w,a,{action:'redeem-monster-scroll',media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:'Guardian',quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1}},{now,actors,rng:()=>.5});
 const act=(a,action,id,other={})=>applyAction(w,a,{action,guardId:id,...other},{now,actors});
 const rows=a=>worldView(w,a.key,now).profile.guards||[];
 const ids=a=>rows(a).map(g=>g.id);
 return {w,actors,draw,act,rows,ids};
}
test('legacy order is captured once, stable across equip, stow, listing, purchase, logout and persisted reconnect',()=>{
 const {w,actors:[a,b],draw,act,rows,ids}=scene();
 for(let i=0;i<5;i++)assert.ok(draw(a).monsterId);
 const p=w.profiles[a.key];
 delete p.guardBagOrder; // simulate a pre-V474 save which mixed packed and live rows.
 const before=ids(a),live=rows(a).find(g=>g.equipped),stored=rows(a).find(g=>!g.equipped);
 const original=w.monsters.find(m=>m.id===live.id);
 assert.ok(act(a,'guard-stow',live.id).guardId);
 assert.deepEqual(ids(a),before);
 assert.ok(act(a,'guard-equip',stored.id).guardId);assert.deepEqual(ids(a),before);
 assert.ok(act(a,'guard-stow',stored.id).guardId);
 assert.ok(act(a,'guard-equip',live.id).guardId);
 assert.deepEqual(ids(a),before);
 assert.equal(w.monsters.find(m=>m.id===live.id).paper.media,original.paper.media);
 assert.equal(w.monsters.find(m=>m.id===live.id).level,original.level);
 assert.ok(act(a,'artist-list',live.id,{price:25}).artistListedGuardId);
 const offer=w.guardOffers.find(o=>o.id===live.id);
 w.profiles[b.key].wallet=100;
 assert.ok(draw(b).guardSummoned);
 const priorBuyer=ids(b);
 const purchased=act(b,'artist-buy',live.id,{price:25,token:offer.token});
 assert.ok(purchased.artistPurchasedGuardId,purchased.error);
 assert.deepEqual(ids(a),before);assert.deepEqual(ids(b),[...priorBuyer,purchased.artistPurchasedGuardId]);
 reconcileGuardPresence(w,[b],now+1);
 assert.deepEqual(ids(a),before);assert.ok(rows(a).every(g=>!g.equipped));
 const restored=forkCombatWorld(encodeCombatWorld(w));
 reconcileGuardPresence(restored,[a,b],now+2);
 const after=worldView(restored,a.key,now+2).profile.guards;
 assert.deepEqual(after.map(g=>g.id),before);assert.equal(after.filter(g=>g.equipped).length,3);
});
test('guardians are per-player capped at three, independent of unrelated GM test limit',()=>{
 const {w,actors,draw,act,rows,ids}=scene();
 for(let i=0;i<MAX_GM_TEST_MONSTERS;i++)assert.ok(spawnGmTestMonster(w,[75,0,0],now).monster);
 assert.match(spawnGmTestMonster(w,[75,0,0],now).error,/limit/);
 for(const a of actors)for(let i=0;i<3;i++)assert.ok(draw(a).guardSummoned);
 assert.equal(w.monsters.filter(m=>m.paperBrain?.owner&&m.active).length,15);
 assert.match(spawnGmTestMonster(w,[75,0,0],now).error,/limit/);
 const a=actors[0],stored=draw(a);
 assert.ok(stored.guardStored);assert.match(act(a,'guard-equip',stored.monsterId).error,/up to 3/);
 const order=ids(a);assert.ok(act(a,'guard-stow',rows(a).find(g=>g.equipped).id).guardId);
 assert.ok(act(a,'guard-equip',stored.monsterId).guardId);
 assert.deepEqual(ids(a),order);assert.equal(rows(a).filter(g=>g.equipped).length,3);
});
globalThis.WebSocket??={OPEN:1};
test('equip and stow use negotiated compact transport; older server still uses HTTP without replay',async()=>{
 const n=new TempleNetwork({backendUrl:'https://example.invalid'}),packets=[],calls=[];
 n.socket={readyState:1,send:s=>packets.push(JSON.parse(s))};
 n.fastActionsV087=true;n.wireWorld={revision:9};
 n.request=async(path,options)=>{calls.push({path,body:options.body});return {ok:true,world:{revision:9}};};
 await n.action('guard-equip',{guardId:'a'});assert.equal(calls.length,1);assert.equal(packets.length,0);
 n.guardFastV474=true;
 for(const action of ['guard-equip','guard-stow']){
  const promise=n.action(action,{guardId:'a'}),packet=packets.at(-1);
  assert.equal(packet.data.action,action);assert.equal(packet.data.fastActionV087,true);
  n.resolveCombatSocket(n.socket,{requestId:packet.data.requestId,status:200,result:{ok:true,guardId:'a',worldRevision:9}});
  assert.equal((await promise).worldRevision,9);
 }
 assert.equal(calls.length,1);assert.equal(n.combatPending.size,0);
});
