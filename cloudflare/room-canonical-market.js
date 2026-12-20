import {applyAction} from '../src/shared/temple-rules.js';
import {validArtistPrice} from '../src/shared/artist-market.js';
import {createRoomAccountCommands} from './room-account-commands.js';

const id=v=>typeof v==='string'&&/^[A-Za-z0-9:_-]{1,120}$/.test(v);
function fields(input,allowed){
 return input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).every(k=>allowed.includes(k));
}
// Staged only. The owner is the original canonical world/account service;
// world() must return its normal detached mutation snapshot. Its save() and
// the receipt use the same storage transaction. No pose traffic calls this.
export function createCanonicalWingMarket(owner,admission,{clock=Date.now}={}){
 const run=(action)=>({profile},fields)=>{
  const world=owner.world(),account=Object.hasOwn(world.profiles,profile)?world.profiles[profile]:null;
  if(!account)return {error:'Account unavailable'};
  const result=applyAction(world,{key:profile,name:account.name,color:account.color,role:'spectator',position:[0,0,0],admin:account.admin===true},
   {action,...fields},{now:clock()});
  if(result?.error)return {error:result.error};
  owner.save(world);
  // Do not pin full player/profile snapshots into a historical receipt.
  const {notice,artistListedWingId,artistPurchasedWingId,artistClaim}=result;
  return {notice,artistListedWingId,artistPurchasedWingId,artistClaim};
 };
 return createRoomAccountCommands(owner.ctx.storage,admission,{
  'artist-list':{apply:run('artist-list'),normalize(a){
   if(!fields(a,['wingId','price','withdraw'])||!id(a.wingId))return null;
   if(a.withdraw===true)return {wingId:a.wingId,withdraw:true};
   return validArtistPrice(a.price)?{wingId:a.wingId,price:a.price}:null;
  }},
  'artist-buy':{apply:run('artist-buy'),normalize(a){
   return fields(a,['wingId','price'])&&id(a.wingId)&&validArtistPrice(a.price)?{wingId:a.wingId,price:a.price}:null;
  }},
  'artist-claim':{apply:run('artist-claim'),normalize(a){
   return fields(a,['giftId'])&&id(a.giftId)?{giftId:a.giftId}:null;
  }}
 },{clock});
}
