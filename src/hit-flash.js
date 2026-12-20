import {DEFAULT_GUARD_HEAL_FLASH_COLOR,normalizeGuardHealFlashColor} from './shared/damage-events.js';
// Restore the same material colors before each hit frame, including shared
// materials and equipment changes. No new map or Color per rendered frame.
const caches=new WeakMap();
// Combat vital packets include the authoritative event that changed each target.
export function markMonsterVitalFlash(root,key,events,now,healColor){
 for(let i=events.length-1;i>=0;i--){
  const event=events[i];if(event?.target!==key)continue;
  const d=root.userData;
  if(event.restorative){
   if(event.kind!=='guard-heart'||!(event.amount>0))continue;
   d.guardHealFlashUntil=now+250;d.hitFlashUntil=0;
   d.guardHealFlashColor=normalizeGuardHealFlashColor(healColor)||DEFAULT_GUARD_HEAL_FLASH_COLOR;
  }else{d.hitFlashUntil=now+250;d.guardHealFlashUntil=0;}
  return;
 }
}
export function updateHitFlash(root,now){
 const d=root.userData;
 let colors=d.hitColors;
 if(colors?.size){for(const [material,color] of colors)material.color.copy(color);colors.clear();}
 const red=now<(d.hitFlashUntil||0),green=now<(d.guardHealFlashUntil||0);
 if(!red&&!green)return;
 const flashColor=red?'#ff182d':d.guardHealFlashColor||DEFAULT_GUARD_HEAL_FLASH_COLOR;
 if(!colors)d.hitColors=colors=new Map();
 let cache=caches.get(root);if(!cache){cache=new WeakMap();caches.set(root,cache);}
 root.traverse(object=>{
  const materials=object.material;
  if(!materials||object===d.ring||object===d.label||object.parent===d.healthBar)return;
  const tint=material=>{
   if(!material?.color||colors.has(material))return;
   let prior=cache.get(material);if(!prior){prior=material.color.clone();cache.set(material,prior);}else prior.copy(material.color);
   colors.set(material,prior);material.color.set(flashColor);
  };
  if(Array.isArray(materials)){for(const material of materials)tint(material);}else tint(materials);
 });
}
