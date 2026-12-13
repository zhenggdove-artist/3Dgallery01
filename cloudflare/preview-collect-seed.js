const OWNER='preview-collect-artist';
// Only this preview namespace's exhibition is refreshed. Keep local work and player records.
export function seedPreviewCollect(room,{rows,revision}){
 if(room.env.TEMPLE_PREVIEW!=='true'||!rows?.length)return;
 const sql=room.sql;
 sql.exec('CREATE TABLE IF NOT EXISTS preview_exhibition(id INTEGER PRIMARY KEY, revision TEXT)');
 if(sql.exec('SELECT revision FROM preview_exhibition WHERE id=1').toArray()[0]?.revision===revision)return;
 const world=room.world(),now=Date.now();
 room.ctx.storage.transactionSync(()=>{
  world.customArtworks=(world.customArtworks||[]).filter(a=>{
   if(!a.previewCollectFixture||a.owner!==OWNER)return true;
   delete world.artworkLayout[a.id];delete world.artworks[a.id];return false;
  });
  for(const row of rows){
   const {id,mime,size,type,title,author,position,audioEnabled,lodV1}=row;
   const mediaId='preview-collect-media-'+row.key;
   const thumb=Uint8Array.from(atob(row.thumb),c=>c.charCodeAt(0));
   sql.exec('INSERT OR IGNORE INTO art_media VALUES(?,?,?,?,?)',mediaId,OWNER,mime,size,now);
   sql.exec('INSERT OR REPLACE INTO collect_thumbnails VALUES(?,?,?)',mediaId,'image/jpeg',thumb);
   world.customArtworks.push({id,mediaId,mime,type,title,author,position,audioEnabled,lodV1,owner:OWNER,createdAt:now,version:1,previewCollectFixture:true});
   world.artworks[id]={availableAt:0,holder:null,throwEvent:null};
   world.artworkLayout[id]={...row.layout,revision:1,updatedAt:now};
  }
  world.revision++;room.save(world);
  sql.exec('INSERT OR REPLACE INTO preview_exhibition VALUES(1,?)',revision);
 });
}
