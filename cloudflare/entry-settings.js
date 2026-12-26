import {ENTRY_DEVICES,ENTRY_IMAGE_MAX,normalizeEntrySettings,normalizeBossFoil,updateEntrySettings,entryImageType} from '../src/shared/entry-settings.js';
import {normalizeDrawingReviews,addDrawingReview,normalizeDrawingLevelCap,validDrawingLevelCap} from '../src/shared/monster-drawing-score.js';
import {wantedSettings} from '../src/shared/wanted-list.js';
const CHUNK=512*1024;
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export function initializeEntryMedia(sql){
 sql.exec('CREATE TABLE IF NOT EXISTS entry_backgrounds (id TEXT PRIMARY KEY,type TEXT NOT NULL,size INTEGER NOT NULL)');
 sql.exec('CREATE TABLE IF NOT EXISTS entry_background_chunks (id TEXT NOT NULL,part INTEGER NOT NULL,data BLOB NOT NULL,PRIMARY KEY(id,part))');
}
export function publicEntrySettings(world){return {...normalizeEntrySettings(world.entrySettings),zalgo:wantedSettings(world).zalgo};}
export function entryBackgroundResponse(sql,id){
 if(!/^[a-f0-9-]{36}$/i.test(id))return json({error:'Image not found'},404);
 const meta=sql.exec('SELECT type,size FROM entry_backgrounds WHERE id=?',id).toArray()[0];if(!meta)return json({error:'Image not found'},404);
 return new Response(new ReadableStream({start(c){for(const row of sql.exec('SELECT data FROM entry_background_chunks WHERE id=? ORDER BY part',id))c.enqueue(new Uint8Array(row.data));c.close();}}),{headers:{'Content-Type':meta.type,'Content-Length':String(meta.size),'Cache-Control':'public,max-age=31536000,immutable','X-Content-Type-Options':'nosniff'}});
}
function publish(room,world,next){world.entrySettings=next;world.revision=(world.revision||0)+1;room.save(world);}
// One-time, compare-and-set repair for the invisible configuration observed
// immediately after the approved Diamond Dust release. Zero intensity remains
// a valid intentional setting for every other revision/tuple.
export function repairApprovedBossFoil(room){
 const matches=s=>s?.revision===15&&s.bossFoil?.hue===359&&s.bossFoil?.saturation===0&&s.bossFoil?.intensity===0&&s.bossFoil?.speed===3;
 if(!matches(room.readWorld().entrySettings))return false;
 const world=room.world(),old=world.entrySettings;
 if(!matches(old))return false;
 publish(room,world,{...old,bossFoil:normalizeBossFoil(null),revision:16});
 room.broadcastWorld(world);return true;
}
function drop(sql,id){if(id){sql.exec('DELETE FROM entry_background_chunks WHERE id=?',id);sql.exec('DELETE FROM entry_backgrounds WHERE id=?',id);}}
export async function entrySettingsApi(room,request,session,url){
 if(room.readWorld().profiles?.[session.profile_key]?.admin!==true)return json({error:'GM only'},403);
 if(!room.consumeRate('entry-settings:'+session.profile_key,20,60000))return json({error:'Too many requests'},429);
 const image=url.pathname==='/api/gm/entry-background',device=url.searchParams.get('device');
 if(image&&!ENTRY_DEVICES.includes(device))return json({error:'Invalid device'},400);
 let bytes=null,type='',patch=null,clear=false;
 try{
  if(image){
   clear=url.searchParams.get('clear')==='1';
   if(!clear){
    type=(request.headers.get('Content-Type')||'').split(';')[0];if(!['image/png','image/jpeg','image/webp'].includes(type))return json({error:'Use PNG, JPEG or WebP'},400);
    const reader=request.body?.getReader();if(!reader)return json({error:'Empty image'},400);
    const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>ENTRY_IMAGE_MAX){await reader.cancel();return json({error:'Image exceeds 5 MB'},413);}chunks.push(value);}
    bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}if(!entryImageType(type,bytes))return json({error:'Invalid image bytes'},400);
   }
  }else{
   const reader=request.body?.getReader();if(!reader)throw Error('Empty settings');
   const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>64000){await reader.cancel();return json({error:'Settings too large'},413);}chunks.push(value);}
   const raw=new Uint8Array(size);let offset=0;for(const c of chunks){raw.set(c,offset);offset+=c.length;}patch=JSON.parse(new TextDecoder().decode(raw));
  }
  // Re-read after asynchronous body reads. Never replace intervening gameplay or a newer image.
  const world=room.world();if(world.profiles?.[session.profile_key]?.admin!==true)return json({error:'GM only'},403);
  const old=normalizeEntrySettings(world.entrySettings),sql=room.sql;
  if(image){
   const id=clear?null:crypto.randomUUID(),next={...old,loadingBackground:{...old.loadingBackground,[device]:id},revision:old.revision+1};
   room.ctx.storage.transactionSync(()=>{
    if(id){sql.exec('INSERT INTO entry_backgrounds VALUES(?,?,?)',id,type,bytes.length);for(let i=0;i<bytes.length;i+=CHUNK)sql.exec('INSERT INTO entry_background_chunks VALUES(?,?,?)',id,i/CHUNK,bytes.slice(i,i+CHUNK));}
    publish(room,world,next);drop(sql,old.loadingBackground[device]);
   });
  }else{
   if(patch&&Object.hasOwn(patch,'seasonBossId')&&patch.seasonBossId!==null&&!(world.wildMonsterSpawns||[]).some(b=>b.boss===true&&b.id===patch.seasonBossId))throw Error('BOSS not found');
   publish(room,world,updateEntrySettings(old,patch));
  }
  room.broadcastWorld(world);return json(publicEntrySettings(world));
 }catch(error){return json({error:error.message||'Unable to save settings'},400);}
}

// A private, bounded GM-only bank: not projected into public world/entry
// snapshots. A draw stores just the chosen bilingual review or stock code.
const reviewSettingsResponse=world=>({reviews:normalizeDrawingReviews(world.monsterDrawingReviews),maxLevel:normalizeDrawingLevelCap(world.monsterDrawingLevelCap)});
export async function monsterDrawingReviewsApi(room,request,session){
 const key=session?.profile_key;
 if(room.readWorld().profiles?.[key]?.admin!==true)return json({error:'GM only'},403);
 if(!room.consumeRate('monster-drawing-reviews:'+key,20,60000))return json({error:'Too many requests'},429);
 if(request.method==='GET')return json(reviewSettingsResponse(room.readWorld()));
 if(request.method!=='POST')return json({error:'Method not allowed'},405);
 try{
  const reader=request.body?.getReader();if(!reader)throw Error('Empty review');
  const chunks=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>8192){await reader.cancel();return json({error:'Review too large'},413);}chunks.push(value);}
  const raw=new Uint8Array(size);let offset=0;for(const c of chunks){raw.set(c,offset);offset+=c.length;}
  const patch=JSON.parse(new TextDecoder().decode(raw)),world=room.world();
  // Re-check authority and read the latest bank after await. Concurrent GM
  // additions must not overwrite each other or intervening gameplay state.
  if(world.profiles?.[key]?.admin!==true)return json({error:'GM only'},403);
  if(patch?.action==='remove'){
   const rows=normalizeDrawingReviews(world.monsterDrawingReviews);
   if(typeof patch.id!=='string'||!rows.some(r=>r.id===patch.id))return json({error:'Review not found'},404);
   world.monsterDrawingReviews=rows.filter(r=>r.id!==patch.id);
  }else if(patch?.action==='set-level-cap'){
   if(!validDrawingLevelCap(patch.maxLevel))return json({error:'Starting level cap must be an integer from 1 to 999'},400);
   world.monsterDrawingLevelCap=patch.maxLevel;
  }else if(patch?.action==='add'){
   world.monsterDrawingReviews=addDrawingReview(world.monsterDrawingReviews,patch,crypto.randomUUID());
  }else return json({error:'Invalid review action'},400);
  room.save(world); // no public broadcast, and no additional game-loop work
  return json(reviewSettingsResponse(world));
 }catch(error){return json({error:error.message||'Unable to save review'},400);}
}
