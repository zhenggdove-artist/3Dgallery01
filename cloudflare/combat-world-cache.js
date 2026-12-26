// Isolate authoritative combat mutations from the committed snapshot. Large
// inactive BAG ledgers are materialized only if game rules actually access
// them. Durability, JSON checkpoint/overlay format and simulation stay intact.
const STATIC=new Set(['sceneArchive','guardOffers','customWings','customArtworks','artworkLayoutHistory','wallPaint','discPaint','spacePaint','spacePaintSurface','plants','artworkLayout','floatingPlatforms','customPedestals','platformOverrides','removedPlatformIds','removedArtworkIds']);
const LAZY=new Set(['guardStorage','guardBagOrder','inventory','inventoryInstances','fusionByInstance','retiredArmorInventory','fusion','itemOrigins','collectorSoldArtworks','artistMarketPending']);
const lazyFields=new WeakMap();
function freezeTree(value){
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  for(const child of Object.values(value))freezeTree(child);
  Object.freeze(value);
 }
 return value;
}
function encodeProfile(profile,prior){
 const deferred=lazyFields.get(profile),keys=Object.keys(profile);
 // Most players are offline. Do not allocate an entire field map for each
 // unchanged profile on every 50ms contact tick.
 if(prior&&keys.length===prior.keys.length&&keys.every((key,index)=>{
  if(prior.keys[index]!==key)return false;
  const original=deferred?.get(key);
  if(original&&Object.getOwnPropertyDescriptor(profile,key)?.get===original.get)return original.json===prior.fields.get(key);
  const value=profile[key];
  return prior.primitives.has(key)&&Object.is(value,prior.primitives.get(key))||JSON.stringify(value)===prior.fields.get(key);
 }))return prior;
 const fields=new Map(),primitives=new Map();
 let same=!!prior,index=0;
 for(const key of keys){
  const original=deferred?.get(key);
  // Only inspect descriptors for a field actually installed as a lazy getter.
  // Scalars can reuse the already parsed primitive and its canonical JSON.
  let json,value;
  if(original&&Object.getOwnPropertyDescriptor(profile,key)?.get===original.get)json=original.json;
  else{
   value=profile[key];
   json=prior?.primitives.has(key)&&Object.is(value,prior.primitives.get(key))?prior.fields.get(key):JSON.stringify(value);
  }
  if(json===undefined)continue;
  fields.set(key,json);
  if(json[0]!=='['&&json[0]!=='{')primitives.set(key,prior?.fields.get(key)===json&&prior.primitives.has(key)?prior.primitives.get(key):JSON.parse(json));
  if(same&&(prior.keys[index]!==key||prior.fields.get(key)!==json))same=false;
  index++;
 }
 if(same&&fields.size===prior.fields.size)return prior;
 return {fields,primitives,keys:[...fields.keys()],json:'{'+[...fields].map(([key,json])=>JSON.stringify(key)+':'+json).join(',')+'}'};
}
function forkProfile(record){
 const profile={},deferred=new Map();
 for(const [key,json] of record.fields){
  if(LAZY.has(key)&&(json[0]==='['||json[0]==='{')){
   const install=value=>Object.defineProperty(profile,key,{value,writable:true,configurable:true,enumerable:true});
   const get=()=>{const value=JSON.parse(json);install(value);return value;};
   Object.defineProperty(profile,key,{get,set:install,configurable:true,enumerable:true});
   deferred.set(key,{get,json});
  }else{
   const value=record.primitives.has(key)?record.primitives.get(key):JSON.parse(json);
   // Preserve an own data property even for the unusual legacy key __proto__.
   if(key==='__proto__')Object.defineProperty(profile,key,{value,writable:true,configurable:true,enumerable:true});
   else profile[key]=value;
  }
 }
 lazyFields.set(profile,deferred);
 return profile;
}
export function encodeCombatWorld(world,prior=null){
 const records=new Map(),profiles=new Map(),profileRows=new Map(),dynamicRows=new Map(),staticJSON=[];
 const hasProfiles=Object.hasOwn(world,'profiles')&&world.profiles&&typeof world.profiles==='object'&&!Array.isArray(world.profiles);
 for(const [key,value] of Object.entries(world)){
  if(key==='profiles'&&hasProfiles){
   for(const [id,profile] of Object.entries(value)){
    const record=encodeProfile(profile,prior?.profiles?.get(id));
    profiles.set(id,record);profileRows.set('p:'+id,record.json);
   }
   continue;
  }
  if(!STATIC.has(key)){const json=JSON.stringify(value);if(json!==undefined)dynamicRows.set(key,json);continue;}
  const old=prior?.records.get(key),record=old?.value===value?old:{value:freezeTree(value),json:JSON.stringify(value)};
  records.set(key,record);
  if(record.json!==undefined)staticJSON.push(JSON.stringify(key)+':'+record.json);
 }
 const dynamicBase='{'+[...dynamicRows].map(([key,json])=>JSON.stringify(key)+':'+json).join(',')+'}';
 let dynamicPayload,payload,checkpointPayload;
 return {records,profiles,profileRows,dynamicRows,hasProfiles,dynamicBase,get dynamicPayload(){
  if(dynamicPayload===undefined){
   const tail=hasProfiles?'"profiles":{'+[...profiles].map(([id,record])=>JSON.stringify(id)+':'+record.json).join(',')+'}':'';
   dynamicPayload=tail?dynamicBase.slice(0,-1)+(dynamicBase.length>2?',':'')+tail+'}':dynamicBase;
  }
  return dynamicPayload;
 },get checkpointPayload(){if(checkpointPayload===undefined){const base=this.dynamicPayload,tail=[...records].filter(([key])=>key!=='spacePaint'&&key!=='spacePaintSurface').filter(([,r])=>r.json!==undefined).map(([key,r])=>JSON.stringify(key)+':'+r.json).concat(['"spacePaint":[]','"spacePaintSurface":{}','"spacePaintExternalV118":true']).join(',');checkpointPayload=base.slice(0,-1)+(base.length>2?',':'')+tail+'}';}return checkpointPayload;},get payload(){if(payload===undefined){const base=this.dynamicPayload,tail=staticJSON.join(',');payload=tail?base.slice(0,-1)+(base.length>2?',':'')+tail+'}':base;}return payload;}};
}
export function forkCombatWorld(encoded){
 const world=JSON.parse(encoded.dynamicBase);
 if(encoded.hasProfiles)world.profiles=Object.fromEntries([...encoded.profiles].map(([id,record])=>[id,forkProfile(record)]));
 for(const [key,record] of encoded.records)world[key]=record.value;
 return world;
}
