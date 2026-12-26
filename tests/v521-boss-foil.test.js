import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeEntrySettings, normalizeBossFoil, updateEntrySettings, applyBossFoil, mountBossFoil, unmountBossFoil} from '../src/shared/entry-settings.js';
import {entrySettingsApi,repairApprovedBossFoil} from '../cloudflare/entry-settings.js';
import {bossSpotlightView} from '../src/shared/boss-spotlight.js';

test('foil color parameters are bounded and legacy saves receive colorful defaults',()=>{
 assert.deepEqual(normalizeEntrySettings({}).bossFoil,{hue:0,saturation:100,intensity:78,speed:7});
 assert.deepEqual(normalizeBossFoil({hue:500,saturation:-3,intensity:999,speed:0}),{hue:359,saturation:0,intensity:100,speed:3});
 assert.deepEqual(normalizeBossFoil({hue:'10',saturation:null,intensity:NaN,speed:Infinity}),normalizeBossFoil(null));
});
test('dedicated GM save persists only foil and revision, preserving original scene settings',()=>{
 const old=normalizeEntrySettings({revision:5,guide:'unchanged',bossArtistTitle:{zh:'作者',en:'ARTIST'},seasonBossId:'00000000-0000-4000-8000-000000000001'});
 const bossFoil={hue:154,saturation:88,intensity:56,speed:11},next=updateEntrySettings(old,{bossFoil});
 assert.deepEqual(next,{...old,bossFoil,revision:6});
 assert.deepEqual(normalizeEntrySettings(JSON.parse(JSON.stringify(next))),next);
 assert.throws(()=>updateEntrySettings(old,{bossFoil:{...bossFoil,speed:0}}),/Invalid BOSS foil settings/);
 assert.throws(()=>updateEntrySettings(old,{bossFoil:{...bossFoil,hue:9.5}}),/Invalid BOSS foil settings/);
});
test('spotlight alone receives foil settings; rendered motion uses bounded CSS vars',()=>{
 const f={hue:172,saturation:48,intensity:65,speed:12};
 const world={entrySettings:{bossFoil:f},wildMonsterSpawns:[{id:'00000000-0000-4000-8000-000000000001',name:'BOSS',boss:true,enabled:true,paper:{media:'art'}}]};
 assert.deepEqual(bossSpotlightView(world).boss.foil,f);
 const attrs={};applyBossFoil({style:{setProperty:(k,v)=>attrs[k]=v}},f);
 assert.deepEqual(attrs,{'--boss-foil-hue':'172deg','--boss-foil-saturation':'48%','--boss-foil-opacity':'0.65','--boss-foil-duration':'12s','--boss-foil-video-opacity':String(65/78),'--boss-foil-video-brightness':'1','--boss-foil-video-filter':'hue-rotate(172deg) saturate(48%) brightness(1)'});
 const source=readFileSync(new URL('../src/boss-spotlight.js',import.meta.url),'utf8'),css=readFileSync(new URL('../wanted-list.css',import.meta.url),'utf8');
 assert.match(source,/applyBossFoil\(imageArea,boss\.foil\)/);
 assert.match(css,/\.boss-foil-stage canvas,\.boss-foil-stage \.boss-original-error\{z-index:2\}/);
 const shared=readFileSync(new URL('../src/shared/entry-settings.js',import.meta.url),'utf8');
 assert.match(shared,/prefers-reduced-motion: reduce/);
 assert.match(shared,/boss-foil-diamond\.mp4/);
 assert.match(shared,/boss-foil-diamond-poster\.jpg/);
 assert.match(shared,/boss-foil-diamond-alt\.jpg/);assert.match(css,/boss-foil-primary-fade/);assert.match(css,/boss-foil-alt-fade/);
 assert.match(css,/boss-foil-video/);
 assert.doesNotMatch(css,/boss-foil-light|boss-foil-grain\.svg/);
 assert.match(source,/unmountBossFoil\(content\.querySelector\('\.boss-foil-stage'\)\)/);
 assert.match(css,/boss-original-backdrop\{display:block;width:100%;height:auto;aspect-ratio:1536 \/ 1151;object-fit:contain\}/);
});
test('GM-only API round trip saves foil, broadcasts, and rejects non-GM and malformed settings',async()=>{
 const w={entrySettings:normalizeEntrySettings({guide:'keep'}),profiles:{gm:{admin:true},player:{admin:false}}};
 let saved=0,broadcasts=0;
 const room={readWorld:()=>w,world:()=>w,consumeRate:()=>true,save(){saved++;},broadcastWorld(){broadcasts++;}};
 const url=new URL('https://fixture/api/gm/entry-settings'),post=(bossFoil,key)=>entrySettingsApi(room,new Request(url,{method:'POST',body:JSON.stringify({bossFoil})}),{profile_key:key},url);
 const bossFoil={hue:80,saturation:72,intensity:96,speed:5};
 assert.equal((await post(bossFoil,'player')).status,403);
 assert.equal((await post({...bossFoil,speed:999},'gm')).status,400);
 assert.equal(saved,0);
 const response=await post(bossFoil,'gm');assert.equal(response.status,200);
 assert.deepEqual((await response.json()).bossFoil,bossFoil);
 assert.deepEqual(w.entrySettings.bossFoil,bossFoil);assert.equal(w.entrySettings.guide,'keep');
 assert.equal(saved,1);assert.equal(broadcasts,1);
});

test('approved foil mounts one native video, supports reduced motion and releases media on close',async()=>{
 const previous={document:globalThis.document,matchMedia:globalThis.matchMedia},listeners=new Set();
 const preference={matches:false,addEventListener:(type,fn)=>listeners.add(fn),removeEventListener:(type,fn)=>listeners.delete(fn)};
 const stage={style:{values:{},setProperty(k,v){this.values[k]=v;},getPropertyValue(k){return this.values[k];}},nodes:[],classList:{add(){},remove(){}},querySelector(selector){return this.nodes.find(n=>'.'+n.className===selector)||null;},append(n){n.owner=this;this.nodes.push(n);}};
 let released=0;
 const make=tag=>({tag,dataset:{},setAttribute(){},removeAttribute(k){delete this[k];},pause(){this.paused=true;},load(){released++;},play(){this.paused=false;this.onplaying?.();return Promise.resolve();},remove(){if(this.owner)this.owner.nodes=this.owner.nodes.filter(n=>n!==this);}});
 try{
  globalThis.matchMedia=()=>preference;
  globalThis.document={hidden:false,createElement:make,addEventListener(){},removeEventListener(){}};
  applyBossFoil(stage,{hue:0,saturation:100,intensity:78,speed:7});mountBossFoil(stage);assert.equal(stage.nodes.length,2);assert.equal(stage.style.values['--boss-foil-video-filter'],'none');
  const video=stage.querySelector('.boss-foil-video');assert.ok(video.muted&&video.loop&&video.playsInline);assert.equal(video.playbackRate,1);
  applyBossFoil(stage,{hue:123,saturation:43,intensity:100,speed:10});assert.equal(video.playbackRate,.7);assert.equal(stage.style.values['--boss-foil-video-opacity'],'1');assert.equal(stage.style.values['--boss-foil-video-brightness'],'1.15');
  preference.matches=true;for(const fn of listeners)fn();assert.equal(stage.nodes.length,1);assert.equal(released,1);assert.ok(video.paused&&!video.src);
  preference.matches=false;for(const fn of listeners)fn();const resumed=stage.querySelector('.boss-foil-video');assert.ok(resumed&&resumed!==video);assert.equal(resumed.playbackRate,.7);
  unmountBossFoil(stage);assert.equal(stage.nodes.length,0);assert.equal(listeners.size,0);assert.equal(released,2);assert.ok(resumed.paused&&!resumed.src);
 }finally{Object.assign(globalThis,previous);}
});

test('rejected, stalled and paused native playback use the exact-frame fallback, recover on visibility and cancel all pending work',async()=>{
 const previous={document:globalThis.document,matchMedia:globalThis.matchMedia,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
 const preferenceListeners=new Set(),visibilityListeners=new Set(),timers=new Map(),classes=new Set();
 const preference={matches:false,addEventListener:(type,fn)=>preferenceListeners.add(fn),removeEventListener:(type,fn)=>preferenceListeners.delete(fn)};
 const stage={style:{getPropertyValue(){return '7s';}},nodes:[],classList:{add(c){classes.add(c);},remove(c){classes.delete(c);}},querySelector(selector){return this.nodes.find(n=>'.'+n.className===selector)||null;},append(n){n.owner=this;this.nodes.push(n);}};
 let attempts=0,releases=0,sequence=0,mode='reject';
 const make=tag=>({tag,dataset:{},setAttribute(){},removeAttribute(k){delete this[k];},pause(){this.paused=true;this.onpause?.();},load(){releases++;},play(){attempts++;this.paused=false;if(mode==='reject')return Promise.reject(Error('Autoplay denied'));if(mode==='stuck')return new Promise(()=>{});this.onplaying?.();return Promise.resolve();},remove(){this.owner.nodes=this.owner.nodes.filter(n=>n!==this);}});
 const visibility=hidden=>{globalThis.document.hidden=hidden;for(const fn of visibilityListeners)fn();};
 const fallback=()=>{const alt=stage.querySelector('.boss-foil-alt');assert.match(alt.src,/boss-foil-diamond-alt.jpg$/);alt.onload();assert.ok(classes.has('boss-foil-fallback'));assert.equal(stage.querySelector('.boss-foil-video'),null);assert.equal(timers.size,0);};
 try{
  globalThis.matchMedia=()=>preference;globalThis.setTimeout=fn=>{const id=++sequence;timers.set(id,fn);return id;};globalThis.clearTimeout=id=>timers.delete(id);
  globalThis.document={hidden:false,createElement:make,addEventListener:(type,fn)=>visibilityListeners.add(fn),removeEventListener:(type,fn)=>visibilityListeners.delete(fn)};
  mountBossFoil(stage);await Promise.resolve();fallback();assert.equal(attempts,1);
  visibility(true);assert.equal(stage.nodes.length,1);assert.equal(classes.size,0);
  mode='stuck';visibility(false);assert.equal(attempts,2);assert.equal(timers.size,1);
  // Multiple stalls cannot extend the existing watchdog indefinitely.
  const pending=stage.querySelector('.boss-foil-video');pending.onwaiting();pending.onstalled();assert.equal(timers.size,1);
  const [id,expire]=[...timers][0];timers.delete(id);expire();fallback();assert.equal(releases,2);
  visibility(true);mode='play';visibility(false);const healthy=stage.querySelector('.boss-foil-video');assert.equal(attempts,3);assert.ok(classes.has('boss-foil-playing'));assert.equal(timers.size,0);
  healthy.onwaiting();assert.equal(timers.size,1);healthy.onplaying();assert.equal(timers.size,0);assert.equal(stage.querySelector('.boss-foil-video'),healthy);
  healthy.onpause();fallback();assert.equal(releases,3);
  preference.matches=true;for(const fn of preferenceListeners)fn();assert.equal(stage.nodes.length,1);assert.equal(classes.size,0);
  preference.matches=false;mode='stuck';for(const fn of preferenceListeners)fn();assert.equal(timers.size,1);
  unmountBossFoil(stage);assert.equal(stage.nodes.length,0);assert.equal(classes.size,0);assert.equal(timers.size,0);assert.equal(visibilityListeners.size,0);assert.equal(preferenceListeners.size,0);assert.equal(releases,4);
 }finally{Object.assign(globalThis,previous);}
});

test('exact observed invisible configuration is restored once, preserving all other settings',()=>{
 const old={revision:15,bossFoil:{hue:359,saturation:0,intensity:0,speed:3},guide:'unchanged',guestGate:false,other:{keep:1}},w={revision:800,entrySettings:structuredClone(old),wildMonsterSpawns:[{id:'00000000-0000-4000-8000-000000000001',name:'BOSS',boss:true,enabled:true,paper:{media:'art'}}]};
 let saved=0,broadcast=0;const room={readWorld:()=>w,world:()=>w,save(){saved++;},broadcastWorld(){broadcast++;}};
 assert.equal(repairApprovedBossFoil(room),true);assert.equal(saved,1);assert.equal(broadcast,1);
 assert.deepEqual(w.entrySettings,{...old,revision:16,bossFoil:normalizeBossFoil(null)});assert.equal(w.revision,801);
 assert.deepEqual(bossSpotlightView(w).boss.foil,normalizeBossFoil(null));assert.equal(bossSpotlightView(w).boss.foilRevision,16);
 assert.equal(repairApprovedBossFoil(room),false);assert.equal(saved,1);
 w.entrySettings={...old,revision:17};assert.equal(repairApprovedBossFoil(room),false);assert.equal(w.entrySettings.bossFoil.intensity,0);
 w.entrySettings={...old,bossFoil:{...old.bossFoil,hue:0}};assert.equal(repairApprovedBossFoil(room),false);
 const newer={entrySettings:{...old,revision:18}};assert.equal(repairApprovedBossFoil({...room,readWorld:()=>({entrySettings:old}),world:()=>newer}),false);
 assert.equal(newer.entrySettings.bossFoil.intensity,0);assert.equal(saved,1);
});
