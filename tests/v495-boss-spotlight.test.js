import test from 'node:test';
import assert from 'node:assert/strict';
import {bossSpotlightView} from '../src/shared/boss-spotlight.js';
import {bossArtistReward,bossArtistRewardCandidates} from '../src/shared/artist-market.js';
import {normalizeEntrySettings,updateEntrySettings} from '../src/shared/entry-settings.js';
import {entrySettingsApi} from '../cloudflare/entry-settings.js';
const id=()=>crypto.randomUUID();
function fixture(){
 const a={id:id(),name:'First',artistKey:'private-a',artistName:'Artist A',paper:{media:id()},boss:true,enabled:true};
 const b={...a,id:id(),name:'Tod',artistKey:'private-b',artistName:'Artist B',paper:{media:id()}};
 const w={entrySettings:normalizeEntrySettings(),wildMonsterSpawns:[a,b],profiles:{'private-a':{wanted:{name:'Artist A',hidden:true,avatar:id(),quote:'private'}},'private-b':{wanted:{name:'Artist B public',avatar:id(),quote:'Public profile',crop:{x:50,y:50},website:'https://example.org'}}},
 customWings:[{id:'other',name:'Unrelated',design:'painted-mask',ownerKey:'private-a',personalMask:true},{id:'wing',name:'Wing original',design:'painted-wing',ownerKey:'private-b',personalWing:true},{id:'mask',name:'Mask original',design:'painted-mask',ownerKey:'private-b',personalMask:true},{id:'retired',name:'Retired',design:'painted-wing',ownerKey:'private-b',personalWing:true,retired:true}]};
 return {w,a,b};
}
test('spotlight chooses actual latest enabled boss and original public artist; same eligible reward set as defeat',()=>{
 const {w,b}=fixture(),v=bossSpotlightView(w).boss;
 assert.equal(v.id,b.id);assert.equal(v.name,b.name);assert.equal(v.media,b.paper.media);assert.equal(v.artist.name,'Artist B public');assert.equal(v.artist.quote,'Public profile');assert.equal(v.reward.id,'wing');assert.equal(v.reward.count,2);
 assert.deepEqual(bossArtistRewardCandidates(w,b).map(v=>v.id),['wing','mask']);assert.equal(bossArtistReward(w,b,()=>.9).id,'mask');
 assert.doesNotMatch(JSON.stringify(v),/private-b|private-a|Unrelated|Retired/);
 w.delistedShopItems={wing:1};assert.equal(bossSpotlightView(w).boss.reward.id,'mask');
 w.removedShopAssets={mask:true};assert.equal(bossSpotlightView(w).boss.reward,null);
});
test('explicit GM selection not silently replaced by another artist; hidden profile attributes stay private; selection survives unrelated guide updates',()=>{
 const {w,a}=fixture();w.entrySettings=updateEntrySettings(w.entrySettings,{seasonBossId:a.id});
 assert.equal(bossSpotlightView(w).boss.id,a.id);assert.equal(bossSpotlightView(w).boss.artist.avatar,null);assert.equal(bossSpotlightView(w).boss.artist.quote,'');
 const old=w.entrySettings;const next=updateEntrySettings(old,{guide:old.guide,loadingSize:old.loadingSize,loadingOpacity:old.loadingOpacity,loginOpacity:old.loginOpacity});
 assert.equal(next.seasonBossId,a.id);
 a.enabled=false;assert.equal(bossSpotlightView(w).boss,null);w.entrySettings=updateEntrySettings(old,{seasonBossId:null});assert.equal(bossSpotlightView(w).boss.name,'Tod');
});
test('non-GM cannot edit featured boss; GM may set existing only, no gameplay change',async()=>{
 const {w,a}=fixture();w.profiles.gm={admin:true};let saves=0;
 const room={readWorld:()=>w,world:()=>w,consumeRate:()=>true,save(){saves++},broadcastWorld(){}};
 const req=id=>new Request('https://fixture/api/gm/entry-settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({seasonBossId:id})});
 const url=new URL('https://fixture/api/gm/entry-settings');
 assert.equal((await entrySettingsApi(room,req(a.id),{profile_key:'private-b'},url)).status,403);
 assert.equal((await entrySettingsApi(room,req(id()),{profile_key:'gm'},url)).status,400);assert.equal(saves,0);
 const res=await entrySettingsApi(room,req(a.id),{profile_key:'gm'},url);assert.equal(res.status,200);assert.equal((await res.json()).seasonBossId,a.id);assert.equal(saves,1);
});

test('GM can persist bilingual maker title without changing featured BOSS or other settings; invalid and player writes rejected',async()=>{
 const {w,b}=fixture();w.profiles.gm={admin:true};w.entrySettings=updateEntrySettings(w.entrySettings,{seasonBossId:b.id});let saves=0,broadcasts=0;
 const old=w.entrySettings,room={readWorld:()=>w,world:()=>w,consumeRate:()=>true,save(){saves++},broadcastWorld(){broadcasts++}};
 const url=new URL('https://fixture/api/gm/entry-settings'),post=(title,key='gm')=>entrySettingsApi(room,new Request(url,{method:'POST',body:JSON.stringify({bossArtistTitle:title})}),{profile_key:key},url);
 assert.deepEqual(bossSpotlightView(w).boss.artistTitle,{zh:'怪物製造者',en:'MONSTER MAKER'});
 const title={zh:'新的怪物製造者',en:'Creature creator'};
 assert.equal((await post(title,'private-b')).status,403);
 for(const invalid of [{zh:'',en:'Maker'},{zh:'x'.repeat(41),en:'Maker'},{zh:'abc\nxyz',en:'Maker'},{zh:'製造者'}])assert.equal((await post(invalid)).status,400);
 assert.equal(saves,0);
 const result=await post(title);assert.equal(result.status,200);assert.deepEqual((await result.json()).bossArtistTitle,title);
 assert.deepEqual(w.entrySettings,{...old,bossArtistTitle:title,revision:old.revision+1});assert.equal(saves,1);assert.equal(broadcasts,1);
 assert.deepEqual(bossSpotlightView(w).boss.artistTitle,title);assert.equal(bossSpotlightView(w).boss.id,b.id);
 const after=updateEntrySettings(w.entrySettings,{seasonBossId:null});assert.deepEqual(after.bossArtistTitle,title);
 const unrelated=updateEntrySettings(after,{guide:after.guide,loadingSize:after.loadingSize,loadingOpacity:after.loadingOpacity,loginOpacity:after.loginOpacity});assert.deepEqual(unrelated.bossArtistTitle,title);
});
