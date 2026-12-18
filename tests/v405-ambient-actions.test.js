import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,tickWorld,migrateWorld} from '../src/shared/temple-rules.js';
import {prepareAmbientNpcs,ambientActors,attachAmbientProfiles,detachAmbientProfiles,stepAmbientNpcs} from '../cloudflare/ambient-npcs.js';
const start=1e7;
test('room cadence exercises real casts, city damage, paint, pickup, flight, sale, chat and rotation',()=>{
 let n=123456;
 const r=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const w=createInitialWorld(start),seen=new Set(),held=new Map();
 let prior=new Set(),speaker;
 for(let now=start;now<start+300000;now+=500){
  prepareAmbientNpcs(w,true,now,[],r);
  const list=w.ambientNpcs.agents;
  assert.ok(list.length>=5&&list.length<=10);
  if(prior.size&&list.some(a=>!prior.has(a.key)))seen.add('join');
  if(list.length<prior.size)seen.add('leave');
  prior=new Set(list.map(a=>a.key));
  attachAmbientProfiles(w);
  const actors=ambientActors(w),out=stepAmbientNpcs(w,actors,now,r);
  assert.ok(out.attacks.length<=2);
  for(const event of out.attacks){
   if(event.ultimate){
    assert.ok(now>=held.get(event.owner));
    seen.add('skill');
   }else seen.add('normal');
  }
  for(const a of list){
   if(a.cast)held.set(a.key,a.cast.ready);
   if(a.holding&&w.artworks[a.artId]?.holder===a.key)seen.add('pickup');
   assert.equal(a.profile.wallet,0);
  }
  if(out.chat){
   assert.match(out.chat.name,/^[a-z0-9_. ]+$/i);
   assert.ok(prior.has(out.chat.profileKey));
   if(speaker&&speaker!==out.chat.profileKey)seen.add('reply');
   speaker=out.chat.profileKey;
  }
  if(out.throwEvent){assert.ok(w.pendingArtworkFlights.some(f=>f.event.id===out.throwEvent.id));seen.add('throw');}
  tickWorld(w,{actors,now,rng:r,activeFighters:1,alreadyMigrated:true});
  detachAmbientProfiles(w);assert.deepEqual(Object.keys(w.profiles),[]);
 }
 assert.ok(w.lastCollectorSale?.buyer.startsWith('ambient-npc:'));
 assert.ok(Object.keys(w.cityDamage).length&&Object.keys(w.wallPaint).length);
 for(const action of ['normal','skill','pickup','throw','join','leave','reply'])assert.ok(seen.has(action),action);
});
test('room migration preserves a live carry, shutdown frees the artwork',()=>{
 const w=createInitialWorld(start);
 prepareAmbientNpcs(w,true,start,[],()=>.5);
 const a=w.ambientNpcs.agents[0];
 a.holding=true;a.artId='custom-one';
 w.customArtworks=[{id:a.artId,position:[60,0,0]}];
 w.artworks[a.artId]={holder:a.key,availableAt:0};
 migrateWorld(w,start+500);
 assert.equal(w.artworks[a.artId].holder,a.key);
 prepareAmbientNpcs(w,false,start+1000);
 assert.equal(w.artworks[a.artId].holder,null);
});
