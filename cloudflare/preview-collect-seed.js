import {addArtwork} from '../src/shared/artwork-library.js';
const OWNER='preview-collect-artist';
function bytes(b64){return Uint8Array.from(atob(b64),x=>x.charCodeAt(0));}
// Only the preview subclass calls this. Once per fixture schema, transactional,
// local copies of public exhibition images; no production identities or credits.
export function seedPreviewCollect(room,rows){
 if(room.env.TEMPLE_PREVIEW!=='true'||!Array.isArray(rows)||rows.length<10)return;
 const sql=room.sql;sql.exec('CREATE TABLE IF NOT EXISTS preview_collect_seed(id INTEGER PRIMARY KEY)');
 if(sql.exec('SELECT 1 FROM preview_collect_seed WHERE id=1').toArray().length)return;
 const world=room.world(),now=Date.now();
 room.ctx.storage.transactionSync(()=>{
  for(let i=0;i<rows.length;i++){
   const row=rows[i],mediaId='preview-collect-media-'+String(i+1).padStart(2,'0'),image=bytes(row.image),thumb=bytes(row.thumb);
   if(image.length>262144||thumb.length>8192)throw Error('Preview fixture too large');
   sql.exec('INSERT OR IGNORE INTO art_media VALUES(?,?,?,?,?)',mediaId,OWNER,'image/jpeg',image.length,now);
   sql.exec('INSERT OR IGNORE INTO art_media_chunks VALUES(?,?,?)',mediaId,0,image);
   sql.exec('INSERT OR IGNORE INTO collect_thumbnails VALUES(?,?,?)',mediaId,'image/jpeg',thumb);
   const angle=i*Math.PI*2/rows.length,position=[Math.cos(angle)*22,2.6,Math.sin(angle)*22];
   const result=addArtwork(world,{admin:true,name:'Preview artist'},{key:OWNER,name:'Preview artist'}, {artwork:{title:row.title,author:row.author,position},verifiedArtMedia:{id:mediaId,type:'image/jpeg'}},now);
   if(result.error)throw Error(result.error);
   const a=result.artwork;a.previewCollectFixture=true;a.previewCollectSource=row.source;
   world.artworkLayout[a.id].rotation=[0,-angle+Math.PI/2,0];
  }
  room.save(world);sql.exec('INSERT INTO preview_collect_seed VALUES(1)');
 });
}
