// Build-only copy of the publicly displayed exhibition. No production client
// credentials, profiles, room database, settings or runtime fetches.
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {renderModelSnapshot} from './preview-model-render.mjs';
const origin='https://temple-arena.zhenggdove-artist.workers.dev';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function get(path){
 for(let attempt=0;;attempt++){
  try{
   const r=await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(45000)});
   if(!r.ok||!r.body)throw Error('Public exhibition HTTP '+r.status);
   const chunks=[];let size=0;
   for await(const b of r.body){
    if((size+=b.length)>25*1024*1024)throw Error('Exhibit exceeds static asset limit');
    chunks.push(b);
   }
   if(!size)throw Error('Empty exhibit');
   return Buffer.concat(chunks);
  }catch(e){if(attempt>=2)throw e;await new Promise(r=>setTimeout(r,3000*2**attempt));}
 }
}
export async function buildExhibition(root){
 const dir=join(root,'exhibition');await mkdir(dir,{recursive:true});
 const {artworks,layouts}=JSON.parse(await get('/api/gallery-media-manifest?prepare=1'));
 if(!artworks?.length||!layouts)throw Error('Missing exhibition manifest');
 const rows=new Array(artworks.length);let next=0;
 async function copy(){
  while(next<artworks.length){
   const i=next++,a=artworks[i],layout=layouts[a.id];
   if(!/^[\w-]{1,128}$/.test(a.mediaId)||!layout||!['image','model','video'].includes(a.type))throw Error('Invalid exhibit metadata at '+i);
   const raw=await get('/api/art-media/'+a.mediaId);
   const digest=hash(raw),key=digest.slice(0,32),file=join(dir,key+'.bin');
   await writeFile(file,raw);
   if(a.lodV1)await writeFile(join(dir,key+'.lod'),await get('/api/art-lod/'+a.mediaId));
   // Only the Collect icon is reduced. The gameplay media is byte-identical.
   const thumb=a.type==='model'?await renderModelSnapshot(raw):execFileSync('ffmpeg',['-loglevel','error','-threads','1','-i',file,'-frames:v','1','-vf','scale=96:96:force_original_aspect_ratio=decrease','-c:v','mjpeg','-threads','1','-q:v','8','-f','image2pipe','pipe:1'],{timeout:30000});
   if(thumb.length<12||thumb.length>8192)throw Error('Invalid thumbnail at '+i);
   const {position,rotation,scale,appearance,title,author}=layout;
   rows[i]={id:'art-exhibit-'+hash(a.id).slice(0,24),key,digest,size:raw.length,mime:a.mime,type:a.type,title:a.title,author:a.author,position:a.position,audioEnabled:!!a.audioEnabled,lodV1:!!a.lodV1,layout:{position,rotation,scale,appearance,title,author},thumb:thumb.toString('base64')};
  }
 }
 // The immutable public assets are served by the same live Durable Object
 // as combat. Serial downloads avoid loading three large exhibits at once
 // just to build a preview; never publish a partial snapshot.
 await copy();
 console.log('Exhibition snapshot:',rows.length,'works,',rows.reduce((n,a)=>n+a.size,0),'bytes,',rows.filter(a=>a.lodV1).length,'LOD files');
 return {rows,revision:hash(JSON.stringify(rows))};
}
