import {collectComment} from './collect.js';
import {encodeCombatWorld} from './combat-world-cache.js';
import {combatRows} from './combat-persistence.js';
import {artworkDefinitions} from '../src/shared/artwork-library.js';
import {PLATFORMS} from '../src/shared/arena.js';
import galleryState from '../state.min.json' with {type:'json'};
const response=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
const PAGE=20;
export function initializeArtworkComments(sql){sql.exec('CREATE TABLE IF NOT EXISTS artwork_comments (id TEXT PRIMARY KEY, artwork_id TEXT NOT NULL, author TEXT NOT NULL, owner TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL)');sql.exec('CREATE INDEX IF NOT EXISTS artwork_comments_art_idx ON artwork_comments(artwork_id,created_at DESC,id DESC)');sql.exec('CREATE TABLE IF NOT EXISTS artwork_credits (artwork_id TEXT NOT NULL, owner TEXT NOT NULL, PRIMARY KEY(artwork_id,owner))');sql.exec('CREATE TABLE IF NOT EXISTS artwork_credit_migration (id INTEGER PRIMARY KEY CHECK(id=1))');if(!sql.exec('SELECT id FROM artwork_credit_migration WHERE id=1').toArray().length){sql.exec('INSERT OR IGNORE INTO artwork_credits SELECT artwork_id,owner FROM artwork_comments');sql.exec('INSERT OR IGNORE INTO artwork_credit_migration VALUES(1)');}}
export function artworkCreditCount(sql,id){return Number(sql.exec('SELECT COUNT(*) AS n FROM artwork_credits WHERE artwork_id=?',id).toArray()[0]?.n||0);}
export function removeArtworkComments(sql,ids){for(const id of ids){sql.exec('DELETE FROM artwork_comments WHERE artwork_id=?',id);sql.exec('DELETE FROM artwork_credits WHERE artwork_id=?',id);}}
function target(world,id,key){const record=(world.customArtworks||[]).find(a=>a.id===id)||galleryState.artworks?.[PLATFORMS.findIndex(p=>p.id===id)];return record&&record.owner!==key&&['image','video','model'].includes(record.type)&&artworkDefinitions(world).some(a=>a.id===id);}
export async function artworkCommentsApi(room,request,session,url){
 const id=url.searchParams.get('id')||'';if(id.length>128||!target(room.readWorld(),id,session.profile_key))return response({error:'Artwork unavailable'},404);
 const rateKey='art-comments:'+session.profile_key+':'+request.method;
 if(!room.consumeRate(rateKey,request.method==='POST'?12:60,60000))return response({error:'Too many requests'},429);
 if(request.method==='POST'){
  const reader=request.body?.getReader();if(!reader)return response({error:'Missing comment'},400);
  let bytes=0,parts=[];try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>8192){await reader.cancel();return response({error:'Comment too large'},413);}parts.push(value);}}finally{reader.releaseLock();}
  let body;try{body=JSON.parse(await new Blob(parts).text());}catch{return response({error:'Invalid comment'},400);}
  const text=typeof body?.text==='string'?body.text.trim():'';
  if(!text||text.length>500)return response({error:'Comment must contain 1–500 characters'},400);
  const world=room.readWorld(),profile=world.profiles?.[session.profile_key];if(!profile||!target(world,id,session.profile_key))return response({error:'Artwork unavailable'},404);
  const entry={id:crypto.randomUUID(),author:profile.name,text,createdAt:Date.now()};
  let collectRewardWorld=null;
  room.ctx.storage.transactionSync(()=>{room.sql.exec('INSERT INTO artwork_comments VALUES(?,?,?,?,?,?)',entry.id,id,entry.author,session.profile_key,entry.text,entry.createdAt);room.sql.exec('INSERT OR IGNORE INTO artwork_credits VALUES(?,?)',id,session.profile_key);collectRewardWorld=collectComment(room,world,session.profile_key,id,entry.createdAt);});
  if(collectRewardWorld)room.broadcastWorld(collectRewardWorld);
  return response({comment:entry,credit:artworkCreditCount(room.sql,id)});
 }
 const page=Math.max(0,Math.min(Math.floor(Number.MAX_SAFE_INTEGER/PAGE),Math.floor(Number(url.searchParams.get('page'))||0)));
 const rows=room.sql.exec('SELECT id,author,text,created_at AS createdAt FROM artwork_comments WHERE artwork_id=? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',id,PAGE+1,page*PAGE).toArray();
 return response({comments:rows.slice(0,PAGE),page,more:rows.length>PAGE,credit:artworkCreditCount(room.sql,id)});
}

// Monster comments have their own namespace and do not mint artwork
// CREDIT/Collect rewards. The request identifier makes a lost ACK safe.
export function initializeMonsterComments(sql){
 sql.exec('CREATE TABLE IF NOT EXISTS monster_comments (id TEXT PRIMARY KEY, monster_id TEXT NOT NULL, author TEXT NOT NULL, reviewer TEXT NOT NULL, request_id TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(reviewer,request_id))');
 sql.exec('CREATE INDEX IF NOT EXISTS monster_comments_target_idx ON monster_comments(monster_id,created_at DESC,id DESC)');
}
const monsterTarget=(world,id,key)=>(world.monsters||[]).find(m=>m.id===id&&m.active&&m.hp>0&&m.paper&&m.paperBrain?.owner&&m.paperBrain.owner!==key&&world.profiles?.[m.paperBrain.owner]);
const monsterCommentCount=(sql,id)=>Number(sql.exec('SELECT COUNT(*) AS n FROM monster_comments WHERE monster_id=?',id).toArray()[0]?.n||0);
export async function monsterCommentsApi(room,request,session,url){
 const id=url.searchParams.get('id')||'',key=session.profile_key;
 if(!id||id.length>128||!room.readWorld().profiles?.[key])return response({error:'Monster unavailable'},404);
 if(!room.consumeRate('monster-comments:'+key+':'+request.method,request.method==='POST'?12:60,60000))return response({error:'Too many requests'},429);
 if(request.method==='POST'){
  const reader=request.body?.getReader();if(!reader)return response({error:'Missing comment'},400);
  let bytes=0,parts=[];try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>8192){await reader.cancel();return response({error:'Comment too large'},413);}parts.push(value);}}finally{reader.releaseLock();}
  let body;try{body=JSON.parse(await new Blob(parts).text());}catch{return response({error:'Invalid comment'},400);}
  const text=typeof body?.text==='string'?body.text.trim():'',requestId=body?.requestId;
  if(!text||text.length>500)return response({error:'Comment must contain 1–500 characters'},400);
  if(typeof requestId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId))return response({error:'Invalid comment request'},400);
  const prior=room.sql.exec('SELECT id,monster_id AS monsterId,author,text,created_at AS createdAt FROM monster_comments WHERE reviewer=? AND request_id=?',key,requestId).toArray()[0];
  if(prior){
   if(prior.monsterId!==id||prior.text!==text)return response({error:'Comment request already used'},409);
   const {monsterId,...comment}=prior;return response({comment,count:monsterCommentCount(room.sql,id),hpAdded:10,replayed:true});
  }
  // Fork the live authoritative world only after awaiting the body. Never
  // mutate the shared read snapshot; persist comment+HP together or neither.
  const world=room.combatWorld(),profile=world.profiles?.[key],monster=monsterTarget(world,id,key);
  if(!profile||!monster)return response({error:'Monster unavailable'},404);
  if(!Number.isFinite(monster.maxHp)||monster.maxHp>Number.MAX_SAFE_INTEGER-10)return response({error:'Monster unavailable'},409);
  const entry={id:crypto.randomUUID(),author:profile.name,text,createdAt:Date.now()};
  monster.maxHp+=10;monster.hp=Math.min(monster.maxHp,monster.hp+10);world.revision=(world.revision||0)+1;
  const encoded=encodeCombatWorld(world,room.combatStateCache),rows=combatRows(world,encoded,true);
  room.ctx.storage.transactionSync(()=>{
   room.sql.exec('INSERT INTO monster_comments VALUES(?,?,?,?,?,?,?)',entry.id,id,entry.author,key,requestId,entry.text,entry.createdAt);
   room.saveCombat(world,encoded,rows);
  });
  room.installCombat(world,encoded,rows);room.broadcastWorld(world);
  return response({comment:entry,count:monsterCommentCount(room.sql,id),hpAdded:10,maxHp:monster.maxHp});
 }
 const monster=monsterTarget(room.readWorld(),id,key);
 if(!monster)return response({error:'Monster unavailable'},404);
 const page=Math.max(0,Math.min(Math.floor(Number.MAX_SAFE_INTEGER/PAGE),Math.floor(Number(url.searchParams.get('page'))||0)));
 const rows=room.sql.exec('SELECT id,author,text,created_at AS createdAt FROM monster_comments WHERE monster_id=? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',id,PAGE+1,page*PAGE).toArray();
 return response({comments:rows.slice(0,PAGE),page,more:rows.length>PAGE,count:monsterCommentCount(room.sql,id),maxHp:monster.maxHp});
}
