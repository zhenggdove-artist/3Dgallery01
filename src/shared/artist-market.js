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
 wing.artistListing={price,seller:String(profile.wanted?.name||profile.name||'Artist').slice(0,100),updatedAt:Math.max(now,Number(wing.artistListing?.updatedAt||wing.updatedAt||wing.createdAt||0)+1)};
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
export function artistMarketAction(world,profile,body,now){
 if(body.action==='artist-claim'){
  const gift=profile.artistMarketPending;
  if(!gift||gift.id!==body.giftId||!Number.isSafeInteger(gift.coins)||gift.coins<=0)return {error:'No matching unclaimed artist earnings'};
  const before=profile.wallet,after=before+gift.coins;
  if(!Number.isSafeInteger(before)||!Number.isSafeInteger(after))return {error:'Invalid coin balance'};
  profile.wallet=after;delete profile.artistMarketPending;
  return {artistClaim:{coins:gift.coins,buyers:gift.count,before,after},notice:'Artist earnings claimed · +'+gift.coins+' coins'};
 }
 const wing=(world.customWings||[]).find(w=>w.id===body.wingId);
 if(body.action==='artist-list'){
  if(!canListArtistWing(profile,wing))return {error:'Only your own hand-drawn wings can be listed'};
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
 // Even GM must spend their stored balance: unlimited shop privilege must not mint coins.
 if(!Number.isSafeInteger(profile.wallet)||profile.wallet<price)return {error:'Not enough coins'};
 const old=seller.artistMarketPending,coins=(old?.coins||0)+price;
 if(!Number.isSafeInteger(coins)||!Number.isSafeInteger(seller.wallet+coins))return {error:'Seller must claim existing earnings first'};
 const buyers=old?.buyers||{},known=Object.hasOwn(buyers,profile.key);
 const pending={id:old?.id||crypto.randomUUID(),coins,count:(old?.count||0)+(known?0:1),buyers:{...buyers,[profile.key]:true}};
 // Both profiles and the existing request receipt are persisted atomically.
 appendInventoryInstance(profile,wing.id,'artist-market',null,price);
 profile.wallet-=price;profile.itemOrigins??={};profile.itemOrigins[wing.id]='artist-market';
 seller.artistMarketPending=pending;seller.updatedAt=now;
 return {artistPurchasedWingId:wing.id,notice:'Purchased · '+wing.name+' · '+price+' coins'};
}
