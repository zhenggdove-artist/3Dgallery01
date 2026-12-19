import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,migrateWorld,applyAction,worldProfileView} from '../src/shared/temple-rules.js';
import {registerCustomWings,SHOP_ITEMS} from '../src/shared/catalog.js';
import {appendInventoryInstance} from '../src/shared/fusion-instances.js';
import {artistGiftView,canListArtistWing,isArtistListing,isOfficialShopItem} from '../src/shared/artist-market.js';
import {mergeWingCatalog} from '../src/shared/world-patch.js';

const now=1_700_000_000_000;
const actor=(key,admin=false)=>({key,name:key,color:'#abcdef',role:'spectator',position:[0,0,0],admin});
const id=n=>'gm-wing-00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function addProfile(world,key,admin=false){
 return ensureProfile(world,key,key,'#abcdef',now,admin);
}
function wing(n,extra={}){
 return {id:id(n),name:'Wing '+n,design:'painted-wing',slot:'wings',family:'wings',tier:3,
  color:'#abcdef',ability:'glide',abilities:['glide','sparkle'],impulse:10.15,gravity:.585,flapMs:300,
  personalWing:true,ownerKey:'artist',premiumWing:true,notForSale:true,price:0,drawRatePct:0,
  retired:false,createdAt:now,...extra};
}
const act=(world,key,body,admin=false)=>applyAction(world,actor(key,admin),body,{now:now+10});
function setup(){
 const world=createInitialWorld(now),seller=addProfile(world,'artist'),buyer=addProfile(world,'buyer'),second=addProfile(world,'second');
 const art=wing(1);world.customWings.push(art);registerCustomWings(world.customWings);
 appendInventoryInstance(seller,art.id,'grant');return {world,seller,buyer,second,art};
}
test('only original hand-painted wings can be listed, with integer prices and no visual revision',()=>{
 const {world,seller,buyer,art}=setup();
 assert.equal(canListArtistWing(seller,art),true);
 assert.ok(act(world,'buyer',{action:'artist-list',wingId:art.id,price:100}).error);
 for(const price of [0,-1,1.1,'100',Infinity,100000001])assert.ok(act(world,'artist',{action:'artist-list',wingId:art.id,price}).error);
 assert.ok(act(world,'artist',{action:'artist-list',wingId:'wings-42',price:100}).error);
 const prior=structuredClone(art);
 assert.equal(act(world,'artist',{action:'artist-list',wingId:art.id,price:250}).artistListedWingId,art.id);
 assert.equal(isArtistListing(art),true);
 assert.equal(art.updatedAt,prior.updatedAt);
 assert.equal(art.artistListing.price,250);
 assert.equal(buyer.wallet,1000);
 assert.equal(mergeWingCatalog([prior],[art])[0].artistListing.price,250);
 assert.equal(mergeWingCatalog([art],[prior])[0].artistListing.price,250);
});
test('multi-buyer purchase and offline earnings preserve coins and ownership; claim only once',()=>{
 const {world,seller,buyer,second,art}=setup();
 act(world,'artist',{action:'artist-list',wingId:art.id,price:250});
 assert.ok(act(world,'buyer',{action:'artist-buy',wingId:art.id,price:1}).error);
 assert.ok(act(world,'artist',{action:'artist-buy',wingId:art.id,price:250}).error);
 assert.equal(act(world,'buyer',{action:'artist-buy',wingId:art.id,price:250}).artistPurchasedWingId,art.id);
 assert.equal(buyer.wallet,750);assert.ok(buyer.inventory.includes(art.id));assert.ok(seller.inventory.includes(art.id));
 assert.ok(act(world,'buyer',{action:'artist-buy',wingId:art.id,price:250}).error);
 assert.ok(act(world,'buyer',{action:'artist-list',wingId:art.id,price:500}).error);
 assert.equal(act(world,'second',{action:'artist-buy',wingId:art.id,price:250}).artistPurchasedWingId,art.id);
 assert.equal(second.wallet,750);assert.equal(seller.wallet,1000);
 const gift=artistGiftView(seller);assert.equal(gift.coins,500);assert.equal(gift.buyers,2);
 assert.deepEqual(worldProfileView(world,'artist',now).artistMarketGift,gift);
 assert.equal(Object.hasOwn(worldProfileView(world,'artist',now),'artistMarketPending'),false);
 const restored=migrateWorld(JSON.parse(JSON.stringify(world)),now+20);
 assert.deepEqual(artistGiftView(restored.profiles.artist),gift);
 assert.ok(act(restored,'artist',{action:'artist-claim',giftId:'wrong'}).error);
 const claim=act(restored,'artist',{action:'artist-claim',giftId:gift.id});
 assert.deepEqual(claim.artistClaim,{coins:500,buyers:2,before:1000,after:1500});
 assert.equal(restored.profiles.artist.wallet,1500);
 assert.equal(artistGiftView(restored.profiles.artist),null);
 assert.ok(act(restored,'artist',{action:'artist-claim',giftId:gift.id}).error);
 assert.equal(restored.profiles.artist.wallet+restored.profiles.buyer.wallet+restored.profiles.second.wallet,3000);
});
test('legacy official wings remain owned but cannot be purchased; three vehicles remain for sale',()=>{
 const {world,buyer}=setup();
 assert.deepEqual(SHOP_ITEMS.filter(i=>i.slot==='wings'&&isOfficialShopItem(i)).map(i=>i.id).sort(),['wings-42','wings-43','wings-44']);
 appendInventoryInstance(buyer,'wings-28','grant');
 buyer.wallet=100000;
 assert.ok(act(world,'buyer',{action:'buy',itemId:'wings-28',quantity:1}).error);
 assert.ok(buyer.inventory.includes('wings-28'));
 for(const itemId of ['wings-42','wings-43','wings-44'])assert.equal(act(world,'buyer',{action:'buy',itemId,quantity:1}).error,undefined);
});
test('migration lists only latest proven GM Flower, once, with no change to existing asset',()=>{
 const world=createInitialWorld(now),gm=addProfile(world,'gm',true),other=addProfile(world,'other',true);
 const first=wing(2,{name:'Flower',personalWing:false,ownerKey:undefined,createdAt:now-100}),
  latest=wing(3,{name:'FLOWER',personalWing:false,ownerKey:undefined,createdAt:now}),
  unrelated=wing(4,{name:'Flower',ownerKey:'artist',createdAt:now+100});
 world.customWings.push(first,latest,unrelated);registerCustomWings(world.customWings);
 for(const w of [first,latest]){appendInventoryInstance(gm,w.id,'grant');appendInventoryInstance(other,w.id,'grant');}
 gm.itemOrigins={...gm.itemOrigins,[first.id]:'gm-created',[latest.id]:'gm-created'};
 const result=migrateWorld(world,now+100);
 assert.equal(result.customWings.find(w=>w.id===first.id).artistListing,undefined);
 assert.equal(result.customWings.find(w=>w.id===latest.id).artistListing.price,3000);
 assert.equal(result.customWings.find(w=>w.id===latest.id).artistOwnerKey,'gm');
 assert.equal(result.customWings.find(w=>w.id===unrelated.id).artistListing,undefined);
 assert.equal(act(result,'other',{action:'artist-list',wingId:latest.id,price:50},true).error!==undefined,true);
 assert.equal(act(result,'gm',{action:'artist-list',wingId:latest.id,price:2000},true).artistListedWingId,latest.id);
 assert.equal(migrateWorld(result,now+1000).customWings.find(w=>w.id===latest.id).artistListing.price,2000);
});
test('GM marketplace purchases cannot mint coins and insufficient balances do not create earnings',()=>{
 const {world,seller,art}=setup(),gm=addProfile(world,'gm',true);
 act(world,'artist',{action:'artist-list',wingId:art.id,price:1100});
 assert.ok(act(world,'gm',{action:'artist-buy',wingId:art.id,price:1100},true).error);
 assert.equal(gm.wallet,1000);assert.equal(artistGiftView(seller),null);
 act(world,'artist',{action:'artist-list',wingId:art.id,price:500});
 assert.equal(act(world,'gm',{action:'artist-buy',wingId:art.id,price:500},true).artistPurchasedWingId,art.id);
 assert.equal(gm.wallet,500);assert.equal(artistGiftView(seller).coins,500);
});

test('only the creator can unlist a wing and stale packets cannot relist it',()=>{
 const {world,art,seller}=setup();
 const action={action:'artist-list',wingId:art.id,price:150};
 act(world,'artist',action);
 const listed=structuredClone(art);
 const withdraw={action:'artist-list',wingId:art.id,withdraw:true};
 assert.ok(act(world,'buyer',withdraw).error);
 assert.equal(act(world,'artist',withdraw).artistListedWingId,art.id);
 assert.ok(!isArtistListing(art)&&seller.inventory.includes(art.id));
 assert.ok(act(world,'buyer',{action:'artist-buy',wingId:art.id,price:150}).error);
 const removed=structuredClone(art);
 for(const [a,b] of [[listed,removed],[removed,listed]])assert.ok(!isArtistListing(mergeWingCatalog([a],[b])[0]));
 act(world,'artist',action);
 assert.ok(isArtistListing(mergeWingCatalog([removed],[art])[0]));
});
