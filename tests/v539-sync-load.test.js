import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createWorldPatch,applyWorldPatch} from '../src/shared/world-patch.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';
import {combatRows} from '../cloudflare/combat-persistence.js';
import {initializeArtMedia,artworkRenderInfo,artworkRenderInfoBatch} from '../cloudflare/art-media.js';

test('negotiated monster patches preserve full semantics, order, delete fields, and legacy compatibility',()=>{
 const monsters=Array.from({length:120},(_,i)=>({id:'m'+i,position:[i,0,1],active:true,name:'Artist-drawn monster '+i,hp:200,maxHp:300,bodyRadius:2.5,bodyHeight:6,level:12,artistName:'Artist '+i,model:'art-master',skills:[],effects:{slow:{until:100,power:.2}},drawn:true,gmTest:true,patrolTarget:[1,0,2],nextAttackAt:5000}));
 const previous={revision:7,serverTime:100,monsters,cityDamage:{},profile:{hp:3}},next=structuredClone(previous);next.revision++;next.serverTime=200;
 for(let i=0;i<next.monsters.length;i++)next.monsters[i].position[2]+=1;
 delete next.monsters[0].effects;next.monsters.splice(10,1);next.monsters.unshift({id:'new',hp:22});next.monsters.reverse();
 const legacy=createWorldPatch(previous,next),compact=createWorldPatch(previous,next,false,undefined,false,false,true);
 assert.deepEqual(applyWorldPatch(previous,legacy),next);assert.deepEqual(applyWorldPatch(previous,compact),next);
 assert.ok(JSON.stringify(compact).length<JSON.stringify(legacy).length*.5);
 assert.equal(compact.fields.monsters,undefined);assert.equal(compact.monsterChanges.remove[0],'m10');
 console.log('MONSTER_WIRE_BYTES',JSON.stringify(legacy).length,JSON.stringify(compact).length);
 const invalid={...next,monsters:[{id:'x'},{id:'x'}]};assert.deepEqual(applyWorldPatch(previous,createWorldPatch(previous,invalid,false,undefined,false,false,true)),invalid);
});
test('combat journal reuses canonical dynamic serialization without changing durable row data',()=>{
 const world={revision:1,profiles:{p:{key:'p',inventory:['a'],hp:20}},monsters:Array.from({length:100},(_,i)=>({id:'m'+i,paper:{media:'id',bones:Array(20).fill([1,2,3])},position:[i,0,0]})),wildMonsterSpawns:[{id:'x',enabled:true}],cityDamage:{a:{hp:10}},customArtworks:[{id:'a'}]};
 const encoded=encodeCombatWorld(world);assert.deepEqual(JSON.parse(encoded.payload),world);assert.deepEqual(forkCombatWorld(encoded),world);
 const rows=combatRows(world,encoded,true);assert.deepEqual(rows,combatRows(world,null,true));
 assert.equal(encoded.dynamicRows.get('monsters'),rows.get('w:monsters'));
 const next=forkCombatWorld(encoded);next.monsters[0].position[0]++;next.profiles.p.hp--;const fresh=encodeCombatWorld(next,encoded);assert.deepEqual(combatRows(next,fresh,true),combatRows(next,null,true));
});
test('59 artwork manifest entries use bounded SQL batches and preserve exact derivative metadata',()=>{
 const db=new DatabaseSync(':memory:');let queries=0;const sql={exec(query,...args){queries++;const stmt=db.prepare(query);if(/^\s*(SELECT|PRAGMA)/i.test(query)){const rows=stmt.all(...args);rows.toArray=()=>rows;return rows;}stmt.run(...args);return [];}};initializeArtMedia(sql);
 const ids=[];for(let i=0;i<59;i++){const id='a'+i,owner='artist"'+i,hash=i%3===0?'blob-'+i:undefined;ids.push(id);sql.exec('INSERT INTO art_media VALUES(?,?,?,?,?)',id,owner,i%7===0?'video/mp4':'image/jpeg',100,1);if(hash)sql.exec('INSERT INTO art_media_links VALUES(?,?)',id,hash);const key=JSON.stringify([owner,hash||id]);if(i%2===0)sql.exec('INSERT INTO art_render_v1 VALUES(?,?,?,?)',key,50,1,'x'.repeat(64));if(i%5===0)sql.exec('INSERT INTO art_render_v1 VALUES(?,?,?,?)','lod-v1:'+key,30,1,null);}
 ids.push('missing');queries=0;const individual=new Map(ids.map(id=>[id,artworkRenderInfo(sql,id)])),before=queries;queries=0;const batch=artworkRenderInfoBatch(sql,ids);assert.deepEqual(batch,individual);assert.ok(queries<=5);console.log('MANIFEST_SQL_QUERIES',before,queries);db.close();
});
