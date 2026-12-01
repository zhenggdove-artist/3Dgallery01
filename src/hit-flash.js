// Restore the same material colors before each hit frame, including shared
// materials and equipment changes. No new map or Color per rendered frame.
const caches=new WeakMap();
export function updateHitFlash(root,now){
 const d=root.userData;
 let colors=d.hitColors;
 if(colors?.size){for(const [material,color] of colors)material.color.copy(color);colors.clear();}
 if(now>=(d.hitFlashUntil||0))return;
 if(!colors)d.hitColors=colors=new Map();
 let cache=caches.get(root);if(!cache){cache=new WeakMap();caches.set(root,cache);}
 root.traverse(object=>{
  const materials=object.material;
  if(!materials||object===d.ring||object===d.label||object.parent===d.healthBar)return;
  const tint=material=>{
   if(!material?.color||colors.has(material))return;
   let prior=cache.get(material);if(!prior){prior=material.color.clone();cache.set(material,prior);}else prior.copy(material.color);
   colors.set(material,prior);material.color.set('#ff182d');
  };
  if(Array.isArray(materials)){for(const material of materials)tint(material);}else tint(materials);
 });
}
