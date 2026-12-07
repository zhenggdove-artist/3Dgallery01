// Persistent encoded media only. Never store decoded pixels, models or GPU resources here.
const CACHE_NAME='ggtemple-artwork-media-v1';
const mediaURL=(base,id)=>base.replace(/\/$/,'')+'/api/art-media/'+encodeURIComponent(id);
async function openCache(storage=globalThis.caches){try{return await storage?.open(CACHE_NAME)||null;}catch{return null;}}
export async function cachedArtworkResponse(url,options={}){
 const cache=await openCache();let hit;
 if(cache)try{hit=await cache.match(url);}catch{}
 if(options.signal?.aborted)throw options.signal.reason||Error('Artwork load cancelled');
 return hit?.status===200?hit:fetch(url,options);
}
export async function cachedArtworkVideoURL(url,signal){
 const cache=await openCache();if(!cache)return null;
 try{const hit=await cache.match(url);if(hit?.status!==200)return null;
  const blob=await hit.blob();if(signal?.aborted)throw signal.reason||Error('Video load cancelled');
  return URL.createObjectURL(blob);
 }catch(error){if(signal?.aborted)throw error;return null;}
}
// One streaming download at a time; count artworks, deduplicate media bytes.
// Report failures separately: boot must not report 100% for missing originals.
export async function prepareGalleryMedia(records,base,onProgress=()=>{},storage=globalThis.caches,fetcher=globalThis.fetch){
 const counts=new Map();for(const a of records||[])if(typeof a.mediaId==='string'&&a.mediaId){const url=mediaURL(base,a.mediaId);counts.set(url,(counts.get(url)||0)+1);}
 const urls=[...counts],total=urls.reduce((n,[,count])=>n+count,0);
 let cached=0,failed=0;onProgress(0,total,0,0);
 if(!total)return {total,cached,failed};
 const cache=await openCache(storage);
 if(!cache){onProgress(0,total,0,total);return {total,cached,failed:total};}
 for(let i=0;i<urls.length;i++){
  const [url,count]=urls[i],controller=new AbortController(),timer=setTimeout(()=>controller.abort(Error('Gallery download timed out')),30000);
  try{
   const hit=await cache.match(url);
   if(hit?.status!==200){
    onProgress(cached,total,count,failed);
    const response=await fetcher(url,{signal:controller.signal});
    if(response.status!==200){await response.body?.cancel();throw Error('Gallery media HTTP '+response.status);}
    // Consume the original response directly, no clone/arrayBuffer or blob
    // accumulation in JS. A partial HTTP 206 is never inserted.
    await cache.put(url,response);
   }
   cached+=count;
  }catch(error){failed+=count;controller.abort();if(error?.name==='QuotaExceededError'){failed+=urls.slice(i+1).reduce((n,[,count])=>n+count,0);break;}}
  finally{clearTimeout(timer);onProgress(cached,total,0,failed);}
 }
 return {total,cached,failed};
}
