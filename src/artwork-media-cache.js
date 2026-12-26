// Persistent encoded media only. Never store decoded pixels, models or GPU resources here.
import {renderAssetURL} from './shared/artwork-render-format.js';
const CACHE_NAME='ggtemple-artwork-media-v1';
const mediaURL=(base,id)=>base.replace(/\/$/,'')+'/api/art-media/'+encodeURIComponent(id);
async function openCache(storage=globalThis.caches){try{return await storage?.open(CACHE_NAME)||null;}catch{return null;}}
export async function cachedArtworkOnly(url){const cache=await openCache();try{const hit=await cache?.match(url);return hit?.status===200?hit:null;}catch{return null;}}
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
// Bound simultaneous encoded streams independently of texture decoding; count artworks, deduplicate media bytes.
// Report failures separately: boot must not report 100% for missing originals.
export function artworkRenderAliases(records){const byHash=new Map(),aliases=new Map();for(const a of records||[])if(a.renderV1===true&&/^[a-f0-9]{64}$/.test(a.renderHash||'')){if(!byHash.has(a.renderHash))byHash.set(a.renderHash,a.mediaId);aliases.set(a.mediaId,byHash.get(a.renderHash));}return aliases;}
// An encoded archive is a speed optimization, never an authentication
// prerequisite. Bound only the extra wait after the core scene is ready.
// Abort unfinished streams, preserve complete cache entries, and let the
// existing authoritative room gallery load missing originals on demand.
export async function settleEntryGalleryCache(pending,controller,{graceMs=5000}={}){
 let timer;
 try{
  await Promise.race([pending,new Promise(resolve=>{
   timer=setTimeout(()=>{controller.abort();globalThis.templeIphoneDiag?.mark('entry-gallery-cache-deferred');resolve();},graceMs);
  })]);
 }finally{clearTimeout(timer);}
}
export async function prepareGalleryMedia(records,base,onProgress=()=>{},storage=globalThis.caches,fetcher=globalThis.fetch,{attempts=2,timeoutMs=120000,compressed=false,concurrency=1,signal=null}={}){
 const aliases=compressed?artworkRenderAliases(records):new Map(),retained=new Set();
 const counts=new Map();for(const a of records||[])if(typeof a.mediaId==='string'&&a.mediaId){const original=mediaURL(base,a.mediaId),derivative=renderAssetURL(base,a.mediaId);retained.add(original);if(a.renderV1===true)retained.add(derivative);const url=compressed&&a.renderV1===true?renderAssetURL(base,aliases.get(a.mediaId)||a.mediaId):original;counts.set(url,(counts.get(url)||0)+1);}
 const urls=[...counts],total=urls.reduce((n,[,count])=>n+count,0);
 let cached=0,failed=0;onProgress(0,total,0,0);
 if(!total)return {total,cached,failed};
 const cache=await openCache(storage);
 if(signal?.aborted)return {total,cached,failed:total-cached};
 if(!cache){onProgress(0,total,0,total,'Browser artwork storage unavailable');return {total,cached,failed:total};}
 // A previous exhibition must not permanently consume storage. Remove only
 // obsolete media for this backend, never other rooms or unrelated caches.
 if(typeof cache.keys==='function'&&typeof cache.delete==='function')try{const prefix=base.replace(/\/$/,'')+'/api/art-media/',renderPrefix=base.replace(/\/$/,'')+'/api/art-render/';for(const key of await cache.keys())if(!signal?.aborted&&(key.url.startsWith(prefix)||key.url.startsWith(renderPrefix))&&!retained.has(key.url))await cache.delete(key);}catch{}
 let lastError=null,next=0,active=0;
 async function consume(){
 while(next<urls.length&&!signal?.aborted){
  const [url,count]=urls[next++];let complete=false,quota=false;
  for(let attempt=0;attempt<attempts&&!complete&&!signal?.aborted;attempt++){
   let streaming=false;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(Error('Gallery download timed out')),timeoutMs);
   const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
   try{
    const hit=await cache.match(url);
    if(signal?.aborted)break;
    if(hit?.status!==200){
     streaming=true;active+=count;onProgress(cached,total,active,failed);
     const response=await fetcher(url,{signal:controller.signal});
     if(response.status!==200){await response.body?.cancel();throw Error('Gallery media HTTP '+response.status);}
     if(signal?.aborted){await response.body?.cancel();break;}
     await cache.put(url,response);
    }
    complete=true;cached+=count;
   }catch(error){lastError=String(error?.message||error);controller.abort();quota=error?.name==='QuotaExceededError';if(quota)break;}
   finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);if(streaming)active-=count;}
  }
  if(!complete)failed+=count;
  if(quota){failed+=urls.slice(next).reduce((n,[,nItems])=>n+nItems,0);next=urls.length;}
  if(!signal?.aborted)onProgress(cached,total,active,failed,failed?lastError:null);
 }
 }
 await Promise.all(Array.from({length:Math.min(urls.length,3,Math.max(1,concurrency|0))},consume));
 return {total,cached,failed:signal?.aborted?total-cached:failed};
}

// Share only immutable decoded source data, never a mutable media clock,
// canvas, material, or per-artwork texture state. Last owner frees the entry.
// A cancelled consumer cannot abort another consumer's shared decode.
export class ImmutableArtworkAssets{
 constructor(){this.entries=new Map();}
 acquire(key,create,destroy=null){
  let entry=this.entries.get(key);
  if(!entry){
   const controller=new AbortController();
   entry={controller,refs:0,promise:null,ready:false,value:null};
   this.entries.set(key,entry);
   entry.promise=Promise.resolve().then(()=>create(controller.signal)).then(value=>{
    if(entry.refs===0){destroy?.(value);return value;}
    entry.ready=true;entry.value=value;return value;
   }).catch(error=>{
    if(this.entries.get(key)===entry)this.entries.delete(key);
    throw error;
   });
  }
  entry.refs++;let released=false;
  return {promise:entry.promise,release:()=>{
   if(released)return;released=true;
   if(--entry.refs===0){
    if(this.entries.get(key)===entry)this.entries.delete(key);
    entry.controller.abort(Error('No remaining artwork owners'));
    if(entry.ready){const value=entry.value;entry.ready=false;entry.value=null;destroy?.(value);}
   }
  }};
 }
}
// Byte-identical native images can have different upload IDs. The existing
// per-URL lease remains authoritative; its value borrows one content lease.
// Sharing is scoped to the owning renderer and declared MIME, not dimensions,
// title or filename. Never share mutable video/GIF playback or models.
const nativeSourcePools=new WeakMap(),nativeSourceLeases=new WeakMap();
async function nativeContentDigest(blob){
 if(!globalThis.crypto?.subtle||blob.size>8*1024*1024)return null;
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function acquireNativeImageContent(owner,blob,mime,create,destroy,digest=nativeContentDigest){
 let hash=null;
 if(owner&&['image/jpeg','image/png','image/webp'].includes(mime)&&blob.type===mime){
  try{hash=await digest(blob);}catch{}
 }
 if(!hash)return create();
 let pool=nativeSourcePools.get(owner);if(!pool){pool=new ImmutableArtworkAssets();nativeSourcePools.set(owner,pool);}
 const lease=pool.acquire(mime+':'+blob.size+':'+hash,create,destroy);
 try{
  const source=await lease.promise;
  let leases=nativeSourceLeases.get(source);if(!leases){leases=[];nativeSourceLeases.set(source,leases);}
  leases.push(lease);
  globalThis.templeIphoneDiag?.mark('image-native-content-lease',leases.length,blob.size);
  return source;
 }catch(error){lease.release();throw error;}
}
export function releaseNativeImageContent(source,destroy){
 const leases=nativeSourceLeases.get(source);
 if(!leases?.length){destroy(source);return;}
 const lease=leases.pop();if(!leases.length)nativeSourceLeases.delete(source);
 lease.release();
}
export const immutableArtworkAssets=new ImmutableArtworkAssets();
// An already decoded shared source does not need to redownload its encoded bytes.
export const artworkAssetReady=key=>immutableArtworkAssets.entries.get(key)?.ready===true;
const artworkAssetLeases=new WeakMap();
export async function acquireArtworkAsset(root,key,create,signal,destroy=null){
 if(signal?.aborted)throw signal.reason||Error('Artwork load cancelled');
 const lease=immutableArtworkAssets.acquire(key,create,destroy);
 let leases=artworkAssetLeases.get(root);
 if(!leases)artworkAssetLeases.set(root,leases=[]);
 leases.push(lease);
 let abort;
 try{
  const result=signal?await Promise.race([lease.promise,new Promise((_,reject)=>{
   abort=()=>reject(signal.reason||Error('Artwork load cancelled'));
   signal.addEventListener('abort',abort,{once:true});
   if(signal.aborted)abort();
  })]):await lease.promise;
  if(signal?.aborted)throw signal.reason||Error('Artwork load cancelled');
  return result;
 }catch(error){lease.release();const index=leases.indexOf(lease);if(index>=0)leases.splice(index,1);if(!leases.length&&artworkAssetLeases.get(root)===leases)artworkAssetLeases.delete(root);throw error;}
 finally{if(abort)signal.removeEventListener('abort',abort);}
}
export function releaseArtworkAssets(root){
 const leases=artworkAssetLeases.get(root);artworkAssetLeases.delete(root);
 for(const lease of leases||[])lease.release();
}

// One encoded Blob URL per immutable media ID; every exhibit still owns an
// independent HTMLVideoElement, decoder, clock, audio and RGBA texture.
export function acquireCachedArtworkVideoURL(root,url,signal){
 return acquireArtworkAsset(root,'video-url:'+url,sharedSignal=>cachedArtworkVideoURL(url,sharedSignal),signal,value=>{if(value)URL.revokeObjectURL(value);});
}
