import {inventoryCapacity} from './catalog.js';
import {appendInventoryInstance} from './fusion-instances.js';

export const ARTIST_MARKET_ACTIONS=Object.freeze(['artist-list','artist-buy','artist-claim']);
const officialWingIds=new Set(['wings-42','wings-43','wings-44']);
export const isOfficialShopItem=item=>item?.slot!=='wings'||officialWingIds.has(item.id);
export const validArtistPrice=price=>Number.isSafeInteger(price)&&price>=1&&price<=100000000;
export const artistOwner=wing=>wing?.personalWing===true?wing.ownerKey:wing?.artistOwnerKey;
export function canListArtistWing(profile,wing){
 return !!(profile?.key&&wing?.design==='painted-wing'&&!wing.retired&&artistOwner(wing)===profile.key&&profile.inventory?.includes(wing.id));
}
export function isArtistListing(wing){
 return !!(wing?.design==='painted-wing'&&!wing.retired&&artistOwner(wing)&&validArtistPrice(wing.artistListing?.price));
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
   level:guard.level,media:guard.paper.media,readyAt:guard.readyAt||0,artistListing:{...guard.artistListing}},...offers.filter(o=>o!==current)];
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
  if(!canListArtistWing(profile,wing))return {error:'Only your own hand-drawn wings can be listed'};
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
 if(profile.inventory.includes(wing.id))return {error:'You already own these wings'};
 if(profile.inventory.length>=inventoryCapacity(profile))return {error:'Inventory full'};
 const pending=saleProceeds(profile,seller,price);
 if(pending.error)return pending;
 // Both profiles and the existing request receipt are persisted atomically.
 appendInventoryInstance(profile,wing.id,'artist-market',null,price);
 profile.wallet-=price;profile.itemOrigins??={};profile.itemOrigins[wing.id]='artist-market';
 seller.artistMarketPending=pending;seller.updatedAt=now;
 return {artistPurchasedWingId:wing.id,notice:'Purchased · '+wing.name+' · '+price+' coins'};
}
