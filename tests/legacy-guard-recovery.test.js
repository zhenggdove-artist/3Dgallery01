import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readLegacyGuardRecovery,legacyGuardRecoveryStatus} from '../cloudflare/legacy-guard-recovery.js';
import {applyAction,createInitialWorld,ensureProfile,migrateWorld} from '../src/shared/temple-rules.js';

const now=200_000,ownerKey='firebase:test:creator',id='a1234567-abcd-1234-abcd-123456789abc',media='b1234567-abcd-1234-abcd-123456789abc',name='Test original';
function fixture(){
 const gm={key:'gm',name:'GM',role:'fighter',admin:true,position:[80,0,0]},player={key:ownerKey,name:'Test painter',role:'fighter',admin:false,position:[81,0,0]};
 const w=createInitialWorld(now);
 for(const a of [gm,player])ensureProfile(w,a.key,a.name,'#ffffff',now,a.admin);
 const data={version:1,records:[{ownerKey,monster:{id,name,gmTest:true,active:true,level:8,xp:15,hp:433,maxHp:490,damage:13.5,paper:{media,quad:true,pivots:'80'.repeat(16),bounds:'0000ffff'.repeat(8),sx:.8,sy:1.2},paperBrain:{skills:['swipe','prism-1','basic:tide-1','charge-test','black-cat'],cursor:3,pace:1.06,drive:72,path:'flank'}}}]};
 const binding=()=>JSON.stringify(data),atlasOwner=m=>m===media?ownerKey:null,input={action:'gm-staged-drawn-monster-return',id,expectedMonsterName:name,expectedOwnerName:player.name};
 function ctx(world,lookup=atlasOwner){
  return {now,stagedLegacyGuard:k=>{
   const entry=readLegacyGuardRecovery(binding()).find(x=>x.monster.id===k);
   return entry&&{entry,status:legacyGuardRecoveryStatus(world,entry,lookup)};
  }};
 }
 return {w,gm,player,data,binding,atlasOwner,input,ctx};
}
test('only exact privately staged legacy records match the authenticated author and restore once',()=>{
 const {w,gm,player,data,input,ctx}=fixture(),m=data.records[0].monster;
 assert.equal(applyAction(w,player,input,ctx(w)).error,'GM only');
 assert.equal(applyAction(w,{...gm,admin:false},input,ctx(w)).error,'GM only');
 assert.ok(applyAction(w,gm,{...input,id:'unlisted',monster:m},{now}).error);
 assert.ok(applyAction(w,gm,input,ctx(w,()=>gm.key)).error);
 assert.ok(applyAction(w,gm,{...input,expectedOwnerName:'Different account'},ctx(w)).error);
 w.monsters.push({...m});assert.ok(applyAction(w,gm,input,ctx(w)).error);w.monsters.pop();
 assert.ok(!w.profiles[ownerKey].guardStorage?.length);
 assert.equal(applyAction(w,gm,{...input,monster:{damage:9999}},ctx(w)).guardId,id);
 const [p]=w.profiles[ownerKey].guardStorage;
 for(const k of ['id','name','level','xp','hp','maxHp','damage','paper'])assert.deepEqual(p[k],m[k],k);
 for(const k of ['skills','cursor','pace','drive','path'])assert.deepEqual(p.paperBrain[k],m.paperBrain[k],k);
 assert.equal(p.readyAt,0);assert.equal(w.monsters.some(v=>v.id===id),false);
 // Consumption survives durable reload even if an operator later removes the BAG copy.
 delete w.profiles[ownerKey].guardStorage;
 const loaded=migrateWorld(JSON.parse(JSON.stringify(w)),now+1);
 assert.match(applyAction(loaded,gm,input,ctx(loaded)).error,/已歸還/);
 assert.ok(!loaded.profiles[ownerKey].guardStorage?.length);
});
test('staged recovery validates original shape and leaves an old recorded cooldown expired',()=>{
 const {w,gm,player,data,input,ctx,binding}=fixture(),entry=data.records[0];
 assert.equal(readLegacyGuardRecovery(binding()).length,1);
 assert.deepEqual(readLegacyGuardRecovery('bad-json'),[]);
 data.records.push(structuredClone(entry));assert.deepEqual(readLegacyGuardRecovery(binding()),[]);data.records.pop();
 entry.monster.wildSpawnId='managed';assert.deepEqual(readLegacyGuardRecovery(binding()),[]);delete entry.monster.wildSpawnId;
 Object.assign(entry.monster,{active:false,hp:0,defeatedAt:100_000,lastHitAt:100_000});
 assert.equal(applyAction(w,gm,input,ctx(w)).guardId,id);
 const [p]=w.profiles[ownerKey].guardStorage;
 assert.equal(p.readyAt,160_000);
 assert.equal(applyAction(w,player,{action:'guard-equip',guardId:id},{now}).guardId,id);
 assert.equal(w.monsters.find(m=>m.id===id).hp,entry.monster.maxHp);
});
test('Worker staging uses existing GM presence and current atlas ownership, not request JSON',()=>{
 const worker=readFileSync(new URL('../cloudflare/worker.js',import.meta.url),'utf8');
 const presence=worker.slice(worker.indexOf('  gmPresence(session){'),worker.indexOf('  roster(){'));
 assert.match(presence,/admin!==true/);
 assert.match(presence,/legacyGuardRecoveryStatus\(world,entry/);
 assert.doesNotMatch(presence,/return json\(\{[^\n]*(ownerKey|paperBrain)/);
 assert.match(worker,/this\.env\.TEMPLE_LEGACY_GUARD_RECOVERY_V1/);
 assert.match(worker,/SELECT owner FROM plant_media WHERE id=\?/);
 assert.match(worker,/actor\.admin&&body\.action==='gm-staged-drawn-monster-return'/);
});
