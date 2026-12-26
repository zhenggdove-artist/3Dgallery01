import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,advanceCombatContacts,recordNpcHouseBuilt} from '../src/shared/temple-rules.js';
import {CITY_LOTS,CITY_MAX_HP} from '../src/shared/city-layout.js';
import {GM_HOUSE_DEFAULT} from '../src/shared/arena.js';

const NOW=20_000_000, time=NOW+1000, lot=CITY_LOTS[0];
const artist={key:'artist',name:'Artist',role:'fighter',position:[85,0,0],color:'#ffffff',admin:true};
const person={...artist,key:'human',admin:false};
const npc={...person,key:'ambient-npc:1',npc:true};
function fixture(source){
 const w=createInitialWorld(NOW);
 w.monster.active=false;w.monsters=[];
 const actor=source==='human'?person:source==='npc'?npc:artist;
 const p=ensureProfile(w,actor.key,actor.name,actor.color,NOW,actor.admin);
 let key=actor.key;
 if(source==='npc'){w.ambientNpcs={houseBuildCredit:2};}
 if(['boss','wild','guardian'].includes(source)){
  p.monsterScrolls=1;
  if(source==='boss')assert.equal(applyAction(w,artist,{action:'gm-boss-scroll',targetKey:artist.key},{now:NOW,actors:[artist],rng:()=>.7}).error,undefined);
  const r=applyAction(w,artist,{action:source==='boss'?'redeem-boss-scroll':'redeem-monster-scroll',media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:'Ink creature',wild:source==='wild',quad:true,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),sx:1,sy:1}},{now:NOW,actors:[artist],rng:()=>.7});
  assert.ok(r.monsterId,r.error);
  const m=w.monsters.find(v=>v.id===r.monsterId);
  assert.ok(m?.active&&m.paperBrain);key='paper:'+m.id;
 }
 // Both kinds of building are at the same known positive contact point.
 const house={id:'test-house',kind:'house',owner:'human',position:[lot.x,0,lot.z],rotation:0,hp:200,maxHp:200,gmHouse:true,house:{...GM_HOUSE_DEFAULT,width:6,height:6,depth:5}};
 w.structures=[house];
 return {w,house,key};
}
const center=[lot.x,.12,lot.z],origin=[lot.x,1,lot.z-5];
function projectile(key,kind){
 const f={id:'test-cast',kind:'projectile',owner:key,weapon:'jellybrella',origin:[...origin],direction:[0,0,1],range:10,radius:6,area:{mode:'area',center:[...center],visualCenter:[...center],radius:6,travel:5,range:10},damage:12,pvpDamage:5,charge:1,flightMs:300,createdAt:time,lastAt:time,expiresAt:time+5000,hits:[],hitTimes:{},pelletHits:{}};
 if(kind==='primary')Object.assign(f,{weapon:'ember-5',primaryHouse:{damage:20,bonus:0,tuningRatio:1}});
 if(kind==='giraffe')Object.assign(f,{kind:'giraffe',weapon:'giraffe',outHits:[],backHits:[],expiresAt:time+2300});
 return f;
}
for(const kind of ['primary','jelly','giraffe'])for(const source of ['human','npc','boss','wild','guardian'])test(kind+' contacts: '+source+' house permission',()=>{
 const {w,house,key}=fixture(source),before=structuredClone(house);
 const fx=projectile(key,kind);w.persistentAttacks=[fx];
 advanceCombatContacts(w,[],time+(kind==='giraffe'?850:400),()=>.5);
 assert.ok(fx.lastAt>time&&fx.expiresAt>fx.lastAt,'existing cast must remain active and advance');
 const allowed=source==='human'||source==='npc';
 if(allowed){assert.ok(house.hp<200,'positive player/NPC house damage control');assert.ok((w.cityDamage[lot.id]?.hp??CITY_MAX_HP)<CITY_MAX_HP,'positive city damage control');}
 else {assert.deepEqual(house,before,'no house HP or sign mutation');assert.deepEqual(w.cityDamage,{},'no city part or HP mutation');assert.ok(!(w.pendingArtworkVisualEvents||[]).some(v=>v.kind==='structure-hit'||v.kind==='structure-destroyed'),'no false house hit or collapse');}
});
