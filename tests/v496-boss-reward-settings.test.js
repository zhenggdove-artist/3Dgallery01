import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,tickWorld,migrateWorld,worldView,guardDetails,wildMonsterAdminView} from '../src/shared/temple-rules.js';
import {registerCustomWings,groundDropVisualKind} from '../src/shared/catalog.js';
import {bossRewardAdminView,configureBossReward,bossArtistRewardCandidates} from '../src/shared/artist-market.js';
import {bossSpotlightView} from '../src/shared/boss-spotlight.js';
import {bossRewardSettingsApi} from '../cloudflare/boss-reward-settings.js';
const now=20e6,id=()=>crypto.randomUUID();
function fixture(){
 const w=createInitialWorld(now),artist={key:'artist',name:'Original artist',color:'#ffffff',position:[75,0,0],role:'fighter',admin:false},gm={...artist,key:'gm',name:'GM',admin:true},buyer={...artist,key:'buyer',name:'Buyer',position:[78,0,0]};
 for(const a of [artist,gm,buyer])ensureProfile(w,a.key,a.name,a.color,now,a.admin);
 const act=(a,action,body={},state=w,time=now)=>applyAction(state,a,{action,...body},{now:time,actors:[gm,artist,buyer],rng:()=>.4,previewMask:true});
 const makePaper=(name,wild=false)=>({media:{type:'image/webp',id:id()},paper:{name,wild,quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1}});
 assert.ok(!act(gm,'gm-boss-scroll',{targetKey:artist.key}).error);
 const boss=act(artist,'redeem-boss-scroll',makePaper('BOSS'));assert.ok(boss.monsterId,boss.error);
 const b=w.wildMonsterSpawns.find(e=>e.id===boss.wildSpawnId);
 const wearable=(name,owner,mask=false)=>({id:(mask?'painted-mask-':'gm-wing-')+id(),name,design:mask?'painted-mask':'painted-wing',slot:mask?'head':'wings',family:mask?'headgear':'wings',artistName:owner.name,ownerKey:owner.key,...(mask?{personalMask:true}:{personalWing:true}),tier:1,rarity:'common',color:'#ffffff',createdAt:now,retired:false});
 const wing=wearable('Original wing',artist),mask=wearable('Original mask',artist,true),other=wearable('Buyer mask',buyer,true),retired=wearable('Old wing',artist);
 retired.retired=true;w.customWings=[wing,mask,other,retired];registerCustomWings(w.customWings);
 const record={id:id(),name:'Guardian drawing',artistKey:artist.key,artistName:artist.name,paper:{...b.paper,boss:false,media:id(),sx:1,sy:1},level:5,xp:6,hp:12,maxHp:430,damage:12,readyAt:now+2000,paperBrain:{skills:['storm-1','frost-1'],cursor:4,drive:1,path:1,pace:1,lastCombat:now}};
 const another={...record,id:id(),name:'Unrelated monster',artistKey:buyer.key,artistName:buyer.name,paper:{...record.paper,media:id()}};
 w.profiles[artist.key].guardStorage=[record];w.profiles[buyer.key].guardStorage=[another];
 const wild={...b,id:id(),boss:false,name:'Wild drawing',paper:{...b.paper,boss:false,media:id(),sx:1,sy:1},level:5,paperBrain:{...b.paperBrain,skills:['storm-1','frost-1','ember-1','prism-1']}};
 w.wildMonsterSpawns.push(wild);
 const defeat=(state=w)=>{const m=state.monsters.find(x=>x.id===boss.monsterId);buyer.position=[...m.position];m.hp=1;m.effects={burn:{owner:buyer.key,power:10,next:now,until:now+1000}};tickWorld(state,{now,actors:[buyer,artist],activeFighters:0,rng:()=>.2});return state.groundDrops.filter(d=>d.kind==='artist-boss-reward'||d.kind==='artist-boss-monster-reward');};
 return {w,artist,gm,buyer,act,b,wing,mask,other,retired,record,another,wild,defeat};
}
test('GM enumerates original creator categories only; rejects wrong authors, wrong type, retired items and BOSS itself',()=>{
 const {w,b,wing,mask,other,retired,record,another,wild}=fixture();
 const v=bossRewardAdminView(w,b.id);assert.deepEqual(v.options.map(o=>[o.kind,o.id]),[['wing',wing.id],['headwear',mask.id],['monster',record.id],['monster',wild.id]]);
 assert.ok(v.options.every(o=>o.artistName==='Original artist'));
 for(const [kind,value] of [['headwear',other.id],['wing',retired.id],['wing',mask.id],['monster',another.id],['monster',b.id]])assert.throws(()=>configureBossReward(w,b.id,{kind,id:value}));
 assert.ok(!b.rewardSelection);configureBossReward(w,b.id,{kind:'headwear',id:mask.id});
 assert.deepEqual(bossArtistRewardCandidates(w,b).map(v=>v.id),[mask.id]);assert.equal(bossSpotlightView(w).boss.reward.artistName,'Original artist');
 configureBossReward(w,b.id,null);assert.equal(bossArtistRewardCandidates(w,b).length,2);
});
for(const category of ['wing','headwear','monster','wild'])test('real boss defeat and pickup: specific '+category,()=>{
 const {w,artist,buyer,act,b,wing,mask,record,wild,defeat}=fixture();
 const selected=category==='wing'?wing:category==='headwear'?mask:category==='wild'?wild:record;
 configureBossReward(w,b.id,{kind:category==='wild'?'monster':category,id:selected.id});
 const spotlight=bossSpotlightView(w).boss.reward;assert.equal(spotlight.id,selected.id);assert.equal(spotlight.artistName,artist.name);
 const before=w.profiles[buyer.key].bossScrolls,original=structuredClone(record);
 const drops=defeat();assert.equal(drops.length,1);const drop=drops[0];
 assert.equal(drop.bossReward,true);assert.equal(w.profiles[buyer.key].bossScrolls,before);
 assert.equal(drop.artistName,artist.name);
 const reload=migrateWorld(structuredClone(w),now+1);assert.ok(reload.groundDrops.some(d=>d.id===drop.id));buyer.position=[...drop.position];
 const pickup=act(buyer,'pickup-drop',{dropId:drop.id},reload,now+2);assert.ok(!pickup.error,pickup.error);assert.match(pickup.notice,/Original artist/);
 assert.ok(act(buyer,'pickup-drop',{dropId:drop.id},reload,now+3).error);
 if(category==='wing'||category==='headwear'){assert.equal(drop.itemId,selected.id);assert.ok(reload.profiles[buyer.key].inventory.includes(selected.id));return;}
 assert.equal(drop.sourceId,selected.id);assert.equal(drop.rewardMedia,selected.paper.media);assert.equal(groundDropVisualKind(drop),'artist-monster');const acquired=reload.profiles[buyer.key].guardStorage.find(g=>g.id===pickup.guardId);
 assert.ok(acquired);assert.notEqual(acquired.id,selected.id);assert.equal(acquired.paper.media,selected.paper.media);assert.equal(acquired.artistKey,artist.key);assert.equal(acquired.artistName,artist.name);
 assert.equal(acquired.readyAt,0);assert.equal(acquired.hp,acquired.maxHp);assert.deepEqual(reload.profiles[artist.key].guardStorage.find(g=>g.id===record.id),original);
 assert.equal(acquired.maxHp,category==='wild'?430:record.maxHp);assert.equal(acquired.damage,12);
 assert.equal(guardDetails(reload,buyer.key,acquired.id).artistName,artist.name);
 const visible=worldView(reload,buyer.key,now+3).profile.guards.find(x=>x.id===acquired.id);assert.equal(visible.artistName,artist.name);
});
test('removed selected wearable is not replaced by an unrelated item; BOSS scroll awarded',()=>{
 const {w,b,wing,buyer,defeat}=fixture();configureBossReward(w,b.id,{kind:'wing',id:wing.id});wing.retired=true;const before=w.profiles[buyer.key].bossScrolls;
 assert.equal(bossSpotlightView(w).boss.reward,null);assert.equal(defeat().length,0);assert.equal(w.profiles[buyer.key].bossScrolls,before+1);
});
test('authenticated GM endpoint validates both category and item; non-admin denied and selection persists',async()=>{
 const {w,b,wing,other}=fixture();let saved=0,broadcast=0;const room={readWorld:()=>w,world:()=>w,consumeRate:()=>true,save(){saved++},broadcastWorld(){broadcast++}};
 const url=new URL('https://fixture/api/gm/boss-reward?id='+b.id);
 const post=(selection,key)=>bossRewardSettingsApi(room,new Request(url,{method:'POST',body:JSON.stringify({bossId:b.id,selection})}),{profile_key:key},url);
 assert.equal((await bossRewardSettingsApi(room,new Request(url),{profile_key:'buyer'},url)).status,403);
 assert.equal((await post({kind:'wing',id:wing.id},'buyer')).status,403);
 assert.equal((await post({kind:'headwear',id:other.id},'gm')).status,400);assert.equal(saved,0);
 const res=await post({kind:'wing',id:wing.id},'gm');assert.equal(res.status,200);assert.equal(saved,1);assert.equal(broadcast,1);assert.deepEqual((await res.json()).selection,{kind:'wing',id:wing.id});
 assert.deepEqual(migrateWorld(structuredClone(w),now).wildMonsterSpawns.find(x=>x.id===b.id).rewardSelection,{kind:'wing',id:wing.id});
});

test('saved selection resolves a still-live legacy boss by exact original atlas and creator',()=>{
 const {w,b,record,defeat}=fixture();
 configureBossReward(w,b.id,{kind:'monster',id:record.id});
 const boss=w.monsters.find(m=>m.wildSpawnId===b.id);delete boss.wildSpawnId;
 assert.equal(bossRewardAdminView(w,b.id).active,true);
 const drops=defeat();assert.equal(drops.length,1);
 assert.equal(drops[0].sourceId,record.id);assert.equal(drops[0].bossSpawnId,b.id);
});
test('GM receives an error, not a false success, if saved selection cannot be read back',async()=>{
 const {w,b,wing}=fixture(),stale=structuredClone(w);
 const room={readWorld:()=>stale,world:()=>w,consumeRate:()=>true,save(){},broadcastWorld(){}};
 const url=new URL('https://fixture/api/gm/boss-reward?id='+b.id);
 const res=await bossRewardSettingsApi(room,new Request(url,{method:'POST',body:JSON.stringify({bossId:b.id,selection:{kind:'wing',id:wing.id}})}),{profile_key:'gm'},url);
 assert.equal(res.status,409);
});

test('stale GM dialog cannot overwrite the newer exact reward',async()=>{
 const {w,b,wing,mask}=fixture(),url=new URL('https://fixture/api/gm/boss-reward?id='+b.id);
 const room={readWorld:()=>w,world:()=>w,consumeRate:()=>true,save(){},broadcastWorld(){}};
 const post=(selection,expectedRevision)=>bossRewardSettingsApi(room,new Request(url,{method:'POST',body:JSON.stringify({bossId:b.id,selection,expectedRevision})}),{profile_key:'gm'},url);
 assert.equal((await post({kind:'wing',id:wing.id},0)).status,200);
 assert.equal((await post({kind:'headwear',id:mask.id},0)).status,409);
 const newer=await post({kind:'headwear',id:mask.id},1);assert.equal(newer.status,200);assert.equal((await newer.json()).rewardRevision,2);
});


test('V541: separate featured and reward writes; the nonfeatured reward never changes the announcement',async()=>{
 const {w,b,wing,mask,defeat}=fixture();b.name='Tod';wing.name='ROCKETTTTTT';
 const dream={...b,id:id(),name:'dream',paper:{...b.paper,media:id()}};
 w.wildMonsterSpawns.push(dream);w.entrySettings={...w.entrySettings,seasonBossId:dream.id};
 const url=new URL('https://fixture/api/gm/boss-reward?id='+b.id);
 let durable=structuredClone(w);
 const room={readWorld:()=>durable,world:()=>w,consumeRate:()=>true,save(){durable=structuredClone(w)},broadcastWorld(){}};
 const post=body=>bossRewardSettingsApi(room,new Request(url,{method:'POST',body:JSON.stringify(body)}),{profile_key:'gm'},url);
 const reward=(bossId,selection,extra={})=>post({bossId,selection,...extra});
 const feature=(bossId,featured,expectedFeaturedId)=>post({bossId,action:'feature',featured,expectedFeaturedId});
 assert.equal(bossSpotlightView(durable).boss.name,'dream');
 assert.equal((await reward(dream.id,{kind:'headwear',id:mask.id})).status,200);
 const prior=structuredClone(durable.entrySettings);
 const first=await reward(b.id,{kind:'wing',id:wing.id},{feature:true});
 assert.equal(first.status,200);assert.equal((await first.json()).featured,false);
 assert.deepEqual(durable.entrySettings,prior);
 assert.equal(bossSpotlightView(durable).boss.reward.id,mask.id);assert.equal(bossSpotlightView(durable).boss.id,dream.id);
 const saved=await feature(b.id,true,dream.id);assert.equal(saved.status,200);const data=await saved.json();
 assert.equal(data.featured,true);assert.equal(data.featurePinned,true);assert.equal(data.featuredBossName,'Tod');assert.deepEqual(data.effectiveIds,[wing.id]);
 assert.equal(data.rewardRevision,1);assert.equal(bossSpotlightView(durable).boss.reward.id,wing.id);
 assert.deepEqual(bossRewardAdminView(durable,dream.id).selection,{kind:'headwear',id:mask.id});
 assert.equal((await feature(dream.id,true,dream.id)).status,409);
 assert.equal((await reward(b.id,{kind:'headwear',id:mask.id})).status,200);
 assert.equal(bossSpotlightView(durable).boss.reward.id,mask.id);
 assert.equal((await reward(b.id,{kind:'wing',id:wing.id})).status,200);
 assert.equal(defeat()[0].itemId,wing.id);
 assert.equal((await feature(b.id,false,b.id)).status,200);
 assert.equal(bossSpotlightView(durable).boss,null);
 assert.equal(bossRewardAdminView(durable,b.id).featured,false);
 assert.equal(bossRewardAdminView(durable,b.id).selection.id,wing.id);
 assert.equal(bossSpotlightView(migrateWorld(structuredClone(durable),now)).boss,null);
 b.enabled=false;room.save();assert.equal((await feature(b.id,true,null)).status,409);
 assert.equal((await feature(dream.id,true,null)).status,200);
 assert.equal(bossSpotlightView(durable).boss.reward.id,mask.id);
});

test('V541: pin legacy automatic announcement without editing rewards, clear it and keep no announcement after a new BOSS',async()=>{
 const {w,b,wing}=fixture(),url=new URL('https://fixture/api/gm/boss-reward?id='+b.id);
 const room={readWorld:()=>w,world:()=>w,consumeRate:()=>true,save(){},broadcastWorld(){}};
 const post=(body,key='gm')=>bossRewardSettingsApi(room,new Request(url,{method:'POST',body:JSON.stringify(body)}),{profile_key:key},url);
 const change=(featured,expectedFeaturedId,key)=>post({bossId:b.id,action:'feature',featured,expectedFeaturedId,selection:{kind:'wing',id:wing.id}},key);
 assert.equal(bossRewardAdminView(w,b.id).featured,true);
 assert.equal(bossRewardAdminView(w,b.id).featurePinned,false);
 assert.equal((await change(true,b.id,'buyer')).status,403);
 assert.equal((await change(true,b.id)).status,200);
 assert.equal(w.entrySettings.seasonBossId,b.id);
 assert.equal(bossRewardAdminView(w,b.id).selection,null);
 const next={...b,id:id(),name:'Later BOSS',paper:{...b.paper,media:id()}};
 w.wildMonsterSpawns.push(next);
 assert.equal(bossSpotlightView(w).boss.id,b.id);
 assert.equal((await change(false,b.id)).status,200);
 assert.equal(bossSpotlightView(w).boss,null);
 assert.equal((await post({bossId:next.id,selection:{kind:'wing',id:wing.id}})).status,200);
 assert.equal(bossSpotlightView(w).boss,null);
 assert.equal(bossRewardAdminView(w,next.id).selection.id,wing.id);
 assert.equal((await change(true,null)).status,200);
 assert.equal(bossSpotlightView(w).boss.id,b.id);
 assert.equal(bossRewardAdminView(w,b.id).selection,null);
});

test('V544: enabled BOSS awaiting respawn can be featured even when placement is blocked, without mutating gameplay or rewards',async()=>{
 const {w,b,wing,gm,act}=fixture();
 const live=w.monsters.find(m=>m.wildSpawnId===b.id);live.active=false;
 b.generation=0;b.initialBossAuthor=b.artistKey;b.nextSpawnAt=now+300000;
 // Author's nearby area is blocked. Forcing a spawn really fails under the
 // current safety policy; selecting the feature must be independent of it.
 w.structures=[{id:'blocker',kind:'house',gmHouse:true,hp:300,position:[75,0,0],house:{width:100,depth:100,height:6}}];
 const failed=act(gm,'gm-wild-monster-respawn',{id:b.id});assert.match(failed.error,/暫無可用出生點/);
 const snapshot=structuredClone({monsters:w.monsters,spawns:w.wildMonsterSpawns,structures:w.structures});
 const url=new URL('https://fixture/api/gm/boss-reward?id='+b.id);
 const room={readWorld:()=>w,world:()=>w,consumeRate:()=>true,save(){},broadcastWorld(){}};
 const before=await bossRewardSettingsApi(room,new Request(url),{profile_key:'gm'},url),data=await before.json();
 assert.equal(data.active,false);assert.equal(data.featureEligible,true);assert.equal(data.selection,null);
 const featured=await bossRewardSettingsApi(room,new Request(url,{method:'POST',body:JSON.stringify({bossId:b.id,action:'feature',featured:true,expectedFeaturedId:data.featuredBossId})}),{profile_key:'gm'},url);
 assert.equal(featured.status,200);const saved=await featured.json();
 assert.equal(saved.featured,true);assert.equal(saved.featurePinned,true);assert.equal(saved.active,false);assert.equal(saved.selection,null);
 assert.equal(bossSpotlightView(w).boss.id,b.id);assert.deepEqual({monsters:w.monsters,spawns:w.wildMonsterSpawns,structures:w.structures},snapshot);
 assert.equal(bossSpotlightView(w).boss.reward.count,2);
});
