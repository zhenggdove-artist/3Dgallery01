// The existing world_state row remains the full checkpoint. The overlay is
// a durable, atomic journal of the latest changed fields (not an event log).
// A cold start reconstructs EXACTLY the last committed world, including deletes.
// Only unchanged large fields are omitted from each SQLite write.
export function combatRows(world,encoded,externalPaint=false){
 const rows=new Map();
 for(const [key,value] of Object.entries(world)){
  if(externalPaint&&(key==='spacePaint'||key==='spacePaintSurface'))continue;
  if(key==='profiles'){
   if(encoded?.hasProfiles){for(const [rowKey,json] of encoded.profileRows)rows.set(rowKey,json);}
   else for(const [id,profile] of Object.entries(value||{}))
    rows.set('p:'+id,JSON.stringify(profile));
  }else{
   const json=encoded?.records.get(key)?.json??encoded?.dynamicRows?.get(key)??JSON.stringify(value);
   if(json!==undefined)rows.set('w:'+key,json);
  }
 }
 return rows;
}
export function writeCombatDelta(sql,previous,next){
 let bytes=0,writes=0;
 for(const [key,json] of next){
  if(previous.get(key)===json)continue;
  sql.exec('INSERT OR REPLACE INTO combat_world_overlay (key,payload) VALUES (?,?)',key,json);
  writes++;bytes+=json.length;
 }
 for(const key of previous.keys())if(!next.has(key)){
  sql.exec('INSERT OR REPLACE INTO combat_world_overlay (key,payload) VALUES (?,NULL)',key);writes++;
 }
 return {writes,bytes};
}
export function restoreCombatOverlay(world,rows){
 for(const {key,payload} of rows){
  const parent=key.startsWith('p:')?(world.profiles??={}):world;
  const field=key.slice(2);
  if(payload===null)delete parent[field];
  else Object.defineProperty(parent,field,{value:JSON.parse(payload),writable:true,enumerable:true,configurable:true});
 }
 return world;
}

// SQLite bounds each row, not the whole room. Preserve the old checkpoint
// format for small worlds. For an oversized checkpoint, partition the profile
// ledger into the already-supported p: overlay rows. Older readers restore
// the same complete world via restoreCombatOverlay; no identity or item is
// erased, compressed lossily, or replaced. Must run in the caller's transaction.
const CHECKPOINT_SAFE_BYTES=7_500_000;
export function writeWorldCheckpoint(sql,payload){
 const oversized=payload.length>CHECKPOINT_SAFE_BYTES/3&&new TextEncoder().encode(payload).byteLength>CHECKPOINT_SAFE_BYTES;
 if(!oversized){
  sql.exec('INSERT OR REPLACE INTO world_state VALUES(1,?)',payload);
  sql.exec('DELETE FROM combat_world_overlay');
  return payload;
 }
 const base=JSON.parse(payload),profiles=base.profiles||{};
 base.profiles={};
 const checkpoint=JSON.stringify(base);
 // Never overwrite the only valid checkpoint if unrelated giant fields exceed
 // the row limit. In that case SQLite rolls back the enclosing transaction.
 sql.exec('INSERT OR REPLACE INTO world_state VALUES(1,?)',checkpoint);
 const prior=new Set(sql.exec('SELECT key FROM combat_world_overlay').toArray().map(r=>r.key));
 for(const [id,profile] of Object.entries(profiles)){
  const key='p:'+id,json=JSON.stringify(profile);
  // SQLite compares the stored row without copying every offline profile
  // back into JS or rewriting unchanged profile bytes.
  sql.exec('INSERT INTO combat_world_overlay (key,payload) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET payload=excluded.payload WHERE combat_world_overlay.payload IS NOT excluded.payload',key,json);
  prior.delete(key);
 }
 // All other fields are now in the fresh checkpoint. Remove old deltas
 // rather than writing tombstones that would delete those current fields.
 for(const key of prior.keys())sql.exec('DELETE FROM combat_world_overlay WHERE key=?',key);
 return checkpoint;
}


// Every committed overlay row is already durable. A full checkpoint is a
// compaction, not a second combat commit: never perform it during sustained
// contact, or between individual casts before a fight is actually quiet.
export function quietCombatCheckpointDue(world,now,lastCheckpoint,lastActivity,connectedClients=0){
 // The overlay stores the latest row per key, never an accumulating event
 // history. Even a quiet 15-second interval can be interrupted by input.
 // Keep full-world SQLite compaction out of every live socket's path.
 return connectedClients===0&&now-Math.max(lastCheckpoint||0,lastActivity||0)>=15000&&
  !(world.persistentAttacks||[]).length&&!(world.pendingArtworkFlights||[]).length&&
  !Object.keys(world.prismLocks||{}).length&&!Object.keys(world.tidalLocks||{}).length&&
  !Object.values(world.profiles||{}).some(p=>p.channelWeapon||p.tidalChannelStats);
}
