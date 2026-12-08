import {RENDER_TYPES,renderAssetURL} from './shared/artwork-render-format.js';
export function compileArtworkRender(blob,{timeoutMs=180000}={}){
 if(!RENDER_TYPES.has(blob.type)||typeof Worker!=='function'||typeof OffscreenCanvas!=='function')return Promise.resolve(null);
 return new Promise(resolve=>{
  let worker,timer,done=false;const finish=result=>{if(done)return;done=true;clearTimeout(timer);worker?.terminate();resolve(result);};
  try{
   const workerURL=new URL('./artwork-render-encoder-worker.js',import.meta.url);workerURL.search=new URL(import.meta.url).search;
   const formatURL=new URL('./shared/artwork-render-format.js',import.meta.url);formatURL.search=workerURL.search;
   const encoderURL=new URL('../vendor/basis-encoder/basis_encoder.js',import.meta.url);
   worker=new Worker(workerURL);worker.onmessage=({data})=>finish(data?.bytes?new Blob([data.bytes],{type:'application/octet-stream'}):null);
   worker.onerror=worker.onmessageerror=()=>finish(null);timer=setTimeout(()=>finish(null),timeoutMs);
   worker.postMessage({blob,formatURL:formatURL.href,encoderURL:encoderURL.href});
  }catch{finish(null);}
 });
}
export async function publishArtworkRender(network,mediaId,blob){
 if(!blob)return false;const url=renderAssetURL(network.base,mediaId);
 const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+network.token,'Content-Type':'application/octet-stream'},body:blob});
 return r.ok;
}
// Explicit GM desktop migration. No viewer-side encoding, no repeated login work.
// Existing original media and placement IDs remain untouched.
export async function migrateArtworkRenders(network,records,onProgress=()=>{}){
 const ids=new Map((records||[]).filter(a=>RENDER_TYPES.has(a.mime)).map(a=>[a.mediaId,a]));
 let completed=0,skipped=0,failed=0;
 for(const [id] of ids){
  try{
   const probe=await fetch(renderAssetURL(network.base,id),{method:'HEAD',cache:'no-store'});
   if(probe.ok){skipped++;continue;}
   if(probe.status!==404)throw Error('Render asset endpoint unavailable');
   const source=await fetch(network.base+'/api/art-media/'+encodeURIComponent(id));if(!source.ok)throw Error('Original missing');
   const blob=await source.blob(),compiled=await compileArtworkRender(blob);
   if(compiled&&await publishArtworkRender(network,id,compiled))completed++;else failed++;
  }catch{failed++;}finally{onProgress({completed,skipped,failed,total:ids.size});}
 }
 return {completed,skipped,failed,total:ids.size};
}
