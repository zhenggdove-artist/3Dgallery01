// Orchestrates room movement using a canonical durable coordinator and room
// RPC adapters. Adapters accept server-authenticated identities only. All
// room-side prepare/freeze/activate/discard/thaw operations are idempotent for
// the profile + generation + request ID; activation requires a committed lease.
export async function transferTempleRoom({profile,sourceRoom,expectedFence,requestId,requestedRoom},
 {directory,rooms}){
 const claim={profile,expectedFence,requestId,requestedRoom};
 const retry=()=>({ok:false,code:'retry',requestId});
 let reserved;
 try{reserved=await directory.reserve(claim);}catch{return retry();}
 if(!reserved?.ok)return reserved||retry();
 if(reserved.lease){
  // A committed attempt with a lost response must finish the same target, not
  // release the old reservation again or mint a second player.
  if(!reserved.replayed)return {ok:true,currentRoom:reserved.lease.room,unchanged:true};
  try{return {ok:true,currentRoom:reserved.lease.room,entry:await rooms.activate(profile,reserved.lease)};}
  catch{return retry();}
 }
 const reservation=reserved.reservation;
 if(!reservation)return retry();
 const op={profile,requestId,generation:reservation.generation};
 let committed;
 try{
  // Prepare connects no client and gives no inventory permission.
  await rooms.prepare(profile,reservation);
  // Source remains writer until freeze, then may not write at all during
  // handoff. Its durable receipt must precede the account compare-and-swap.
  const checkpoint=sourceRoom==null?null:await rooms.freezeAndFlush(sourceRoom,profile,reservation);
  committed=await directory.commit(op,checkpoint);
 }catch{
  // Network failure is ambiguous. Consult durable truth before thawing or
  // discarding anything. If unavailable, leave a retryable operation.
  try{
   const current=await directory.current(profile);
   if(!current?.ok)return retry();
   if(current?.lease?.generation===reservation.generation&&current.lease.requestId===requestId)
    committed={ok:true,lease:current.lease};
   else if(current?.reservation?.generation===reservation.generation)
    committed={ok:false,code:'not-committed'};
   else if(current?.lease?.generation===reservation.sourceGeneration&&!current.reservation)
    committed={ok:false,code:'expired'};
   else return retry();
  }catch{return retry();}
 }
 if(!committed?.ok){
  let rejected;
  try{
   // The coordinator must reject abort on a committed operation. If abort
   // would not prove the source is still the owner, do not reopen its writes.
   rejected=await directory.abort(op);
   if(!rejected?.ok){
    const current=await directory.current(profile);
    if(!current?.ok)return retry();
    if(current?.lease?.generation===reservation.generation&&current.lease.requestId===requestId)
     committed={ok:true,lease:current.lease};
    else if(!current?.reservation&&
     (current?.lease?.generation??null)===reservation.sourceGeneration)rejected={ok:true};
    else return retry();
   }
   if(!committed?.ok&&rejected?.ok){
    if(sourceRoom!=null)await rooms.thaw(sourceRoom,profile,reservation);
    await rooms.discard(profile,reservation);
    return {ok:false,code:committed?.code||'not-committed',sourceRoom};
   }
  }catch{return retry();}
 }
 if(!committed?.ok||!committed.lease)return retry();
 try{
  const entry=await rooms.activate(profile,committed.lease);
  return {ok:true,currentRoom:committed.lease.room,entry};
 }catch{return retry();}
}
