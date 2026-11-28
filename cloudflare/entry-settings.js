import {ENTRY_DEVICES,ENTRY_IMAGE_MAX,normalizeEntrySettings,updateEntrySettings,entryImageType} from '../src/shared/entry-settings.js';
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
   const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>20000){await reader.cancel();return json({error:'Settings too large'},413);}chunks.push(value);}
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
  }else publish(room,world,updateEntrySettings(old,patch));
  room.broadcastWorld(world);return json(publicEntrySettings(world));
 }catch(error){return json({error:error.message||'Unable to save settings'},400);}
}
