import * as THREE from 'three';
import {VISIBLE_ARTWORK_PRIORITY} from './native-artwork-load-queue.js';
import {makeArtworkProxy,compactArtworkLOD} from './artwork-lod.js';
import {copyNativeMipTail,clearNativeMipCopyProbe,nativeMipTailSize,supportsNativeMipTail,exactImplicitMipLevel} from './artwork-native-mip-pages.js';
import {staticJPEGKind} from './shared/static-artwork-jpeg.js';
import {packColdLabelPixels,unpackColdLabelPixels,useStablePaintPixels} from './paint-texture-source.js';
// Native decoding remains authoritative. Plain 8-bit PNG and unprofiled
// JPEG/WebP may archive only when every decoded alpha byte is opaque.
// Colour-managed, translucent, animated and oversized images retain their
// original native decode rather than risk a different visible pixel.
// No new timer, cache of encoded files, worker or GPU readback.
const sources=new WeakMap(),MAX_PIXELS=1024*1024,BAND=64;
export function isPlainOpaquePNG(bytes){
 if(bytes.length<33)return false;const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(d.getUint32(0)!==0x89504e47||d.getUint32(4)!==0x0d0a1a0a||d.getUint32(8)!==13||d.getUint32(12)!==0x49484452||bytes[24]!==8||![0,2,3,4,6].includes(bytes[25]))return false;
 const w=d.getUint32(16),h=d.getUint32(20);if(!w||!h||w*h>MAX_PIXELS)return false;
 const allowed=new Set(['IHDR','IDAT','IEND','PLTE','sRGB','pHYs','tEXt','zTXt','iTXt','tIME']);let data=false;
 for(let p=8;p+12<=bytes.length;){const n=d.getUint32(p),type=String.fromCharCode(...bytes.subarray(p+4,p+8));if(n>bytes.length-p-12||!allowed.has(type))return false;if(type==='IDAT')data=true;if(type==='IEND')return data&&n===0&&p+12===bytes.length;p+=n+12;}
 return false;
}
export function isPlainOpaqueJPEG(bytes){
 if(bytes.length<4||bytes[0]!==255||bytes[1]!==216)return false;
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let frame=false;
 for(let p=2;p+4<=bytes.length;){if(bytes[p++]!==255)return false;while(bytes[p]===255)p++;const marker=bytes[p++];if(marker===0xda)return frame;
  if(marker===0xd9||marker===0||p+2>bytes.length)return false;const n=d.getUint16(p);if(n<2||p+n>bytes.length)return false;
  if(marker>=0xe1&&marker<=0xef)return false;
  if([0xc0,0xc1,0xc2].includes(marker)){if(n<8||bytes[p+2]!==8||![1,3].includes(bytes[p+7]))return false;const w=d.getUint16(p+5),h=d.getUint16(p+3);if(!w||!h||w*h>MAX_PIXELS)return false;frame=true;}
  else if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xcc].includes(marker))return false;
  p+=n;
 }
 return false;
}
export function isPlainOpaqueWebP(bytes){
 if(bytes.length<20)return false;const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),ascii=(p,n)=>String.fromCharCode(...bytes.subarray(p,p+n));
 if(ascii(0,4)!=='RIFF'||ascii(8,4)!=='WEBP'||d.getUint32(4,true)+8!==bytes.length)return false;
 let image=false;
 for(let p=12;p+8<=bytes.length;){const type=ascii(p,4),n=d.getUint32(p+4,true),q=p+8;if(q+n+(n&1)>bytes.length)return false;
  if(type==='VP8X'){if(n!==10||bytes[q]!==0)return false;}
  else if(type==='VP8 '||type==='VP8L'){if(image)return false;image=true;}
  else return false;
  p=q+n+(n&1);if(p===bytes.length)return image;
 }return false;
}
// Bounded native JPEG inspection includes the narrowly validated MPF class.
export {staticLargeJPEG} from './shared/static-artwork-jpeg.js';
// Immutable Blob identity only. Keep the validation result, never the bytes.
// Content sharing and native residency inspect the very same file.
const validatedKinds=new WeakMap();
async function staticImageKind(blob,mime){
 if(!blob||blob.type!==mime)return 0;
 const known=validatedKinds.get(blob);if(known!==undefined)return known;
 const kind=mime==='image/jpeg'?await staticJPEGKind(blob):Number(await staticContainer(blob,mime));
 validatedKinds.set(blob,kind);return kind;
}
export async function isStaticArtworkImage(blob,mime){return (await staticImageKind(blob,mime))!==0;}
async function staticContainer(blob,mime){
 if(mime==='image/webp'){
  if(blob.type!=='image/webp')return false;
  const header=new Uint8Array(await blob.slice(0,12).arrayBuffer());
  if(header.length!==12)return false;
  const ascii=b=>String.fromCharCode(...b);
  if(ascii(header.subarray(0,4))!=='RIFF'||ascii(header.subarray(8,12))!=='WEBP'||new DataView(header.buffer).getUint32(4,true)+8!==blob.size)return false;
  let image=false,extended=false,p=12;
  for(let i=0;p+8<=blob.size&&i<512;i++){
   const b=new Uint8Array(await blob.slice(p,p+8).arrayBuffer()),tag=ascii(b.subarray(0,4)),n=new DataView(b.buffer).getUint32(4,true),next=p+8+n+(n&1);
   if(next>blob.size)return false;
   if(tag==='VP8X'){if(p!==12||extended||n!==10)return false;const flags=new Uint8Array(await blob.slice(p+8,p+9).arrayBuffer())[0];if(flags&2)return false;extended=true;}
   else if(tag==='ANIM'||tag==='ANMF')return false;
   else if(tag==='VP8 '||tag==='VP8L'){if(image||!n)return false;image=true;}
   else if(!['ALPH','ICCP','EXIF','XMP '].includes(tag))return false;
   p=next;
   if(p===blob.size)return image;
  }
  return false;
 }
 if(mime==='image/png'){
  if(blob.type!=='image/png')return false;
  // Validate every chunk. Batch adjacent headers in a bounded read window.
  // APNG or malformed/multi-image containers keep the existing native path.
  const windowBytes=256*1024;
  let start=0,bytes=new Uint8Array(await blob.slice(0,windowBytes).arrayBuffer());
  const sig=bytes.subarray(0,8);
  if(sig.length!==8||!sig.every((b,i)=>b===[137,80,78,71,13,10,26,10][i]))return false;
  let data=false;
  for(let p=8,i=0;p+12<=blob.size&&i<4096;i++){
   if(p-start+8>bytes.length){start=p;bytes=new Uint8Array(await blob.slice(p,p+windowBytes).arrayBuffer());}
   const b=bytes.subarray(p-start,p-start+8),n=new DataView(b.buffer,b.byteOffset,8).getUint32(0),tag=String.fromCharCode(...b.subarray(4));
   if(p+12+n>blob.size||i===0&&(tag!=='IHDR'||n!==13)||i!==0&&tag==='IHDR')return false;
   if(tag==='acTL'||tag==='fcTL'||tag==='fdAT')return false;
   if(tag==='IDAT')data=true;
   if(tag==='IEND')return data&&n===0&&p+12===blob.size;
   p+=n+12;
  }
 }
 return false;
}
export async function prepareOriginalImageSource(source,blob,mime,owner=null,lod=null,deferredDimensions=null){
 const image=source.data,w=lod?.width??deferredDimensions?.width??image.width,h=lod?.height??deferredDimensions?.height??image.height;if(lod)lod=compactArtworkLOD(lod);
 let eligible=false;
 const inspect=mime==='image/png'?isPlainOpaquePNG:mime==='image/jpeg'?isPlainOpaqueJPEG:mime==='image/webp'?isPlainOpaqueWebP:null;
 if(!lod&&!THREE.Cache.enabled&&w*h<=MAX_PIXELS&&inspect&&blob.size<=2*1024*1024){
  try{eligible=inspect(new Uint8Array(await blob.arrayBuffer()));}catch{}
 }
 let large=!!((lod||deferredDimensions)&&owner),jpegKind=0;if(!large&&owner?.manageOriginals&&!THREE.Cache.enabled&&w*h>MAX_PIXELS&&blob.size<w*h*4){try{const kind=await staticImageKind(blob,mime);if(mime==='image/jpeg')jpegKind=kind;large=kind!==0;}catch{}}
 sources.set(source,{width:w,height:h,mime,eligible,lod,deferredNative:!!deferredDimensions,members:new Set(),archive:null,packedBytes:0,blob:large?blob:null,owner:large?owner:null,pins:0,decode:null,released:false,revision:0,counters:{uploads:0,decodes:0,cancels:0,failures:0}});
 globalThis.templeIphoneDiag?.mark('image-native-policy',w,h,Number(large),mime==='image/jpeg'?1:mime==='image/png'?2:mime==='image/webp'?3:0,blob.size,jpegKind);
}
export function registerOriginalImageMember(member,owner=undefined){
 const state=sources.get(member.texture.source);if(!state)return;state.members.add(member);state.revision++;
 if(!state.owner)return;
 if(owner!==undefined&&owner!==state.owner){state.unsafe=true;return;}member.largeOwner=state.owner;state.owner.members.add(member);state.owner.regionFitUntil=0;
 const texture=member.texture,previous=texture.onUpdate;
 member.originalUpdate=previous;
 member.uploadHook=function(...args){try{previous?.apply(this,args);}finally{if(!state.released){if(state.owner.observing){state.revision++;state.counters.uploads++;member.observedGeneration=state.owner.generation;member.observedVersion=texture.version;state.owner.pending.add(texture.source);}else{state.unsafe=true;}}}};
 texture.onUpdate=member.uploadHook;
}
export function removeOriginalImageMember(member){
 if(!member)return;const state=sources.get(member.texture.source);if(!state)return;
 state.owner?.dropMipTail(member);state.owner?.deferredTails?.delete(member);state.members.delete(member);state.owner?.members.delete(member);if(state.owner){state.owner.regionFitUntil=0;state.owner.guardCapacity=Infinity;}state.revision++;member.removed=true;
 if(member.texture.onUpdate===member.uploadHook)member.texture.onUpdate=member.originalUpdate;
 if(state.owner&&state.members.size&&state.members.values().next().value.texture.source.data)state.owner.pending.add(member.texture.source);
}
export function largeArtworkMember(member){return !!member?.largeOwner&&sources.get(member.texture.source)?.owner===member.largeOwner;}
function disposeNativeImage(data){if(!data||THREE.Cache.enabled)return;if(typeof HTMLCanvasElement!=='undefined'&&data instanceof HTMLCanvasElement)data.width=data.height=0;else if(typeof ImageBitmap!=='undefined'&&data instanceof ImageBitmap)data.close();else data.removeAttribute?.('src');}
export function pinOriginalImageSource(source){const state=sources.get(source);if(!state?.owner)return ()=>{};state.pins++;let done=false;return ()=>{if(done)return;done=true;state.pins--;};}
export async function ensureOriginalImageSource(source,{reserved=false}={}){
 const state=sources.get(source);if(!state?.owner){restoreOriginalImageSource(source);return source.data;}
 if(state.released)throw Error('Artwork source released');
 if(source.data)return source.data;
 if(state.decode)return state.decode;
 const generation=state.owner.generation,blob=state.blob;
 const job=(async()=>{
  let url=null,image=null;state.counters.decodes++;
  try{
   if(!await (reserved?state.owner.waitForRetirements():state.owner.beforeDecode(state.width,state.height))||state.released||generation!==state.owner.generation)throw Error('Artwork decode invalidated before GPU retirement completion');
   url=URL.createObjectURL(blob);globalThis.templeIphoneDiag?.mark('image-native-restore-start',state.width,state.height);const texture=await new THREE.TextureLoader().loadAsync(url);image=texture.image;
   if(state.released||generation!==state.owner.generation){state.counters.cancels++;disposeNativeImage(image);throw Error('Artwork decode invalidated');}
   if(image.width!==state.width||image.height!==state.height){disposeNativeImage(image);throw Error('Artwork native dimensions changed');}
   source.data=image;globalThis.templeIphoneDiag?.mark('image-native-restore-ready',state.width,state.height);return image;
  }catch(error){state.counters.failures++;throw error;}
  finally{if(url)URL.revokeObjectURL(url);}
 })();
 state.decode=job;try{return await job;}finally{if(state.decode===job)state.decode=null;}
}
// When a missing original blocks a frame, check its retirement fence once
// after yielding to the browser. A busy GPU keeps the normal backoff.
// The same fence still guards every release.
function visibleFenceOptions(visible){
 if(!visible)return;
 let delay=1;
 return {pause(){
  const ms=delay;
  delay=10;
  return new Promise(resolve=>setTimeout(resolve,ms));
 }};
}

// Renderer-scoped coordination of existing Source ownership. No extra loop;
// only the installation lane, actual render submission and idle maintenance
// call these methods. The r160 renderer's texture and source versions must
// both be current before a fence can certify the pixels.
export class LargeArtworkUploads{
 constructor(renderer,{wait,manageOriginals=useStablePaintPixels(),budgetBytes=Infinity,clock=()=>performance.now(),recentMs=8000,peakBudgetBytes=Infinity,overflowWorkingSetBytes=0,externalBytes=()=>0,verifiedSavings=()=>0,verifiedBufferSavings=()=>0,strictScenePressure=false,desktopPredictiveGuard=null}={}){this.desktopPredictiveGuard=desktopPredictiveGuard;this.strictScenePressure=strictScenePressure;this.manageOriginals=manageOriginals;this.peakBudgetBytes=peakBudgetBytes;this.overflowWorkingSetBytes=overflowWorkingSetBytes;this.externalBytes=externalBytes;this.verifiedSavings=verifiedSavings;this.verifiedBufferSavings=verifiedBufferSavings;this.lastPeak=0;this.lastExternal=0;this.lastNative=0;this.lastReserve=0;this.renderer=renderer;this.wait=wait;this.clock=clock;this.recentMs=recentMs;this.generation=0;this.pending=new Set();this.confirmed=new Map();this.flight=null;this.observing=false;this.lost=false;this.members=new Set();this.budgetBytes=budgetBytes;this.pressureEvictions=0;this.pressureBytes=0;this.pressureDeferrals=0;this.pressureOverages=0;this.retirementSerial=0;this.retirementConfirmed=0;this.retirementFlight=null;this.retirementFences=0;this.retirementWaitMs=0;this.recentEvictions=0;this.restoreHits=0;this.restoreMisses=0;this.lastLimit=0;this.guardCapacity=Infinity;this.guardFullUntil=0;this.regionFitUntil=0;this.regionFit=false;this.regionalEvictions=0;this.nativeMipBytes=0;this.nativeMipCap=48*1024*1024;this.nativeMipHits=0;this.gateMembers=new Set();this.lastGateMembers=new Set();this.deferredTails=new Set();}
 // Called only on a real artwork draw or a successful native upload.
 // A view change alone is not a reason to discard an existing GL handle.
 used(member){member.lastUsedAt=this.clock();}
 beginGatePass(){if(!globalThis.templeIphoneDiag)return;const previous=this.lastGateMembers;this.lastGateMembers=this.gateMembers;this.gateMembers=previous;previous.clear();}
 recordGateMember(member){if(!globalThis.templeIphoneDiag)return;this.gateMembers.add(member);if(!this.lastGateMembers.has(member)){const s=sources.get(member.texture.source),detail=member.liveMipRejection?.()||{};globalThis.templeIphoneDiag?.mark('image-gate-member',member.texture.id,s?.width||0,s?.height||0,Number(!!member.nativeMipTail?.confirmed),this.gateMembers.size);globalThis.templeIphoneDiag?.mark('image-gate-mip-reason',member.texture.id,member.nativeMipTail?.level||0,detail.reason??-1,detail.part??-1,Math.round((detail.bound||0)*1000),member.restoreCost||0);}}
 recent(member,now=this.clock()){return member.lastUsedAt!==undefined&&now-member.lastUsedAt<this.recentMs;}
 regionalTailCandidate(member){if(!member.nativeMipTail?.confirmed)return false;try{return !!member.liveRegionalMipDemand?.(member.nativeMipTail.level);}catch{return false;}}
 regionalFullDistance(member){try{return Math.max(0,member.liveRegionalDistance?.()||0);}catch{return 0;}}
 noteRetirement(){this.retirementSerial++;this.guardCapacity=Infinity;}
 // GPU completion orders old commands before the next decode/upload. This
 // is not a claim that physical driver memory has already been reclaimed.
 async waitForRetirements(visible=false){
  while(this.retirementConfirmed!==this.retirementSerial){
   if(this.lost)return false;
   if(!this.retirementFlight){
    const serial=this.retirementSerial,generation=this.generation,start=this.clock();
    globalThis.templeIphoneDiag?.mark('image-gpu-retire-fence-start',serial);
    let job;job=Promise.resolve().then(()=>this.wait(this.renderer,visibleFenceOptions(visible))).then(ok=>{
     if(!ok||generation!==this.generation||this.lost)return false;
     this.retirementConfirmed=serial;this.retirementFences++;const ms=this.clock()-start;this.retirementWaitMs+=ms;
     globalThis.templeIphoneDiag?.mark('image-gpu-retire-fence-ready',serial,ms);return true;
    }).finally(()=>{if(this.retirementFlight===job)this.retirementFlight=null;});
    this.retirementFlight=job;
   }
   if(!await this.retirementFlight)return false;
  }
  return !this.lost;
 }
 ready(member){
  const t=member.texture,p=this.renderer.properties.get(t),sp=this.renderer.properties.get(t.source);
  return !this.lost&&!this.renderer.getContext().isContextLost()&&!!p.__webglTexture&&p.__version===t.version&&sp.__version===t.source.version;
 }
 begin(){this.observing=true;}
 // Actual draw priority is separate from stable, position-based retention.
 // A turn may change the urgent rank, but not which neighbourhood owns a map.
 inRegion(member){try{return !!member.liveRegion?.();}catch{return false;}}
 visibility(member,regional=this.inRegion(member)){try{return Math.max(member.liveVisibility?.()??2,regional?1:0);}catch{return 2;}}
 // Full-level eviction must respect current sampling demand, not just
 // frustum visibility. A validated tail can stand in for full levels only
 // when the current projection cannot sample any omitted mip.
 mipUsable(member){const t=member.nativeMipTail;if(!t||!t.confirmed||this.lost||t.generation!==this.generation||!this.renderer.properties.get(t.texture).__webglTexture)return false;try{return member.lod?!member.liveLODNear?.():!!member.liveMipDemand?.(t.level);}catch{return false;}}
 fullVisibility(member,regional){const rank=this.visibility(member,regional);return rank===2&&this.mipUsable(member)?1:rank;}
 selectMip(member,useTail){
  const t=useTail&&member.nativeMipTail,texture=t?t.texture:member.texture;
  if(member.nativeMipSelected===texture)return;
  member.nativeMipSelected=texture;
  for(const material of member.nativeMipMaterials||[])material.map=texture;
 }
 useNativeMip(member){
  if(member.lod){const near=!!member.liveLODNear?.(),full=near&&this.ready(member)&&member.lodFullGeneration===this.generation&&!member.restoreJob;this.selectMip(member,!full);return !near;}
  if(this.mipUsable(member)){if(member.nativeMipSelected!==member.nativeMipTail.texture){this.nativeMipHits++;globalThis.templeIphoneDiag?.mark('image-native-mip-hit',member.texture.id,this.nativeMipHits,this.nativeMipBytes);}this.selectMip(member,true);return true;}
  this.selectMip(member,false);return false;
 }
 dropMipTail(member){
  this.selectMip(member,false);
  const pending=member.pendingMipTail;if(pending){member.pendingMipTail=null;this.nativeMipBytes=Math.max(0,this.nativeMipBytes-pending.bytes);pending.texture.dispose();if(!this.lost)this.noteRetirement();}
  const t=member.nativeMipTail;if(!t)return;member.nativeMipTail=null;
  this.nativeMipBytes=Math.max(0,this.nativeMipBytes-t.bytes);const handle=this.renderer.properties.get(t.texture).__webglTexture;t.texture.dispose();if(handle&&!this.lost)this.noteRetirement();this.regionFitUntil=0;
 }
 retirePreparedFull(member){
  const source=member.texture.source,state=sources.get(source);
  if(!member.nativeMipTail?.confirmed||!this.ready(member)||!state||source.data||state.pins||state.unsafe||state.members.size!==1)return false;
  member.texture.dispose();member.dormant=true;member.gpuGeneration=-1;member.observedGeneration=-1;state.revision++;this.pending.delete(source);this.confirmed.delete(source);this.noteRetirement();
  globalThis.templeIphoneDiag?.mark('image-native-mip-prewarm-full-retired',member.texture.id,member.nativeMipTail.bytes);return true;
 }
 mipTargetLevel(member,state){
  if(member.lod||!member.nativeMipMaterials||!supportsNativeMipTail(this.renderer,member.texture))return 0;
  const current=member.nativeMipTail?.level||0,max=exactImplicitMipLevel(state.width,state.height);
  if(!max)return 0;
  if(!current)return member.nativeMipFailed?0:max;
  if(current>1&&!member.nativeMipPromotionFailed&&(member.finerMipRequested||member.liveMipDemand?.(1)&&!member.liveMipDemand?.(current)))return 1;
  return 0;
 }
 mipReserve(member,state,level=this.mipTargetLevel(member,state)){
  if(!level)return 0;
  const size=nativeMipTailSize(state.width,state.height,level);
  // Both chains must fit until the finer copy's fence succeeds.
  return this.nativeMipBytes+size.bytes<=this.nativeMipCap?size.bytes:0;
 }
 async installLOD(member,lod,materials){
  if(!largeArtworkMember(member)||this.lost||!lod||member.nativeMipTail)return false;
  const proxy=makeArtworkProxy(lod,member.texture,this.nativeMipCap-this.nativeMipBytes);if(!proxy)return false;
  // One bounded proxy reservation in the existing native lane; it counts
  // encoded/CPU/GPU bytes conservatively against the same working set.
  if(!this.makeRoom(member,proxy.bytes,false)||!await this.waitForRetirements()||member.removed){proxy.texture.dispose();return false;}
  const generation=this.generation;
  this.nativeMipBytes+=proxy.bytes;member.lod=true;member.nativeMipMaterials=materials;member.nativeMipTail=proxy;
  try{this.renderer.initTexture(proxy.texture);if(!this.uploadHealthy()||!await this.wait(this.renderer)||this.lost||generation!==this.generation||member.removed)throw Error('LOD proxy upload unconfirmed');proxy.confirmed=true;proxy.generation=generation;this.selectMip(member,true);this.parkUnseen(member);globalThis.templeIphoneDiag?.mark('image-lod-proxy-ready',proxy.size,proxy.bytes);return true;}
  catch(error){if(member.nativeMipTail===proxy){this.dropMipTail(member);member.lod=false;}throw error;}
 }
 async restoreLODProxy(member){
  const t=member.nativeMipTail;if(!member.lod||!t||this.lost||member.removed)return false;
  if(t.confirmed&&t.generation===this.generation&&this.renderer.properties.get(t.texture).__webglTexture)return true;
  const generation=this.generation;if(!await this.waitForRetirements()||this.lost||member.removed||generation!==this.generation)return false;
  this.renderer.initTexture(t.texture);if(!this.uploadHealthy()||!await this.wait(this.renderer)||this.lost||member.removed||generation!==this.generation)return false;
  t.confirmed=true;t.generation=generation;this.selectMip(member,true);return true;
 }
 updateLOD(member,queue,visible=true){
  if(!member.lod)return false;
  const t=member.nativeMipTail;
  if(!t?.confirmed||t.generation!==this.generation||!this.renderer.properties.get(t.texture).__webglTexture){
   if(!visible)return true;
   if(!member.restoreJob&&!this.lost&&performance.now()>=(member.proxyRetryAt||0)){const job=queue.enqueue(member,()=>this.restoreLODProxy(member),VISIBLE_ARTWORK_PRIORITY);member.restoreJob=job;job.then(ok=>{if(!ok)member.proxyRetryAt=performance.now()+1000;},()=>{member.proxyRetryAt=performance.now()+1000;}).finally(()=>{if(member.restoreJob===job)member.restoreJob=null;});}return false;
  }
  const near=!!member.liveLODNear?.();
  const full=near&&this.ready(member)&&member.lodFullGeneration===this.generation&&!member.restoreJob;
  this.selectMip(member,!full);
  if(near&&!full&&visible&&!member.restoreJob){
   this.observe(member,true,queue,{liveRank:()=>member.removed||!member.liveLODNear?.()||member.liveLODVisible?.()===false?0:2,priority:2,mipChecked:true});
  }else if(!near&&this.ready(member)&&!member.restoreJob&&performance.now()>=(member.lodDemoteRetryAt||0)){
   // Distance transition only; never evict a shared original still needed
   // by another near owner. The retained proxy already covers every draw.
   const handle=this.renderer.properties.get(member.texture).__webglTexture,entry=this.budgetSnapshot().handles.get(handle);
   if(entry&&this.evictHandle(entry,null,true))globalThis.templeIphoneDiag?.mark('image-lod-demoted',member.texture.id);else member.lodDemoteRetryAt=performance.now()+500;
  }
  return true;
 }
 async prepareMipTail(member,state,generation){
  const level=this.mipTargetLevel(member,state),bytes=this.mipReserve(member,state,level);if(!bytes||!this.ready(member)||this.lost)return;
  // Stay inside the same admission envelope. No new headroom is invented.
  if(this.budgetSnapshot().bytes+bytes>this.lastLimit)return;
  const start=this.clock(),old=member.nativeMipTail,tail=copyNativeMipTail(this.renderer,member.texture,state.width,state.height,level);
  if(!tail){if(old)member.nativeMipPromotionFailed=true;else member.nativeMipFailed=true;return;}
  // Keep the old ready chain until the candidate is fenced.
  tail.generation=generation;tail.confirmed=false;member.pendingMipTail=tail;this.nativeMipBytes+=tail.bytes;this.regionFitUntil=0;
  let ok=false;try{ok=await this.wait(this.renderer);}finally{
   if(member.pendingMipTail===tail&&(!ok||this.lost||generation!==this.generation||member.removed||state.released)){
    member.pendingMipTail=null;this.nativeMipBytes=Math.max(0,this.nativeMipBytes-tail.bytes);tail.texture.dispose();if(!this.lost)this.noteRetirement();
   }
  }
  if(member.pendingMipTail!==tail)return;
  member.pendingMipTail=null;tail.confirmed=true;
  if(old){this.dropMipTail(member);member.finerMipRequested=false;globalThis.templeIphoneDiag?.mark('image-native-mip-promoted',member.texture.id,old.level,level,tail.bytes);}
  member.nativeMipTail=tail;
  globalThis.templeIphoneDiag?.mark('image-native-mip-ready',member.texture.id,tail.bytes,this.nativeMipBytes,this.clock()-start);
 }
 // Only expand speculative warming to the entire neighbourhood when its
 // conservative original-pixel demand AND one native staging allocation fit
 // the last verified admission envelope. The actual upload still rechecks
 // makeRoom; this bounded cache never grants memory or blocks visible demand.
 // The estimated unmanaged scene is already above its own envelope.
 // Normal admission still permits visible original art; optional prediction
 // cannot spend headroom when the baseline itself is out of control.
 scenePressure(){return this.strictScenePressure&&this.lastExternal+this.lastNative>=this.peakBudgetBytes;}
 // Admission already measured these bytes. No extra traversal or polling.
 sceneSeverePressure(){return this.scenePressure()&&this.lastExternal+this.lastNative>=this.peakBudgetBytes+this.overflowWorkingSetBytes;}
 // Desktop can use unused capacity inside its existing resident envelope
 // for the immediate camera guard, never evict or exceed staged storage.
 // Apple/mobile keep the previous strict no-speculation pressure policy.
 guardBlocked(){return this.scenePressure()&&!this.desktopPredictiveGuard?.();}
 regionalFits(){
  if(this.scenePressure())return this.regionFit=false;
  // Only called when the native lane is idle; a time-only cache would reuse
  // the previous position or yaw's capacity decision after movement.
  this.regionFitUntil=0;
  const seen=new Set();let bytes=0,maxDecode=0;
  for(const m of this.members){
   if(m.removed||!this.inRegion(m)||seen.has(m.texture))continue;
   const state=sources.get(m.texture.source);if(!state||state.released)continue;
   seen.add(m.texture);if(m.nativeMipTail?.confirmed){bytes+=m.nativeMipTail.bytes;/* Planning never treats the current yaw as proof of all-direction fit. */ if(this.regionalTailCandidate(m)&&(!m.liveVisibility||m.liveVisibility()<2||this.mipUsable(m)))continue;}bytes+=rgba8TextureBytes(state.width,state.height,m.texture.generateMipmaps);
   if(!this.ready(m))maxDecode=Math.max(maxDecode,state.width*state.height*4);
  }
  const overflow=this.lastExternal+this.lastNative>=this.peakBudgetBytes;
  const credit=overflow?Math.min(Math.floor(Math.max(0,Number(this.verifiedSavings())||0)/2),32*1024*1024):Infinity;
  const limit=Math.min(this.lastLimit||0,this.budgetBytes);
  this.regionFit=bytes>0&&limit>0&&bytes+maxDecode<=limit&&(!overflow||this.lastNative+maxDecode<=credit);
  globalThis.templeIphoneDiag?.rare('image-regional-working-set',bytes,maxDecode,limit,Number(this.regionFit),this.regionalEvictions);
  return this.regionFit;
 }
 // Local admission: an oversized neighbourhood no longer prevents every
 // fitting speculative member. This precheck grants no allocation and the
 // serial upload must still run the complete makeRoom admission.
 regionalCandidate(queue,candidates=this.members){
  if(this.lost||this.scenePressure()||queue.active||queue.waiting||queue.pending.length||!this.lastLimit||candidates.length===0)return null;
  const snapshot=this.budgetSnapshot();if(snapshot.bytes>=this.lastLimit)return null;
  const now=this.clock(),native=this.nativeBytes(),overflow=this.lastExternal+native>=this.peakBudgetBytes;
  const credit=overflow?Math.min(Math.floor(Math.max(0,Number(this.verifiedSavings())||0)/2),32*1024*1024):Infinity;
  // Every missing original needs positive storage. Do not repeatedly score
  // candidates when the V319 allocation envelope cannot admit any of them.
  if(overflow&&(!credit||native>credit))return null;
  let best=null,bestScore=-Infinity,eligible=0;
  for(const m of candidates){
   if(m.removed||m.restoreJob||now<(m.speculativeRetryAt||0)||this.ready(m)||!m.liveVisibility||!this.inRegion(m)||this.regionalTailCandidate(m))continue;
   const state=sources.get(m.texture.source);if(!state||state.released||state.unsafe||state.decode)continue;
   const decode=m.texture.source.data?0:state.width*state.height*4,full=rgba8TextureBytes(state.width,state.height,m.texture.generateMipmaps),reserve=full;
   // Optional mip copies must not veto a fitting original; makeRoom is authoritative.
   // The current estimate is only a cheap reject. Actual admission rechecks
   // scene resources and retirement, and speculative work never evicts.
   if(snapshot.bytes+reserve>this.lastLimit||overflow&&(native+decode>credit||snapshot.bytes+reserve+native+decode>this.lastLimit)||!overflow&&this.lastExternal+native+decode+snapshot.bytes+reserve>this.peakBudgetBytes)continue;
   eligible++;const score=(m.restoreCost||0)/Math.max(1,full/1048576)+1/(1+this.regionalFullDistance(m));
   if(score>bestScore){best=m;bestScore=score;}
  }
  globalThis.templeIphoneDiag?.rare('image-regional-partial-plan',snapshot.bytes,native,this.lastLimit,eligible,best?.texture.id||0);
  return best;
 }
 budgetSnapshot(){
  const handles=new Map();let bytes=0;
  for(const m of this.members){if(m.removed||this.lost)continue;const s=sources.get(m.texture.source);if(!s)continue;const handle=this.renderer.properties.get(m.texture).__webglTexture;if(!handle)continue;let e=handles.get(handle);if(!e){e={members:[],bytes:rgba8TextureBytes(s.width,s.height,m.texture.generateMipmaps)};handles.set(handle,e);bytes+=e.bytes;}e.members.push(m);}
  return {bytes:bytes+this.nativeMipBytes,handles};
 }
 // Pressure-only exception for a nearer requested original: a farther,
 // currently offscreen LOD owner can yield its full handle ONLY when its
 // confirmed proxy survives. Never increase the budget, retire a visible
 // original, or swap solely because the camera turns. Distance hysteresis
 // prevents two equally near artworks from evicting one another.
 canYieldLOD(member,target){
  if(!target?.lod||member===target||!member.lod||!target.liveLODNear?.()||!member.liveLODVisible||member.liveLODVisible())return false;
  const tail=member.nativeMipTail;
  if(!tail?.confirmed||tail.generation!==this.generation||!this.renderer.properties.get(tail.texture).__webglTexture)return false;
  const near=this.regionalFullDistance(target),far=this.regionalFullDistance(member);
  return Number.isFinite(near)&&Number.isFinite(far)&&far>near+1;
 }
 // Dispose a complete unneeded GPU handle only if every sharing member is
 // reconstructible and outside the live camera. GL deletion is ordered by
 // WebGL; existing upload fences remain authoritative for new pixels.
 canEvictHandle(entry,target,allowGuard=false){
  return !this.lost&&!THREE.Cache.enabled&&!entry.members.some(m=>{const s=sources.get(m.texture.source);return m===target||m.removed||!m.liveVisibility||(this.fullVisibility(m)>(allowGuard?1:0)&&!(allowGuard&&this.canYieldLOD(m,target)))||!s||s.released||s.unsafe||s.pins||s.decode||m.restoreJob||!this.ready(m);});
 }
 evictHandle(entry,target,allowGuard=false){
  if(!this.canEvictHandle(entry,target,allowGuard))return false;
  const affected=new Set(),textures=new Set();
  for(const m of entry.members){const s=sources.get(m.texture.source);if(this.mipUsable(m)||this.canYieldLOD(m,target))this.selectMip(m,true);if(!textures.has(m.texture)){textures.add(m.texture);m.texture.dispose();}m.dormant=true;m.gpuGeneration=-1;m.observedGeneration=-1;s.revision++;affected.add(m.texture.source);}
  for(const source of affected){const s=sources.get(source);this.confirmed.delete(source);this.pending.delete(source);if(source.data&&[...s.members].every(m=>m.removed||m.dormant)){const image=source.data;source.data=null;disposeNativeImage(image);}else if(source.data)this.pending.add(source);}
  this.noteRetirement();this.pressureEvictions++;this.pressureBytes+=entry.bytes;if(entry.members.some(m=>this.recent(m)))this.recentEvictions++;
  globalThis.templeIphoneDiag?.mark('image-gpu-pressure-retired',entry.bytes,entry.members.length,this.pressureEvictions,entry.members[0]?.texture.id??-1);
  return true;
 }
 // Count native backing once per Source, separately from actual GL handles.
 nativeBytes(){const seen=new Set();let bytes=0;for(const m of this.members){const source=m.texture.source;if(m.removed||seen.has(source))continue;seen.add(source);const s=sources.get(source);if(s&&source.data)bytes+=s.width*s.height*4;}return bytes;}
 makeRoom(target=null,reserve=0,speculative=false,decodeReserve=0,fallbackReserve=null){
  if(this.lost||!Number.isFinite(this.budgetBytes)&&!Number.isFinite(this.peakBudgetBytes))return true;
  const snapshot=this.budgetSnapshot();let projected=snapshot.bytes+reserve;
  // An upper bound until a handle is freed. Never cache the dynamic peak
  // limit here: external scene memory can change independently.
  this.guardCapacity=this.budgetBytes-snapshot.bytes;
  const external=Number.isFinite(this.peakBudgetBytes)?Math.max(0,this.externalBytes(this.members)||0):0;
  const native=Number.isFinite(this.peakBudgetBytes)?this.nativeBytes():0;
  // When unmanaged baseline alone exceeds the peak budget, destroying every
  // managed image cannot satisfy it. Keep a separately bounded emergency
  // working set; deny speculative growth and report the unsatisfied baseline.
  const baselineOverflow=external+native>=this.peakBudgetBytes;
  // V321: keep the V319 resident limit. Verified savings are a prerequisite
  // for speculation, not permission to raise the mandatory allocation cap.
  const savings=baselineOverflow?Math.max(0,Number(this.verifiedSavings())||0):0;
  const credit=Math.min(Math.floor(savings/2),32*1024*1024);
  const bufferSavings=baselineOverflow?Math.max(0,Number(this.verifiedBufferSavings())||0):0;
  // Preserve the atlas saving as a safety reserve. Only newly certified
  // immutable vertex bytes can fund a small additional resident working set.
  const residentCredit=Math.min(Math.floor(bufferSavings/2),16*1024*1024);
  const limit=Math.min(this.budgetBytes,baselineOverflow?this.overflowWorkingSetBytes+residentCredit:Math.max(0,this.peakBudgetBytes-external-native-decodeReserve));
  // At the edge of baseline overflow the normal limit previously collapsed
  // to zero, just before jumping back to the existing emergency cap. Keep
  // only already-resident bytes (up to the existing uncredited fallback)
  // as an eviction floor, never as speculative or net-growth headroom.
  // A near LOD promotion already has a usable authored display proxy. It
  // is not a mandatory original without a fallback. V490 admitted a 55.9MB
  // GL chain on top of a 41.9MB decode while the external baseline was
  // 623.6MB: the emergency resident cap did not charge that native staging.
  // Budget both simultaneously, and never spend the emergency retention
  // floor on a new optional full allocation. The original Blob survives;
  // unchanged near demand retries after actual resource retirement.
  const optionalFull=!!target?.lod&&reserve>0;
  const stagingLimit=optionalFull&&baselineOverflow?Math.max(0,limit-native-decodeReserve):limit;
  const retentionLimit=optionalFull?stagingLimit:speculative||baselineOverflow?limit:Math.max(limit,Math.min(this.budgetBytes,this.overflowWorkingSetBytes,snapshot.bytes));
  // Optional mip storage is not an additional admission transaction. Both
  // choices use exactly the same fresh synchronous resource snapshot.
  // Mandatory allocations and all V319 peak/retirement guards are unchanged.
  const desktopGuard=baselineOverflow&&speculative&&this.desktopPredictiveGuard?.()===true;
  const overflowSpeculationBlocked=()=>desktopGuard?projected+native+decodeReserve>limit:(!credit||native+decodeReserve>credit||projected+native+decodeReserve>limit);
  if(speculative&&fallbackReserve!==null&&fallbackReserve<reserve&&(projected>limit||baselineOverflow&&overflowSpeculationBlocked())){reserve=fallbackReserve;projected=snapshot.bytes+reserve;}
  if(this.lastLimit!==limit){this.lastLimit=limit;this.regionFitUntil=0;}
  if(baselineOverflow)globalThis.templeIphoneDiag?.rare('image-peak-baseline-overflow',external,native,this.peakBudgetBytes,limit);
  this.lastExternal=external;this.lastNative=native;this.lastReserve=reserve+decodeReserve;this.lastPeak=projected+external+native+decodeReserve;
  globalThis.templeIphoneDiag?.mark('image-peak-admission',snapshot.bytes,external,native,reserve,decodeReserve,this.peakBudgetBytes,Number(speculative));
  // Prediction may spend only verified headroom and cannot evict a resident.
  // Charge BOTH decode and native staging against the fallback for speculative work.
  if(baselineOverflow&&speculative&&((this.strictScenePressure&&!desktopGuard)||overflowSpeculationBlocked())){this.pressureDeferrals++;return false;}
  if(baselineOverflow&&credit)globalThis.templeIphoneDiag?.rare('image-verified-headroom',savings,credit,projected,native,decodeReserve,limit,bufferSavings,residentCredit);
  // If external resources already consume more than the normal envelope
  // plus the whole emergency working set, a single large optional upload
  // cannot be made safe by purging managed neighbours alone. Keep the
  // preexisting proxy until actual scene relief; smaller promotions still
  // use their fully charged staging limit. No change to mandatory images.
  if(optionalFull&&baselineOverflow&&external+native>=this.peakBudgetBytes+this.overflowWorkingSetBytes&&reserve+decodeReserve>=this.overflowWorkingSetBytes*.75){
   this.pressureDeferrals++;target.promotionPeakDeferred=true;globalThis.templeIphoneDiag?.rare('image-lod-peak-staging-deferred',target.texture.id,external,native,reserve,decodeReserve,this.peakBudgetBytes);return false;
  }
  if(projected<=retentionLimit){if(target)target.promotionPeakDeferred=false;return true;}
  if(retentionLimit>limit)globalThis.templeIphoneDiag?.rare('image-budget-retention-floor',limit,retentionLimit,snapshot.bytes,reserve,decodeReserve);
  // Guard uploads may consume unused space only. They cannot evict a
  // resident texture, even one which is currently behind the camera.
  if(speculative){this.pressureDeferrals++;return false;}
  const now=this.clock();
  const candidates=[];
  for(const e of snapshot.handles.values()){
   if(e.members.includes(target))continue;
   let rank=0,regional=false,recent=false,last=-Infinity;
   for(const m of e.members){const local=this.inRegion(m);regional||=local;rank=Math.max(rank,this.canYieldLOD(m,target)?1:this.fullVisibility(m,local));recent||=this.recent(m,now);last=Math.max(last,m.lastUsedAt??-Infinity);}
   // Do not calculate tail certificates, distances or sort keys for handles
   // the existing rules cannot evict. Revalidate live visibility at disposal.
   if(rank>=2||!target&&(regional||rank!==0||recent))continue;
   candidates.push({e,rank,regional,recent,last,tail:e.members.every(m=>this.regionalTailCandidate(m)),distance:Math.min(...e.members.map(m=>this.regionalFullDistance(m))),cost:Math.max(...e.members.map(m=>m.restoreCost||0))});
  }
  // A near LOD promotion can be refused. Never throw away neighbours if
  // even all eligible handles together cannot fund the full texture.
  // Keep the live check at disposal too (including shared and pinned owners).
  if(target?.lod){
   let attainable=projected;
   for(const {e,rank} of candidates){
    if(this.canEvictHandle(e,target,rank===1))attainable-=e.bytes;
    if(attainable<=retentionLimit)break;
   }
   if(attainable>retentionLimit){
    this.pressureDeferrals++;
    globalThis.templeIphoneDiag?.rare('image-lod-full-budget-deferred',target.texture.id,attainable,retentionLimit,decodeReserve);
    return false;
   }
  }
  candidates
   .sort((a,b)=>Number(a.regional)-Number(b.regional)||Number(b.tail)-Number(a.tail)||(a.regional&&b.regional?Number(a.recent)-Number(b.recent)||a.cost-b.cost||b.distance-a.distance:0)||Number(a.recent)-Number(b.recent)||a.rank-b.rank||a.last-b.last||b.e.bytes-a.e.bytes);
  for(const {e,rank,recent,regional} of candidates){
   if(projected<=retentionLimit)break;
   // Generic pre-decode reservations must never evict the recent working
   // set or predictive guard. Actual visible demand may use the oldest
   // remaining off-camera resource only if no safer candidate fits.
   if(this.evictHandle(e,target,rank===1)){
    projected-=e.bytes;
    // An oversubscribed region is reported, not disguised as a safe fit.
    // Visible originals retain the existing last-resort admission contract.
    if(regional){this.regionalEvictions++;this.regionFitUntil=0;globalThis.templeIphoneDiag?.mark('image-regional-pressure-retired',e.bytes,this.regionalEvictions);}
   }
  }
  if(projected<=retentionLimit){if(target)target.promotionPeakDeferred=false;return true;}
  // A mandatory visible texture must never be refused, even if the complete
  // visible working set alone exceeds the estimated budget.
  if(target?.lod){this.pressureDeferrals++;globalThis.templeIphoneDiag?.rare('image-lod-full-budget-deferred',target.texture.id,projected,retentionLimit,decodeReserve);return false;}
  if(target){this.pressureOverages++;globalThis.templeIphoneDiag?.rare('image-gpu-budget-overage',projected,limit);}
  return true;
 }
 async beforeDecode(width=0,height=0){const known=Number.isSafeInteger(width)&&Number.isSafeInteger(height)&&width>0&&height>0&&Number.isSafeInteger(width*height*4);if(known)this.makeRoom(null,0,false,width*height*4);else this.makeRoom(null,48*1024*1024,false);return this.waitForRetirements();}
 pressureSnapshot(){return [this.budgetSnapshot().bytes,this.budgetBytes,this.pressureEvictions,this.pressureBytes,this.pressureDeferrals,this.pressureOverages,this.recentEvictions,this.retirementFences,Math.round(this.retirementWaitMs),this.restoreHits,this.restoreMisses];}
 end(){this.observing=false;}
 invalidate(lost){
  // Invalidate the old GL generation first, before touching optional mip
  // owners. A failed disposal must not let old fences certify new context
  // resources or stop the next member from invalidating its handle.
  this.generation++;this.lost=true;this.deferredTails.clear();this.pending.clear();this.confirmed.clear();this.flight=null;this.observing=false;this.retirementSerial=this.retirementConfirmed=0;this.retirementFlight=null;
  this.regionFitUntil=0;this.regionFit=false;this.lastLimit=0;this.guardCapacity=Infinity;this.guardFullUntil=0;
  try{
   clearNativeMipCopyProbe(this.renderer);
   const resetSources=new Set();
   for(const m of this.members){
    if(!lost&&!resetSources.has(m.texture.source)){resetSources.add(m.texture.source);const state=sources.get(m.texture.source);if(state){state.unsafe=false;state.explicitUploadUnsafe=false;}}
    try{
     if(m.lod&&m.nativeMipTail){m.nativeMipTail.confirmed=false;m.lodFullGeneration=-1;this.selectMip(m,true);}else this.dropMipTail(m);
    }catch(error){
     if(m.nativeMipTail)m.nativeMipTail.confirmed=false;
     console.warn('Artwork mip context invalidation failed',error);globalThis.templeIphoneDiag?.rare('image-context-invalidate-failed');
    }finally{m.nativeMipFailed=false;m.nativeMipPromotionFailed=false;m.finerMipRequested=false;}
   }
  }finally{this.lost=lost;}
 }
 async upload(member,{speculative=false,stillNeeded=null,allowOptionalTail=()=>true}={}){
  if(!largeArtworkMember(member)||member.removed||stillNeeded&&!stillNeeded())return false;
  const visible=!speculative&&!member.lod&&!!stillNeeded;
  const source=member.texture.source,state=sources.get(source),generation=this.generation;
  const diag=globalThis.templeIphoneDiag,started=this.clock();
  // A certified resident texture is already valid; another fence does no work.
  if(this.ready(member)&&(!source.data&&member.gpuGeneration===generation&&member.gpuVersion===member.texture.version&&member.gpuSourceVersion===source.version||!state.unsafe&&this.confirmed.get(source)===state.revision)){if(member.lod)member.lodFullGeneration=generation;this.restoreHits++;return true;}
  // Existing GPU deletions may still be in flight. Do not evict additional
  // residents for a camera demand that becomes stale while awaiting them.
  if(!this.ready(member)&&this.retirementConfirmed!==this.retirementSerial){
   if(!await this.waitForRetirements(visible)||member.removed||generation!==this.generation||this.lost||stillNeeded&&!stillNeeded())return false;
  }
  if(!this.ready(member)){
   const full=rgba8TextureBytes(state.width,state.height,member.texture.generateMipmaps),decode=source.data?0:state.width*state.height*4;
   // An optional tail must never force eviction of another original during
   // mandatory recovery. Only the full chain is needed for this frame.
   // prepareMipTail separately checks actual remaining capacity before copy.
   // A failed guard prediction must not repeatedly walk the entire scene
   // for each neighbour. Only decline speculation on a recent full budget.
   // The first probe after the short retry window and all real demand still
   // take a fresh snapshot, so memory released elsewhere is rediscovered.
   if(speculative&&this.clock()<this.guardFullUntil&&this.budgetSnapshot().bytes+full>this.lastLimit)return false;
   const tail=speculative?this.mipReserve(member,state):0;
   if(!this.makeRoom(member,full+tail,speculative,decode,tail?full:null)){
    if(speculative)this.guardFullUntil=this.clock()+500;
    return false;
   }
  }
  const unpin=pinOriginalImageSource(source);
  const admitted=diag?this.clock():0;
  let decodeMs=0,retireMs=0,uploadMs=0,abandoned=false;
  try{
   if(!this.ready(member)){this.restoreMisses++;if(!await this.waitForRetirements(visible)||member.removed||generation!==this.generation||this.lost)return false;if(stillNeeded&&!stillNeeded())return false;const decodeStart=diag?this.clock():0;await ensureOriginalImageSource(source,{reserved:true});const decodedAt=diag?this.clock():0;decodeMs=decodedAt-decodeStart;if(member.removed||generation!==this.generation||this.lost)return false;if(!await this.waitForRetirements(visible)||member.removed||generation!==this.generation||this.lost)return false;if(stillNeeded&&!stillNeeded()){abandoned=true;return false;}const uploadStart=diag?this.clock():0;retireMs=decodeStart-admitted+uploadStart-decodedAt;
    // A GL error from an earlier world draw is not evidence that this
    // texture upload failed. Consume and record preceding errors only at
    // this serial allocation boundary (never a render-loop polling probe).
    const gl=this.renderer.getContext();let priorError=0;
    if(generation>0&&gl.getError&&!gl.isContextLost()){for(let i=0;i<4;i++){const code=gl.getError();if(code===(gl.NO_ERROR??0))break;priorError=code;}}
    if(priorError)diag?.rare('image-preexisting-gl-error',priorError,generation);
    globalThis.templeIphoneDiag?.mark('image-native-upload-start',state.width,state.height);this.begin();try{this.renderer.initTexture(member.texture);}finally{this.end();}globalThis.templeIphoneDiag?.mark('image-native-upload-submitted',state.width,state.height);uploadMs=diag?this.clock()-uploadStart:0;
    const ready=this.ready(member),lostNow=gl.isContextLost(),uploadError=lostNow?gl.CONTEXT_LOST_WEBGL??37442:gl.getError?.()??0;
    if(!ready||uploadError!==(gl.NO_ERROR??0)){
     const wasUnsafe=state.unsafe;
     state.unsafe=true;state.explicitUploadUnsafe=state.explicitUploadUnsafe||!wasUnsafe;
     diag?.mark('image-upload-unconfirmed',Number(ready),uploadError,generation,state.width,state.height);
     // Retain the exact decoded/encoded source. Remove an uncertified
     // handle so observe() can retry; never mistake its presence for a
     // valid new-generation upload, and never keep allocating blindly.
     if(!lostNow&&generation===this.generation){member.texture.dispose();for(const other of state.members)if(other.texture===member.texture){other.dormant=true;other.gpuGeneration=-1;other.observedGeneration=-1;}state.revision++;this.confirmed.delete(source);this.pending.delete(source);this.noteRetirement();}
     throw Error('JPEG texture upload unconfirmed');
    }
    // The complete fresh GL upload plus the following fence can certify a
    // previously failed single-owner source; shared/other unsafe states
    // conservatively retain backing until a real generation reset.
    if(state.explicitUploadUnsafe&&state.members.size===1)member.recertifyGeneration=generation;

   }
   const revision=state.revision,fenceStarted=diag?this.clock():0;
   if(!await this.wait(this.renderer)||generation!==this.generation||member.removed||state.released||!this.ready(member))return false;
   if(member.recertifyGeneration===generation&&state.members.size===1){state.unsafe=false;state.explicitUploadUnsafe=false;delete member.recertifyGeneration;}
   const elapsed=this.clock()-started;if(elapsed>0)member.restoreCost=member.restoreCost?Math.round((member.restoreCost+elapsed)/2):Math.round(elapsed);
   diag?.mark('image-restore-stage-ms',member.texture.id,Number(speculative),admitted-started,retireMs,decodeMs,uploadMs,this.clock()-fenceStarted,this.clock()-started,state.width,state.height);
   // A full original is already certified. Do not hold the native lane for
   // optional GPU copy/readback while another visible original is waiting.
   if(allowOptionalTail()){this.deferredTails.delete(member);await this.prepareMipTail(member,state,generation);}
   else if(this.mipReserve(member,state))this.deferredTails.add(member);
   if(generation!==this.generation||member.removed||this.lost)return false;
   if(member.lod)member.lodFullGeneration=generation;member.dormant=false;this.used(member);member.observedGeneration=this.generation;member.observedVersion=member.texture.version;if(!state.unsafe&&state.revision===revision){this.pending.delete(source);this.confirmed.set(source,revision);}return true;
  }catch(error){state.counters.failures++;throw error;}finally{unpin();if(abandoned&&!this.lost&&!THREE.Cache.enabled&&!state.released&&!state.unsafe&&!state.pins&&!state.decode&&state.members.size===1&&!this.ready(member)&&source.data){const pixels=source.data;source.data=null;disposeNativeImage(pixels);member.dormant=true;member.gpuGeneration=-1;member.observedGeneration=-1;state.revision++;this.confirmed.delete(source);this.pending.delete(source);globalThis.templeIphoneDiag?.mark('image-stale-restore-discarded',state.width,state.height);}}
 }
 // Resume a deferred optional copy only after the complete visibility pass
 // and only on the existing idle native lane. Never reserve or evict for it.
 resumeDeferredTail(queue){
  if(this.lost||!queue||queue.active||queue.waiting||queue.pending.length)return false;
  for(const member of this.deferredTails){
   this.deferredTails.delete(member);
   const state=sources.get(member.texture.source),generation=this.generation;
   const valid=()=>!this.lost&&this.generation===generation&&!member.removed&&!state?.released&&this.ready(member);
   if(!state||!valid()||!this.mipReserve(member,state))continue;
   const priority=()=>valid()?1:0;
   queue.enqueue(member,async()=>{if(!valid())return;if(queue.pending.some(j=>queue.effectivePriority(j)>=VISIBLE_ARTWORK_PRIORITY)){this.deferredTails.add(member);return;}await this.prepareMipTail(member,state,generation);},1,null,priority).catch(error=>{globalThis.templeIphoneDiag?.rare('image-deferred-tail-failed',member.texture.id);console.warn('Deferred artwork mip copy failed',error);});
   return true;
  }
  return false;
 }
 // Called within the existing serial installation/wake lane, after the
 // original full-resolution GL upload and completion fence. No new fence.
 // Releasing this exact source must not wait for an idle rendering window.
 releaseConfirmed(member){
  if(!largeArtworkMember(member))return false;
  const source=member.texture.source;
  return this.retireConfirmedSource(source,this.confirmed.get(source),null)==='retired';
 }
 uploadHealthy(){const gl=this.renderer.getContext();return !gl.isContextLost()&&(!gl.getError||gl.getError()===gl.NO_ERROR);}
 // Only sources observed in this submission get a completion fence.
 afterSubmission(){
  if(this.lost||this.flight||!this.pending.size)return;
  const batch=[...this.pending].map(source=>[source,sources.get(source)?.revision]);this.pending.clear();if(!this.uploadHealthy()){for(const [source] of batch){const state=sources.get(source);if(state){state.counters.failures++;state.unsafe=true;}}return;}
  const generation=this.generation;
  const job=Promise.resolve().then(()=>this.wait(this.renderer)).then(ok=>{
   if(ok&&generation===this.generation&&!this.lost)for(const [source,revision] of batch)if(sources.get(source)?.revision===revision)this.confirmed.set(source,revision);
  }).catch(()=>{if(generation===this.generation)for(const [source] of batch){const state=sources.get(source);if(state)state.counters.failures++;}}).finally(()=>{if(this.flight===job)this.flight=null;});
  this.flight=job;
 }
 hasMaintenance(){return this.confirmed.size>0;}
 retireConfirmedSource(source,revision,manager){
  const state=sources.get(source);
  if(revision===undefined||!state||state.released||state.unsafe||state.revision!==revision||!source.data||!state.members.size){this.confirmed.delete(source);return 'skip';}
  if(state.pins||state.decode)return 'skip';
  const active=[...state.members].filter(m=>!m.removed&&!m.dormant);
  if(!active.length||active.some(m=>m.coldPending||!this.ready(m))){this.confirmed.delete(source);return 'skip';}
  if(this.lost||THREE.Cache.enabled)return 'stop';
  const release=()=>{
   for(const m of active){m.gpuGeneration=this.generation;m.gpuVersion=m.texture.version;m.gpuSourceVersion=source.version;}
   const image=source.data;source.data=null;disposeNativeImage(image);
   globalThis.templeIphoneDiag?.mark('image-native-released',state.width,state.height,state.width*state.height*4,active.length);
  };
  if(manager&&!manager.retire('jpegDecoded',release))return 'stop';
  if(!manager)release();
  this.confirmed.delete(source);this.pending.delete(source);return 'retired';
 }
 maintain(manager,limit=Infinity){
  let retired=0;
  for(const [source,revision] of this.confirmed){
   if(retired>=limit)break;
   const result=this.retireConfirmedSource(source,revision,manager);
   if(result==='stop')break;
   if(result==='retired')retired++;
  }
 }
 needsVisibility(member){const source=member.texture.source,state=sources.get(source);if(!state?.owner)return false;if(member.dormant)return true;if(!source.data&&member.gpuGeneration===this.generation&&member.gpuVersion===member.texture.version&&member.gpuSourceVersion===source.version)return false;if(!this.ready(member))return Number.isFinite(this.budgetBytes)&&!!member.liveVisibility||source.data===null||this.generation!==0;return !!source.data&&!state.unsafe&&(member.observedGeneration!==this.generation||member.observedVersion!==member.texture.version);}
 // Existing visibility traversal supplies only actual visible owners.
 observe(member,visible,queue,{needed=()=>true,priority=2,liveRank=null,mipChecked=false}={}){
  if(!largeArtworkMember(member)||!visible)return true;
  // Only the synchronous frame caller may pass a just-rejected mip result.
  // Every asynchronous dispatch still revalidates current sampling demand.
  if(!mipChecked&&this.useNativeMip(member))return true;
  if(!member.lod&&priority>=2&&member.nativeMipTail?.level>1&&!member.nativeMipPromotionFailed&&member.liveMipDemand?.(1))member.finerMipRequested=true;
  const source=member.texture.source,state=sources.get(source);
  if(this.ready(member)&&(!member.lod||member.lodFullGeneration===this.generation)){member.dormant=false;if(source.data&&!state.unsafe&&(member.observedGeneration!==this.generation||member.observedVersion!==member.texture.version)){member.observedGeneration=this.generation;member.observedVersion=member.texture.version;this.pending.add(source);}return true;}
  if(!member.lod&&source.data&&this.generation===0&&!(Number.isFinite(this.budgetBytes)&&member.liveVisibility))return true;
  // Do not keep queueing a guard upload which cannot fit even if all
  // external memory disappeared. Visible demand always bypasses this hint.
  // When the shared scene baseline is already over budget, guard-only
  // requests cannot fit. Do not repeatedly enqueue/dispatch them merely to
  // run another full scene allocation estimate. Visible demand is unchanged.
  if(priority<2&&this.guardBlocked())return false;
  if(priority<2&&!member.restoreJob&&Number.isFinite(this.guardCapacity)&&
     this.guardCapacity<(member.guardBytes??=rgba8TextureBytes(state.width,state.height,member.texture.generateMipmaps)))return false;
  if(!member.restoreJob&&performance.now()>=(member.retryAt||0)&&(priority>=2||performance.now()>=(member.speculativeRetryAt||0))){
   const generation=this.generation,queuedAt=globalThis.templeIphoneDiag?this.clock():0;
   const livePriority=()=>{if(member.removed||generation!==this.generation||this.lost)return 0;const rank=liveRank?liveRank():needed()?this.visibility(member):0;if(!rank||this.mipUsable(member)||rank<2&&this.guardBlocked())return 0;return rank>=2?VISIBLE_ARTWORK_PRIORITY:rank;};
   const job=queue.enqueue(member,async(_wait,dispatch)=>{const current=livePriority();globalThis.templeIphoneDiag?.mark('image-restore-queue-ms',member.texture.id,this.clock()-queuedAt,current);if(!current)return;const speculative=current<VISIBLE_ARTWORK_PRIORITY;if(speculative&&dispatch?.nativeWait)return;let cancelled=false;const stillNeeded=()=>{const valid=livePriority()>=(speculative?1:VISIBLE_ARTWORK_PRIORITY);if(!valid)cancelled=true;return valid;};if(!await this.upload(member,{speculative,stillNeeded,allowOptionalTail:()=>false})){if(cancelled)return;if(speculative){member.speculativeRetryAt=performance.now()+500;return;}if(member.lod){member.retryAt=performance.now()+(member.promotionPeakDeferred?3000:1000);return;}throw Error('Artwork recovery upload unconfirmed');}this.releaseConfirmed(member);},priority>=2?VISIBLE_ARTWORK_PRIORITY:priority,()=>this.verifiedSavings()>0,livePriority);
   member.restoreJob=job;job.catch(()=>{member.retryAt=performance.now()+1000;}).finally(()=>{if(member.restoreJob===job)member.restoreJob=null;});
  }else if(member.restoreJob)queue.prioritize(member,priority>=2?VISIBLE_ARTWORK_PRIORITY:priority);
  return false;
 }
 // Newly installed, provably distant JPEGs need no GPU allocation or
 // retained decoded source. Do not touch a live shared source or a pin.
 parkUnseen(member){
  if(!largeArtworkMember(member)||member.removed||this.lost||THREE.Cache.enabled)return false;
  const source=member.texture.source,state=sources.get(source);
  if(state.released||state.pins||state.decode||state.unsafe||this.ready(member)||member.restoreJob)return false;
  member.dormant=true;member.gpuGeneration=-1;member.observedGeneration=-1;state.revision++;
  this.confirmed.delete(source);
  if(source.data&&[...state.members].every(m=>m.removed||m.dormant)){
   const image=source.data;source.data=null;disposeNativeImage(image);this.pending.delete(source);
   globalThis.templeIphoneDiag?.mark('image-native-parked',state.width,state.height,state.width*state.height*4);
  }else if(source.data)this.pending.add(source);
  return true;
 }
 // Retire only safely cold owners. The original encoded Blob survives.
 // Never decode a large image merely to evict it, and never bump the shared
 // Source version when waking an evicted texture (other owners may be live).
 observeCold(member,far,now,manager,queue,valid){
  const state=sources.get(member.texture.source),source=member.texture.source;
  if(!state||state.released)return;
  if(!far){
   if(member.farSince==null&&!member.dormant)return;
   manager?.cancelSceneRetirement(member);member.farSince=null;
   if(member.dormant){member.dormant=false;manager?.recordWake('artwork');}
   return;
  }
  if(member.farSince==null)member.farSince=now;
  if(member.dormant||now-member.farSince<15000||!manager||this.lost)return;
  const since=member.farSince,generation=this.generation;
  const live=()=>!member.removed&&!member.dormant&&!state.released&&!this.lost&&generation===this.generation&&member.farSince===since&&valid();
  const retire=()=>{
   if(!live()||state.pins||state.decode||member.restoreJob||state.unsafe)return;
   // dispose() invalidates only this texture's renderer properties; Three
   // owns shared GL handle ref-counts. The source stays reconstructible.
   const hadHandle=!!this.renderer.properties.get(member.texture).__webglTexture;member.texture.dispose();if(hadHandle)this.noteRetirement();member.dormant=true;member.gpuGeneration=-1;member.observedGeneration=-1;
   state.revision++;this.confirmed.delete(source);
   // Do not detach pixels while any remaining owner or upload needs them.
   // If all owners are cold, an unused native source can also be released.
   if(source.data&&[...state.members].every(m=>m.removed||m.dormant)){
    const image=source.data;source.data=null;disposeNativeImage(image);this.pending.delete(source);
   }else if(source.data)this.pending.add(source);
  };
  if(!manager.renewSceneRetirement(member,'artwork'))manager.queueSceneRetirement(member,'artwork',retire,live);
 }
}
function encodeBands(image,w,h){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=Math.min(BAND,h);
 const archive=[];let bytes=0;
 try{
  const ctx=canvas.getContext('2d',{willReadFrequently:true,alpha:true});if(!ctx)return null;
  for(let y=0;y<h;y+=BAND){
   const rows=Math.min(BAND,h-y);ctx.clearRect(0,0,w,rows);ctx.drawImage(image,0,y,w,rows,0,0,w,rows);
   const rgba=ctx.getImageData(0,0,w,rows).data;
   if(ctx.isContextLost?.()||rgba.length!==w*rows*4)return null;
   for(let a=3;a<rgba.length;a+=4)if(rgba[a]!==255)return null;
   const runs=packColdLabelPixels(rgba);
   if(runs){archive.push({rows,runs});bytes+=runs.byteLength;}
   else{const rgb=new Uint8Array(w*rows*3);for(let a=0,b=0;a<rgba.length;a+=4,b+=3){rgb[b]=rgba[a];rgb[b+1]=rgba[a+1];rgb[b+2]=rgba[a+2];}archive.push({rows,rgb});bytes+=rgb.byteLength;}
  }
  return {archive,bytes};
 }finally{canvas.width=canvas.height=0;}
}
export function retireOriginalArtworkImage(member){
 const texture=member.texture,source=texture.source,state=sources.get(source);texture.dispose();
 if(!state?.eligible||state.archive||!source.data||[...state.members].some(m=>m!==member&&!m.dormant))return;
 // Run within the existing cold-scene retirement lane. Abort on any
 // unavailable native pixel read; preserve the live image on failure.
 try{const packed=encodeBands(source.data,state.width,state.height);if(!packed){state.eligible=false;return;}
  const old=source.data;state.archive=packed.archive;state.packedBytes=packed.bytes;source.data=null;
  if(typeof HTMLCanvasElement!=='undefined'&&old instanceof HTMLCanvasElement){old.width=old.height=0;}else if(typeof ImageBitmap!=='undefined'&&old instanceof ImageBitmap)old.close();else old.removeAttribute?.('src');
 }catch{state.eligible=false;}
}
export function restoreOriginalImageSource(source){
 const state=sources.get(source);if(!state?.archive)return false;
 const canvas=document.createElement('canvas');canvas.width=state.width;canvas.height=state.height;
 try{
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Original artwork canvas unavailable');
  let y=0;for(const band of state.archive){const data=ctx.createImageData(state.width,band.rows);
   if(band.runs)data.data.set(unpackColdLabelPixels(band.runs,data.data.length));
   else for(let a=0,b=0;b<band.rgb.length;a+=4,b+=3){data.data[a]=band.rgb[b];data.data[a+1]=band.rgb[b+1];data.data[a+2]=band.rgb[b+2];data.data[a+3]=255;}
   ctx.putImageData(data,0,y);y+=band.rows;
  }
  if(ctx.isContextLost?.())throw Error('Original artwork restore failed');
  source.data=canvas;source.needsUpdate=true;state.archive=null;state.packedBytes=0;return true;
 }catch(error){canvas.width=canvas.height=0;throw error;}
}
export function wakeOriginalArtworkImage(member){restoreOriginalImageSource(member.texture.source);member.texture.needsUpdate=true;}
export function releaseOriginalImageSource(source){
 const state=sources.get(source);if(!state)return;sources.delete(source);state.released=true;if(state.owner)for(const m of state.members){state.owner.dropMipTail(m);state.owner.deferredTails.delete(m);state.owner.members.delete(m);}state.owner?.pending.delete(source);state.owner?.confirmed.delete(source);state.blob=null;
 const data=source.data;source.data=null;state.archive=null;state.members.clear();
 if(data&&!THREE.Cache.enabled){if(typeof HTMLCanvasElement!=='undefined'&&data instanceof HTMLCanvasElement)data.width=data.height=0;else if(typeof ImageBitmap!=='undefined'&&data instanceof ImageBitmap)data.close();else data.removeAttribute?.('src');}
}
export function originalArtworkLOD(texture){return sources.get(texture.source)?.lod||null;}
export function originalArtworkDeferred(texture){return sources.get(texture.source)?.deferredNative===true;}
export function originalArtworkDimensions(texture){const state=sources.get(texture.source);return state?.owner?state:null;}
// RGBA8 storage estimate, not a device-reported VRAM measurement. Count actual ready GPU handles, not JS owners.
export function rgba8TextureBytes(width,height,mips){let w=width,h=height,bytes=0;while(w>0&&h>0){bytes+=w*h*4;if(!mips||(w===1&&h===1))break;w=Math.max(1,Math.floor(w/2));h=Math.max(1,Math.floor(h/2));}return bytes;}
export function originalImageResidencyStats(roots,owners){
 const seen=new Set(),compressedSeen=new Set(),gpuHandles=new Set(),stats={compressed:{sources:0,owners:0,mipBytes:0},uniqueSources:0,owners:0,eligible:0,cold:0,estimatedDecodedBytes:0,packedBytes:0,largeJPEG:{sources:0,estimatedNativeBytes:0,gpuAndBlobOnly:0,blobBytes:0,estimatedResidentRGBA8Bytes:0,residentGPUHandles:0,decodeInFlight:0,uploads:0,decodes:0,cancels:0,failures:0,nativeMipTails:0,nativeMipBytes:0}};
 for(const root of roots){const member=owners.get(root);if(!member)continue;if(member.texture.isCompressedTexture){stats.compressed.owners++;if(!compressedSeen.has(member.texture.source)){compressedSeen.add(member.texture.source);stats.compressed.sources++;for(const mip of member.texture.mipmaps)stats.compressed.mipBytes+=mip.data?.byteLength||0;}continue;}const source=member.texture.source,state=sources.get(source);if(!state)continue;stats.owners++;if(seen.has(source))continue;seen.add(source);stats.uniqueSources++;if(state.eligible)stats.eligible++;if(state.archive){stats.cold++;stats.packedBytes+=state.packedBytes;}else if(source.data)stats.estimatedDecodedBytes+=state.width*state.height*4;if(state.owner){const j=stats.largeJPEG;j.sources++;j.blobBytes+=state.blob?.size||0;if(state.decode)j.decodeInFlight++;for(const m of state.members){if(m.nativeMipTail){j.nativeMipTails++;j.nativeMipBytes+=m.nativeMipTail.bytes;}if(!state.owner.ready(m))continue;const handle=state.owner.renderer.properties.get(m.texture).__webglTexture;if(gpuHandles.has(handle))continue;gpuHandles.add(handle);j.residentGPUHandles++;j.estimatedResidentRGBA8Bytes+=rgba8TextureBytes(state.width,state.height,m.texture.generateMipmaps);}if(source.data)j.estimatedNativeBytes+=state.width*state.height*4;else if([...state.members].every(m=>state.owner.ready(m)))j.gpuAndBlobOnly++;for(const k of ['uploads','decodes','cancels','failures'])j[k]+=state.counters[k];}}
 return stats;
}
