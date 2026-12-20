import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createSqlRoomAdmission} from '../cloudflare/room-admission-sql.js';

function fixtures(){
 const db=new DatabaseSync(':memory:');
 const sql={exec(query,...params){
  if(!params.length&&!/^SELECT/i.test(query.trim())){db.exec(query);return{toArray:()=>[]};}
  const x=db.prepare(query);
  if(/^SELECT/i.test(query.trim()))return{toArray:()=>x.all(...params)};
  x.run(...params);return{toArray:()=>[]};
 }};
 return {db,storage:{sql,transactionSync(fn){
  db.exec('BEGIN IMMEDIATE');try{const out=fn();db.exec('COMMIT');return out;}catch(error){db.exec('ROLLBACK');throw error;}
 }}};
}
const now=1e6;
function join(d,p,room,at=now){
 const entry=d.reserve({profile:p,expectedFence:0,requestId:'login-'+p,requestedRoom:room,now:at});
 if(!entry.ok)return entry;
 return d.commit({profile:p,requestId:'login-'+p,generation:entry.reservation.generation,now:at});
}

test('indexed membership can seat 500 across 20 rooms and does not persist objects for empty slots',()=>{
 const {storage,db}=fixtures();const d=createSqlRoomAdmission(storage);
 assert.equal(d.directory(now).rooms.length,20);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM room_admission_active').get().n,0);
 for(let i=0;i<500;i++)assert.equal(join(d,'p'+i,null).ok,true);
 assert.ok(d.directory(now).rooms.every(r=>r.players===25&&r.full));
 assert.equal(join(d,'overflow',20).code,'full');
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM room_admission_pending').get().n,0);
 db.close();
});
test('canonical checkpoint failure rolls back the lease; successful commit is exactly once',()=>{
 const {storage,db}=fixtures(),d=createSqlRoomAdmission(storage);
 db.exec('CREATE TABLE canonical_ledger(credits INTEGER);INSERT INTO canonical_ledger VALUES(0);');
 const p='profile',from=join(d,p,1).lease,to=d.reserve({profile:p,expectedFence:from.generation,requestId:'move',requestedRoom:2,now}).reservation;
 const op={profile:p,requestId:'move',generation:to.generation,now};
 function apply(){db.exec('UPDATE canonical_ledger SET credits=credits+1');}
 assert.throws(()=>d.commit(op,()=>{apply();throw Error('checkpoint rejected');}),/checkpoint rejected/);
 assert.equal(db.prepare('SELECT credits FROM canonical_ledger').get().credits,0);
 assert.equal(d.canWrite({profile:p,room:1,generation:from.generation,now}),true);
 assert.equal(d.commit(op,apply).lease.room,2);
 assert.equal(createSqlRoomAdmission(storage).commit(op,apply).replayed,true);
 assert.equal(db.prepare('SELECT credits FROM canonical_ledger').get().credits,1);
 assert.equal(d.canWrite({profile:p,room:1,generation:from.generation,now}),false);
 assert.equal(d.canWrite({profile:p,room:2,generation:to.generation,now}),true);
 db.close();
});
test('idle leases age out without a timer, and sweeping does not revive old writes',()=>{
 const {storage,db}=fixtures(),d=createSqlRoomAdmission(storage);
 const lease=join(d,'parked',4).lease,then=now+48000;
 assert.equal(d.directory(then).rooms[3].players,0);
 d.sweep(then);
 assert.equal(d.canWrite({profile:'parked',room:4,generation:lease.generation,now:then}),false);
 assert.equal(d.current('parked',then).fence,lease.generation);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM room_admission_active').get().n,0);
 db.close();
});
