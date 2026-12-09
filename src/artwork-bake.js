import {BAKE_MAX} from './shared/artwork-bake-format.js';
const STILL=new Set(['image/jpeg','image/png','image/webp']);
export const bakeURL=(base,id)=>base.replace(/\/$/,'')+'/api/art-bake/'+encodeURIComponent(id);
// Never add a second native context to a mobile viewer/uploader. Automatic
// preparation is limited to desktops reporting >=8 GiB; explicit GM batch
// may run on desktop browsers without the deviceMemory API.
export function canBakeArtwork({explicit=false}={}){
 const n=globalThis.navigator;if(!n||typeof Worker!=='function'||typeof OffscreenCanvas!=='function'||!globalThis.crypto?.subtle)return false;
 if(globalThis.matchMedia?.('(pointer:coarse)').matches||/iPhone|iPad|iPod|Android/i.test(n.userAgent||'')||n.platform==='MacIntel'&&n.maxTouchPoints>1)return false;
 return Number(n.deviceMemory)>=8||(explicit&&n.deviceMemory==null);
}
let active=null;
async function boundedFetch(url,options={},read=null){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(Error('Artwork bake transfer timed out')),30000);try{const response=await fetch(url,{...options,signal:controller.signal});return read?await read(response):response;}finally{clearTimeout(timer);}}
export async function bakeArtworkOnce(blob,hash,{explicit=false}={}){
 if(!STILL.has(blob?.type)||!/^[a-f0-9]{64}$/.test(hash||'')||!canBakeArtwork({explicit})||active)return null;
 const task=new Promise(resolve=>{
  let worker,timer,done=false;
  const finish=result=>{if(done)return;done=true;clearTimeout(timer);worker?.terminate();resolve(result);};
  try{
   const url=new URL('./artwork-bake-worker.js',import.meta.url);url.search=new URL(import.meta.url).search;
   worker=new Worker(url,{type:'module'});worker.onmessage=({data})=>finish(data?.bake instanceof Blob&&data.bake.size<=BAKE_MAX?data.bake:null);
   worker.onerror=worker.onmessageerror=()=>finish(null);timer=setTimeout(()=>finish(null),120000);worker.postMessage({blob,hash});
  }catch{finish(null);}
 });
 active=task;try{return await task;}finally{if(active===task)active=null;}
}
export async function publishArtworkBake(network,id,blob,hash,{explicit=false,knownMissing=false}={}){
 if(!STILL.has(blob?.type)||!canBakeArtwork({explicit}))return false;
 try{
  const url=bakeURL(network.base,id);if(!knownMissing){const probe=await boundedFetch(url,{method:'HEAD',cache:'no-store'});if(probe.ok)return true;if(probe.status!==404)return false;}
  if(!hash){const d=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());hash=Array.from(new Uint8Array(d),x=>x.toString(16).padStart(2,'0')).join('');}
  const bake=await bakeArtworkOnce(blob,hash,{explicit});if(!bake)return false;
  const response=await boundedFetch(url,{method:'POST',headers:{Authorization:'Bearer '+network.token,'Content-Type':'application/octet-stream'},body:bake});
  return response.ok;
 }catch{return false;}
}
export async function migrateArtworkBakes(network,records,onProgress=()=>{}){
 const ids=new Map((records||[]).filter(a=>STILL.has(a.mime)).map(a=>[a.mediaId,a]));let completed=0,skipped=0,failed=0;
 for(const [id] of ids){try{
  const probe=await boundedFetch(bakeURL(network.base,id),{method:'HEAD',cache:'no-store'});if(probe.ok){skipped++;continue;}if(probe.status!==404)throw Error('Bake endpoint unavailable');
  const blob=await boundedFetch(network.base+'/api/art-media/'+encodeURIComponent(id),{},async response=>{if(!response.ok)throw Error('Original missing');return response.blob();});
  if(await publishArtworkBake(network,id,blob,null,{explicit:true,knownMissing:true}))completed++;else failed++;
 }catch{failed++;}finally{onProgress({completed,skipped,failed,total:ids.size});}}
 return {completed,skipped,failed,total:ids.size};
}
