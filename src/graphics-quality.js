export const GRAPHICS_QUALITY_KEY='temple-graphics-quality-v1';
export const GRAPHICS_QUALITIES=Object.freeze([
 Object.freeze({id:'low',label:'Low — 50%',scale:.5}),
 Object.freeze({id:'medium',label:'Medium — 75%',scale:.75}),
 Object.freeze({id:'standard',label:'Standard — 100% (Original)',scale:1}),
 Object.freeze({id:'high',label:'High — 125%',scale:1.25})
]);
// Local render-only settings. Simulation and player-authored content are unchanged.
export const GRAPHICS_SCENE_PROFILES=Object.freeze({
 low:Object.freeze({innerGrass:false,outerGrass:false,flowers:false,ambientCity:false,cityWires:false}),
 medium:Object.freeze({innerGrass:true,outerGrass:false,flowers:false,ambientCity:false,cityWires:true}),
 standard:Object.freeze({innerGrass:true,outerGrass:true,flowers:true,ambientCity:true,cityWires:true}),
 high:Object.freeze({innerGrass:true,outerGrass:true,flowers:true,ambientCity:true,cityWires:true})
});
export function graphicsSceneProfile(value){return GRAPHICS_SCENE_PROFILES[normalizeGraphicsQuality(value)];}
export function applySceneQuality(arena,value){const profile=graphicsSceneProfile(value);arena.grass?.setSceneQuality(profile);arena.outerCity?.setSceneQuality(profile);}
export function normalizeGraphicsQuality(value){return GRAPHICS_QUALITIES.some(p=>p.id===value)?value:'standard';}
export function loadGraphicsQuality(storage){try{return normalizeGraphicsQuality((storage??globalThis.localStorage).getItem(GRAPHICS_QUALITY_KEY));}catch{return 'standard';}}
export function saveGraphicsQuality(value,storage){const id=normalizeGraphicsQuality(value);try{(storage??globalThis.localStorage).setItem(GRAPHICS_QUALITY_KEY,id);}catch{}return id;}
export function graphicsPixelRatio(value,deviceRatio,baseCap){
 const baseline=Math.min(deviceRatio,baseCap);
 const scale=GRAPHICS_QUALITIES.find(p=>p.id===normalizeGraphicsQuality(value)).scale;
 return scale===1?baseline:Math.min(2,baseline*scale);
}

const FRAME_LIMIT_KEY='temple-frame-limit-v1';
export function loadFrameLimit(storage){
 try{return (storage??globalThis.localStorage).getItem(FRAME_LIMIT_KEY)==='30'?30:60;}catch{return 60;}
}
export function saveFrameLimit(value,storage){
 const limit=Number(value)===30?30:60;
 try{(storage??globalThis.localStorage).setItem(FRAME_LIMIT_KEY,String(limit));}catch{}
 return limit;
}
// One phase clock on the existing RAF. Never catch up by queuing renders,
// or turn an occasional late callback into a permanent half-rate cadence.
export function frameLimitGate(limit=60){
 let target=0,interval=1000/limit;
 return {
  set(value){interval=1000/value;target=0;},
  due(now){
   if(now+1<target)return false;
   target=(target&&now-target<interval?target:now)+interval;
   return true;
  }
 };
}
