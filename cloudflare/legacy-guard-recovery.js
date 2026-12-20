// Private one-shot data staged by an authorized operator; never accept recovery rows from requests.
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const finite=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
function validRecord(entry){
 const m=entry?.monster,p=m?.paper,b=m?.paperBrain;
 return typeof entry?.ownerKey==='string'&&entry.ownerKey.length>0&&entry.ownerKey.length<=256&&
  UUID.test(m?.id??'')&&typeof m.name==='string'&&m.name.trim()===m.name&&m.name.length>0&&m.name.length<=64&&
  m.gmTest===true&&!m.wildSpawnId&&!m.artistListing&&
  (m.active===true&&m.hp>0||m.active===false&&m.hp===0&&finite(m.defeatedAt,1,Number.MAX_SAFE_INTEGER))&&
  Number.isSafeInteger(m.level)&&finite(m.level,1,9999)&&finite(m.maxHp,1,1e7)&&finite(m.hp,0,m.maxHp)&&finite(m.damage,0,1e7)&&
  (m.xp==null||Number.isSafeInteger(m.xp)&&m.xp>=0)&&
  UUID.test(p?.media??'')&&typeof p.quad==='boolean'&&/^[0-9a-f]{32}$/.test(p.pivots)&&/^[0-9a-f]{64}$/.test(p.bounds)&&finite(p.sx,.4,2)&&finite(p.sy,.4,2)&&
  b&&(b.owner==null||b.owner===entry.ownerKey)&&Array.isArray(b.skills)&&b.skills.length>=1&&b.skills.length<=10&&
  b.skills.every(k=>typeof k==='string'&&/^[\w:-]{1,64}$/.test(k))&&Number.isSafeInteger(b.cursor)&&b.cursor>=0&&b.cursor<b.skills.length&&
  finite(b.pace,.01,10)&&Number.isInteger(b.drive)&&finite(b.drive,0,100)&&['direct','flank','weave'].includes(b.path);
}
export function readLegacyGuardRecovery(binding){
 if(typeof binding!=='string'||binding.length>16000)return [];
 try{
  const data=JSON.parse(binding);
  if(data?.version!==1||!Array.isArray(data.records)||data.records.length>2||!data.records.every(validRecord))return [];
  if(new Set(data.records.map(x=>x.monster.id)).size!==data.records.length)return [];
  return data.records;
 }catch{return [];}
}
export function legacyGuardRecoveryStatus(world,entry,atlasOwner){
 const {monster:m,ownerKey}=entry,owner=world.profiles?.[ownerKey];
 if(world.gmLegacyGuardReturns?.includes(m.id))return 'restored';
 if(!owner||owner.ambientNpc||atlasOwner(m.paper.media)!==ownerKey)return 'unverified';
 if(world.monster?.id===m.id||(world.monsters||[]).some(v=>v.id===m.id)||
    (world.wildMonsterSpawns||[]).some(v=>v.id===m.id)||
    (world.guardOffers||[]).some(v=>v.id===m.id)||
    Object.values(world.profiles).some(p=>p.guardStorage?.some(v=>v.id===m.id)))return 'conflict';
 if((world.gmLegacyGuardReturns||[]).length>=64)return 'unavailable';
 return 'ready';
}
