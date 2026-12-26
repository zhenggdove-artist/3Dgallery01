// Changes are based on the last WORLD sent on this socket, never an HTTP
// response. A welcome/full frame reestablishes the baseline after hibernation.
export function changedWorldFields(previous,next,skip=new Set()){
 const fields={};
 for(const [key,value] of Object.entries(next)){
  if(skip.has(key)||value===undefined)continue;
  if(key==='wallPaint'&&previous.wallPaint!==undefined&&Number.isSafeInteger(previous.wallPaintRevision)&&previous.wallPaintRevision===next.wallPaintRevision)continue;
  if(key==='spacePaint'&&previous.spacePaint!==undefined&&previous.spacePaintRevision===next.spacePaintRevision)continue;
  if(key==='spacePaintSurface'&&previous.spacePaintSurface!==undefined&&previous.spacePaintSurfaceRevision===next.spacePaintSurfaceRevision)continue;
  const old=previous[key];if(value===old)continue;
  if(typeof value==='string'&&typeof old==='string'||typeof value==='boolean'&&typeof old==='boolean'||typeof value==='number'&&typeof old==='number'&&Number.isFinite(value)&&Number.isFinite(old)){fields[key]=value;continue;}
  if(JSON.stringify(value)!==JSON.stringify(old))fields[key]=value;
 }
 return fields;
}
const headerKeys=new Set(['cityDamage','revision','serverTime']);
const commonHeaderKeys=new Set([...headerKeys,'profile']);
const serializeCityRecord=(_id,record)=>JSON.stringify(record);
const surfaceHeaderKeys=new Set([...headerKeys,'spacePaintSurface']),surfaceCommonHeaderKeys=new Set([...commonHeaderKeys,'spacePaintSurface']);
export function createWorldPatch(previous,next,ignoreProfile=false,serializeNextCityRecord=serializeCityRecord,surfaceDelta=false,paintDelta=false,monsterDelta=false){
 const skip=surfaceDelta?(ignoreProfile?surfaceCommonHeaderKeys:surfaceHeaderKeys):(ignoreProfile?commonHeaderKeys:headerKeys);
 const omit=paintDelta||monsterDelta?new Set([...skip,...(paintDelta?['spacePaint']:[]),...(monsterDelta?['monsters']:[])]):skip;
 const fields=changedWorldFields(previous,next,omit),city={};
 const oldCity=previous.cityDamage||{},newCity=next.cityDamage||{};
 for(const [id,record] of Object.entries(newCity))if(record!==oldCity[id]&&serializeNextCityRecord(id,record)!==JSON.stringify(oldCity[id]))city[id]=record;
 for(const id of Object.keys(oldCity))if(!Object.hasOwn(newCity,id))city[id]=null;
 let spaceSurface;
 if(surfaceDelta&&(previous.spacePaintSurfaceRevision!==next.spacePaintSurfaceRevision||previous.spacePaintSurface===undefined)){
  const old=previous.spacePaintSurface||{},fresh=next.spacePaintSurface||{};spaceSurface={};
  for(const [id,value] of Object.entries(fresh))if(value!==old[id]&&JSON.stringify(value)!==JSON.stringify(old[id]))spaceSurface[id]=value;
  for(const id of Object.keys(old))if(!Object.hasOwn(fresh,id))spaceSurface[id]=null;
 }
 let spaceGeometry;
 if(paintDelta&&(previous.spacePaintRevision!==next.spacePaintRevision||previous.spacePaint===undefined)){
  const old=previous.spacePaint||[],fresh=next.spacePaint||[],before=new Map(old.map(s=>[s.id,s])),after=new Set(fresh.map(s=>s.id));
  const remove=old.filter(s=>!after.has(s.id)).map(s=>s.id),add=fresh.filter(s=>!before.has(s.id)||before.get(s.id)!==s&&JSON.stringify(before.get(s.id))!==JSON.stringify(s));
  const expected=[...old.filter(s=>after.has(s.id)).map(s=>s.id),...add.filter(s=>!before.has(s.id)).map(s=>s.id)];
  const order=expected.length!==fresh.length||fresh.some((s,i)=>s.id!==expected[i])?fresh.map(s=>s.id):undefined;
  if(remove.length||add.length||order)spaceGeometry={remove,add,...(order?{order}:{})};
 }
 // Opaque stable IDs: preserve order, deleted keys and exact values. A
 // negotiated client receives only changed fields, not every monster model
 // and combat attribute on every movement snapshot. Invalid/legacy arrays
 // retain the full-array projection, never silently lose an actor.
 let monsterChanges;
 if(monsterDelta){
  monsterChanges=diffMonsterArray(previous.monsters,next.monsters);
  if(monsterChanges===null)fields.monsters=next.monsters;
 }
 return {base:previous.revision,revision:next.revision,serverTime:next.serverTime,fields,...(monsterChanges?{monsterChanges}:{}),...(Object.keys(city).length?{city}:{}),...(spaceSurface&&Object.keys(spaceSurface).length?{spaceSurface}:{}),...(spaceGeometry?{spaceGeometry}:{})};
}

function indexedMonsters(list){
 if(!Array.isArray(list))return null;
 const map=new Map();for(const m of list){if(!m||typeof m.id!=='string'||!m.id||map.has(m.id))return null;map.set(m.id,m);}return map;
}
export function diffMonsterArray(previous,next){
 if(previous===next)return undefined;
 const before=indexedMonsters(previous),after=indexedMonsters(next);
 if(!before||!after)return null;
 const remove=[],add=[],update=[];
 for(const id of before.keys())if(!after.has(id))remove.push(id);
 for(const [id,mob] of after){
  const old=before.get(id);if(!old){add.push(mob);continue;}
  const fields={};let unset;
  for(const key of Object.keys(mob)){
   const value=mob[key],prior=old[key];if(value===undefined||value===prior)continue;
   if(value===null||prior===null||typeof value!=='object'||typeof prior!=='object'||JSON.stringify(value)!==JSON.stringify(prior))fields[key]=value;
  }
  for(const key of Object.keys(old))if(!Object.hasOwn(mob,key))(unset??=[]).push(key);
  if(Object.keys(fields).length||unset?.length)update.push({id,fields,...(unset?{unset}:{})});
 }
 const expected=[...before.keys()].filter(id=>after.has(id)).concat(add.map(m=>m.id));
 const order=expected.length!==next.length||next.some((m,i)=>m.id!==expected[i])?next.map(m=>m.id):undefined;
 if(!remove.length&&!add.length&&!update.length&&!order)return undefined;
 return {remove,add,update,...(order?{order}:{})};
}
function applyMonsterArray(previous,changes){
 const map=indexedMonsters(previous);if(!map)return null;
 for(const id of changes.remove||[])map.delete(id);
 for(const m of changes.add||[])map.set(m.id,m);
 for(const patch of changes.update||[]){
  const old=map.get(patch.id);if(!old)return null;
  const next={...old,...patch.fields};for(const key of patch.unset||[])delete next[key];map.set(patch.id,next);
 }
 const result=changes.order?changes.order.map(id=>map.get(id)):[...map.values()];
 return result.length===map.size&&result.every(Boolean)&&new Set(result.map(m=>m.id)).size===map.size?result:null;
}

export function applyWorldPatch(previous,patch){
 if(!previous||previous.revision!==patch.base||patch.revision<=patch.base)return null;
 let cityDamage=previous.cityDamage;
 if(patch.city){cityDamage={...cityDamage};for(const [id,record] of Object.entries(patch.city)){if(record===null)delete cityDamage[id];else cityDamage[id]=record;}}
 const profile=patch.profile&&previous.profile?{...previous.profile,...patch.profile}:
  Object.hasOwn(patch.fields,'profile')?patch.fields.profile:previous.profile;
 let spacePaintSurface=previous.spacePaintSurface;
 if(patch.spaceSurface){
  spacePaintSurface={...(spacePaintSurface||{})};
  for(const [id,value] of Object.entries(patch.spaceSurface))if(value===null)delete spacePaintSurface[id];else Object.defineProperty(spacePaintSurface,id,{value,writable:true,configurable:true,enumerable:true});
 }
 let spacePaint=previous.spacePaint;
 if(patch.spaceGeometry){
  const map=new Map((spacePaint||[]).map(s=>[s.id,s]));for(const id of patch.spaceGeometry.remove)map.delete(id);for(const s of patch.spaceGeometry.add)map.set(s.id,s);
  spacePaint=patch.spaceGeometry.order?patch.spaceGeometry.order.map(id=>map.get(id)):[...map.values()];
  if(spacePaint.some(s=>!s))return null;
 }
 let monsters=previous.monsters;
 if(patch.monsterChanges){monsters=applyMonsterArray(monsters,patch.monsterChanges);if(!monsters)return null;}
 return {...previous,...patch.fields,...(patch.monsterChanges?{monsters}:{}),...(patch.spaceGeometry?{spacePaint}:{}),...(patch.spaceSurface?{spacePaintSurface}:{}),profile,cityDamage,revision:patch.revision,serverTime:patch.serverTime};
}

// Catalog updates are independent of combat revisions. A previously queued
// world packet may contain an older full catalog; never drop newer definitions.
export function mergeWingCatalog(previous=[],incoming=[]){
 if(previous===incoming||!incoming.length)return previous;
 const map=new Map(previous.map(w=>[w.id,w]));let changed=false;
 const time=w=>Math.max(w?.createdAt||0,w?.updatedAt||0,w?.retiredAt||0,w?.artistListing?.updatedAt||0,w?.artistWithdrawnAt||0);
 for(const item of incoming){
  if(!item?.id)continue;
  const old=map.get(item.id);if(old===item)continue;
  if(!old||time(item)>=time(old)&&JSON.stringify(old)!==JSON.stringify(item)){
   map.set(item.id,item);changed=true;
  }
 }
 return changed?[...map.values()]:previous;
}

// Client-only memoization: the WebSocket patch stream reuses unchanged
// catalog arrays, while the presented catalog can have a different identity
// after the HTTP join / welcome. Avoid reserializing the same pair on every
// world revision. Weak keys avoid retaining obsolete catalog assets.
export function createPresentedWingMerger(){
 const unchanged=new WeakMap();
 return (previous,incoming)=>{
  if(unchanged.get(previous)?.has(incoming))return previous;
  const merged=mergeWingCatalog(previous,incoming);
  if(merged===previous&&previous!==incoming&&incoming.length){
   let known=unchanged.get(previous);
   if(!known)unchanged.set(previous,known=new WeakSet());
   known.add(incoming);
  }
  return merged;
 };
}

// A full HTTP response has fresh JSON identities even for unchanged scene
// data. Retain only equal, already-rendered sections; never reuse a changed
// field, invent a revision or alter the socket's independent patch baseline.
const sceneSnapshotKeys=['environment','audioSettings','customArtworks','artworks','artworkLayout','removedArtworkIds','plants','floatingPlatforms','customPedestals','platformOverrides','removedPlatformIds','structures','cityDamage','wallPaint','discPaint','spacePaint','spacePaintSurface','groundDrops','coins','pickupReceipts','equipmentTuning','shopPrices','delistedShopItems','removedShopAssets','wantedSettings','entrySettings','guardHealFlashColor','chatDefault','controlLayout','artworkPromptPositions','collector','collectorExtras','monster','monsters','damageEvents','killEvents','collectorSales','collectorSale','monsterDeathEvents'];
// HTTP world fields are JSON values. Compare them directly instead of
// allocating two full serialized copies of artwork/paint/city archives on
// an attack response. Match key order as JSON.stringify did; fall back for
// non-JSON objects rather than treating them as empty records.
export function equalHttpSceneValue(a,b){
 if(a===b)return true;
 if(a===null||b===null||typeof a!==typeof b||typeof a!=='object')return false;
 const aa=Array.isArray(a),ab=Array.isArray(b);
 if(aa!==ab)return false;
 if(aa){if(a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(!equalHttpSceneValue(a[i],b[i]))return false;return true;}
 const pa=Object.getPrototypeOf(a),pb=Object.getPrototypeOf(b);
 if((pa!==Object.prototype&&pa!==null)||(pb!==Object.prototype&&pb!==null))return JSON.stringify(a)===JSON.stringify(b);
 const ka=Object.keys(a),kb=Object.keys(b);
 if(ka.length!==kb.length)return false;
 for(let i=0;i<ka.length;i++)if(ka[i]!==kb[i]||!equalHttpSceneValue(a[ka[i]],b[kb[i]]))return false;
 return true;
}
export function reuseHttpSceneFields(previous,next,aliases=null){
 if(!previous||!next)return next;
 let result=next;
 for(const key of sceneSnapshotKeys){
  const old=previous[key],fresh=next[key];
  if(old===fresh||old==null||fresh==null||typeof old!=='object'||typeof fresh!=='object')continue;
  // The authoritative stroke/surface revisions already gate socket deltas.
  // Identical valid revisions allow reuse without serializing the archive.
  const revisionKey=key==='spacePaint'?'spacePaintRevision':key==='spacePaintSurface'?'spacePaintSurfaceRevision':key==='wallPaint'?'wallPaintRevision':null;
  const unchanged=revisionKey&&Number.isSafeInteger(previous[revisionKey])&&previous[revisionKey]===next[revisionKey];
  if(unchanged||aliases?.get(fresh)===old||equalHttpSceneValue(old,fresh)){if(result===next)result={...next};result[key]=old;aliases?.set(fresh,old);}
 }
 // The private profile is still authoritative. Share only JSON-equal
 // immutable nested inputs to inventory/equipment presentation.
 const oldProfile=previous.profile,newProfile=next.profile;
 if(oldProfile&&newProfile&&oldProfile!==newProfile){
  let profile=newProfile;
  for(const key of ['inventory','equipment','equippedInstanceIds','inventoryInstances','fusion','quickSlots','stats']){
   const old=oldProfile[key],fresh=newProfile[key];
   if(old===fresh||old==null||fresh==null||typeof old!=='object'||typeof fresh!=='object')continue;
   if(aliases?.get(fresh)===old||equalHttpSceneValue(old,fresh)){if(profile===newProfile)profile={...newProfile};profile[key]=old;aliases?.set(fresh,old);}
  }
  if(profile!==newProfile){if(result===next)result={...next};result.profile=profile;}
 }
 return result;
}
