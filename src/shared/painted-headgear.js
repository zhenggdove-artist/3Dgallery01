// Immutable, bounded drawing records. No client-provided stats or image URLs.
export const MASK_SIZE=512;
export const MASK_MAX_STROKES=128;
export const MASK_MAX_LAYERS=6;
export const MASK_MAX_POINTS=8192;
export const MASK_MAX_WIDTH=50;
export const MASK_SCROLL_ITEM_ID='mask-drawing-scroll';
export const MASK_SCROLL_DROP_RATE=.08;
// Same collection slot as ordinary headgear; bounded bonuses not client-owned.
export function maskScoreBonuses(score){
 const n=Math.max(0,Math.min(100,Number(score)||0))/100,round=v=>+v.toFixed(3);
 return {hp:round(4*n),attack:round(.12*n),defense:round(.15*n),speed:round(.08*n),jump:round(.1*n)};
}
export function maskScoreTier(score){return Math.min(5,1+Math.floor(Math.max(0,Math.min(100,Number(score)||0))/20));}
export function grantPreviewMaskScroll(profile){
 if(!profile||profile.previewMaskScrollGrantedV1===true)return false;
 profile.maskScrolls=(Number.isSafeInteger(profile.maskScrolls)?Math.max(0,profile.maskScrolls):0)+1;
 profile.previewMaskScrollGrantedV1=true;return true;
}
export function normalizePaintedHeadgear(raw,id,ownerKey,now){
 const name=String(raw?.name||'').trim();
 if(!name||name.length>50||/[<>\x00-\x1f]/.test(name))throw Error('Mask name must be 1–50 characters');
 if(!Array.isArray(raw.strokes)||raw.strokes.length<1||raw.strokes.length>MASK_MAX_STROKES)throw Error('Draw a mask first (maximum 128 strokes)');
 let count=0;
 const strokes=raw.strokes.map(s=>{
  if(!s||!['brush','eraser'].includes(s.tool)||!/^#[0-9a-f]{6}$/i.test(s.color)||!Number.isFinite(s.size)||s.size<.5||s.size>MASK_MAX_WIDTH||!Number.isFinite(s.opacity)||s.opacity<.05||s.opacity>1||!Array.isArray(s.points)||s.points.length<1||(count+=s.points.length)>MASK_MAX_POINTS)throw Error('Invalid mask brush data');
  const points=s.points.map(p=>{if(!Array.isArray(p)||p.length!==2||!p.every(n=>Number.isFinite(n)&&n>=0&&n<=1))throw Error('Invalid mask coordinate');return p.map(n=>Math.round(n*10000)/10000);});
  if(s.layer!==undefined&&(!Number.isInteger(s.layer)||s.layer<0||s.layer>=MASK_MAX_LAYERS))throw Error('Invalid mask layer');
  return {tool:s.tool,color:s.color,size:s.size,opacity:s.opacity,points,...(s.layer!==undefined?{layer:s.layer}:{})};
 });
 if(!strokes.some(s=>s.tool==='brush'))throw Error('Draw a mask first');
 return {id,name,design:'painted-mask',slot:'head',family:'headgear',color:'#ffffff',tier:1,rarity:'common',price:0,sell:0,notForSale:true,personalMask:true,ownerKey,createdAt:now,bonuses:{},proc:null,description:'Original hand-painted face mask',strokes};
}
