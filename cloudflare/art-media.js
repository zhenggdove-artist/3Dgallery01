import {GIF_MAX_BYTES,validateArtworkGif} from '../src/shared/artwork-gif.js';
import {validateArtworkBytes} from '../src/shared/artwork-media-format.js';
import {RENDER_TYPES,RENDER_MAX,inspectRenderAsset} from '../src/shared/artwork-render-format.js';
import {BAKE_MAX,inspectArtworkBake} from '../src/shared/artwork-bake-format.js';
import {LOD_MAX,inspectArtworkLOD} from '../src/shared/artwork-lod-format.js';
const MAX=32*1024*1024,CHUNK=512*1024,RENDER_QUOTA=256*1024*1024;
export function initializeArtMedia(sql){sql.exec('CREATE TABLE IF NOT EXISTS art_media (id TEXT PRIMARY KEY, owner TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, created_at INTEGER NOT NULL)');sql.exec('CREATE TABLE IF NOT EXISTS art_media_chunks (id TEXT NOT NULL, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(id,part))');sql.exec('CREATE TABLE IF NOT EXISTS art_media_blobs (hash TEXT PRIMARY KEY, storage_id TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL)');sql.exec('CREATE TABLE IF NOT EXISTS art_media_links (id TEXT PRIMARY KEY, hash TEXT NOT NULL)');sql.exec('CREATE INDEX IF NOT EXISTS art_media_links_hash ON art_media_links(hash)');sql.exec('CREATE TABLE IF NOT EXISTS art_render_v1 (key TEXT PRIMARY KEY,size INTEGER NOT NULL,created_at INTEGER NOT NULL,sha256 TEXT)');if(!sql.exec('PRAGMA table_info(art_render_v1)').toArray().some(c=>c.name==='sha256'))sql.exec('ALTER TABLE art_render_v1 ADD COLUMN sha256 TEXT');}
// Each upload keeps its own owner and media ID. Only immutable bytes are shared.
export function deleteArtMedia(sql,id){deleteArtworkRenderIfLast(sql,id);const link=sql.exec('SELECT hash FROM art_media_links WHERE id=?',id).toArray()[0];sql.exec('DELETE FROM art_media WHERE id=?',id);if(!link){sql.exec('DELETE FROM art_media_chunks WHERE id=?',id);return;}sql.exec('DELETE FROM art_media_links WHERE id=?',id);if(!sql.exec('SELECT id FROM art_media_links WHERE hash=? LIMIT 1',link.hash).toArray().length){const blob=sql.exec('SELECT storage_id FROM art_media_blobs WHERE hash=?',link.hash).toArray()[0];if(blob)sql.exec('DELETE FROM art_media_chunks WHERE id=?',blob.storage_id);sql.exec('DELETE FROM art_media_blobs WHERE hash=?',link.hash);}}
function physicalArtBytes(sql){return Number(sql.exec('SELECT COALESCE(SUM(m.size),0) AS n FROM art_media m LEFT JOIN art_media_links l ON m.id=l.id WHERE l.id IS NULL').toArray()[0].n)+Number(sql.exec('SELECT COALESCE(SUM(size),0) AS n FROM art_media_blobs').toArray()[0].n);}
export function artMediaHealth(sql){const sum=q=>Number(sql.exec(q).toArray()[0]?.n||0),logicalBytes=sum('SELECT COALESCE(SUM(size),0) AS n FROM art_media'),legacyBytes=sum('SELECT COALESCE(SUM(m.size),0) AS n FROM art_media m LEFT JOIN art_media_links l ON m.id=l.id WHERE l.id IS NULL'),physicalBytes=legacyBytes+sum('SELECT COALESCE(SUM(size),0) AS n FROM art_media_blobs');return {logicalBytes,physicalBytes,savedBytes:Math.max(0,logicalBytes-physicalBytes),limitBytes:256*1024*1024,assets:sum('SELECT COUNT(*) AS n FROM art_media'),uniqueNewBlobs:sum('SELECT COUNT(*) AS n FROM art_media_blobs'),renderAssets:sum('SELECT COUNT(*) AS n FROM art_render_v1'),renderBytes:sum('SELECT COALESCE(SUM(size),0) AS n FROM art_render_v1'),renderLimitBytes:RENDER_QUOTA,formats:sql.exec('SELECT type,COUNT(*) AS count,SUM(size) AS bytes FROM art_media GROUP BY type ORDER BY type').toArray()};}
export async function uploadArtMedia(request,session,room){
 const world=room.world(),admin=world.profiles?.[session.profile_key]?.admin===true;
 if(!admin&&session.role!=='fighter')return Response.json({error:'Join as a fighter to upload artwork'},{status:403});
 if(!admin&&!world.profiles?.[session.profile_key]?.wanted?.name)return Response.json({error:'Register in the Wanted List before uploading artwork.'},{status:403});
 const type=(request.headers.get('Content-Type')||'').split(';')[0];if(!['image/png','image/jpeg','image/webp','image/gif','video/mp4','video/webm','model/gltf-binary'].includes(type))return Response.json({error:'Unsupported artwork format'},{status:400});
 if(!room.consumeRate('art-upload:'+session.profile_key,admin?8:3,60000))return Response.json({error:'Upload limit reached'},{status:429});
 const reader=request.body?.getReader(),chunks=[];let size=0;if(!reader)return Response.json({error:'Empty file'},{status:400});for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>(type==='image/gif'?GIF_MAX_BYTES:admin?MAX:8*1024*1024)){await reader.cancel();return Response.json({error:type==='image/gif'?'GIF exceeds 2 MB':admin?'Artwork exceeds 32 MB':'Player artwork exceeds 8 MB'},{status:413});}chunks.push(value);}if(!size)return Response.json({error:'Empty file'},{status:400});
 // Re-read after the asynchronous upload. Reclaim only expired, unplaced GIFs;
 // never delete media still referenced by any published artwork.
 if(type==='image/gif'){
  const latest=room.world(),retained=new Set((latest.customArtworks||[]).map(a=>a.mediaId));
  room.ctx.storage.transactionSync(()=>{for(const row of room.sql.exec("SELECT id FROM art_media WHERE type='image/gif' AND created_at<?",Date.now()-3600000).toArray()){if(retained.has(row.id))continue;deleteArtMedia(room.sql,row.id);}});
 }
 const data=new Uint8Array(size);let offset=0;for(const c of chunks){data.set(c,offset);offset+=c.length;}chunks.length=0;
 try{if(type==='image/gif')validateArtworkGif(data);else validateArtworkBytes(data,type);}catch(error){return Response.json({error:error.message||'Invalid artwork bytes'},{status:400});}
 const digest=await crypto.subtle.digest('SHA-256',data),sha256=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join(''),hash=type+':'+sha256;
 const id=crypto.randomUUID();let full=false;
 room.ctx.storage.transactionSync(()=>{
  const prior=room.sql.exec('SELECT storage_id,size FROM art_media_blobs WHERE hash=?',hash).toArray()[0];
  if(!prior&&physicalArtBytes(room.sql)+size>256*1024*1024){full=true;return;}
  if(!prior){room.sql.exec('INSERT INTO art_media_blobs VALUES(?,?,?,?)',hash,id,type,size);for(let i=0;i<size;i+=CHUNK)room.sql.exec('INSERT INTO art_media_chunks VALUES(?,?,?)',id,i/CHUNK,data.slice(i,i+CHUNK));}
  room.sql.exec('INSERT INTO art_media VALUES(?,?,?,?,?)',id,session.profile_key,type,size,Date.now());
  room.sql.exec('INSERT INTO art_media_links VALUES(?,?)',id,hash);
 });
 if(full)return Response.json({error:'Gallery upload storage limit reached (256 MB)'},{status:413});
 return Response.json({id,type,size,sha256,...artworkRenderInfo(room.sql,id)});
}
export function getArtMedia(sql,id,request){
 const meta=sql.exec('SELECT m.type,m.size,COALESCE(b.storage_id,m.id) AS storage_id FROM art_media m LEFT JOIN art_media_links l ON m.id=l.id LEFT JOIN art_media_blobs b ON l.hash=b.hash WHERE m.id=?',id).toArray()[0];
 if(!meta)return Response.json({error:'Artwork file missing'},{status:404});
 let start=0,end=meta.size-1,status=200;const range=request?.headers.get('Range');
 const headers={'Content-Type':meta.type,'Cache-Control':'public,max-age=31536000,immutable','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'};
 if(range){
  const match=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(!match||(!match[1]&&!match[2]))return new Response(null,{status:416,headers:{'Content-Range':`bytes */${meta.size}`}});
  if(!match[1])start=Math.max(0,meta.size-Number(match[2]));
  else {start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));}
  if(start>end||start>=meta.size)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${meta.size}`}});
  status=206;headers['Content-Range']=`bytes ${start}-${end}/${meta.size}`;
 }
 headers['Content-Length']=String(end-start+1);
 if(request?.method==='HEAD')return new Response(null,{status,headers});
 let part=Math.floor(start/CHUNK),last=Math.floor(end/CHUNK);
 const stream=new ReadableStream({pull(controller){if(part>last){controller.close();return;}const row=sql.exec('SELECT data FROM art_media_chunks WHERE id=? AND part=?',meta.storage_id,part).toArray()[0];if(!row){controller.error(Error('Artwork chunk missing'));return;}const bytes=new Uint8Array(row.data),base=part++*CHUNK;controller.enqueue(bytes.subarray(Math.max(0,start-base),Math.min(bytes.length,end-base+1)));if(part>last)controller.close();}});
 // Workers infer Content-Length from FixedLengthStream; preserve exact Range framing for Safari.
 if(typeof FixedLengthStream==='function'){const fixed=new FixedLengthStream(end-start+1);void stream.pipeTo(fixed.writable).catch(()=>{});return new Response(fixed.readable,{status,headers});}
 return new Response(stream,{status,headers});
}

// Separate, bounded render derivative storage. Dedup only within the original
// owner's identical source hashes; an uploader cannot alter other owners' art.
function renderParent(sql,id){
 const row=sql.exec('SELECT m.owner,m.type,l.hash FROM art_media m LEFT JOIN art_media_links l ON m.id=l.id WHERE m.id=?',id).toArray()[0];
 if(!row||!RENDER_TYPES.has(row.type))return null;
 return {...row,key:JSON.stringify([row.owner,row.hash||id])};
}
export function artworkRenderInfo(sql,id){
 const parent=renderParent(sql,id),meta=parent&&sql.exec('SELECT size,sha256 FROM art_render_v1 WHERE key=?',parent.key).toArray()[0];
 const lod=parent&&sql.exec('SELECT size FROM art_render_v1 WHERE key=?','lod-v1:'+parent.key).toArray()[0];return {...(meta?{renderV1:true,...(meta.sha256?{renderHash:meta.sha256}:{})}:{}),...(lod?{lodV1:true}:{})};
}
// The public manifest is requested on every login. The old per-artwork
// projection issued up to six synchronous SQLite reads for each exhibit
// when prepare=1. Fetch metadata in bounded IN batches, with the exact
// same owner/hash key construction and no media bytes or owner disclosure.
export function artworkRenderInfoBatch(sql,ids){
 const unique=[...new Set(ids)],keys=new Map(),meta=new Map(),out=new Map();
 for(let start=0;start<unique.length;start+=50){
  const batch=unique.slice(start,start+50),q=batch.map(()=>'?').join(',');
  for(const row of sql.exec(`SELECT m.id,m.owner,m.type,l.hash FROM art_media m LEFT JOIN art_media_links l ON m.id=l.id WHERE m.id IN (${q})`,...batch)){
   if(RENDER_TYPES.has(row.type))keys.set(row.id,JSON.stringify([row.owner,row.hash||row.id]));
  }
 }
 const renderKeys=[...new Set([...keys.values()].flatMap(key=>[key,'lod-v1:'+key]))];
 for(let start=0;start<renderKeys.length;start+=50){
  const batch=renderKeys.slice(start,start+50),q=batch.map(()=>'?').join(',');
  for(const row of sql.exec(`SELECT key,size,sha256 FROM art_render_v1 WHERE key IN (${q})`,...batch))meta.set(row.key,row);
 }
 for(const id of unique){const key=keys.get(id),render=meta.get(key),lod=meta.get('lod-v1:'+key);out.set(id,{...(render?{renderV1:true,...(render.sha256?{renderHash:render.sha256}:{})}:{}),...(lod?{lodV1:true}:{})});}
 return out;
}
export function artworkRenderExists(sql,id){return artworkRenderInfo(sql,id).renderV1===true;}
function deleteArtworkRenderIfLast(sql,id){
 const parent=renderParent(sql,id);if(!parent)return;
 if(parent.hash&&sql.exec('SELECT m.id FROM art_media m JOIN art_media_links l ON m.id=l.id WHERE m.owner=? AND l.hash=? AND m.id!=? LIMIT 1',parent.owner,parent.hash,id).toArray().length)return;
 for(const key of [parent.key,'native-bake-v1:'+parent.key,'lod-v1:'+parent.key]){sql.exec('DELETE FROM art_render_v1 WHERE key=?',key);sql.exec('DELETE FROM art_media_chunks WHERE id=?','render-v1:'+key);}
}
// Read only a bounded prefix of the existing validated 64px LOD.
export function collectLOD(sql,id){
 const parent=renderParent(sql,id);if(!parent)return null;
 const row=sql.exec('SELECT substr(data,1,22576) AS data FROM art_media_chunks WHERE id=? AND part=0','render-v1:lod-v1:'+parent.key).toArray()[0];
 if(!row)return null;const bytes=new Uint8Array(row.data);if(bytes.length<48)return null;
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),w=d.getUint32(8,true),h=d.getUint32(12,true);
 if(d.getUint32(0,true)!==0x31444f4c||!w||!h||w>16384||h>16384)return null;
 const dim=s=>[Math.max(1,Math.round(w*Math.min(1,s/Math.max(w,h)))),Math.max(1,Math.round(h*Math.min(1,s/Math.max(w,h))))];
 const [w32,h32]=dim(32),[width,height]=dim(64),offset=48+2048+w32*h32*4,end=offset+width*height*4;
 return bytes.length>=end?{width,height,data:bytes.slice(offset,end)}:null;
}
export function getArtworkRender(sql,id,request,bake=false){
 const parent=renderParent(sql,id),key=parent&&(bake==='lod'?'lod-v1:'+parent.key:bake?'native-bake-v1:'+parent.key:parent.key),meta=key&&sql.exec('SELECT size FROM art_render_v1 WHERE key=?',key).toArray()[0];
 if(!meta)return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
 const headers={'Content-Type':'application/octet-stream','Cache-Control':'public,max-age=31536000,immutable','X-Content-Type-Options':'nosniff','Content-Length':String(meta.size)};
 if(request.method==='HEAD')return new Response(null,{headers});
 let part=0;
 const stream=new ReadableStream({pull(controller){
  const row=sql.exec('SELECT data FROM art_media_chunks WHERE id=? AND part=?','render-v1:'+key,part++).toArray()[0];
  if(!row){controller.error(Error('Render asset chunk missing'));return;}
  controller.enqueue(new Uint8Array(row.data));if(part*CHUNK>=meta.size)controller.close();
 }});
 if(typeof FixedLengthStream==='function'){const fixed=new FixedLengthStream(meta.size);void stream.pipeTo(fixed.writable).catch(()=>{});return new Response(fixed.readable,{headers});}
 return new Response(stream,{headers});
}
export async function uploadArtworkRender(request,session,room,id,bake=false){
 const parent=renderParent(room.sql,id),admin=room.world().profiles?.[session.profile_key]?.admin===true;
 if(!parent)return Response.json({error:'Original image missing'},{status:404});
 if(parent.owner!==session.profile_key&&!admin)return Response.json({error:'Original owner or GM only'},{status:403});
 const key=bake==='lod'?'lod-v1:'+parent.key:bake?'native-bake-v1:'+parent.key:parent.key;
 const exists=()=>!!room.sql.exec('SELECT size FROM art_render_v1 WHERE key=?',key).toArray()[0];
 if(bake&&!/^(image\/(jpeg|png|webp)):[a-f0-9]{64}$/.test(parent.hash||''))return Response.json({error:'Original has no verified source hash'}, {status:409});
 if(exists())return Response.json({ok:true,reused:true});
 if(!room.consumeRate('art-render:'+session.profile_key,admin?120:12,60000))return Response.json({error:'Render upload limit reached'},{status:429});
 const reader=request.body?.getReader();if(!reader)return Response.json({error:'Empty render asset'},{status:400});
 let size=0;const chunks=[];
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>(bake==='lod'?LOD_MAX:bake?BAKE_MAX:RENDER_MAX)){await reader.cancel();return Response.json({error:'Render asset too large'},{status:413});}chunks.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}chunks.length=0;
 try{if(bake==='lod')inspectArtworkLOD(bytes,parent.hash.slice(parent.hash.lastIndexOf(':')+1));else if(bake)inspectArtworkBake(bytes,parent.hash.slice(parent.hash.lastIndexOf(':')+1));else inspectRenderAsset(bytes);}catch(error){return Response.json({error:error.message},{status:400});}
 const digest=await crypto.subtle.digest('SHA-256',bytes),sha256=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 let result=200;
 room.ctx.storage.transactionSync(()=>{
  const current=renderParent(room.sql,id);if(!current||current.key!==parent.key){result=404;return;}
  if(exists())return;
  const used=Number(room.sql.exec('SELECT COALESCE(SUM(size),0) AS n FROM art_render_v1').toArray()[0].n);
  if(used+size>RENDER_QUOTA){result=413;return;}
  for(let i=0;i<size;i+=CHUNK)room.sql.exec('INSERT INTO art_media_chunks VALUES(?,?,?)','render-v1:'+key,i/CHUNK,bytes.slice(i,i+CHUNK));
  room.sql.exec('INSERT INTO art_render_v1 (key,size,created_at,sha256) VALUES(?,?,?,?)',key,size,Date.now(),sha256);
 });
 return Response.json({ok:result===200,...(result===200?(bake==='lod'?{lodV1:true}:bake?{bakeV1:true}:artworkRenderInfo(room.sql,id)):{})},{status:result});
}
