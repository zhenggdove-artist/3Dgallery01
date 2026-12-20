import assert from 'node:assert/strict';
import test from 'node:test';
import {createRoomAdmission,currentAdmission,roomDirectory,reserveRoom,commitRoom,abortRoom,pruneAdmission,leaseMatches,renewRoom,releaseRoom,TEMPLE_ROOM_COUNT,TEMPLE_ROOM_CAPACITY,RESERVATION_MS,ACTIVE_LEASE_MS} from '../cloudflare/room-admission.js';
const now=100_000;

function reserve(state,profile,requestId,requestedRoom=null,t=now){
 return reserveRoom(state,{profile,requestId,requestedRoom,now:t,expectedFence:currentAdmission(state,profile,t).fence});
}
function commit(state,profile,reservation,t=now){
 return commitRoom(state,{profile,generation:reservation.generation,requestId:reservation.requestId,now:t});
}
function enter(state,profile,room=null,t=now){
 const res=reserve(state,profile,'join-'+profile,room,t);
 assert.ok(res.ok,res.code);
 const joined=commit(state,profile,res.reservation,t);
 assert.ok(joined.ok,joined.code);
 return joined.lease;
}

test('20 rooms are lazily numbered; deterministic auto fills 500 seats',()=>{
 const state=createRoomAdmission();
 const empty=roomDirectory(state,now).rooms;
 assert.equal(empty.length,TEMPLE_ROOM_COUNT);
 assert.ok(empty.every(room=>room.players===0&&room.reservations===0&&!room.full));
 assert.equal(Object.keys(state.active).length,0);
 assert.equal(Object.keys(state.pending).length,0);
 for(let i=0;i<500;i++)assert.equal(enter(state,'player'+i).room,Math.floor(i/TEMPLE_ROOM_CAPACITY)+1);
 assert.ok(roomDirectory(state,now).rooms.every(room=>room.players===25&&room.reservations===0&&room.full));
 assert.deepEqual(reserve(state,'visitor','auto'),{ok:false,code:'full',room:null,sourceRoom:null});
});

test('strict selection never reroutes friends and a full destination leaves source intact',()=>{
 const state=createRoomAdmission(),old=enter(state,'owner',1);
 for(let i=0;i<25;i++)enter(state,'dest'+i,7);
 assert.equal(roomDirectory(state,now).rooms[1].players,0);
 assert.deepEqual(reserve(state,'owner','switch7',7),{ok:false,code:'full',room:7,sourceRoom:1});
 assert.deepEqual(currentAdmission(state,'owner',now).lease,old);
 assert.ok(leaseMatches(state,{profile:'owner',room:1,generation:old.generation,now}));
});

test('twins racing for last seat serialize; prepare never replaces source lease',()=>{
 const state=createRoomAdmission(),old=enter(state,'owner',1);
 for(let i=0;i<24;i++)enter(state,'dest'+i,7);
 const prep=reserve(state,'owner','switch7',7).reservation;
 assert.equal(roomDirectory(state,now).rooms[6].reservations,1);
 assert.equal(reserve(state,'other','same-last-seat',7).code,'full');
 assert.ok(leaseMatches(state,{profile:'owner',room:1,generation:old.generation,now}));
 assert.equal(leaseMatches(state,{profile:'owner',room:7,generation:prep.generation,now}),false);
 assert.equal(commit(state,'other',prep).code,'stale');
 const moved=commit(state,'owner',prep);
 assert.ok(moved.ok);
 assert.equal(moved.lease.room,7);
 assert.equal(roomDirectory(state,now).rooms[0].players,0);
 assert.deepEqual(roomDirectory(state,now).rooms[6],{room:7,players:25,reservations:0,full:true});
 assert.equal(leaseMatches(state,{profile:'owner',room:1,generation:old.generation,now}),false);
 assert.equal(releaseRoom(state,{profile:'owner',room:1,generation:old.generation,now}).code,'stale');
 assert.ok(leaseMatches(state,{profile:'owner',room:7,generation:prep.generation,now}));
});

test('lost response retry for prepare or commit does not renew or duplicate',()=>{
 const state=createRoomAdmission();
 const request={profile:'owner',requestId:'try',requestedRoom:14,expectedFence:0,now};
 const first=reserveRoom(state,request);
 const retry=reserveRoom(state,{...request,now:now+10});
 assert.ok(retry.replayed);
 assert.deepEqual(retry.reservation,first.reservation);
 const altered=reserveRoom(state,{...request,requestedRoom:15,now:now+10});
 assert.equal(altered.code,'stale');
 const moved=commit(state,'owner',first.reservation);
 const replay=commit(state,'owner',first.reservation,now+500);
 assert.ok(replay.replayed);
 assert.deepEqual(replay.lease,moved.lease);
 assert.ok(reserveRoom(state,{...request,now:now+500}).replayed);
 assert.equal(roomDirectory(state,now).rooms[13].players,1);
});

test('abort and expiry release only reservation; no stale request can refresh it after reload',()=>{
 let state=createRoomAdmission();
 const old=enter(state,'owner',1);
 const request={profile:'owner',requestId:'try',requestedRoom:7,expectedFence:old.generation,now};
 const prep=reserveRoom(state,request).reservation;
 assert.deepEqual(abortRoom(state,{profile:'owner',generation:prep.generation,requestId:'try',now}).lease,old);
 state=JSON.parse(JSON.stringify(state));
 assert.equal(reserveRoom(state,request).code,'stale');
 assert.equal(commit(state,'owner',prep).code,'stale');
 const retry=reserve(state,'owner','new-try',7).reservation;
 assert.equal(retry.expiresAt,now+RESERVATION_MS);
 assert.equal(roomDirectory(state,retry.expiresAt).rooms[6].reservations,0);
 assert.equal(pruneAdmission(state,retry.expiresAt),1);
 assert.equal(commit(state,'owner',retry,retry.expiresAt).code,'stale');
 assert.ok(leaseMatches(state,{profile:'owner',room:1,generation:old.generation,now:retry.expiresAt}));
 const newPlayer=enter(state,'another',7,retry.expiresAt);
 assert.ok(newPlayer.generation>retry.generation);
});

test('same-room reconnect keeps capacity and wrong room/old fence cannot renew',()=>{
 const state=createRoomAdmission(),lease=enter(state,'owner',5);
 const attempt=reserve(state,'owner','reconnect',5,now+5);
 assert.deepEqual(attempt.lease,lease);
 assert.equal(roomDirectory(state,now).rooms[4].players,1);
 assert.equal(renewRoom(state,{profile:'owner',generation:lease.generation,room:4,now:now+30}).code,'stale');
 const claim={profile:'owner',generation:lease.generation,room:5,now:now+30};
 assert.ok(renewRoom(state,claim).ok);
 assert.equal(currentAdmission(state,'owner',now+100).lease.expiresAt,now+30+ACTIVE_LEASE_MS);
 assert.ok(releaseRoom(state,{...claim,now:now+500}).ok);
 const replacement=enter(state,'owner',5,now+600);
 assert.ok(replacement.generation>lease.generation);
 assert.equal(renewRoom(state,{...claim,now:now+700}).code,'stale');
});

test('canonical expiry/source changes reject late finalization; input rejects non-number rooms',()=>{
 const state=createRoomAdmission(),lease=enter(state,'owner',3);
 const t=lease.expiresAt-5;
 const move=reserve(state,'owner','move',9,t).reservation;
 assert.equal(commit(state,'owner',move,t+10).code,'source-changed');
 assert.equal(abortRoom(state,{profile:'owner',generation:move.generation,requestId:'move',now:t+10}).ok,true);
 assert.equal(leaseMatches(state,{profile:'owner',generation:lease.generation,room:3,now:t+10}),false);
 assert.equal(reserve(state,'owner','bad','9',t+10).code,'invalid');
 assert.equal(reserve(state,'owner','bad',21,t+10).code,'invalid');
});

test('serialized JSON can reload with hostile property names but does not alter prototype',()=>{
 const state=JSON.parse(JSON.stringify(createRoomAdmission()));
 const lease=enter(state,'__proto__',20);
 assert.equal(currentAdmission(state,'__proto__',now).lease.generation,lease.generation);
 assert.ok(!Object.hasOwn(Object.prototype,'generation'));
 assert.equal(currentAdmission(state,'constructor',now).fence,0);
});
