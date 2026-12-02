import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {previewImmediateBuildingDamage} from '../src/shared/temple-rules.js';
import {ITEMS} from '../src/shared/catalog.js';
import {CITY_LOTS,CITY_MAX_HP} from '../src/shared/city-layout.js';
import {fusionRecordAt,createFusionRecordReader} from '../src/shared/fusion-instances.js';
import {NumberedWeaponEffects} from '../src/numbered-weapon-effects.js';

test('local contact prediction matches V245 deep-copy results, including frozen source records',async()=>{
 const url=new URL('../src/shared/temple-rules.js',import.meta.url);
 const source=readFileSync(url,'utf8');
 const original=source.replace('const copy={structures:[...(world.structures||[])],cityDamage:Object.create(world.cityDamage||null)};\n buildingPreviewCopies.set(copy,new WeakMap());','const copy={structures:clone(world.structures||[]),cityDamage:clone(world.cityDamage||{})};');
 assert.notEqual(original,source);
 const absolute=original.replace(/(from\s+['"])(\.{1,2}\/[^'"]+)(['"])/g,(_,a,p,b)=>a+new URL(p,url).href+b);
 const legacy=(await import('data:text/javascript;base64,'+Buffer.from(absolute).toString('base64'))).previewImmediateBuildingDamage;
 const lot=CITY_LOTS[0],weapon=ITEMS.find(i=>i.family==='saber'&&i.slot==='weapon');
 assert.ok(weapon);
 const world={profile:{stats:{attack:10},fusion:{}},structures:[
  {id:'test-house',kind:'house',owner:'test',hp:220,maxHp:220,position:[lot.x+8,0,lot.z],rotation:.3,variant:0,signDamage:{'blade-0':10}},
  {id:'test-cube',kind:'cube',owner:'test',hp:10,position:[lot.x+4,0,lot.z]}],
  cityDamage:{[lot.id]:{hp:CITY_MAX_HP,maxHp:CITY_MAX_HP,parts:{masonry:50}}}};
 const before=structuredClone(world);
 const freeze=o=>{if(o&&typeof o==='object'){for(const v of Object.values(o))freeze(v);Object.freeze(o);}return o;};
 freeze(world);
 const comparable=rows=>rows.map(({id,...row})=>row);
 const casts=[
  {origin:[lot.x-12,1,lot.z],direction:[1,0,0],range:35,radius:1,damage:80},
  {origin:[lot.x+8,1,lot.z-12],direction:[0,0,1],range:30,radius:1,damage:80},
  {origin:[lot.x,1,lot.z],direction:[1,0,0],range:18,radius:18,damage:80,ultimate:true,area:{mode:'area',center:[lot.x,1,lot.z],radius:18}},
  {origin:[0,1,0],direction:[0,0,1],range:2,radius:.2,damage:10}
 ];
 let hitCount=0;
 for(const data of casts){
  const expected=comparable(legacy(world,weapon,data,123456));
  const actual=comparable(previewImmediateBuildingDamage(world,weapon,data,123456));
  assert.deepEqual(actual,expected);hitCount+=actual.length;
 }
 assert.ok(hitCount>0);assert.deepEqual(world,before);
 // Unrelated archive records must not even be enumerated by the preview.
 const noScan={...world,cityDamage:new Proxy(world.cityDamage,{ownKeys(){throw Error('unrelated archive enumerated');}})};
 assert.deepEqual(comparable(previewImmediateBuildingDamage(noScan,weapon,casts[2],123456)),comparable(legacy(world,weapon,casts[2],123456)));
});

test('BAG indexed reader is identical for detached, aliased, migrated and virgin UID records',()=>{
 for(const migrated of [false,true])for(const mode of [0,1,2,3,4]){
  const projected={layer:3,bonus:10,weaponAffixes:[{id:'x'}]};
  const inventory=Array.from({length:400},(_,i)=>i%3===0?'a':'b');
  const inventoryInstances=inventory.map((itemId,i)=>({itemId,uid:'uid-'+i}));
  const fusionByInstance={};
  for(let i=0;i<inventory.length;i++)if(i%5!==0)fusionByInstance['uid-'+i]={weaponAffixes:[]};
  if(mode===1)fusionByInstance['uid-3']=projected;
  if(mode===2)fusionByInstance['uid-0']={weaponAffixes:[]};
  if(mode===3)fusionByInstance['uid-0']={layer:1};
  if(mode===4){fusionByInstance['uid-0']=projected;fusionByInstance['uid-3']=projected;}
  const profile={inventory,inventoryInstances,fusionByInstance,fusionIdentityMigrated:migrated,fusion:{a:projected,b:{layer:2}},equipment:{weapon:'a'},equippedInstanceIds:mode%2?{weapon:'uid-3'}:{}};
  const read=createFusionRecordReader(profile);
  for(let i=0;i<inventory.length;i++)assert.deepEqual(read(i),fusionRecordAt(profile,i));
 }
});

test('expired numbered effect never updates or creates a final invisible wave',()=>{
 const fx=Object.create(NumberedWeaponEffects.prototype);
 const expired={spec:{number:33},age:3.29,duration:3.3,channel:false,waves:[]};
 fx.active=[expired];let removed=0;
 fx.updateClamWaves=()=>{throw Error('expired wave updated');};
 fx.remove=e=>{assert.equal(e,expired);removed++;fx.active=[];};
 fx.update(.02);assert.equal(removed,1);assert.equal(fx.active.length,0);
 assert.equal(fx.failedEffects,undefined);
});
