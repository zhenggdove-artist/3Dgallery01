import {drawBoss} from './boss-reward-art.js';
import {registerRenderOwner,acquireRootTexture} from './shared-render-resources.js';
import * as THREE from 'three';
import {originalWorldVisuals} from './reletter/world-visuals.js';
import {disposeGardenModel} from './reletter/garden-art.js';
import {makePlant} from './reletter/plants.js';
import {itemById,groundDropVisualKind} from './shared/catalog.js';
import {makeHeldWeapon} from './reletter/held-weapons.js';
import {isSpellWeapon,makeSpellEquipment} from './spell-equipment.js';

// One billboard uses the original monster drawing, not a second skeleton
// or renderer. Older already-existing reward drops still have a readable
// monster icon. Shared textures abort their decode when the last copy leaves.
function createMonsterRewardDrop(drop){
 const root=new THREE.Group(),id=drop.rewardMedia||null;
 root.name='Artist monster reward: '+(drop.name||'Monster');
 const texture=acquireRootTexture(root,'boss-monster-reward:'+String(id||'legacy'),()=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#ffcc5b';ctx.fillRect(12,40,232,176);ctx.fillStyle='#482638';ctx.font='bold 26px sans-serif';ctx.textAlign='center';ctx.fillText('MONSTER',128,136);
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
  const controller=new AbortController();tex.addEventListener('dispose',()=>{controller.abort();canvas.width=canvas.height=0;tex.image=null;},{once:true});
  if(id)void drawBoss(canvas,globalThis.TEMPLE_CONFIG?.backendUrl||'',id,controller.signal,false).then(()=>{if(!controller.signal.aborted)tex.needsUpdate=true;}).catch(()=>{});
  return tex;
 });
 const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));sprite.scale.set(1.5,1.5,1);root.add(sprite);return registerRenderOwner(root,'pickup');
}
function createVisibleDrop(item,original){
 if(item?.slot!=='weapon')return registerRenderOwner(original.createItemDrop(item),'pickup');
 // The original world loot uses a billboard icon and a blurry glow.
 // Reuse the actual held weapon's 3D geometry for world pickups instead.
 const group=new THREE.Group();
 group.name='Dropped weapon model: '+item.name;
 const model=isSpellWeapon(item)?makeSpellEquipment(item):makeHeldWeapon(item);
 const bounds=new THREE.Box3().setFromObject(model);
 const size=bounds.getSize(new THREE.Vector3());
 const factor=Math.min(1.25,1.9/Math.max(.15,size.y),1.6/Math.max(.15,size.x,size.z));
 model.scale.setScalar(factor);
 model.position.y=-(bounds.min.y+bounds.max.y)*.5*factor;
 group.add(model);group.userData.weaponDrop=true;group.userData.itemId=item.id;
 return registerRenderOwner(group,'pickup');
}

// Same stable ascending squared-distance order as Array.sort, without
// allocating and sorting one object for every archived plant every 500 ms.
export function selectNearestPlants(records,x,y,z,limit=24,out=[],distances=[]){
 out.length=0;distances.length=0;
 if(limit<=0)return out;
 for(const p of records){
  const pos=p.position,dist=(pos[0]-x)**2+(pos[1]-y)**2+(pos[2]-z)**2;
  if(out.length===limit&&dist>=distances[limit-1])continue;
  let i=out.length;
  if(i===limit)i--;
  while(i>0&&dist<distances[i-1]){out[i]=out[i-1];distances[i]=distances[i-1];i--;}
  out[i]=p;distances[i]=dist;
 }
 return out;
}
export class AdventureView{
 constructor(scene,hidden=()=>false){this.hidden=hidden;this.scene=scene;this.original=originalWorldVisuals(scene);this.loot=new Map();this.plants=new Map();this.world=null;this.nextSync=0;}
 // GGTEMPLE never supplies fishing sessions. Keep the original model factory
 // for loot art, but do not tick the inactive RELETTER fishing runtime.
 beforeAnimation(){}
 takeLoot(id,drop=null){let mesh=this.loot.get(id);if(mesh)this.loot.delete(id);else if(drop&&(groundDropVisualKind(drop)==='artist-monster'||itemById(drop.itemId))){mesh=groundDropVisualKind(drop)==='artist-monster'?createMonsterRewardDrop(drop):createVisibleDrop(itemById(drop.itemId),this.original);mesh.position.fromArray(drop.position);mesh.position.y+=mesh.userData.weaponDrop?.95:1.2;}return mesh;}
 syncLoot(world=this.world){if(!world)return;this.lootSource=world.groundDrops;this.reconcile(this.loot,(world.groundDrops||[]).filter(d=>(groundDropVisualKind(d)==='equipment'||d.kind==='artist-boss-monster-reward')&&!this.hidden(d.id)),d=>{const o=groundDropVisualKind(d)==='artist-monster'?createMonsterRewardDrop(d):createVisibleDrop(itemById(d.itemId),this.original);o.userData.drop=d;this.scene.add(o);return o;});}
 sync(world){const previous=this.world;this.world=world;if(this.revealPlant){const present=world.plants?.some(p=>p.id===this.revealPlant.id);if(present)this.revealPlantSeen=true;else if(this.revealPlantSeen)this.revealPlant=null;}if(previous&&previous.groundDrops===world.groundDrops)return;const active=new Set((world.groundDrops||[]).map(d=>d.id));for(const [id,mesh] of this.loot)if(!active.has(id)){disposeGardenModel(mesh);this.loot.delete(id);}}
 // Keep the confirmed WRITE plant inside the existing 24-model working set.
 // A receipt can precede the world snapshot; never create a persistent duplicate.
 pinRevealPlant(record){if(!record?.id||!Array.isArray(record.position))return;this.revealPlant=record;this.revealPlantSeen=!!this.world?.plants?.some(p=>p.id===record.id);this.nextSync=0;}
 unpinRevealPlant(id){if(this.revealPlant?.id===id){this.revealPlant=null;this.revealPlantSeen=false;this.nextSync=0;}}
 reconcile(cache,records,create,remove=disposeGardenModel){const live=new Set();for(const record of records){live.add(record.id);if(!cache.has(record.id))cache.set(record.id,create(record));}for(const [id,o] of cache)if(!live.has(id)){remove(o);cache.delete(id);}}
 createRoomPlant(p){
  const o=makePlant(p.text||p.id);o.position.fromArray(p.position);o.userData.entry=p;o.userData.growDur=3100;
    o.userData.growStart=performance.now()-Math.max(0,(this.world.serverTime||Date.now())-(p.createdAt||0));
    o.userData.fullScale=o.scale.clone();o.scale.setScalar(.001);
    o.children[0]?.geometry?.setDrawRange(0,0);
    o.userData.phase=Math.random()*Math.PI*2;this.scene.add(o);return o;
 }
 async prepareEntryPlants(camera){
  const {x,y,z}=camera.position;
  const near=selectNearestPlants(this.world?.plants||[],x,y,z);
  for(const record of near){
   if(this.plants.has(record.id))continue;
   this.plants.set(record.id,this.createRoomPlant(record));
   // Yield between complete models while the entry screen still owns input.
   await new Promise(resolve=>setTimeout(resolve,0));
  }
  this.updatePlantGrowth(performance.now()/1000);
 }
 update(dt,time,roots,camera){
  if(!this.world)return;
  if(time>=this.nextSync){this.nextSync=time+.5;
   if(this.lootSource!==this.world.groundDrops)this.syncLoot();
   // Detailed original plants are distance bounded. All entries remain persistent/readable.
   const {x,y,z}=camera.position;
   const near=selectNearestPlants(this.world.plants,x,y,z,24,this.nearPlants??=[],this.nearPlantDistances??=[]);
   if(this.revealPlant&&!near.some(p=>p.id===this.revealPlant.id)){if(near.length===24)near.pop();near.push(this.revealPlant);}
   this.reconcile(this.plants,near,p=>this.createRoomPlant(p));
  }
  for(const o of this.loot.values()){const d=o.userData.drop;o.position.fromArray(d.position);o.position.y+=(o.userData.weaponDrop?.95:1.2)+Math.sin(time*2)*.15;if(o.userData.weaponDrop){o.rotation.y=time*.7;o.rotation.z=Math.sin(time*1.4)*.18;}}
  this.updatePlantGrowth(time);
 }
 updatePlantGrowth(time){
  // Original RELETTER indexed growth and organic wriggle, not whole-plant scaling.
  const now=performance.now();
  for(const o of this.plants.values()){const m=o.children[0],t=Math.max(0,Math.min(1,(now-o.userData.growStart)/o.userData.growDur)),ease=t*t*(3-2*t),ph=o.userData.phase;
   // Growth begins below the soil after the WRITE burst: indexed stems unfold
   // while the entire plant rises in size, instead of appearing fully formed.
   if(o.userData.lastGrowth!==ease){
    o.userData.lastGrowth=ease;o.scale.copy(o.userData.fullScale).multiplyScalar(Math.max(.001,ease));
    if(m?.geometry&&m.userData.totalIdx)m.geometry.setDrawRange(0,Math.ceil(ease*m.userData.totalIdx/3)*3);
   }o.rotation.x=Math.sin(time*1.1+ph)*.01+Math.sin(time*2.3+ph*1.7)*.005;o.rotation.z=Math.cos(time*.85+ph*.8)*.01+Math.cos(time*1.9+ph*1.3)*.005;}

 }
}
