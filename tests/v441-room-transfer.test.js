import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoomAdmission,reserveRoom,commitRoom,currentAdmission,abortRoom,leaseMatches} from '../cloudflare/room-admission.js';
import {transferTempleRoom} from '../cloudflare/room-transfer.js';
function fixture(){
 const state=createRoomAdmission(),now=1e6,profile='logged-in';
 const fresh=reserveRoom(state,{profile,expectedFence:0,requestId:'initial',requestedRoom:1,now});
 const original=commitRoom(state,{profile,generation:fresh.reservation.generation,requestId:'initial',now});
 let sourceFrozen=false,failActivate=false,loseCommit=false,failRead=false,failPrepare=false;
 const order=[];
 const directory={
  reserve:args=>reserveRoom(state,{...args,now}),
  commit(args,checkpoint){assert.equal(sourceFrozen,true);assert.equal(checkpoint.items,3);order.push('commit');
   const out=commitRoom(state,{...args,now});
   if(loseCommit)throw Error('lost commit response');
   return out;},
  current(p){if(failRead)throw Error('coordinator unreachable');return currentAdmission(state,p,now);},
  abort:args=>{order.push('abort');return abortRoom(state,{...args,now});}
 };
 const rooms={
  prepare(){order.push('prepare');if(failPrepare)throw Error('target offline');},
  freezeAndFlush(){order.push('freeze');sourceFrozen=true;return {items:3};},
  activate(p,lease){order.push('activate');
   assert.equal(leaseMatches(state,{profile:p,room:lease.room,generation:lease.generation,now}),true);
   if(failActivate)throw Error('target response lost');
   return 'session-for-'+lease.room;},
  thaw(){order.push('thaw');assert.equal(currentAdmission(state,profile,now).lease.room,1);sourceFrozen=false;},
  discard(){order.push('discard');}
 };
 const args={profile,sourceRoom:1,expectedFence:original.lease.generation,requestId:'one-switch',requestedRoom:2};
 return {state,order,args,now,run:()=>transferTempleRoom(args,{directory,rooms}),frozen:()=>sourceFrozen,
  fail({activate=false,commit=false,read=false,prepare=false}={}){failActivate=activate;loseCommit=commit;failRead=read;failPrepare=prepare;}};
}
test('handoff prepares, freezes, commits and activates in order',async()=>{
 const f=fixture();const r=await f.run();assert.deepEqual(f.order,['prepare','freeze','commit','activate']);
 assert.equal(r.currentRoom,2);assert.equal(f.frozen(),true);
 assert.equal(leaseMatches(f.state,{profile:f.args.profile,generation:f.args.expectedFence,room:1,now:f.now}),false);
});
test('prepare failure aborts without losing source or reserved inventory',async()=>{
 const f=fixture();f.fail({prepare:true});
 const r=await f.run();assert.equal(r.ok,false);assert.equal(r.sourceRoom,1);
 assert.deepEqual(f.order,['prepare','abort','thaw','discard']);assert.equal(f.frozen(),false);
 assert.equal(currentAdmission(f.state,f.args.profile,f.now).lease.room,1);
});
test('lost commit and failed lookup never reopen source; exact operation retries destination',async()=>{
 const f=fixture();f.fail({commit:true,read:true});assert.equal((await f.run()).code,'retry');
 assert.deepEqual(f.order,['prepare','freeze','commit']);assert.equal(f.frozen(),true);
 f.fail();assert.equal((await f.run()).currentRoom,2);
 assert.deepEqual(f.order,['prepare','freeze','commit','activate']);
});
test('lost activation acknowledgement keeps lease on target and replays activation only',async()=>{
 const f=fixture();f.fail({activate:true});assert.equal((await f.run()).code,'retry');
 f.fail();assert.equal((await f.run()).currentRoom,2);
 assert.deepEqual(f.order,['prepare','freeze','commit','activate','activate']);
});
