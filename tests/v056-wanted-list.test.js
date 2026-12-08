import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {wantedProfile,wantedPage,wantedDestination,ownArtworkDestination,countWantedDeath,wantedArtworks,wantedSettings,normalizeWantedBackgroundCrop} from '../src/shared/wanted-list.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Wanted profile validates links, names, crop and preserves a single avatar',()=>{
 const previous=wantedProfile({name:'Artist',website:'https://example.com',quote:'Hello',avatar:'one',crop:{x:25,y:75},useName:true},null,100);
 const edited=wantedProfile({name:'Artist 2',website:'https://example.com',quote:'New',crop:{x:-9,y:140}},previous,200);
 assert.equal(edited.avatar,'one');assert.equal(edited.createdAt,100);assert.deepEqual(edited.crop,{x:0,y:100});assert.equal(edited.useName,false);
 for(const website of ['javascript:alert(1)','https://a:b@example.com','not-a-url'])assert.throws(()=>wantedProfile({name:'A',website},null,0));
 assert.throws(()=>wantedProfile({name:'<x>'},null,0));
});
test('Wanted pagination shows 6 public artists without exposing player inventory',()=>{
 const profiles={};for(let i=0;i<26;i++){const key='p'+i;profiles[key]={key,level:2,wantedKills:5,wantedDeaths:4,inventory:['secret'],wanted:{...wantedProfile({name:'Artist '+i},null,i+1),hidden:i===25}};}
 const world={profiles,customArtworks:Array.from({length:9},(_,i)=>({id:'work'+i,owner:'p'+i}))};
 const a=wantedPage(world,0,123),b=wantedPage(world,1,123),c=wantedPage(world,4,123);
 assert.equal(a.total,25);assert.equal(a.entries.length,6);assert.equal(b.entries.length,6);assert.equal(c.entries.length,1);const all=Array.from({length:5},(_,i)=>wantedPage(world,i,123).entries).flat();assert.equal(new Set(all.map(x=>x.key)).size,25);assert.equal(all.find(x=>x.key==='p0').hasArtwork,true);assert.equal(a.entries[0].inventory,undefined);assert.equal(a.entries[0].kills,5);assert.notDeepEqual(a.entries.map(x=>x.key),wantedPage(world,0,456).entries.map(x=>x.key));
});
test('PvP defeats are counted once by the death path and self kills are excluded',()=>{
 const a={key:'a'},b={key:'b'};countWantedDeath(b,a);countWantedDeath(a,a);countWantedDeath(b,null);
 assert.equal(a.wantedKills,1);assert.equal(a.wantedDeaths,1);assert.equal(b.wantedDeaths,2);
 assert.ok(read('src/shared/temple-rules.js').includes('countWantedDeath(target,sourceProfile)'));
});
test('artwork jump accepts only author-owned, available art and uses server layout',()=>{
 const w={customArtworks:[{id:'a',owner:'author',position:[65,2,0]}],artworks:{a:{holder:'other'}},artworkLayout:{a:{position:[65,2,0]}},cityDamage:{}};
 assert.equal(wantedDestination(w,'other'),null);assert.equal(wantedDestination(w,'author'),null);
 delete w.artworks.a.holder;const result=wantedDestination(w,'author');assert.ok(result);assert.equal(result.id,'a');assert.equal(result.position[1],0);assert.equal(Math.hypot(result.position[0]-65,result.position[2]),4);
});
test('entry prepares existing gallery before authentication and reconciles only changed media before play',()=>{
 const main=read('src/main.js');const start=main.indexOf("ui.addEventListener('join'"),end=main.indexOf('ui.enter(',start);
 assert.ok(start>=0&&end>start);const gate=main.slice(start,end);assert.ok(gate.includes('await network.join(event.detail)'));assert.match(gate,/await arena\.loadCustomArtworks\(world\.customArtworks,network\.base,\{preparing:true/);assert.doesNotMatch(gate,/renderer\.initTexture\(texture\)|prepareGalleryMedia|prepareInitialGallery/);assert.match(main,/background:true/);
 const worker=read('cloudflare/wanted-api.js');assert.ok(worker.includes("if(!isGM)throw Error('GM only')"));assert.ok(worker.includes('SELECT id FROM wanted_media WHERE id=? AND owner=?'));
});

test('V057 explicit artist credit includes original exhibits and overrides uploader identity',()=>{
 const world={profiles:{gm:{key:'gm',admin:true,wanted:{name:'Ely'}},artist:{key:'artist',wanted:{name:'Artist A'}}},customArtworks:[{id:'a',owner:'gm',author:' Artist A ',position:[65,2,0]},{id:'b',owner:'artist',author:'Other',position:[75,2,0]}],artworkLayout:{'platform-01':{author:'ELY',position:[-12,0,-12]},'platform-02':{author:'Artist A',position:[40,4,0]}},artworks:{},cityDamage:{}};
 assert.equal(wantedArtworks(world,'gm')[0].id,'platform-01');assert.equal(wantedArtworks(world,'artist')[0].id,'platform-02');assert.ok(wantedArtworks(world,'artist').some(a=>a.id==='a'));assert.ok(!wantedArtworks(world,'artist').some(a=>a.id==='b'));
 assert.ok(wantedDestination(world,'gm',100));assert.equal(wantedDestination(world,'artist',100,()=>.999).id,'platform-02');assert.equal(wantedDestination(world,'artist',100,()=>.999,'platform-02').id,'a');
 world.artworks['platform-02']={availableAt:200,throwEvent:{}};assert.equal(wantedDestination(world,'artist',100).id,'a');world.artworks['platform-02'].availableAt=0;assert.equal(wantedDestination(world,'artist',100,()=>.999).id,'platform-02');
 assert.ok(wantedPage(world).entries.every(a=>a.hasArtwork));
});
test('V057 button style defaults and legacy saves are compatible',()=>{
 assert.deepEqual(wantedSettings({}),{label:'Wanted List',background:null,color:'#422943',fontSize:13,backgroundCrop:{x:50,y:50},backgroundZoom:1,flash:{enabled:false,color:'#ffffff',hz:1},align:'center',zalgo:{speed:42,mutation:5,marks:5,size:13,spacing:11,radius:8,squeeze:45,color:'#c3d2ff'},revision:0});assert.equal(wantedSettings({wantedSettings:{label:'Artists',color:'#ff0022',fontSize:20}}).fontSize,20);
 assert.ok(read('index.html').includes('id="wanted-button"><span>Wanted List</span>'));assert.ok(read('wanted-list.css').includes('repeat(2,minmax(0,1fr))'));assert.ok(read('src/wanted-list.js').includes('previewCount-previewPage*PAGE_SIZE'));assert.ok(read('src/main.js').includes('controller.yaw=destination.rotation+Math.PI'));
});

test('V058 background crop is centered for legacy settings and clamped on both axes',()=>{assert.deepEqual(normalizeWantedBackgroundCrop({x:-20,y:200}),{x:0,y:100});assert.deepEqual(normalizeWantedBackgroundCrop({x:null,y:'12'}),{x:50,y:50});assert.deepEqual(wantedSettings({wantedSettings:{background:'a',backgroundCrop:{x:25,y:75}}}).backgroundCrop,{x:25,y:75});});

test('V060 legacy styles default to cover and no flashing; unsafe settings are bounded',()=>{const s=wantedSettings({wantedSettings:{backgroundZoom:8,flash:{enabled:true,color:'#FF0033',hz:99}}});assert.equal(s.backgroundZoom,3);assert.deepEqual(s.flash,{enabled:true,color:'#ff0033',hz:2});assert.equal(wantedSettings({wantedSettings:{backgroundZoom:.2}}).backgroundZoom,1);});

test('exact MY ART navigation honors ownership, availability and returned thrown works',()=>{
 const w={customArtworks:[{id:'a',owner:'artist',position:[65,2,0]},{id:'b',owner:'artist',position:[75,2,0]}],artworkLayout:{b:{position:[70,2,0]}},artworks:{b:{availableAt:200,throwEvent:{time:10}}},cityDamage:{}};
 assert.equal(ownArtworkDestination(w,'other','b',300),null);assert.equal(ownArtworkDestination(w,'artist','b',100),null);
 const d=ownArtworkDestination(w,'artist','b',300);assert.equal(d.id,'b');assert.deepEqual(d.lookAt,[70,2,0]);
 w.artworks.b.holder='other';assert.equal(ownArtworkDestination(w,'artist','b',300),null);
});

test('Wanted exact target preserves displayed order and refuses unavailable or foreign artwork without fallback',()=>{
 const w={profiles:{a:{key:'a',wanted:{name:'A'}},b:{key:'b',wanted:{name:'B'}}},customArtworks:[{id:'first',owner:'a',position:[65,2,0]},{id:'second',owner:'a',position:[75,2,0]},{id:'foreign',owner:'b',position:[85,2,0]}],artworks:{},cityDamage:{}};
 assert.deepEqual(wantedPage(w).entries.find(p=>p.key==='a').artworkIds,['first','second']);
 const target=id=>wantedDestination(w,'a',100,()=>{throw Error('Exact target must not shuffle');},'first',id);
 assert.equal(target('second')?.id,'second');assert.equal(target('first')?.id,'first');assert.equal(target('foreign'),null);assert.equal(target(null),null);
 w.artworks.second={holder:'b'};assert.equal(target('second'),null);delete w.artworks.second;w.removedArtworkIds=['second'];assert.equal(target('second'),null);
 assert.deepEqual(wantedPage(w).entries.find(p=>p.key==='a').artworkIds,['first']);
});
