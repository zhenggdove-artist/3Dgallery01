import {createRoomAdmission,currentAdmission,reserveRoom,commitRoom,abortRoom,releaseRoom,renewRoom,leaseMatches,TEMPLE_ROOM_COUNT,TEMPLE_ROOM_CAPACITY} from './room-admission.js';

// Internal adapter. Callers authenticate profile/session; no RPC endpoint is
// exposed here. Each command touches one profile, not the whole directory.
export function createSqlRoomAdmission(storage){
 const sql=storage.sql;
 sql.exec(`CREATE TABLE IF NOT EXISTS room_admission_seq (id INTEGER PRIMARY KEY CHECK(id=1), generation INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS room_admission_fence (profile TEXT PRIMARY KEY, generation INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS room_admission_active (profile TEXT PRIMARY KEY, room INTEGER NOT NULL, expires INTEGER NOT NULL, lease TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS room_admission_pending (profile TEXT PRIMARY KEY, room INTEGER NOT NULL, expires INTEGER NOT NULL, lease TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS room_admission_active_expiry ON room_admission_active(expires,room);
 CREATE INDEX IF NOT EXISTS room_admission_pending_expiry ON room_admission_pending(expires,room);
 INSERT OR IGNORE INTO room_admission_seq VALUES(1,0);`);
 const row=(table,profile)=>sql.exec('SELECT lease FROM '+table+' WHERE profile=?',profile).toArray()[0];
 function counts(now){
  const list=Array.from({length:TEMPLE_ROOM_COUNT},(_,i)=>({room:i+1,players:0,reservations:0}));
  for(const [table,key] of [['room_admission_active','players'],['room_admission_pending','reservations']])
   for(const {room,n} of sql.exec('SELECT room, COUNT(*) AS n FROM '+table+' WHERE expires>? GROUP BY room',now).toArray()){
    if(list[room-1])list[room-1][key]=Number(n);
   }
  return list;
 }
 function one(profile,trackSequence){
  const s=createRoomAdmission();
  if(trackSequence)s.sequence=Number(sql.exec('SELECT generation FROM room_admission_seq WHERE id=1').toArray()[0].generation);
  const fence=sql.exec('SELECT generation FROM room_admission_fence WHERE profile=?',profile).toArray()[0];
  if(fence)s.fences[profile]=Number(fence.generation);
  const active=row('room_admission_active',profile),pending=row('room_admission_pending',profile);
  if(active)s.active[profile]=JSON.parse(active.lease);
  if(pending)s.pending[profile]=JSON.parse(pending.lease);
  return s;
 }
 function validTime(now){return Number.isSafeInteger(now)&&now>=0;}
 function validKey(profile){return typeof profile==='string'&&profile.length>0&&profile.length<=160;}
 function stateFor(profile,withSequence){return validKey(profile)?one(profile,withSequence):createRoomAdmission();}
 function mutate(name,action,args,beforeCommit){
  if(!validKey(args?.profile)||!validTime(args?.now))return {ok:false,code:'invalid'};
  return storage.transactionSync(()=>{
   const p=args.profile,state=one(p,name==='reserve'),before=state.sequence,oldFence=state.fences[p];
   const old={active:JSON.stringify(state.active[p]),pending:JSON.stringify(state.pending[p])};
   const out=name==='reserve'?action(state,args,counts(args.now)):action(state,args);
   // Commit the already-flushed canonical ledger in this SAME transaction.
   // Async writes here would invalidate the single-writer contract.
   if(out?.ok&&!out.replayed&&name==='commit'&&beforeCommit){
    const ack=beforeCommit(out.lease);
    if(ack&&typeof ack.then==='function')throw Error('Canonical mutation must be synchronous');
    if(ack===false)throw Error('Canonical checkpoint refused');
   }
   if(state.sequence!==before)sql.exec('UPDATE room_admission_seq SET generation=? WHERE id=1',state.sequence);
   if(state.fences[p]!==oldFence)sql.exec('INSERT OR REPLACE INTO room_admission_fence VALUES(?,?)',p,state.fences[p]);
   for(const kind of ['active','pending']){
    const table='room_admission_'+kind,entry=state[kind][p],raw=JSON.stringify(entry);
    if(raw===old[kind])continue;
    if(entry)sql.exec('INSERT OR REPLACE INTO '+table+' VALUES(?,?,?,?)',p,entry.room,entry.expiresAt,raw);
    else sql.exec('DELETE FROM '+table+' WHERE profile=?',p);
   }
   return out;
  });
 }
 return {
  reserve:args=>mutate('reserve',reserveRoom,args),
  commit:(args,beforeCommit)=>mutate('commit',commitRoom,args,beforeCommit),
  abort:args=>mutate('abort',abortRoom,args),
  renew:args=>mutate('renew',renewRoom,args),
  release:args=>mutate('release',releaseRoom,args),
  current:(profile,now)=>currentAdmission(stateFor(profile,false),profile,now),
  directory(now){return validTime(now)?{ok:true,rooms:counts(now).map(r=>({...r,capacity:TEMPLE_ROOM_CAPACITY,full:r.players+r.reservations>=TEMPLE_ROOM_CAPACITY}))}:{ok:false,code:'invalid'};},
  canWrite(args){return leaseMatches(stateFor(args?.profile,false),args||{});},
  // Invoke opportunistically on membership changes only, not a timer.
  // Fences stay persistent so cleaning expired occupancy cannot resurrect a writer.
  sweep(now){if(!validTime(now))return;
   for(const table of ['room_admission_active','room_admission_pending'])sql.exec(
    'DELETE FROM '+table+' WHERE profile IN (SELECT profile FROM '+table+' WHERE expires<=? LIMIT 32)',now);
  }
 };
}
