import {artworkDefinitions} from '../src/shared/artwork-library.js';
import {PLATFORMS} from '../src/shared/arena.js';
import galleryState from '../state.min.json' with {type:'json'};
const response=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
const MAX=200,PAGE=20;
export function initializeArtworkComments(sql){sql.exec('CREATE TABLE IF NOT EXISTS artwork_comments (id TEXT PRIMARY KEY, artwork_id TEXT NOT NULL, author TEXT NOT NULL, owner TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL)');sql.exec('CREATE INDEX IF NOT EXISTS artwork_comments_art_idx ON artwork_comments(artwork_id,created_at DESC,id DESC)');sql.exec('CREATE INDEX IF NOT EXISTS artwork_comments_credit_idx ON artwork_comments(artwork_id,owner)');}
export function artworkCreditCount(sql,id){return Number(sql.exec('SELECT COUNT(DISTINCT owner) AS n FROM artwork_comments WHERE artwork_id=?',id).toArray()[0]?.n||0);}
export function removeArtworkComments(sql,ids){for(const id of ids)sql.exec('DELETE FROM artwork_comments WHERE artwork_id=?',id);}
function target(world,id,key){const record=(world.customArtworks||[]).find(a=>a.id===id)||galleryState.artworks?.[PLATFORMS.findIndex(p=>p.id===id)];return record&&record.owner!==key&&['image','video'].includes(record.type)&&artworkDefinitions(world).some(a=>a.id===id);}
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
  const count=Number(room.sql.exec('SELECT COUNT(*) AS n FROM artwork_comments WHERE artwork_id=?',id).toArray()[0].n);if(count>=MAX)return response({error:'This artwork has reached its 200-comment capacity'},409);
  room.ctx.storage.transactionSync(()=>room.sql.exec('INSERT INTO artwork_comments VALUES(?,?,?,?,?,?)',entry.id,id,entry.author,session.profile_key,entry.text,entry.createdAt));
  return response({comment:entry,credit:artworkCreditCount(room.sql,id)});
 }
 const page=Math.max(0,Math.min(Math.ceil(MAX/PAGE)-1,Math.floor(Number(url.searchParams.get('page'))||0)));
 const rows=room.sql.exec('SELECT id,author,text,created_at AS createdAt FROM artwork_comments WHERE artwork_id=? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',id,PAGE+1,page*PAGE).toArray();
 return response({comments:rows.slice(0,PAGE),page,more:rows.length>PAGE,credit:artworkCreditCount(room.sql,id)});
}
