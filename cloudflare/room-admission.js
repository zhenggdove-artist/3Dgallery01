// Room admission only. Call under one canonical durable transaction, with server-authenticated
// profile/session (not a supplied client name) and server time. Not an inventory transfer.
// Commit a handoff only after the source is fenced from gameplay writes and checkpointed.
// Use leaseMatches inside canonical writes (or an equivalent transactional fencing check).
export const TEMPLE_ROOM_COUNT=20;
export const TEMPLE_ROOM_CAPACITY=25;
export const RESERVATION_MS=15_000;
export const ACTIVE_LEASE_MS=45_000;
export const createRoomAdmission=()=>({version:1,sequence:0,active:Object.create(null),pending:Object.create(null),fences:Object.create(null)});
const own=(record,key)=>Object.hasOwn(record,key)?record[key]:undefined;
const put=(record,key,value)=>Object.defineProperty(record,key,{value,enumerable:true,configurable:true,writable:true});
const keyOk=(key)=>typeof key==='string'&&key.length>0&&key.length<=160;
const roomOk=(room)=>Number.isInteger(room)&&room>=1&&room<=TEMPLE_ROOM_COUNT;
const generationOk=(n)=>Number.isSafeInteger(n)&&n>0;
const timeOk=(now)=>Number.isSafeInteger(now)&&now>=0&&now<=Number.MAX_SAFE_INTEGER-ACTIVE_LEASE_MS;
const live=(entry,now)=>entry&&entry.expiresAt>now?entry:undefined;
const copy=(row)=>row?{...row}:null;
const fail=(code,extra={})=>({ok:false,code,...extra});
const fence=(state,key)=>own(state.fences,key)||0;
export function currentAdmission(state,profile,now){
 if(!keyOk(profile)||!timeOk(now))return fail('invalid');
 return {ok:true,fence:fence(state,profile),lease:copy(live(own(state.active,profile),now)),
  reservation:copy(live(own(state.pending,profile),now))};
}
// Prunes only transient rows, never fences: a stale writer cannot become current
// after an idle expiry, abort, restart, or logout. No timers or periodic polls.
export function pruneAdmission(state,now){
 if(!timeOk(now))return 0;
 let removed=0;
 for(const collection of [state.active,state.pending])for(const [key,entry] of Object.entries(collection))
  if(entry.expiresAt<=now){delete collection[key];removed++;}
 return removed;
}
function occupancy(state,now){
 const rooms=Array.from({length:TEMPLE_ROOM_COUNT},(_,i)=>({room:i+1,players:0,reservations:0}));
 for(const entry of Object.values(state.active))if(live(entry,now))rooms[entry.room-1].players++;
 for(const entry of Object.values(state.pending))if(live(entry,now))rooms[entry.room-1].reservations++;
 return rooms;
}
export function roomDirectory(state,now){
 if(!timeOk(now))return fail('invalid');
 return {ok:true,rooms:occupancy(state,now).map(r=>({...r,full:r.players+r.reservations>=TEMPLE_ROOM_CAPACITY}))};
}
// requestedRoom null = automatic. Explicit room never silently falls back.
// Active and pending occupy DIFFERENT rooms during a handoff.
export function reserveRoom(state,{profile,expectedFence,requestId,requestedRoom=null,now},cachedOccupancy){
 if(!keyOk(profile)||!keyOk(requestId)||!Number.isSafeInteger(expectedFence)||expectedFence<0||
    !timeOk(now)||(requestedRoom!==null&&!roomOk(requestedRoom)))return fail('invalid');
 pruneAdmission(state,now);
 const lease=own(state.active,profile),pending=own(state.pending,profile),currentFence=fence(state,profile);
 if(pending?.requestId===requestId&&pending.previousFence===expectedFence&&pending.requestedRoom===requestedRoom)
  return {ok:true,reservation:copy(pending),fence:currentFence,replayed:true};
 if(lease?.requestId===requestId&&lease.previousFence===expectedFence&&lease.requestedRoom===requestedRoom&&lease.generation===currentFence)
  return {ok:true,lease:copy(lease),fence:currentFence,replayed:true};
 if(expectedFence!==currentFence)return fail('stale',{fence:currentFence});
 if(pending)return fail('pending',{fence:currentFence});
 if(lease&&(requestedRoom===null||requestedRoom===lease.room))
  return {ok:true,lease:copy(lease),fence:currentFence};
 const rooms=cachedOccupancy??occupancy(state,now);
 const vacancy=r=>r.players+r.reservations<TEMPLE_ROOM_CAPACITY;
 const target=requestedRoom===null?rooms.find(vacancy):rooms[requestedRoom-1];
 if(!target||!vacancy(target))return fail('full',{room:requestedRoom,sourceRoom:lease?.room??null});
 if(!Number.isSafeInteger(state.sequence)||state.sequence<0||state.sequence===Number.MAX_SAFE_INTEGER)return fail('sequence-limit');
 const generation=++state.sequence;
 const reservation={room:target.room,generation,requestId,requestedRoom,previousFence:currentFence,
  sourceGeneration:lease?.generation??null,expiresAt:now+RESERVATION_MS};
 put(state.pending,profile,reservation);
 put(state.fences,profile,generation);
 return {ok:true,reservation:copy(reservation),fence:generation};
}
// Retry of exact committed request is read-only and never renews expiry.
// A different request or a stale generation cannot complete the transfer.
export function commitRoom(state,{profile,generation,requestId,now}){
 if(!keyOk(profile)||!keyOk(requestId)||!generationOk(generation)||!timeOk(now))return fail('invalid');
 const active=live(own(state.active,profile),now),pending=live(own(state.pending,profile),now);
 if(generation!==fence(state,profile))return fail('stale');
 if(active?.generation===generation&&active.requestId===requestId)
  return {ok:true,lease:copy(active),replayed:true};
 if(!pending||pending.generation!==generation||pending.requestId!==requestId)return fail('stale');
 if((active?.generation??null)!==pending.sourceGeneration)return fail('source-changed');
 const lease={...pending,expiresAt:now+ACTIVE_LEASE_MS};
 put(state.active,profile,lease);
 delete state.pending[profile];
 return {ok:true,lease:copy(lease)};
}
export function abortRoom(state,{profile,generation,requestId,now}){
 if(!keyOk(profile)||!keyOk(requestId)||!generationOk(generation)||!timeOk(now))return fail('invalid');
 const pending=live(own(state.pending,profile),now);
 if(generation!==fence(state,profile)||pending?.generation!==generation||pending.requestId!==requestId)return fail('stale');
 delete state.pending[profile];
 return {ok:true,lease:copy(live(own(state.active,profile),now))};
}
export function leaseMatches(state,{profile,room,generation,now}){
 if(!keyOk(profile)||!roomOk(room)||!generationOk(generation)||!timeOk(now))return false;
 const lease=live(own(state.active,profile),now);
 return lease?.room===room&&lease.generation===generation;
}
export function renewRoom(state,claim){
 if(!leaseMatches(state,claim))return fail('stale');
 const lease=own(state.active,claim.profile);
 lease.expiresAt=Math.max(lease.expiresAt,claim.now+ACTIVE_LEASE_MS);
 return {ok:true,lease:copy(lease)};
}
export function releaseRoom(state,claim){
 if(!leaseMatches(state,claim))return fail('stale');
 delete state.active[claim.profile];
 // Explicit release also cancels an in-flight handoff for this generation.
 const pending=own(state.pending,claim.profile);
 if(pending?.sourceGeneration===claim.generation)delete state.pending[claim.profile];
 return {ok:true,fence:fence(state,claim.profile)};
}
