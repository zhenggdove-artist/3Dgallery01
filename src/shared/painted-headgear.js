// Immutable, bounded drawing records. No client-provided stats or image URLs.
export const MASK_SIZE=512;
export const MASK_MAX_STROKES=128;
export const MASK_MAX_POINTS=8192;
export function normalizePaintedHeadgear(raw,id,ownerKey,now){
 const name=String(raw?.name||'').trim();
 if(!name||name.length>50||/[<>\x00-\x1f]/.test(name))throw Error('Mask name must be 1–50 characters');
 if(!Array.isArray(raw.strokes)||raw.strokes.length<1||raw.strokes.length>MASK_MAX_STROKES)throw Error('Draw a mask first (maximum 128 strokes)');
 let count=0;
 const strokes=raw.strokes.map(s=>{
  if(!s||!['brush','eraser'].includes(s.tool)||!/^#[0-9a-f]{6}$/i.test(s.color)||!Number.isFinite(s.size)||s.size<.5||s.size>90||!Number.isFinite(s.opacity)||s.opacity<.05||s.opacity>1||!Array.isArray(s.points)||s.points.length<1||(count+=s.points.length)>MASK_MAX_POINTS)throw Error('Invalid mask brush data');
  const points=s.points.map(p=>{if(!Array.isArray(p)||p.length!==2||!p.every(n=>Number.isFinite(n)&&n>=0&&n<=1))throw Error('Invalid mask coordinate');return p.map(n=>Math.round(n*10000)/10000);});
  return {tool:s.tool,color:s.color,size:s.size,opacity:s.opacity,points};
 });
 if(!strokes.some(s=>s.tool==='brush'))throw Error('Draw a mask first');
 return {id,name,design:'painted-mask',slot:'head',family:'headgear',color:'#ffffff',tier:1,rarity:'common',price:0,sell:0,notForSale:true,personalMask:true,ownerKey,createdAt:now,bonuses:{},proc:null,description:'Original hand-painted face mask',strokes};
}
