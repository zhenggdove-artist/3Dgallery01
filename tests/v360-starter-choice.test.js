import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {STARTER_WEAPON_CHOICES,isStarterWeaponChoice,itemById,STARTER_LOADOUT} from '../src/shared/catalog.js';
import {createInitialWorld,ensureProfile} from '../src/shared/temple-rules.js';
const now=12_000_000;
test('each chosen starter is an existing weapon, granted once and equipped authoritatively',()=>{
 const w=createInitialWorld(now),choices=STARTER_WEAPON_CHOICES.map(x=>x.id);
 assert.deepEqual(choices,['tide-2','white-cat','black-cat']);
 for(const id of choices){
  assert.equal(itemById(id).slot,'weapon');assert.equal(isStarterWeaponChoice(id),true);
  const p=ensureProfile(w,id,'Visitor','#abcdee',now,false,id);
  assert.equal(p.starterWeaponId,id);assert.equal(p.equipment.weapon,id);assert.deepEqual(p.inventory,[id]);
  assert.equal(p.inventoryInstances.length,1);assert.equal(p.equippedInstanceIds.weapon,p.inventoryInstances[0].uid);
  const uid=p.inventoryInstances[0].uid;
  ensureProfile(w,id,'Visitor','#abcdee',now+1,false,choices.find(x=>x!==id));
  assert.deepEqual(p.inventory,[id]);assert.equal(p.equipment.weapon,id);assert.equal(p.inventoryInstances[0].uid,uid);
 }
});
test('legacy clients and GM remain compatible; unknown IDs cannot become starters',()=>{
 const w=createInitialWorld(now);
 for(const id of [undefined,'saber-5','__proto__',{}]){
  assert.equal(isStarterWeaponChoice(id),false);
  const p=ensureProfile(w,'legacy'+String(id),'Visitor','#abcdee',now,false,id);
  assert.equal(p.starterWeaponId,STARTER_LOADOUT.weapon);
 }
 const gm=ensureProfile(w,'gm','Ely','#abcdee',now,true,'black-cat');
 assert.equal(gm.starterWeaponId,STARTER_LOADOUT.weapon);assert.equal(gm.equipment.weapon,STARTER_LOADOUT.weapon);
});
test('both entry routes expose the same catalog choices and Worker rejects unavailable choices',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const html=read('index.html'),ui=read('src/ui.js'),network=read('src/network.js'),worker=read('cloudflare/worker.js');
 for(const id of ['guest-starter-weapon','player-starter-weapon'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(ui,/STARTER_WEAPON_CHOICES.map/);assert.match(ui,/starterWindow.hidden=existing/);
 assert.match(network,/starterWeaponChoiceV360!==true/);
 assert.match(worker,/!existing&&!admin\?body.starterWeaponId/);
 assert.match(worker,/!isStarterWeaponChoice\(starterChoice\)\|\|isDelisted\(world,starterChoice\)/);
});
