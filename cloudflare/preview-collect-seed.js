import {addArtwork,artworkAppearanceDefaults} from '../src/shared/artwork-library.js';
const OWNER='preview-collect-artist';
function bytes(b64){return Uint8Array.from(atob(b64),x=>x.charCodeAt(0));}
// Only the preview subclass calls this. Once per fixture schema, transactional,
// local copies of public exhibition images; no production identities or credits.
export function seedPreviewCollect(room,rows){
 if(room.env.TEMPLE_PREVIEW!=='true'||!Array.isArray(rows)||rows.length<10)return;
 const sql=room.sql;sql.exec('CREATE TABLE IF NOT EXISTS preview_collect_seed(id INTEGER PRIMARY KEY)');
 if(sql.exec('SELECT 1 FROM preview_collect_seed WHERE id=3').toArray().length)return;
 const hadMixed=sql.exec('SELECT 1 FROM preview_collect_seed WHERE id=2').toArray().length>0;
 const hadImages=sql.exec('SELECT 1 FROM preview_collect_seed WHERE id=1').toArray().length>0;
 const world=room.world(),now=Date.now();
 room.ctx.storage.transactionSync(()=>{
  for(let i=0;i<rows.length;i++){
   const row=rows[i],mixed=!!row.kind;
   const mediaId='preview-collect-media-'+(mixed?row.kind:String(i+1).padStart(2,'0')),image=bytes(row.media||row.image),thumb=bytes(row.thumb),mime=row.mime||'image/jpeg';
   if(image.length>(mixed?2*1024*1024:768*1024)||thumb.length>8192)throw Error('Preview fixture too large');
   if((hadImages&&!mixed)||(hadMixed&&mixed)){
    // Never match by ordinal: the public exhibition can change between builds.
    const matches=(world.customArtworks||[]).filter(a=>a.previewCollectFixture&&a.owner===OWNER&&a.title===row.title&&a.author===row.author&&a.type===(row.kind||'image'));
    if(matches.length!==1)continue;
    const a=matches[0],old=a.mediaId;
    if(!mixed&&mime==='image/png'&&a.mime!=='image/png'){
     const fresh=old+'-alpha-v3';
     sql.exec('INSERT OR IGNORE INTO art_media VALUES(?,?,?,?,?)',fresh,OWNER,mime,image.length,now);
     for(let j=0;j<image.length;j+=512*1024)sql.exec('INSERT OR IGNORE INTO art_media_chunks VALUES(?,?,?)',fresh,j/(512*1024),image.slice(j,j+512*1024));
     sql.exec('INSERT OR IGNORE INTO collect_thumbnails VALUES(?,?,?)',fresh,'image/jpeg',thumb);
     a.mediaId=fresh;a.mime=mime;a.version=(a.version||1)+1;
     const layout=world.artworkLayout[a.id];if(layout){const prior=artworkAppearanceDefaults({mime:'image/jpeg'}),next=artworkAppearanceDefaults(a);for(const k of ['depth','brightness','contrast','saturation','blackPoint'])if(layout.appearance?.[k]===prior[k])layout.appearance[k]=next[k];layout.revision=(layout.revision||0)+1;}
     sql.exec('UPDATE collect_entries SET media_id=? WHERE artwork_id=? AND media_id=?',fresh,a.id,old);world.revision++;
    }
    if(mixed&&row.kind==='model'){
     // Version thumbnail URL in the client; replace only this isolated fixture's JPEG.
     sql.exec('INSERT OR REPLACE INTO collect_thumbnails VALUES(?,?,?)',old,'image/jpeg',thumb);
    }
    continue;
   }
   sql.exec('INSERT OR IGNORE INTO art_media VALUES(?,?,?,?,?)',mediaId,OWNER,mime,image.length,now);
   for(let p=0;p<image.length;p+=512*1024)sql.exec('INSERT OR IGNORE INTO art_media_chunks VALUES(?,?,?)',mediaId,p/(512*1024),image.slice(p,p+512*1024));
   sql.exec('INSERT OR IGNORE INTO collect_thumbnails VALUES(?,?,?)',mediaId,'image/jpeg',thumb);
   const angle=i*Math.PI*2/rows.length,position=mixed?[row.kind==='video'?-13:13,2.6,13]:[Math.cos(angle)*22,2.6,Math.sin(angle)*22];
   const result=addArtwork(world,{admin:true,name:'Preview artist'},{key:OWNER,name:'Preview artist'}, {artwork:{title:row.title,author:row.author,position},verifiedArtMedia:{id:mediaId,type:mime}},now);
   if(result.error)throw Error(result.error);
   const a=result.artwork;a.previewCollectFixture=true;a.previewCollectSource=row.source;
   world.artworkLayout[a.id].rotation=[0,-angle+Math.PI/2,0];
  }
  room.save(world);sql.exec('INSERT OR IGNORE INTO preview_collect_seed VALUES(1)');sql.exec('INSERT OR IGNORE INTO preview_collect_seed VALUES(2)');sql.exec('INSERT OR IGNORE INTO preview_collect_seed VALUES(3)');
 });
}
