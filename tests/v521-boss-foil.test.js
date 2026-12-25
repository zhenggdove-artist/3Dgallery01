import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeEntrySettings, normalizeBossFoil, updateEntrySettings, applyBossFoil} from '../src/shared/entry-settings.js';
import {entrySettingsApi} from '../cloudflare/entry-settings.js';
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
test('spotlight alone receives foil settings; rendering uses bounded CSS vars without timers',()=>{
 const f={hue:172,saturation:48,intensity:65,speed:12};
 const world={entrySettings:{bossFoil:f},wildMonsterSpawns:[{id:'00000000-0000-4000-8000-000000000001',name:'BOSS',boss:true,enabled:true,paper:{media:'art'}}]};
 assert.deepEqual(bossSpotlightView(world).boss.foil,f);
 const attrs={};applyBossFoil({style:{setProperty:(k,v)=>attrs[k]=v}},f);
 assert.deepEqual(attrs,{'--boss-foil-hue':'172deg','--boss-foil-saturation':'48%','--boss-foil-opacity':'0.65','--boss-foil-duration':'12s'});
 const source=readFileSync(new URL('../src/boss-spotlight.js',import.meta.url),'utf8'),css=readFileSync(new URL('../wanted-list.css',import.meta.url),'utf8');
 assert.match(source,/applyBossFoil\(imageArea,boss\.foil\)/);
 assert.match(css,/\.boss-foil-stage canvas,\.boss-foil-stage \.boss-original-error\{z-index:2\}/);
 assert.match(css,/prefers-reduced-motion:reduce[^\n]*boss-foil-stage/);
 assert.match(css,/boss-spotlight-dialog\[open\]:not\(\.boss-fading\) \.boss-foil-layer::after/);
 assert.match(css,/boss-foil-grain\.svg/);
 assert.match(css,/mix-blend-mode:soft-light/);
 assert.match(css,/mask-image:linear-gradient/);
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
