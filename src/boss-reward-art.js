import {wingCanvas} from './reletter/garden-art.js';
import {renderMaskCanvas} from './reletter/painted-mask-art.js';
import {itemById} from './shared/catalog.js';
const el=tag=>document.createElement(tag);
const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/i.test(id);
const source=(base,path,id)=>base+path+encodeURIComponent(id);
// Merge original art tile-by-tile at its source canvas coordinates. Use the
// visible 256px target as scratch, rather than allocating a second 1024px
// canvas (which can fail on resource-constrained mobile browsers).
export function renderOriginalBossAtlas(canvas,image){
 if(image.naturalWidth!==1024||image.naturalHeight!==512)throw Error('Invalid BOSS drawing atlas');
 const out=canvas.getContext('2d',{willReadFrequently:true});
 if(!out)throw Error('Canvas2D drawing resources unavailable');
 const flat=out.createImageData(256,256),dest=flat.data;let painted=false;
 try{
  for(let tile=0;tile<8;tile++){
   out.clearRect(0,0,256,256);
   out.drawImage(image,(tile%4)*256,(tile>>2)*256,256,256,0,0,256,256);
   const pixels=out.getImageData(0,0,256,256).data;
   for(let i=0;i<dest.length;i+=4)if(pixels[i+3]>dest[i+3]){
    painted=true;dest[i]=pixels[i];dest[i+1]=pixels[i+1];dest[i+2]=pixels[i+2];dest[i+3]=pixels[i+3];
   }
  }
  if(!painted)throw Error('Empty BOSS drawing atlas');
  out.putImageData(flat,0,0);
 }catch(error){out.clearRect(0,0,256,256);throw error;}
}
function loadAtlasImage(src,signal,crossOrigin=false){
 const image=new Image();
 return new Promise((resolve,reject)=>{
  let timer;
  const cleanup=()=>{clearTimeout(timer);image.onload=image.onerror=null;signal.removeEventListener('abort',cancel);};
  const cancel=()=>{cleanup();image.removeAttribute('src');reject(Error('Boss art load cancelled'));};
  image.onload=()=>{cleanup();resolve(image);};
  image.onerror=()=>{cleanup();image.removeAttribute('src');reject(Error('Boss art image unavailable'));};
  if(signal.aborted){cancel();return;}
  signal.addEventListener('abort',cancel,{once:true});
  timer=setTimeout(()=>{cleanup();image.removeAttribute('src');reject(Error('Boss art image timed out'));},5000);
  if(crossOrigin)image.crossOrigin='anonymous';
  image.src=src;
 });
}
async function bounded(signal,fn,ms=5000){
 if(signal.aborted)throw Error('Boss asset cancelled');
 const controller=new AbortController(),cancel=()=>controller.abort();
 signal.addEventListener('abort',cancel,{once:true});
 const timer=setTimeout(cancel,ms);
 try{return await fn(controller);}finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
}
async function reloadImage(src,signal){
 return bounded(signal,async controller=>{
  const res=await fetch(src,{signal:controller.signal,cache:'reload'});
  if(!res.ok)throw Error('Boss art unavailable');
  const blob=await res.blob();if(!blob.size)throw Error('Empty boss art');
  return URL.createObjectURL(blob);
 });
}
// Original atlas is public and immutable. Use the same browser Image path
// as the game model. A single fallback refetch handles a failed cached image
// or transient network error; no manufactured or replacement artwork.
export async function drawBoss(canvas,base,id,signal,requireConnected=true){
 if(!validId(id)||signal.aborted)throw Error('Original art unavailable');
 const src=source(base,'/api/media/',id);let image,url;
 try{
  try{
   image=await loadAtlasImage(src,signal,true);
   if(signal.aborted||requireConnected&&!canvas.isConnected)return;
   renderOriginalBossAtlas(canvas,image);
  }catch(error){
   if(signal.aborted||requireConnected&&!canvas.isConnected)throw error;
   image?.removeAttribute('src');image=null;
   // A failed/blank decode or tainted pixel read also gets the one original
   // media retry; reset the scratch surface before the fresh same-origin blob.
   canvas.width=canvas.height=256;
   url=await reloadImage(src,signal);
   image=await loadAtlasImage(url,signal);
   if(signal.aborted||requireConnected&&!canvas.isConnected)return;
   renderOriginalBossAtlas(canvas,image);
  }
 }finally{image?.removeAttribute('src');if(url)URL.revokeObjectURL(url);}
}
// Do not expose a broken <img> while an authored avatar is loading. Retry
// the identical public resource once, then retain a readable fallback label.
export async function loadBossPortrait(slot,src,alt,crop,signal){
 let image,url;
 try{
  try{image=await loadAtlasImage(src,signal);}
  catch(error){if(signal.aborted||!slot.isConnected)throw error;url=await reloadImage(src,signal);image=await loadAtlasImage(url,signal);}
  if(signal.aborted||!slot.isConnected){image.removeAttribute('src');return false;}
  image.alt=alt;image.decoding='async';image.style.objectPosition=(crop?.x??50)+'% '+(crop?.y??50)+'%';
  slot.replaceChildren(image);
  if(url){const ownedUrl=url;signal.addEventListener('abort',()=>{image.removeAttribute('src');URL.revokeObjectURL(ownedUrl);},{once:true});url=null;}
  return true;
 }catch{return false;}
 finally{if(url)URL.revokeObjectURL(url);}
}
// Actual custom artwork is fetched only if the exact visible reward isn't
// already resident. In a paginated catalogue it might not be present at all.
// No PNG encode/decode: use the existing full-size, lossless Canvas renderer.
const actualRevision=item=>item?.artRevision??(item?.updatedAt||item?.createdAt||0);
function matchesReward(item,reward){
 if(!item||item.id!==reward.id||actualRevision(item)!==(reward.artRevision??actualRevision(item)))return false;
 if(reward.kind==='wing')return item.design==='painted-wing'&&(item.contours?.length||item.outline?.length||Array.isArray(item.layers)&&item.strokes?.length);
 return reward.kind==='headwear'&&item.design==='painted-mask'&&Array.isArray(item.strokes);
}
function renderReward(item,reward){
 let canvas;
 try{
  if(item.design==='painted-wing')canvas=wingCanvas(item,false);
  else {canvas=el('canvas');canvas.width=canvas.height=256;renderMaskCanvas(canvas,item.strokes||[]);}
  if(!canvas.width||!canvas.height||canvas.getContext('2d')?.isContextLost?.())throw Error('Reward art unavailable');
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label',reward.name);
  return canvas;
 }catch(error){if(canvas)canvas.width=canvas.height=0;throw error;}
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function itemPreview(slot,reward,world,network,signal){
 if(!signal||signal.aborted)return false;
 // Leave initial dialog/entry rendering free; only this one selected icon
 // is drawn afterwards, never every catalogue item or from the frame loop.
 await wait(0);
 const alive=()=>!signal.aborted&&slot.isConnected;
 if(!alive())return false;
 let item=(world?.customWings||[]).find(v=>v.id===reward.id)||itemById(reward.id);
 for(let tries=0;tries<2;tries++){
  try{
   if(!matchesReward(item,reward)){
    if(!network?.request||!Number.isSafeInteger(reward.artRevision)||reward.artRevision<0)return false;
    const path='/api/boss-spotlight?rewardId='+encodeURIComponent(reward.id)+'&artRevision='+reward.artRevision;
    const data=await bounded(signal,controller=>network.request(path,{abortController:controller,timeoutMs:5000}));
    item=data?.item;
    if(!matchesReward(item,reward))throw Error('Reward art changed');
   }
   if(!alive())return false;
   const canvas=renderReward(item,reward);
   if(!alive()){canvas.width=canvas.height=0;return false;}
   slot.replaceChildren(canvas);return true;
  }catch(error){
   if(!alive()||tries===1)return false;
   // Reuse exact art after a raster allocation failure. Refetch once only
   // after transient network failure; no polling or broad catalogue reload.
   await wait(200);
   if(!alive())return false;
  }
 }
 return false;
}
