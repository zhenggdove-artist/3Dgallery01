import {inventoryCapacity} from './catalog.js';
import {appendInventoryInstance} from './fusion-instances.js';

export const ARTIST_MARKET_ACTIONS=Object.freeze(['artist-list','artist-buy','artist-claim']);
const officialWingIds=new Set(['wings-42','wings-43','wings-44']);
export const isOfficialShopItem=item=>item?.slot!=='wings'||officialWingIds.has(item.id);
export const validArtistPrice=price=>Number.isSafeInteger(price)&&price>=1&&price<=100000000;
export const isArtistWearable=item=>item?.design==='painted-wing'||item?.design==='painted-mask';
export const artistOwner=wing=>wing?.personalWing===true||wing?.personalMask===true?wing.ownerKey:wing?.artistOwnerKey;
// Snapshot the public artist identity at creation, not the current wearer or
// merchant. Never infer an author from a purchased monster's inventory owner.
export function publicArtistName(profile){const clean=value=>String(value||'').trim().replace(/[<>\x00-\x1f]/g,'').slice(0,100);return clean(profile?.wanted?.name)||clean(profile?.name);}
export function stampDrawingArtist(record,profile){
 if(!record||!profile?.key)return record;
 record.artistKey=profile.key;record.artistName=publicArtistName(profile);return record;
}
export function migrateDrawingArtists(world,atlasOwner){
 if(world.drawingArtistsV482)return false;
 let changed=false;
 for(const item of world.customWings||[]){
  if(!isArtistWearable(item)||item.artistName)continue;
  const original=world.profiles?.[artistOwner(item)],name=publicArtistName(original)||item.artistListing?.seller;
  if(name){item.artistName=name;changed=true;}
 }
 const mediaOwners=new Map(),records=new Map();
 const update=record=>{
  if(!record?.paper?.media)return;
  const media=record.paper.media;
  if(!record.artistKey){if(!mediaOwners.has(media))mediaOwners.set(media,atlasOwner?.(media));const key=mediaOwners.get(media);if(key){record.artistKey=key;changed=true;}}
  if(!record.artistName&&record.artistKey){const name=publicArtistName(world.profiles?.[record.artistKey]);if(name){record.artistName=name;changed=true;}}
  records.set(record.id,record);
 };
 for(const entry of world.wildMonsterSpawns||[])update(entry);
 for(const m of world.monsters||[])update(m);
 for(const profile of Object.values(world.profiles||{}))for(const guard of profile.guardStorage||[])update(guard);
 for(const row of world.guardOffers||[]){const record=records.get(row.id);if(record?.artistName&&!row.artistName){row.artistName=record.artistName;changed=true;}}
 world.drawingArtistsV482=true;if(changed)world.revision=(world.revision||0)+1;
 return changed;
}
// Derive rewards from the original creator, never the current wearer,
// monster owner, merchant or an unverified name. Only executed on explicit
// GM reads/writes, the spotlight request or a BOSS defeat/pickup.
function bossEntry(world,boss){
 const entries=world.wildMonsterSpawns||[];
 const exact=entries.find(e=>e.boss===true&&e.id===(boss.wildSpawnId||boss.id));
 if(exact||boss.wildSpawnId||boss.boss!==true||!boss.paper?.media||!boss.artistKey)return exact;
 // A previously drawn, still active legacy boss may predate spawn IDs.
 // Resolve only an unambiguous original atlas and creator, never its title.
 const matches=entries.filter(e=>e.boss===true&&e.paper?.media===boss.paper.media&&e.artistKey===boss.artistKey);
 return matches.length===1?matches[0]:undefined;
}
export const bossRewardSpawnId=(world,boss)=>bossEntry(world,boss)?.id||boss.wildSpawnId||null;
const bossAuthor=(world,boss)=>bossEntry(world,boss)?.artistKey||boss.artistKey;
const wearableKind=item=>item.design==='painted-mask'?'headwear':'wing';
function eligibleBossWearables(world,boss){
 const owner=bossAuthor(world,boss);if(!owner)return [];
 return (world.customWings||[]).filter(item=>isArtistWearable(item)&&!item.retired&&artistOwner(item)===owner&&!Object.hasOwn(world.delistedShopItems||{},item.id)&&!Object.hasOwn(world.removedShopAssets||{},item.id));
}
function eligibleBossMonsters(world,boss){
 const owner=bossAuthor(world,boss);if(!owner)return [];
 const results=[],seen=new Set();
 const add=(record,sourceKind)=>{
  if(!record?.id||seen.has(record.id)||record.boss||record.paper?.boss||record.artistKey!==owner||!record.paper?.media||!Array.isArray(record.paperBrain?.skills))return;
  seen.add(record.id);results.push({id:record.id,name:record.name||'Monster',artistName:record.artistName||publicArtistName(world.profiles?.[owner]),rewardKind:'monster',sourceKind,record});
 };
 // Original author must still own a guardian. A sold/purchased copy in
 // someone else's bag is never treated as the artist's original.
 for(const m of world.profiles?.[owner]?.guardStorage||[])add(m,'guard');
 for(const m of world.monsters||[]){if(m.active&&m.paperBrain?.owner===owner)add(m,'guard');else if(!m.wildSpawnId&&!m.paperBrain?.owner&&(m.active||m.recalledAt>0))add(m,'wild');}
 for(const m of world.wildMonsterSpawns||[])add(m,'wild');
 return results;
}
const rewardCategory=item=>item.rewardKind==='monster'?'monster':wearableKind(item);
export function bossRewardOptions(world,boss){
 return [...eligibleBossWearables(world,boss),...eligibleBossMonsters(world,boss)].map(item=>({id:item.id,name:item.name,kind:rewardCategory(item),artistName:item.artistName||publicArtistName(world.profiles?.[bossAuthor(world,boss)])||boss.artistName||'',...(item.rewardKind==='monster'?{media:item.record.paper.media}:{artRevision:item.updatedAt||item.createdAt||0})}));
}
export function configureBossReward(world,bossId,selection){
 const boss=(world.wildMonsterSpawns||[]).find(m=>m.boss===true&&m.id===bossId);
 if(!boss)throw Error('BOSS not found');
 if(selection===null){if(boss.rewardSelection){delete boss.rewardSelection;boss.rewardRevision=(boss.rewardRevision||0)+1;}return boss;}
 if(!selection||!['wing','headwear','monster'].includes(selection.kind)||typeof selection.id!=='string'||!bossRewardOptions(world,boss).some(v=>v.kind===selection.kind&&v.id===selection.id))throw Error('Reward must be an original drawing by this BOSS artist');
 if(boss.rewardSelection?.kind!==selection.kind||boss.rewardSelection?.id!==selection.id){boss.rewardSelection={kind:selection.kind,id:selection.id};boss.rewardRevision=(boss.rewardRevision||0)+1;}return boss;
}
// One resolver for both GM status and public announcement; legacy automatic
// selection is retained unless the GM explicitly sets or clears it.
export function featuredBoss(world){
 const entries=world.wildMonsterSpawns||[],settings=world.entrySettings||{};
 if(settings.seasonBossDisabled===true)return null;
 const eligible=b=>b?.boss===true&&b.enabled===true&&typeof b.paper?.media==='string';
 return (settings.seasonBossId?entries.find(b=>b.id===settings.seasonBossId&&eligible(b)):entries.findLast(eligible))||null;
}
export function bossRewardAdminView(world,bossId){
 const boss=(world.wildMonsterSpawns||[]).find(m=>m.boss===true&&m.id===bossId);
 if(!boss)return null;
 const options=bossRewardOptions(world,boss),effective=bossArtistRewardCandidates(world,boss);
 const announced=featuredBoss(world),featuredId=announced?.id||null;
 return {bossId:boss.id,bossName:boss.name,featured:featuredId===boss.id,featureEligible:boss.enabled===true&&typeof boss.paper?.media==='string',featuredBossId:featuredId,featurePinned:world.entrySettings?.seasonBossId===boss.id&&world.entrySettings?.seasonBossDisabled!==true,featuredBossName:announced?.name||null,active:(world.monsters||[]).some(m=>m.active&&bossRewardSpawnId(world,m)===boss.id),effectiveIds:effective.map(v=>v.id),artistName:boss.artistName||publicArtistName(world.profiles?.[boss.artistKey]),selection:boss.rewardSelection||null,rewardRevision:boss.rewardRevision||0,options};
}
export function bossArtistRewardCandidates(world,monster){
 const selection=bossEntry(world,monster)?.rewardSelection;
 const wearables=eligibleBossWearables(world,monster);
 // Existing BOSSes keep their original random wearable policy until the
 // GM explicitly chooses a category and object. An unavailable explicit
 // reward falls back to a scroll, not a different artist's item.
 if(!selection)return wearables;
 if(selection.kind==='monster')return eligibleBossMonsters(world,monster).filter(v=>v.id===selection.id);
 return wearables.filter(v=>v.id===selection.id&&wearableKind(v)===selection.kind);
}
export function bossArtistReward(world,monster,rng=Math.random){
 const eligible=bossArtistRewardCandidates(world,monster);
 return eligible.length?eligible[Math.min(eligible.length-1,Math.max(0,Math.floor(rng()*eligible.length)))]:null;
}
export function bossMonsterRewardSource(world,bossId,sourceId){
 const boss=(world.wildMonsterSpawns||[]).find(m=>m.boss===true&&m.id===bossId);
 return boss?eligibleBossMonsters(world,boss).find(m=>m.id===sourceId)||null:null;
}
export function canListArtistWing(profile,wing){
 return !!(profile?.key&&isArtistWearable(wing)&&!wing.retired&&artistOwner(wing)===profile.key&&profile.inventory?.includes(wing.id));
}
export function isArtistListing(wing){
 return !!(isArtistWearable(wing)&&!wing.retired&&artistOwner(wing)&&validArtistPrice(wing.artistListing?.price));
}
export function artistGiftView(profile){
 const gift=profile?.artistMarketPending;
 return gift?.coins>0?{id:gift.id,coins:gift.coins,buyers:gift.count}:null;
}
function setListing(wing,profile,price,now){
 wing.artistListing={price,seller:String(profile.wanted?.name||profile.name||'Artist').slice(0,100),updatedAt:Math.max(now,Math.max(wing.artistListing?.updatedAt||0,wing.artistWithdrawnAt||0,wing.updatedAt||0,wing.createdAt||0)+1)};
}
export function migrateArtistMarket(world,now){
 if(world.artistMarketV1)return;
 world.artistMarketV1=true;
 const originals=new Map();
 for(const profile of Object.values(world.profiles||{})){
  if(!profile.admin)continue;
  for(const [id,origin] of Object.entries(profile.itemOrigins||{})){
   if(origin==='gm-created')originals.set(id,originals.has(id)?null:profile.key);
  }
 }
 let changed=false,flower=null;
 for(const wing of world.customWings||[]){
  if(wing.design!=='painted-wing')continue;
  if(!wing.personalWing&&!wing.artistOwnerKey&&originals.get(wing.id)){wing.artistOwnerKey=originals.get(wing.id);changed=true;}
  if(!wing.retired&&world.profiles[artistOwner(wing)]?.admin&&String(wing.name).trim().toLowerCase()==='flower'&&(!flower||(wing.createdAt||0)>(flower.createdAt||0)))flower=wing;
 }
 const creator=flower&&world.profiles[artistOwner(flower)];
 if(creator?.admin&&canListArtistWing(creator,flower)&&!isArtistListing(flower)){
  setListing(flower,creator,3000,now);changed=true;
 }
 if(changed)world.revision=(world.revision||0)+1;
}
// Position metadata only: neither a second ownership record nor a live monster copy.
export function stableGuardRows(profile,rows){
 const ranks=new Map((Array.isArray(profile.guardBagOrder)?profile.guardBagOrder:[]).map((id,i)=>[id,i]));
 return rows.sort((a,b)=>(ranks.get(a.id)??Infinity)-(ranks.get(b.id)??Infinity)||0);
}
export function rememberGuardOrder(world,profile,appendId){
 const rows=[...(profile.guardStorage||[])];
 for(let i=(world.monsters?.length||0)-1;i>=0;i--){
  const m=world.monsters[i];if((m?.active||m?.id===appendId)&&m.paperBrain?.owner===profile.key)rows.push(m);
 }
 const ids=[...new Set(stableGuardRows(profile,rows).map(g=>g.id))];
 if(appendId&&!ids.includes(appendId))ids.push(appendId);
 profile.guardBagOrder=ids;
}
// Keep offers small. Resolve ownership again at checkout, including equipped guardians.
function ownedGuard(world,profile,id){
 return profile.guardStorage?.find(g=>g.id===id)||
  world.monsters?.find(m=>m.id===id&&m.active&&m.hp>0&&m.paperBrain?.owner===profile.key);
}
export function guardMarketPage(world,key,page){
 const rows=world.guardOffers||[],size=24;
 const offset=Math.max(0,Math.min(Math.max(0,Math.ceil(rows.length/size)-1),Number.isSafeInteger(page)?page:0))*size;
 return {page:offset/size,more:offset+size<rows.length,items:rows.slice(offset,offset+size)
  .map(({owner,...row})=>({...row,own:owner===key}))};
}
function guardTrade(world,profile,body,now,guardRecord){
 const id=body.guardId,offers=world.guardOffers||[];
 const current=offers.find(o=>o.id===id);
 if(body.action==='artist-list'){
  const guard=ownedGuard(world,profile,id);
  if(current&&current.owner!==profile.key)return {error:'只能操作自己的怪物'};
  if(body.withdraw===true){
   if(!current||!guard)return {error:'怪物已下架'};
   delete guard.artistListing;
   world.guardOffers=offers.filter(o=>o!==current);
   return {artistListedGuardId:id,notice:'已下架'};
  }
  if(!validArtistPrice(body.price))return {error:'請輸入有效金幣價格'};
  if(!guard)return {error:'找不到自己的怪物'};
  setListing(guard,profile,body.price,now);
  const token=crypto.randomUUID();
  world.guardOffers=[{id,token,owner:profile.key,name:guard.name||'未命名 '+id.slice(0,5),
   level:guard.level,media:guard.paper.media,artistName:guard.artistName||'',readyAt:guard.readyAt||0,artistListing:{...guard.artistListing}},...offers.filter(o=>o!==current)];
  return {artistListedGuardId:id,notice:'已上架 · '+world.guardOffers[0].name};
 }
 if(body.action!=='artist-buy'||!current||current.token!==body.token||current.artistListing.price!==body.price)
  return {error:'商品已售出或價格已變更'};
 const seller=world.profiles[current.owner];
 const original=seller&&ownedGuard(world,seller,id);
 if(!original||original.artistListing?.price!==body.price||seller.key===profile.key)return {error:'無法購買此怪物'};
 const pending=saleProceeds(profile,seller,body.price);
 if(pending.error)return pending;
 // Copy only persistent stats. Never copy live effects, ownership, or a listing.
 const guard=guardRecord(original,now);
 guard.id=crypto.randomUUID();
 guard.paper={...guard.paper};
 guard.paperBrain.skills=[...guard.paperBrain.skills];
 delete original.artistListing;
 rememberGuardOrder(world,profile,guard.id);
 (profile.guardStorage??=[]).push(guard);
 world.guardOffers=offers.filter(o=>o!==current);
 profile.wallet-=body.price;seller.artistMarketPending=pending;seller.updatedAt=now;
 return {artistPurchasedGuardId:guard.id,notice:'已購入 · '+current.name+' · 背包 → 怪物'};
}
function saleProceeds(profile,seller,price){
 // Even GM must spend their stored balance: unlimited shop privilege must not mint coins.
 if(!Number.isSafeInteger(profile.wallet)||profile.wallet<price)return {error:'Not enough coins'};
 const old=seller.artistMarketPending,coins=(old?.coins||0)+price;
 if(!Number.isSafeInteger(coins)||!Number.isSafeInteger(seller.wallet+coins))return {error:'Seller must claim existing earnings first'};
 const buyers=old?.buyers||{},known=Object.hasOwn(buyers,profile.key);
 const pending={id:old?.id||crypto.randomUUID(),coins,count:(old?.count||0)+(known?0:1),buyers:{...buyers,[profile.key]:true}};
 return pending;
}
export function artistMarketAction(world,profile,body,now,guardRecord){
 if(body.action==='artist-claim'){
  const gift=profile.artistMarketPending;
  if(!gift||gift.id!==body.giftId||!Number.isSafeInteger(gift.coins)||gift.coins<=0)return {error:'No matching unclaimed artist earnings'};
  const before=profile.wallet,after=before+gift.coins;
  if(!Number.isSafeInteger(before)||!Number.isSafeInteger(after))return {error:'Invalid coin balance'};
  profile.wallet=after;delete profile.artistMarketPending;
  return {artistClaim:{coins:gift.coins,buyers:gift.count,before,after},notice:'Artist earnings claimed · +'+gift.coins+' coins'};
 }
 if(typeof body.guardId==='string')return guardTrade(world,profile,body,now,guardRecord);
 const wing=(world.customWings||[]).find(w=>w.id===body.wingId);
 if(body.action==='artist-list'){
  if(!canListArtistWing(profile,wing))return {error:'Only your own hand-drawn wings or masks can be listed'};
  if(body.withdraw===true){
   if(!isArtistListing(wing))return {error:'已下架'};
   wing.artistWithdrawnAt=Math.max(now,(wing.artistListing.updatedAt||0)+1);
   delete wing.artistListing;
   return {artistListedWingId:wing.id,notice:'已下架'};
  }
  if(!validArtistPrice(body.price))return {error:'Enter a whole-coin price from 1 to 100,000,000'};
  setListing(wing,profile,body.price,now);
  return {artistListedWingId:wing.id,notice:'Listed · '+wing.name+' · '+body.price+' coins'};
 }
 if(body.action!=='artist-buy'||!isArtistListing(wing))return {error:'Artist item is unavailable'};
 const seller=world.profiles[artistOwner(wing)],price=wing.artistListing.price;
 if(!seller||seller===profile||seller.key===profile.key)return {error:'You cannot buy your own artwork'};
 if(body.price!==price)return {error:'Price changed; reopen Artist Stuff'};
 if(profile.inventory.includes(wing.id))return {error:'You already own this artist item'};
 if(profile.inventory.length>=inventoryCapacity(profile))return {error:'Inventory full'};
 const pending=saleProceeds(profile,seller,price);
 if(pending.error)return pending;
 // Both profiles and the existing request receipt are persisted atomically.
 appendInventoryInstance(profile,wing.id,'artist-market',null,price);
 profile.wallet-=price;profile.itemOrigins??={};profile.itemOrigins[wing.id]='artist-market';
 seller.artistMarketPending=pending;seller.updatedAt=now;
 return {artistPurchasedWingId:wing.id,notice:'Purchased · '+wing.name+' · '+price+' coins'};
}
