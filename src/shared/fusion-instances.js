// A BAG slot contains a real individual gear instance, not just a catalog ID.
// Existing combat and UI continue to use profile.fusion[itemId] as a projected
// equipped/selected view; the authoritative ledger is keyed by instance UID.
import {itemById,shopWeaponVariant} from './catalog.js';
import {sniperMaterialStat} from './fusion-balance.js';
import {rollWeaponAffixes} from './weapon-affixes.js';
const newUid=()=>crypto.randomUUID();
function migrateSniperEcho(record,itemId){
 if(!record||typeof record!=='object')return;
 if(itemId==='black-cat'){
  record.effects=[];
  if(Array.isArray(record.sources))record.sources=record.sources.map(s=>s.echo?{...s,echo:false}:s);
  if(Array.isArray(record.weaponAffixes))record.weaponAffixes=record.weaponAffixes.map(e=>e.id==='surging'?{...e,id:'ferocious'}:e);
  return;
 }
 const effects=record.effects||[],oldSources=record.sources||[];
 const count=Math.max(effects.filter(id=>id==='black-cat').length,oldSources.filter(s=>s.id==='black-cat'&&s.echo).length);
 if(!count)return;
 const item=itemById(itemId),base=Number.isInteger(record.shopTier)?shopWeaponVariant(item,record.shopTier)||item:item;
 if(!base||base.slot!=='weapon')return;
 record.templeStats??={};
 for(const key of ['damage','chargeDamage'])record.templeStats[key]=+((Number(record.templeStats[key]??base[key])||0)+count*sniperMaterialStat(itemById('black-cat'),key)*.3).toFixed(3);
 record.effects=effects.filter(id=>id!=='black-cat');
 const converted=oldSources.filter(s=>s.id==='black-cat'&&s.echo).length;
 record.sources=oldSources.map(s=>s.id==='black-cat'&&s.echo?{...s,echo:false}:s);
 for(let i=converted;i<count;i++)record.sources.push({id:'black-cat',name:'Black Cat',statPercent:30,echo:false});
 record.sniperStatOnlyV050=true;
}
// A legacy profile can still contain a pre-instance upgrade projection. Keep
// it when converting a virgin enchant-only UID record, but NEVER transfer a
// record already owned by another physical UID.
function detachedLegacyRecord(profile,itemId,uid,direct,lookup=null){
 const projected=profile.fusion?.[itemId];
 // These cases cannot inherit a projected record; avoid scanning every UID.
 if(!projected||typeof projected!=='object'||projected===direct)return null;
 if(direct?.layer||direct?.templeStats||direct?.original||direct?.effects?.length||direct?.affixIds?.length)return null;
 if(!(projected.layer||projected.templeStats||projected.original||projected.effects?.length||projected.affixIds?.length||projected.bonus))return null;
 // Persisted JSON detaches legacy projection objects from their owning UID.
 // A collapsed ×N stack cannot inherit one target copy's fusion progress.
 if(profile.fusionIdentityMigrated){
  if(lookup){
   const group=lookup.groups.get(itemId);
   if(group?.firstUid!==uid||group.multipleUpgraded||(group.hasUpgraded&&group.upgradedUid!==uid))return null;
  }else{
   const copies=profile.inventoryInstances?.filter(row=>row.itemId===itemId)||[];
   if(copies[0]?.uid!==uid||copies.some(row=>row.uid!==uid&&
    (profile.fusionByInstance?.[row.uid]?.layer||profile.fusionByInstance?.[row.uid]?.templeStats)))return null;
  }
 }
 const equippedSlot=Object.entries(profile.equipment||{}).find(([,selected])=>selected===itemId)?.[0];
 if(equippedSlot&&profile.equippedInstanceIds?.[equippedSlot]&&profile.equippedInstanceIds[equippedSlot]!==uid)return null;
 if(lookup?lookup.otherOwner(projected,uid):Object.entries(profile.fusionByInstance||{}).some(([id,record])=>id!==uid&&record===projected))
  return null;
 return {...direct,...projected,weaponAffixes:direct?.weaponAffixes||projected.weaponAffixes};
}
// Server migration is idempotent: previously owned equipment receives a
// randomly rolled property ONCE, tied to its immutable inventory UID.
export function ensureWeaponAffixes(profile,rng=Math.random){
 if(!profile.inventoryInstances)ensureFusionIdentity(profile);
 for(const row of profile.inventoryInstances||[]){
  if(itemById(row.itemId)?.slot!=='weapon')continue;
  if(row.origin!=='ground'){
   // Shop and grants have the same fixed stats, but still need an editable
   // per-instance record so fusion and existing gameplay retain their contract.
   profile.fusionByInstance[row.uid]??={weaponAffixes:[]};
   // Legacy and freshly migrated instances must retain their price-paid tier.
   if(Number.isInteger(row.shopTier))profile.fusionByInstance[row.uid].shopTier=row.shopTier;
   continue;
  }
  const old=profile.fusionByInstance?.[row.uid]||{};
  if(Array.isArray(old.weaponAffixes)&&old.weaponAffixes.length)continue;
  // Do not clone previously projected records: the original reference still
  // identifies the upgraded physical UID, not a different virgin copy.
  if(profile.fusionByInstance[row.uid])old.weaponAffixes=rollWeaponAffixes(itemById(row.itemId),rng);
  else profile.fusionByInstance[row.uid]={weaponAffixes:rollWeaponAffixes(itemById(row.itemId),rng)};
 }
 const itemId=profile.equipment?.weapon;
 const uid=profile.equippedInstanceIds?.weapon;
 if(uid&&itemId&&profile.inventoryInstances?.some(row=>row.uid===uid&&row.itemId===itemId)){
  const preserved=detachedLegacyRecord(profile,itemId,uid,profile.fusionByInstance?.[uid]);
  if(preserved)profile.fusionByInstance[uid]=preserved;
  projectFusionForInstance(profile,itemId,uid);
 }
 return profile;
}

export function ensureFusionIdentity(profile){
 profile.inventory??=[];
 const previous=Array.isArray(profile.inventoryInstances)?profile.inventoryInstances:[];
 const used=new Set();let candidates=null;const cursors=new Map();
 function firstUnused(itemId){if(!candidates){candidates=new Map();for(const row of previous){if(!row)continue;let list=candidates.get(row.itemId);if(!list)candidates.set(row.itemId,list=[]);list.push(row);}}
  const list=candidates.get(itemId)||[];let i=cursors.get(itemId)||0;while(i<list.length&&used.has(list[i].uid))i++;cursors.set(itemId,i);return list[i];}
 const current=profile.inventory.map((itemId,index)=>{
  let found=previous[index];
  if(!found||found.itemId!==itemId||used.has(found.uid))
   found=firstUnused(itemId);
  const uid=found?.uid||newUid();
  used.add(uid);
  // Per-instance provenance. Never infer a newly purchased item's stats from catalog ID.
  const source=profile.itemOrigins?.[itemId];
  const origin=found?.origin||(source==='monster'||source==='ground'?'ground':source==='shop'?'shop':'grant');
  return {uid,itemId,origin,acquiredAt:Number.isFinite(found?.acquiredAt)?found.acquiredAt:index,...(Number.isSafeInteger(found?.paidUnitPrice)?{paidUnitPrice:found.paidUnitPrice}:{}),viewed:found?.viewed!==false,...(Number.isInteger(found?.shopTier)?{shopTier:found.shopTier}:{})};
 });
 profile.inventoryInstances=current;
 profile.fusionByInstance??={};
 profile.equippedInstanceIds??={};
 profile.fusion??={};
 // One-time migration of pre-instance profiles. Old client retries could
 // inflate 'attempts' well past the number of completed upgrades. An older
 // record cannot distinguish legitimate retries from duplicates, so preserve
 // its successful layers and reset its chance progression to those layers.
 if(!profile.fusionIdentityMigrated){
  for(const [itemId,original] of Object.entries(profile.fusion)){
   if(!original||typeof original!=='object')continue;
   const slot=Object.entries(profile.equipment||{}).find(([,id])=>id===itemId)?.[0];
   const preferred=current.find(row=>row.itemId===itemId&&
    (slot?row.uid===profile.equippedInstanceIds[slot]:false))||
    current.find(row=>row.itemId===itemId);
   if(!preferred)continue;
   const layer=Math.max(0,Math.floor(Number(original.layer)||0));
   const oldAttempts=Math.max(0,Math.floor(Number(original.attempts??original.layer)||0));
   const record={...original,attempts:Math.min(oldAttempts,layer)};
   if(oldAttempts>layer)record.legacyAttemptsBeforeRepair=oldAttempts;
   profile.fusionByInstance[preferred.uid]=record;
   profile.fusion[itemId]=record;
  }
  profile.fusionIdentityMigrated=true;
 }
 // Versioned, one-time repair for profiles that already migrated to stable
 // instance UIDs under the former failure-count rule. Failure history must
 // never reduce the success-only chance or appear as completed fusions.
 if(!profile.fusionSuccessOnlyMigrated){
  const seen=new Set();
  for(const record of [...Object.values(profile.fusionByInstance),...Object.values(profile.fusion)]){
   if(!record||typeof record!=='object'||seen.has(record))continue;
   seen.add(record);
   const completed=Math.max(0,Math.floor(Number(record.layer)||0));
   const historical=Math.max(0,Math.floor(Number(record.attempts??completed)||0));
   if(historical>completed)
    record.legacyAttemptsBeforeRepair=Math.max(historical,
     Number(record.legacyAttemptsBeforeRepair)||0);
   record.attempts=completed;
  }
  profile.fusionSuccessOnlyMigrated=true;
 }
 for(const [slot,itemId] of Object.entries(profile.equipment||{})){
  if(!itemId){delete profile.equippedInstanceIds[slot];continue;}
  const uid=profile.equippedInstanceIds[slot];
  if(!current.some(v=>v.uid===uid&&v.itemId===itemId)){
   const entry=current.find(v=>v.itemId===itemId&&profile.fusionByInstance[v.uid])||
    current.find(v=>v.itemId===itemId);
   if(entry)profile.equippedInstanceIds[slot]=entry.uid;
   else delete profile.equippedInstanceIds[slot];
  }
 }
 for(const row of current)migrateSniperEcho(profile.fusionByInstance[row.uid],row.itemId);
 for(const [itemId,record] of Object.entries(profile.fusion))migrateSniperEcho(record,itemId);
 for(const uid of Object.keys(profile.fusionByInstance))if(!used.has(uid))
  delete profile.fusionByInstance[uid];
 return profile;
}

export function fusionRecordAt(profile,index,lookup=null){
 const itemId=profile.inventory?.[index],uid=profile.inventoryInstances?.[index]?.uid;
 if(!itemId||!uid)return {};
 const direct=profile.fusionByInstance?.[uid];
 if(direct)return detachedLegacyRecord(profile,itemId,uid,direct,lookup)||direct;
 // Older tests or save rehydration can provide a legacy record after
 // initialization; never share a record between two *actual* instances.
 if(!profile.fusion?.[itemId])return {};
 if(lookup){
  const group=lookup.groups.get(itemId);
  if(group?.hasDirect||profile.fusionIdentityMigrated&&group?.firstUid!==uid)return {};
 }else{
  const owned=profile.inventoryInstances||[];
  if(owned.some(row=>row.itemId===itemId&&profile.fusionByInstance?.[row.uid]))return {};
  // No direct UID record: at most the FIRST legacy physical copy can inherit.
  if(profile.fusionIdentityMigrated&&owned.find(row=>row.itemId===itemId)?.uid!==uid)return {};
 }
  return profile.fusion?.[itemId]||{};
}

// A synchronous BAG render reads many slots from the same snapshot. Index
// ownership once, then discard the reader before binding interactive handlers.
export function createFusionRecordReader(profile){
 const groups=new Map(),owners=new Map();
 for(const row of profile.inventoryInstances||[]){
  let group=groups.get(row.itemId);
  if(!group){group={firstUid:row.uid,hasDirect:false,hasUpgraded:false,multipleUpgraded:false};groups.set(row.itemId,group);}
  const direct=profile.fusionByInstance?.[row.uid];
  if(direct)group.hasDirect=true;
  if(direct?.layer||direct?.templeStats){
   if(group.hasUpgraded&&group.upgradedUid!==row.uid)group.multipleUpgraded=true;
   else if(!group.hasUpgraded){group.hasUpgraded=true;group.upgradedUid=row.uid;}
  }
 }
 for(const [uid,record] of Object.entries(profile.fusionByInstance||{})){
  const owner=owners.get(record);if(owner)owner.multiple=true;else owners.set(record,{uid,multiple:false});
 }
 const lookup={groups,otherOwner(record,uid){const owner=owners.get(record);return !!owner&&(owner.multiple||owner.uid!==uid);}};
 return index=>fusionRecordAt(profile,index,lookup);
}

export function inventoryIndexFor(profile,itemId,index){
 if(Number.isInteger(index))
  return profile.inventory[index]===itemId?index:-1;
 const slot=Object.entries(profile.equipment||{}).find(([,id])=>id===itemId)?.[0];
 const uid=slot&&profile.equippedInstanceIds?.[slot];
 const equippedIndex=uid?profile.inventoryInstances?.findIndex(entry=>entry.uid===uid&&entry.itemId===itemId):-1;
 return equippedIndex>=0?equippedIndex:profile.inventory.indexOf(itemId);
}

export function fusionRecordFor(profile,itemId,index){
 ensureFusionIdentity(profile);
 const position=inventoryIndexFor(profile,itemId,index);
 return position<0?profile.fusion?.[itemId]||{}:fusionRecordAt(profile,position);
}

export function projectFusionForInstance(profile,itemId,uid){
 const equipSlot=Object.entries(profile.equipment||{}).find(([,id])=>id===itemId)?.[0];
 const active=equipSlot&&profile.equippedInstanceIds?.[equipSlot];
 if(active&&active!==uid)return; // Do not buff another copy that is equipped.
 const record=profile.fusionByInstance?.[uid];
 if(record)profile.fusion[itemId]=record;
 else delete profile.fusion[itemId];
}

export function selectEquipmentInstance(profile,slot,index){
 ensureFusionIdentity(profile);
 const entry=profile.inventoryInstances[index];
 if(!entry)return false;
 profile.equipment[slot]=entry.itemId;
 profile.equippedInstanceIds[slot]=entry.uid;
 projectFusionForInstance(profile,entry.itemId,entry.uid);
 return true;
}

export function appendInventoryInstance(profile,itemId,origin='ground',shopTier=null,paidUnitPrice=null){
 ensureFusionIdentity(profile);appendNormalizedInstance(profile,itemId,origin,shopTier,paidUnitPrice);
}
export function appendInventoryInstances(profile,itemId,origin,shopTier,paidUnitPrice,quantity){
 ensureFusionIdentity(profile);
 const unresolved=Object.entries(profile.equipment||{}).some(([slot,id])=>id===itemId&&!profile.equippedInstanceIds?.[slot]);
 for(let i=0;i<quantity;i++){if(i&&unresolved)ensureFusionIdentity(profile);appendNormalizedInstance(profile,itemId,origin,shopTier,paidUnitPrice);}
}
function appendNormalizedInstance(profile,itemId,origin,shopTier,paidUnitPrice){
 profile.inventory.push(itemId);
 const uid=newUid();
 profile.inventoryInstances.push({uid,itemId,origin,acquiredAt:Date.now(),viewed:false,...(Number.isSafeInteger(paidUnitPrice)?{paidUnitPrice}:{}),
  ...(Number.isInteger(shopTier)?{shopTier}:{})});
 if(itemById(itemId)?.slot==='weapon'){
  profile.fusionByInstance??={};
  profile.fusionByInstance[uid]={
   weaponAffixes:origin==='ground'?rollWeaponAffixes(itemById(itemId)):[],
   ...(Number.isInteger(shopTier)?{shopTier}:{})
  };
 }
}

export function removeInventoryInstance(profile,index,replacementUid=null){
 ensureFusionIdentity(profile);
 const record=profile.inventoryInstances[index];
 if(!record)return null;
 profile.inventory.splice(index,1);
 profile.inventoryInstances.splice(index,1);
 delete profile.fusionByInstance[record.uid];
 for(const [slot,uid] of Object.entries(profile.equippedInstanceIds)){
  if(uid!==record.uid)continue;
  const replacement=profile.inventoryInstances.find(entry=>entry.uid===replacementUid&&entry.itemId===record.itemId);
  if(replacement){
   profile.equippedInstanceIds[slot]=replacement.uid;
  }else{
   profile.equipment[slot]=null;
   delete profile.equippedInstanceIds[slot];
  }
 }
 const surviving=profile.inventoryInstances.filter(entry=>entry.itemId===record.itemId);
 if(!surviving.length)delete profile.fusion[record.itemId];
 else{
  const equippedUid=Object.entries(profile.equipment||{})
   .filter(([,id])=>id===record.itemId)
   .map(([slot])=>profile.equippedInstanceIds[slot]).find(Boolean);
  const chosen=surviving.find(entry=>entry.uid===equippedUid)||surviving[0];
  projectFusionForInstance(profile,record.itemId,chosen.uid);
 }
 return record;
}

 // A bulk sale validates all UIDs first, then removes them in one ledger pass.
 // Do not repeat the O(n) identity migration for every copy in a 3000-slot bag.
export function removeInventoryInstances(profile,indices){
 ensureFusionIdentity(profile);
 const selected=new Set(indices),removed=[],remaining=[],affected=new Set();
 for(let i=0;i<profile.inventoryInstances.length;i++){
  const row=profile.inventoryInstances[i];
  if(selected.has(i)){removed.push(row);affected.add(row.itemId);delete profile.fusionByInstance[row.uid];}
  else remaining.push(row);
 }
 profile.inventoryInstances=remaining;profile.inventory=remaining.map(row=>row.itemId);
 const gone=new Set(removed.map(row=>row.uid));
 for(const [slot,uid] of Object.entries(profile.equippedInstanceIds)){
  if(gone.has(uid)){profile.equipment[slot]=null;delete profile.equippedInstanceIds[slot];}
 }
 const byItem=new Map();
 for(const row of remaining){if(!byItem.has(row.itemId))byItem.set(row.itemId,[]);byItem.get(row.itemId).push(row);}
 for(const itemId of affected){
  const survivors=byItem.get(itemId)||[];
  if(!survivors.length){delete profile.fusion[itemId];continue;}
  const slot=Object.keys(profile.equipment).find(s=>profile.equipment[s]===itemId);
  const equipped=profile.equippedInstanceIds[slot];
  projectFusionForInstance(profile,itemId,(survivors.find(row=>row.uid===equipped)||survivors[0]).uid);
 }
 return removed;
}
// The permutation contains only the current category's occupied inventory
// slots. Each UID remains paired with its original catalog item and metadata.
export function reorderInventoryInstances(profile,order,from,to){
 if(!Array.isArray(order)||order.length<2||order.length>profile.inventory.length)return false;
 const unique=new Set(order);
 if(unique.size!==order.length||!unique.has(from)||!unique.has(to)||order.some(i=>!Number.isInteger(i)||i<0||i>=profile.inventory.length))return false;
 ensureFusionIdentity(profile);
 const slots=order.slice().sort((a,b)=>a-b),rows=order.map(i=>profile.inventoryInstances[i]);
 for(let i=0;i<slots.length;i++){profile.inventoryInstances[slots[i]]=rows[i];profile.inventory[slots[i]]=rows[i].itemId;}
 return true;
}
export function swapInventoryInstances(profile,from,to){
 ensureFusionIdentity(profile);
 [profile.inventory[from],profile.inventory[to]]=[profile.inventory[to],profile.inventory[from]];
 [profile.inventoryInstances[from],profile.inventoryInstances[to]]=
  [profile.inventoryInstances[to],profile.inventoryInstances[from]];
}
