import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,tickWorld,worldView,migrateWorld,guardDetails} from '../src/shared/temple-rules.js';
import {registerCustomWings,itemById,groundDropVisualKind} from '../src/shared/catalog.js';
import {appendInventoryInstance} from '../src/shared/fusion-instances.js';
import {normalizePaintedHeadgear,maskScoreBonuses,grantPreviewMaskScroll} from '../src/shared/painted-headgear.js';
import {artistOwner,canListArtistWing,isArtistListing,migrateDrawingArtists,guardMarketPage} from '../src/shared/artist-market.js';
import {playerStats} from '../src/shared/player-stats.js';
const now=20000000;
const uuid=()=>crypto.randomUUID();
function fixture(){
 const w=createInitialWorld(now),gm={key:'gm',name:'GM',color:'#ffffff',role:'fighter',position:[75,0,0],admin:true},artist={...gm,key:'artist',name:'Original Artist',admin:false},buyer={...gm,key:'buyer',name:'Buyer',admin:false,position:[77,0,0]},second={...gm,key:'second',name:'Second',admin:false};
 for(const a of [gm,artist,buyer,second])ensureProfile(w,a.key,a.name,a.color,now,a.admin);
 const act=(a,action,data={},world=w,time=now)=>applyAction(world,a,{...data,action},{now:time,actors:[gm,artist,buyer,second],rng:()=>.45,previewMask:true});
 const paper={media:{type:'image/webp',id:uuid()},paper:{name:'Ink drawing',wild:false,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1.2,sy:1.2}};
 return {w,gm,artist,buyer,second,paper,act};
}
const maskData={name:'Face art',strokes:[{tool:'brush',size:10,opacity:1,color:'#ff0033',points:[[.2,.2],[.5,.5],[.8,.2]]}]};
function mask(w,owner){const m=normalizePaintedHeadgear(maskData,'painted-mask-'+uuid(),owner.key,now);Object.assign(m,{artistName:owner.name,drawingScore:80,bonuses:maskScoreBonuses(80)});w.customWings.push(m);registerCustomWings(w.customWings);appendInventoryInstance(w.profiles[owner.key],m.id,'grant');return m;}
function wing(w,owner){const m={id:'gm-wing-'+uuid(),name:'Hand-drawn wings',design:'painted-wing',slot:'wings',family:'wings',tier:3,rarity:'rare',color:'#abcdef',ability:'glide',abilities:['glide'],impulse:10.15,gravity:.585,flapMs:300,personalWing:true,ownerKey:owner.key,artistName:owner.name,notForSale:true,price:0,drawRatePct:0,createdAt:now};w.customWings.push(m);registerCustomWings(w.customWings);appendInventoryInstance(w.profiles[owner.key],m.id,'grant');return m;}
test('new masks stamp creator, original can list / withdraw, buyer owns copy and gets its scored stats',()=>{
 const {w,artist,buyer,second,act}=fixture();const seller=w.profiles.artist,p=w.profiles.buyer;grantPreviewMaskScroll(seller);
 const saved=act(artist,'create-preview-mask',{mask:{...maskData,artistName:'Forged author',ownerKey:'buyer'}});assert.equal(saved.error,undefined);assert.equal(saved.savedWing.artistName,artist.name);assert.equal(artistOwner(saved.savedWing),artist.key);
 const m=mask(w,artist);assert.equal(canListArtistWing(seller,m),true);assert.ok(act(buyer,'artist-list',{wingId:m.id,price:50}).error);
 assert.ok(act(artist,'artist-list',{wingId:m.id,price:150}).artistListedWingId);assert.ok(isArtistListing(m));assert.equal(m.artistListing.seller,artist.name);
 assert.ok(act(buyer,'artist-buy',{wingId:m.id,price:150}).artistPurchasedWingId);assert.equal(p.wallet,850);assert.ok(seller.inventory.includes(m.id));assert.ok(p.inventory.includes(m.id));
 assert.ok(act(buyer,'artist-list',{wingId:m.id,price:500}).error);assert.ok(act(buyer,'artist-buy',{wingId:m.id,price:150}).error);
 const before=playerStats(w,p,now);assert.ok(!act(buyer,'equip',{itemId:m.id}).error);const after=playerStats(w,p,now);assert.ok(after.maxHp>before.maxHp&&after.attack>before.attack&&after.defense<before.defense);
 assert.ok(act(second,'artist-buy',{wingId:m.id,price:150}).artistPurchasedWingId);assert.equal(seller.artistMarketPending.coins,300);assert.ok(act(artist,'artist-list',{wingId:m.id,withdraw:true}).artistListedWingId);assert.ok(!isArtistListing(m));assert.equal(m.artistName,artist.name);
});
for(const type of ['mask','wing','none'])test('boss reward '+type+': author identity survives respawn and only one eligible artist item or fallback scroll',()=>{
 const {w,gm,artist,buyer,act,paper}=fixture();const artifact=type==='mask'?mask(w,artist):type==='wing'?wing(w,artist):null;
 const unrelated=mask(w,buyer); // never drop another artist's design
 assert.ok(!act(gm,'gm-boss-scroll',{targetKey:artist.key}).error);
 const spawned=act(artist,'redeem-boss-scroll',paper);assert.ok(spawned.monsterId,spawned.error);
 const m=w.monsters.find(x=>x.id===spawned.monsterId);assert.equal(m.artistKey,artist.key);assert.equal(m.artistName,artist.name);
 const visible=worldView(w,buyer.key,now).monsters.find(x=>x.id===m.id);assert.equal(visible.artistName,artist.name);assert.ok(!Object.hasOwn(visible,'artistKey'));
 buyer.position=[...m.position];m.hp=1;m.effects={burn:{owner:buyer.key,power:10,next:now,until:now+1000}};
 const p=w.profiles.buyer,before=p.bossScrolls;tickWorld(w,{now,actors:[buyer,artist],activeFighters:0,rng:()=>.2});
 const drops=w.groundDrops.filter(d=>d.kind==='artist-boss-reward');assert.equal(drops.length,artifact?1:0);assert.equal(p.bossScrolls,before+(artifact?0:1));assert.ok(w.groundDrops.some(d=>d.kind==='coin'));assert.ok(w.groundDrops.some(d=>d.materials));
 const revived=act(gm,'gm-wild-monster-respawn',{id:m.wildSpawnId},w,now+10000);assert.ok(revived.monsterId,revived.error);assert.equal(w.monsters.find(x=>x.id===revived.monsterId).artistName,artist.name);
 if(!artifact)return;
 assert.equal(drops[0].itemId,artifact.id);assert.notEqual(drops[0].itemId,unrelated.id);assert.equal(drops[0].bossReward,true);assert.equal(groundDropVisualKind(drops[0]),'equipment');
 const reload=migrateWorld(structuredClone(w),now+1);assert.ok(reload.groundDrops.some(d=>d.id===drops[0].id));assert.ok(!act(buyer,'pickup-drop',{dropId:drops[0].id},reload,now+2).error);assert.ok(reload.profiles.buyer.inventory.includes(artifact.id));assert.equal(itemById(artifact.id).artistName,artist.name);assert.ok(act(buyer,'pickup-drop',{dropId:drops[0].id},reload,now+3).error);
});
test('guardian listing, purchase copy, equip and stow keep original artist credit; legacy atlas owner is authoritative',()=>{
 const {w,artist,buyer,act,paper}=fixture();w.profiles.artist.monsterScrolls=1;
 const r=act(artist,'redeem-monster-scroll',paper);assert.ok(r.monsterId,r.error);
 const g=w.monsters.find(x=>x.id===r.monsterId);assert.equal(g.artistName,artist.name);
 assert.ok(!act(artist,'artist-list',{guardId:g.id,price:100}).error);const offer=guardMarketPage(w,buyer.key,0).items[0];assert.equal(offer.artistName,artist.name);
 const sale=act(buyer,'artist-buy',{guardId:g.id,token:offer.token,price:100});assert.ok(sale.artistPurchasedGuardId,sale.error);
 const copy=w.profiles.buyer.guardStorage.find(x=>x.id===sale.artistPurchasedGuardId);assert.equal(copy.artistName,artist.name);assert.equal(guardDetails(w,buyer.key,copy.id).artistName,artist.name);
 assert.ok(!act(buyer,'guard-equip',{guardId:copy.id}).error);assert.ok(!act(buyer,'guard-stow',{guardId:copy.id}).error);
 const stored=w.profiles.buyer.guardStorage.find(x=>x.id===copy.id);assert.equal(stored.artistName,artist.name);
 delete stored.artistName;delete stored.artistKey;delete g.artistName;delete g.artistKey;
 let reads=0;assert.equal(migrateDrawingArtists(w,media=>{reads++;assert.equal(media,paper.media.id);return artist.key}),true);assert.equal(stored.artistName,artist.name);assert.equal(g.artistKey,artist.key);assert.equal(reads,1);assert.equal(migrateDrawingArtists(w,()=>{throw Error('not repeated')}),false);
});
