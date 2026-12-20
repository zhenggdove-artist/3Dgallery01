import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createInitialWorld,ensureProfile} from '../src/shared/temple-rules.js';
import {appendInventoryInstance} from '../src/shared/fusion-instances.js';
import {createSqlRoomAdmission} from '../cloudflare/room-admission-sql.js';
import {createCanonicalWingMarket} from '../cloudflare/room-canonical-market.js';

const now=1700000000000,id='gm-wing-00000000-0000-4000-8000-000000000001';
test('real wing market debits and credits exactly once across rooms and retains the original',()=>{
 const db=new DatabaseSync(':memory:');
 const sql={exec(query,...args){
  if(!args.length&&!/^SELECT/i.test(query.trim())){db.exec(query);return {toArray:()=>[]};}
  const stmt=db.prepare(query);
  if(/^SELECT/i.test(query.trim()))return {toArray:()=>stmt.all(...args)};
  stmt.run(...args);return {toArray:()=>[]};
 }};
 const storage={sql,transactionSync(fn){
  db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}
  catch(e){db.exec('ROLLBACK');throw e;}
 }};
 const source=createInitialWorld(now),seller=ensureProfile(source,'artist','Artist','#abcdef',now);
 ensureProfile(source,'buyer','Buyer','#abcdef',now);
 source.customWings.push({id,name:'Drawn Wing',design:'painted-wing',slot:'wings',family:'wings',tier:3,
  personalWing:true,ownerKey:'artist',premiumWing:true,notForSale:true,createdAt:now,color:'#abcdef'});
 appendInventoryInstance(seller,id,'grant');
 db.exec('CREATE TABLE canonical_fixture(payload TEXT NOT NULL);');
 db.prepare('INSERT INTO canonical_fixture VALUES(?)').run(JSON.stringify(source));
 const world=()=>JSON.parse(db.prepare('SELECT payload FROM canonical_fixture').get().payload);
 const owner={ctx:{storage},world,save:w=>db.prepare('UPDATE canonical_fixture SET payload=?').run(JSON.stringify(w))};
 const d=createSqlRoomAdmission(storage),market=createCanonicalWingMarket(owner,d,{clock:()=>now});
 function move(profile,room,expectedFence=0){
  const requestId='move:'+profile+':'+room;
  const r=d.reserve({profile,expectedFence,requestId,requestedRoom:room,now});
  assert.ok(r.ok);
  const out=d.commit({profile,requestId,generation:r.reservation.generation,now});
  assert.ok(out.ok);
  return {profile,room,generation:out.lease.generation};
 }
 const artist=move('artist',1),buyer=move('buyer',2);
 assert.equal(market(artist,{command:'artist-list',requestId:'list',args:{wingId:id,price:250}}).receipt.artistListedWingId,id);
 const purchase={command:'artist-buy',requestId:'purchase',args:{wingId:id,price:250}};
 assert.match(market(buyer,{...purchase,requestId:'wrong-price',args:{wingId:id,price:1}}).receipt.error,/Price changed/);
 const save=owner.save;
 owner.save=w=>{save(w);throw Error('interrupted sale');};
 assert.throws(()=>market(buyer,purchase),/interrupted sale/);
 assert.equal(world().profiles.buyer.wallet,1000);
 assert.equal(world().profiles.artist.artistMarketPending,undefined);
 owner.save=save;
 assert.equal(market(buyer,purchase).receipt.artistPurchasedWingId,id);
 const next=move('buyer',3,buyer.generation);
 assert.equal(market(buyer,purchase).code,'stale');
 assert.equal(market(next,purchase).replayed,true);
 assert.equal(market(next,{...purchase,args:{...purchase.args,guardId:'some-guard'}}).code,'invalid');
 const saved=world();
 assert.equal(saved.profiles.buyer.wallet,750);
 assert.ok(saved.profiles.buyer.inventory.includes(id));
 assert.ok(saved.profiles.artist.inventory.includes(id));
 const claim={command:'artist-claim',requestId:'claim',args:{giftId:saved.profiles.artist.artistMarketPending.id}};
 assert.equal(market(artist,claim).receipt.artistClaim.after,1250);
 assert.equal(market(artist,claim).replayed,true);
 assert.equal(world().profiles.artist.wallet+world().profiles.buyer.wallet,2000);
 db.close();
});
