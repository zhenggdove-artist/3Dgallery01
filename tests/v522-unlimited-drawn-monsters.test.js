import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,worldView,tickWildDrawingSpawns,createMonsterSpatialIndex} from '../src/shared/temple-rules.js';
import {insideArena,insideArtSanctuary,distance2d} from '../src/shared/arena.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';
const now=20_000_000;
function fixture(){
 const world=createInitialWorld(now);
 const gm={key:'gm',name:'GM',role:'fighter',admin:true,position:[0,0,0],color:'#ffffff'};
 const author={...gm,admin:false,key:'author',name:'Artist',position:[0,0,0]};
 for(const a of [gm,author])ensureProfile(world,a.key,a.name,a.color,now,a.admin);
 const action=(actor,action,fields={},w=world,at=now)=>applyAction(w,actor,{action,...fields},{now:at,actors:[gm,author],rng:()=>.45});
 const drawing=(i,boss=false,w=world)=>action(author,boss?'redeem-boss-scroll':'redeem-monster-scroll',{
  media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:'Artwork '+i,wild:true,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1}},w);
 return {world,gm,author,action,drawing};
}
test('102 unique designs, 51 bosses and 51 wilds, no former 12-enabled or 96-authored cap; exact pending originals survive recall/enable/reload',()=>{
 const {world,gm,author,action,drawing}=fixture();
 const profile=world.profiles[author.key];profile.monsterScrolls=54;profile.bossScrolls=51;
 // Block all nearby spawn sites, exercising the existing queue instead of
 // creating artificial off-map or overlapping creatures just to satisfy a count.
 world.structures=[{id:'blocker',kind:'house',gmHouse:true,hp:300,position:[0,0,0],house:{width:24,depth:24,height:6}}];
 for(let i=0;i<102;i++){
  const result=drawing(i,i%2===0);assert.ok(result.wildSpawnId,result.error);
  assert.equal(result.monsterId,undefined);
 }
 assert.equal(world.wildMonsterSpawns.length,102);
 assert.equal(world.wildMonsterSpawns.filter(e=>e.enabled).length,102);
 assert.equal(world.wildMonsterSpawns.filter(e=>e.boss).length,51);
 assert.equal(profile.bossScrolls,0);assert.equal(profile.monsterScrolls,3);
 const saved=structuredClone(world.wildMonsterSpawns);
 let copy=forkCombatWorld(encodeCombatWorld(world));
 assert.deepEqual(copy.wildMonsterSpawns,saved);
 const id=saved[0].id;
 assert.ok(!action(gm,'gm-wild-monster-recall',{id},copy).error);
 assert.equal(copy.wildMonsterSpawns[0].enabled,false);
 assert.ok(!action(gm,'gm-wild-monster-settings',{id,enabled:true,respawnSeconds:10},copy).error);
 assert.equal(copy.wildMonsterSpawns.filter(e=>e.enabled).length,102);
 assert.equal(worldView(copy,gm.key,now).profile.wildMonsterSpawns.length,102);
 assert.equal(worldView(copy,author.key,now).profile.wildMonsterSpawns,undefined);
 // The unrelated three active guardian limit is unchanged.
 copy.structures=[];
 copy.profiles[author.key].monsterScrolls=4;
 for(let i=0;i<4;i++){
  const result=action(author,'redeem-monster-scroll',{media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:'Guard '+i,wild:false,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1}},copy);
  assert.ok(result.monsterId,result.error);if(i===3)assert.equal(result.guardStored,true);
 }
 assert.equal(copy.monsters.filter(m=>m.active&&m.paperBrain?.owner===author.key).length,3);
 assert.equal(copy.profiles[author.key].guardStorage.length,1);
});
test('due respawns are searched in bounded fair batches above the old cap; disabled entries and private author placement remain intact',()=>{
 const {world,gm,author,action,drawing}=fixture();
 world.profiles[author.key].monsterScrolls=54;world.profiles[author.key].bossScrolls=51;
 world.structures=[{id:'blocker',kind:'house',gmHouse:true,hp:300,position:[0,0,0],house:{width:24,depth:24,height:6}}];
 for(let i=0;i<102;i++)assert.ok(drawing(i,i%2===0).wildSpawnId);
 // One entire scan window of disabled rows cannot starve later due records.
 // These are persisted, previously defeated originals, not duplicate spawns.
 const seeds=world.wildMonsterSpawns;
 for(let i=0;i<130;i++)seeds.unshift({...structuredClone(seeds.at(-1)),id:'disabled-'+i,enabled:false,nextSpawnAt:0});
 for(const e of seeds)if(e.enabled){e.generation=1;e.nextSpawnAt=now;delete e.initialWildAuthor;delete e.initialBossAuthor;}
 world.structures=[];
 let copy=forkCombatWorld(encodeCombatWorld(world)),peak=0;
 for(let i=0;i<300&&copy.monsters.filter(m=>m.active&&m.wildSpawnId).length<102;i++){
  const before=copy.monsters.length;tickWildDrawingSpawns(copy,now+i*5000,()=>.45,[author]);
  peak=Math.max(peak,copy.monsters.length-before);assert.ok(copy.monsters.length-before<=2,'at most two actual placement searches per tick');
  if(i===2)copy=forkCombatWorld(encodeCombatWorld(copy));
 }
 const active=copy.monsters.filter(m=>m.active&&m.wildSpawnId);
 assert.equal(active.length,102,'all eligible non-overlapping respawns eventually succeed');
 assert.equal(peak,2);
 assert.equal(active.filter(m=>m.boss).length,51);
 assert.equal(active.filter(m=>!m.boss).length,51);
 assert.equal(new Set(active.map(m=>m.wildSpawnId)).size,102);
 for(const m of active){assert.ok(insideArena(m.position)&&!insideArtSanctuary(m.position));assert.ok(!m.wildSpawnId.startsWith('disabled-'));}
 for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++)assert.ok(distance2d(active[i].position,active[j].position)>7,'no overlapping respawns');
 assert.equal(copy.wildMonsterSpawns.filter(e=>e.enabled===false).length,130);
 assert.equal(Object.keys(worldView(copy,author.key,now).paperRigs).length,102,'no public render projection count cap');
 // Existing enabled populations no longer block a GM revive/re-enable.
 const id=active[0].wildSpawnId,entry=copy.wildMonsterSpawns.find(e=>e.id===id);
 assert.ok(!action(gm,'gm-wild-monster-recall',{id},copy).error);
 assert.ok(!action(gm,'gm-wild-monster-settings',{id,enabled:true,respawnSeconds:10},copy).error);
 assert.ok(action(gm,'gm-wild-monster-respawn',{id},copy).monsterId);
 assert.equal(copy.monsters.filter(m=>m.wildSpawnId===id).length,1);
 assert.equal(entry.enabled,true);
});
test('spatial broad phase never misses a peer within swept spacing or its patrol target; updates moved/removed peers',()=>{
 const mobs=Array.from({length:500},(_,i)=>({id:i,active:true,bodyRadius:2.52,position:[Math.sin(i*13)*230,0,Math.cos(i*37)*220],patrolTarget:[Math.sin(i*41)*230,0,Math.cos(i*19)*230]}));
 const index=createMonsterSpatialIndex({monsters:mobs});
 let queries=0,candidates=0;
 for(let i=0;i<1000;i++){
  const from=[Math.sin(i*23)*200,0,Math.cos(i*11)*200],to=[from[0]+Math.cos(i)*4,0,from[2]+Math.sin(i)*4],gap=7+i%5;
  const peers=index.sweep(from,to,gap);
  for(const m of mobs){
   const dx=to[0]-from[0],dz=to[2]-from[2],l=dx*dx+dz*dz;
   const t=l?Math.max(0,Math.min(1,((m.position[0]-from[0])*dx+(m.position[2]-from[2])*dz)/l)):0;
   if(Math.hypot(m.position[0]-from[0]-t*dx,m.position[2]-from[2]-t*dz)<gap||distance2d(m.patrolTarget,to)<gap)assert.ok(peers.has(m),'no missed exact blocker');
  }
  queries++;candidates+=peers.size;
 }
 assert.ok(candidates<queries*mobs.length/20,'at least 95% fewer distant peers examined in this deterministic fixture');
 const mob=mobs[0];mob.position=[0,0,0];mob.patrolTarget=[2,0,2];index.update(mob);
 assert.ok(index.near([0,0,0],1).has(mob));
 mob.active=false;index.update(mob);assert.ok(!index.near([0,0,0],1).has(mob));
});
