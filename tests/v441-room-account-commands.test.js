import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createSqlRoomAdmission} from '../cloudflare/room-admission-sql.js';
import {createRoomAccountCommands} from '../cloudflare/room-account-commands.js';
import {transferTempleRoom} from '../cloudflare/room-transfer.js';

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


function accounts(){
 const {storage,db}=fixtures(), directory=createSqlRoomAdmission(storage);
 db.exec("CREATE TABLE example_wallet(profile TEXT PRIMARY KEY, amount INTEGER NOT NULL); INSERT INTO example_wallet VALUES('player',100),('other',100)");
 const balance=p=>db.prepare('SELECT amount FROM example_wallet WHERE profile=?').get(p).amount;
 const hooks={
  debit:{
   normalize(input){
    if(!input||Object.keys(input).length!==1||!Number.isSafeInteger(input.cost)||input.cost<1||input.cost>100)return null;
    return {cost:input.cost};
   },
   apply({profile},{cost}){
    if(balance(profile)<cost)return {accepted:false,reason:'not-enough'};
    db.prepare('UPDATE example_wallet SET amount=amount-? WHERE profile=?').run(cost,profile);
    return {accepted:true,newBalance:balance(profile)};
   }
  },
  fail:{
   normalize:()=>({}),
   apply({profile}){
    db.prepare('UPDATE example_wallet SET amount=0 WHERE profile=?').run(profile);
    throw Error('durable mutation failed');
   }
  }
 };
 let at=now;
 return {db,storage,directory,hooks,balance,advance:n=>at+=n,execute:createRoomAccountCommands(storage,directory,hooks,{clock:()=>at})};
}
const issuer=(profile,l)=>({profile,room:l.room,generation:l.generation});
const debit=(requestId,cost)=>({command:'debit',requestId,args:{cost}});

test('room fencing, collapsed receipts and canonical wallet survive real SQLite handoff',async()=>{
 const {db,directory,execute,balance}=accounts();
 const old=join(directory,'player',1).lease;
 assert.equal(execute(issuer('player',old),debit('buy',14)).receipt.newBalance,86);
 assert.equal(execute(issuer('player',old),debit('buy',14)).replayed,true);
 let oldFlushed=false;
 const result=await transferTempleRoom({profile:'player',sourceRoom:1,expectedFence:old.generation,requestId:'handoff',requestedRoom:2},{
  directory:{
   reserve:x=>directory.reserve({...x,now}),
   commit:(x,checkpoint)=>directory.commit({...x,now},()=>checkpoint?.accountBalance===balance('player')),
   current:p=>directory.current(p,now),
   abort:x=>directory.abort({...x,now})
  },
  rooms:{
   prepare(){},
   freezeAndFlush(){oldFlushed=true;return {accountBalance:86};},
   activate(profile,lease){assert.ok(oldFlushed);return issuer(profile,lease);}
  }
 });
 assert.equal(result.currentRoom,2);
 assert.equal(execute(issuer('player',old),debit('delayed',14)).code,'stale');
 assert.equal(execute(result.entry,debit('buy',14)).replayed,true);
 assert.equal(execute(result.entry,debit('buy',15)).code,'request-conflict');
 assert.equal(execute(result.entry,debit('second',4)).receipt.newBalance,82);
 assert.equal(balance('player'),82);
 db.close();
});

test('invalid and rejected writes do not affect another profile; storage restart does not replay debits',()=>{
 const {db,storage,directory,hooks,execute,balance,advance}=accounts();
 const claim=issuer('player',join(directory,'player',1).lease);
 const other=issuer('other',join(directory,'other',1).lease);
 assert.equal(execute(claim,{...debit('forged',3),args:{cost:3,profile:'other'}}).code,'invalid');
 assert.equal(execute(claim,{...debit('forged',3),command:'toString'}).code,'unsupported');
 assert.throws(()=>execute(claim,{command:'fail',requestId:'fail',args:{}}),/durable mutation failed/);
 assert.equal(balance('player'),100);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM room_account_receipts").get().n,0);
 execute(claim,debit('same-local-id',2));
 execute(other,debit('same-local-id',3));
 const reopened=createRoomAccountCommands(storage,createSqlRoomAdmission(storage),hooks,{clock:()=>now});
 assert.equal(reopened(claim,debit('same-local-id',2)).replayed,true);
 assert.equal(balance('player'),98);assert.equal(balance('other'),97);
 advance(46000);
 assert.equal(execute(claim,debit('expired',4)).code,'stale');
 assert.equal(balance('player'),98);
 db.close();
});

