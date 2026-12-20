import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {initializeWingOrders,settleVerifiedCanvasOrder} from '../cloudflare/ecpay-wing-payments.js';

const key='firebase:fixture',wing='GW000000000000000001',monster='GW000000000000000002',provider='60000001';
function accountOwner(){
 const db=new DatabaseSync(':memory:'),sql={exec(text,...args){
  const stmt=db.prepare(text);
  return {toArray:()=>[] , ...(/^(SELECT|PRAGMA)/.test(text)?{toArray:()=>stmt.all(...args)}:(stmt.run(...args),{}))};
 }};
 initializeWingOrders(sql);
 db.exec('CREATE TABLE account_fixture(state TEXT NOT NULL)');
 db.prepare('INSERT INTO account_fixture VALUES(?)').run(JSON.stringify({revision:1,profiles:{[key]:{wingDesignCredits:3,monsterScrolls:4}}}));
 const get=id=>sql.exec('SELECT * FROM wing_design_orders WHERE merchant_trade_no=?',id).toArray()[0];
 for(const [id,reward] of [[wing,'wing'],[monster,'monster']]){
  sql.exec('INSERT INTO wing_design_orders(merchant_trade_no,profile_key,amount,product,mode,status,created_at,total_amount,design_credits,reward) VALUES(?,?,?,?,?,?,?,?,?,?)',id,key,30,'personal-wing-design','stage-only','pending',1,60,2,reward);
 }
 const world=()=>JSON.parse(sql.exec('SELECT state FROM account_fixture').toArray()[0].state);
 const service={sql,world,save(data){sql.exec('UPDATE account_fixture SET state=?',JSON.stringify(data));},
 ctx:{storage:{transactionSync(fn){
  db.exec('BEGIN IMMEDIATE');try{const out=fn();db.exec('COMMIT');return out;}
  catch(error){db.exec('ROLLBACK');throw error;}
 }}}};
 return {service,get,db};
}
test('provider order credits the same canonical account when no player room is connected',()=>{
 const {service:s,get,db}=accountOwner();const w=get(wing),m=get(monster);
 assert.equal(settleVerifiedCanvasOrder(s,w,provider,100),'paid');
 assert.equal(settleVerifiedCanvasOrder(s,w,provider,101),'duplicate');
 assert.equal(settleVerifiedCanvasOrder(s,m,provider,105),'paid');
 assert.equal(settleVerifiedCanvasOrder(s,m,provider,106),'duplicate');
 assert.equal(s.world().revision,3);
 assert.deepEqual(s.world().profiles[key],{wingDesignCredits:5,monsterScrolls:6,updatedAt:105,
  lastWingCanvasGrant:{id:monster,time:105,quantity:2,source:'payment',reward:'monster'}});
 assert.equal(get(wing).paid_at,100);assert.equal(get(monster).provider_trade_no,provider);
 db.close();
});
test('settlement refuses changed order and rollback restores balance and receipt together',()=>{
 const {service:s,get,db}=accountOwner();const order=get(wing),save=s.save.bind(s);
 s.sql.exec('UPDATE wing_design_orders SET reward=? WHERE merchant_trade_no=?','monster',wing);
 assert.equal(settleVerifiedCanvasOrder(s,order,provider,100),'changed');
 s.sql.exec('UPDATE wing_design_orders SET reward=? WHERE merchant_trade_no=?','wing',wing);
 s.save=(w)=>{save(w);throw Error('simulated write error');};
 assert.throws(()=>settleVerifiedCanvasOrder(s,order,provider,102),/simulated write error/);
 assert.equal(get(wing).status,'pending');assert.equal(s.world().profiles[key].wingDesignCredits,3);
 s.save=save;
 assert.equal(settleVerifiedCanvasOrder(s,order,provider,103),'paid');
 assert.equal(s.world().profiles[key].wingDesignCredits,5);
 db.close();
});
