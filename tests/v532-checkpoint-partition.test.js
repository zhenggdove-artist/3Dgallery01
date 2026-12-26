import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {writeWorldCheckpoint,restoreCombatOverlay,combatRows,writeCombatDelta} from '../cloudflare/combat-persistence.js';

test('large checkpoints use the existing overlay losslessly and overwrite obsolete deltas',()=>{
 const db=new DatabaseSync(':memory:');
 const sql={exec(query,...bindings){const stmt=db.prepare(query);if(/^SELECT/i.test(query))return {toArray:()=>stmt.all(...bindings)};return stmt.run(...bindings);}};
 const restore=()=>restoreCombatOverlay(JSON.parse(db.prepare('SELECT payload FROM world_state WHERE id=1').get().payload),db.prepare('SELECT key,payload FROM combat_world_overlay').all());
 db.exec('CREATE TABLE world_state(id INTEGER PRIMARY KEY,payload TEXT);CREATE TABLE combat_world_overlay(key TEXT PRIMARY KEY,payload TEXT);');
 const world={revision:42,artworks:{a:{title:'原作'}},spacePaint:[],profiles:Object.fromEntries(Array.from({length:9},(_,i)=>['帳號:'+i,{key:'帳號:'+i,inventory:['保留'],ledger:'界'.repeat(290000)}]))};
 db.exec('BEGIN');writeWorldCheckpoint(sql,JSON.stringify(world));db.exec('COMMIT');
 assert.deepEqual(restore(),world);
 assert.equal(db.prepare("SELECT count(*) AS n FROM combat_world_overlay WHERE key LIKE 'p:%'").get().n,9);
 assert.ok(db.prepare('SELECT length(payload) AS n FROM world_state').get().n<300);
 // Combat delta rows are still compatible with the partitioned checkpoint.
 const before=combatRows(world,null,true);
 const next=structuredClone(world);next.revision++;next.artworks.a.title='第二版';next.profiles['帳號:0'].inventory.push('new');delete next.profiles['帳號:8'];
 db.exec('BEGIN');writeCombatDelta(sql,before,combatRows(next,null,true));db.exec('COMMIT');
 assert.deepEqual(restore(),next);
 // After another full checkpoint, old w: and deleted p: rows must not remove
 // current base fields on a cold read.
 db.exec('BEGIN');writeWorldCheckpoint(sql,JSON.stringify(next));db.exec('COMMIT');
 assert.deepEqual(restore(),next);
 assert.equal(db.prepare("SELECT count(*) AS n FROM combat_world_overlay WHERE key NOT LIKE 'p:%' OR payload IS NULL").get().n,0);
 // If the room becomes small again, compact into the legacy full-row format.
 const small={...next,profiles:{retained:{inventory:['keep']}}};
 db.exec('BEGIN');writeWorldCheckpoint(sql,JSON.stringify(small));db.exec('COMMIT');
 assert.deepEqual(restore(),small);assert.equal(db.prepare('SELECT count(*) AS n FROM combat_world_overlay').get().n,0);
 db.close();
});
