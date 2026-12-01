export const GRAPHICS_QUALITY_KEY='temple-graphics-quality-v1';
export const GRAPHICS_QUALITIES=Object.freeze([
 Object.freeze({id:'low',label:'Low — 50%',scale:.5}),
 Object.freeze({id:'medium',label:'Medium — 75%',scale:.75}),
 Object.freeze({id:'standard',label:'Standard — 100% (Original)',scale:1}),
 Object.freeze({id:'high',label:'High — 125%',scale:1.25})
]);
export function normalizeGraphicsQuality(value){return GRAPHICS_QUALITIES.some(p=>p.id===value)?value:'standard';}
export function loadGraphicsQuality(storage){try{return normalizeGraphicsQuality((storage??globalThis.localStorage).getItem(GRAPHICS_QUALITY_KEY));}catch{return 'standard';}}
export function saveGraphicsQuality(value,storage){const id=normalizeGraphicsQuality(value);try{(storage??globalThis.localStorage).setItem(GRAPHICS_QUALITY_KEY,id);}catch{}return id;}
export function graphicsPixelRatio(value,deviceRatio,baseCap){
 const baseline=Math.min(deviceRatio,baseCap);
 const scale=GRAPHICS_QUALITIES.find(p=>p.id===normalizeGraphicsQuality(value)).scale;
 return scale===1?baseline:Math.min(2,baseline*scale);
}
