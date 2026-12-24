import {restorePaperAtlas} from './paper-editor.js';
import {wingIcon} from './reletter/garden-art.js';
import {renderMaskCanvas} from './reletter/painted-mask-art.js';
import {itemById} from './shared/catalog.js';
const el=tag=>document.createElement(tag);
const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/i.test(id);
const source=(base,path,id)=>base+path+encodeURIComponent(id);
// The atlas retains the actual original 256px drawing. Reassemble its tiles
// once on demand using the same lossless overlap rule as the GM rig editor.
// No second WebGL renderer or persistent decode canvas is created.
export async function drawBoss(canvas,base,id,signal,requireConnected=true){
 if(!validId(id)||signal.aborted)throw Error('Original art unavailable');
 const res=await fetch(source(base,'/api/media/',id),{signal});
 if(!res.ok)throw Error('Boss art unavailable');
 const blob=await res.blob();
 const url=URL.createObjectURL(blob),image=new Image();image.src=url;
 const scratch=document.createElement('canvas');
 try{
  await image.decode();if(signal.aborted||requireConnected&&!canvas.isConnected)return;
  if(image.naturalWidth!==1024||image.naturalHeight!==512)throw Error('Invalid BOSS drawing atlas');
  scratch.width=1024;scratch.height=512;
  const ctx=scratch.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
  const bytes=restorePaperAtlas(ctx.getImageData(0,0,1024,512).data);
  const out=canvas.getContext('2d');out.putImageData(new ImageData(bytes,256,256),0,0);
 }finally{scratch.width=scratch.height=0;image.removeAttribute('src');URL.revokeObjectURL(url);}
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
