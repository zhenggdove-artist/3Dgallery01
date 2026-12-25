import {wingIcon} from './reletter/garden-art.js';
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
  const cleanup=()=>{image.onload=image.onerror=null;signal.removeEventListener('abort',cancel);};
  const cancel=()=>{cleanup();image.removeAttribute('src');reject(Error('Boss art load cancelled'));};
  image.onload=()=>{cleanup();resolve(image);};
  image.onerror=()=>{cleanup();image.removeAttribute('src');reject(Error('Boss art image unavailable'));};
  if(signal.aborted){cancel();return;}
  signal.addEventListener('abort',cancel,{once:true});
  if(crossOrigin)image.crossOrigin='anonymous';
  image.src=src;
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
   const res=await fetch(src,{signal,cache:'reload'});
   if(!res.ok)throw Error('Boss art unavailable');
   url=URL.createObjectURL(await res.blob());
   image=await loadAtlasImage(url,signal);
   if(signal.aborted||requireConnected&&!canvas.isConnected)return;
   renderOriginalBossAtlas(canvas,image);
  }
 }finally{image?.removeAttribute('src');if(url)URL.revokeObjectURL(url);}
}
export function itemPreview(slot,reward,world){
 const item=(world?.customWings||[]).find(v=>v.id===reward.id)||itemById(reward.id);
 if(!item||reward.artRevision!=null&&reward.artRevision!==(item.updatedAt||item.createdAt||0))return false;
 try{
  if(item.design==='painted-wing'){const img=el('img');img.alt=reward.name;img.src=wingIcon(item);slot.replaceChildren(img);return true;}
  else if(item.design==='painted-mask'){const canvas=el('canvas');canvas.width=canvas.height=256;renderMaskCanvas(canvas,item.strokes||[]);slot.replaceChildren(canvas);return true;}
 }catch{}
 return false;
}
