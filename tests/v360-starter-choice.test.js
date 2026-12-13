import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {STARTER_WEAPON_CHOICES,isStarterWeaponChoice,itemById,STARTER_LOADOUT} from '../src/shared/catalog.js';
import {createInitialWorld,ensureProfile,prepareStarterChoice,applyAction,worldProfileView} from '../src/shared/temple-rules.js';
const now=12_000_000;
const actor=key=>({key,name:'Visitor',color:'#abcdee',role:'fighter',position:[0,0,0]});
test('new characters enter unarmed, choose one existing weapon, and keep its UID on reconnect',()=>{
 const w=createInitialWorld(now),choices=STARTER_WEAPON_CHOICES.map(x=>x.id);
 assert.deepEqual(choices,['tide-2','white-cat','black-cat']);
 for(const id of choices){
  assert.equal(itemById(id).slot,'weapon');assert.equal(isStarterWeaponChoice(id),true);
  const p=ensureProfile(w,id,'Visitor','#abcdee',now,false,true);
  assert.equal(p.starterChoicePending,true);assert.equal(p.starterWeaponId,null);assert.equal(p.equipment.weapon,null);assert.deepEqual(p.inventory,[]);
  ensureProfile(w,id,'Visitor','#abcdee',now+1);
  assert.deepEqual(p.inventory,[]);assert.equal(worldProfileView(w,id,now).starterChoicePending,true);
  assert.ok(applyAction(w,actor(id),{action:'choose-starter',itemId:'saber-5'},{now}).error);
  assert.ok(applyAction(w,actor(id),{action:'attack'},{now}).error);
  assert.equal(applyAction(w,actor(id),{action:'choose-starter',itemId:id},{now}).starterSelected,id);
  assert.equal(p.starterChoicePending,false);assert.equal(p.starterWeaponId,id);assert.equal(p.equipment.weapon,id);assert.deepEqual(p.inventory,[id]);
  assert.equal(p.inventoryInstances.length,1);assert.equal(p.equippedInstanceIds.weapon,p.inventoryInstances[0].uid);
  const uid=p.inventoryInstances[0].uid;
  assert.equal(applyAction(w,actor(id),{action:'choose-starter',itemId:id},{now}).starterSelected,id);
  assert.ok(applyAction(w,actor(id),{action:'choose-starter',itemId:choices.find(x=>x!==id)},{now}).error);
  ensureProfile(w,id,'Visitor','#abcdee',now+2,false,true);
  assert.deepEqual(p.inventory,[id]);assert.equal(p.equipment.weapon,id);assert.equal(p.inventoryInstances[0].uid,uid);
 }
});
test('legacy clients and GM retain saved loadouts; retired choices are refused',()=>{
 const w=createInitialWorld(now);
 const p=ensureProfile(w,'legacy','Visitor','#abcdee',now);
 assert.equal(p.starterWeaponId,STARTER_LOADOUT.weapon);
 ensureProfile(w,'legacy','Visitor','#abcdee',now+1,false,true);
 assert.equal(p.starterChoicePending,false);assert.deepEqual(p.inventory,[STARTER_LOADOUT.weapon]);
 const gm=ensureProfile(w,'gm','Ely','#abcdee',now,true,true);
 assert.equal(gm.starterWeaponId,STARTER_LOADOUT.weapon);assert.equal(gm.starterChoicePending,true);
 const pending=ensureProfile(w,'retired','Visitor','#abcdee',now,false,true);
 w.delistedShopItems={'black-cat':now};
 assert.ok(applyAction(w,actor('retired'),{action:'choose-starter',itemId:'black-cat'},{now}).error);assert.deepEqual(pending.inventory,[]);
});
test('picker appears only after world entry and uses canonical descriptions and shared PNGs',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const html=read('index.html'),main=read('src/main.js'),picker=read('src/starter-weapon-window.js'),worker=read('cloudflare/worker.js');
 assert.ok(html.includes('id="starter-weapon-dialog"'));assert.doesNotMatch(html,/id="(?:guest|player)-starter-weapon"/);
 assert.match(main,/roomSceneReady=true;starterWindow.sync\(\)/);
 assert.match(picker,/itemPreviewUrl\(item\)/);assert.match(picker,/explainWeapon\(effective\)/);
 assert.match(worker,/if\(pendingStarter\)prepareStarterChoice\(profile\)/);
});

test('starter modal shares Collect static Zalgo strips with no separate render loop',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const modal=read('index.html').split('id="starter-weapon-dialog"')[1].split('</dialog>')[0];
 for(const side of ['top','right','bottom','left'])assert.ok(modal.includes('collect-zalgo-'+side));
 const css=read('wanted-list.css');assert.ok(css.includes('#starter-weapon-dialog .collect-zalgo'));assert.ok(css.includes('collect-zalgo-h.svg'));assert.ok(css.includes('collect-zalgo-v.svg'));
 assert.ok(read('fidelity-ui.css').includes('#starter-weapon-dialog:not([open]) .collect-zalgo{display:none}'));
 assert.doesNotMatch(read('src/starter-weapon-window.js'),/requestAnimationFrame|setInterval|mountWantedFrame/);
});

test('V361 existing player and GM get a one-time picker without resetting saved gear',()=>{
 const w=createInitialWorld(now);
 const old=ensureProfile(w,'old','Visitor','#abcdee',now);const oldUid=old.inventoryInstances[0].uid;
 prepareStarterChoice(old);assert.equal(old.starterChoicePending,true);assert.equal(old.equipment.weapon,STARTER_LOADOUT.weapon);
 assert.equal(applyAction(w,actor('old'),{action:'choose-starter',itemId:'tide-2'},{now}).starterSelected,'tide-2');
 assert.deepEqual(old.inventory,[STARTER_LOADOUT.weapon,'tide-2']);assert.equal(old.inventoryInstances[0].uid,oldUid);assert.equal(old.starterWeaponId,STARTER_LOADOUT.weapon);
 prepareStarterChoice(old);assert.equal(old.starterChoicePending,false);
 const gm=ensureProfile(w,'gm2','Ely','#abcdee',now,true);const before=gm.inventoryInstances.map(x=>x.uid);prepareStarterChoice(gm);
 assert.equal(gm.starterChoicePending,true);assert.equal(applyAction(w,{...actor('gm2'),admin:true},{action:'choose-starter',itemId:'black-cat'},{now}).starterSelected,'black-cat');assert.deepEqual(gm.inventoryInstances.map(x=>x.uid),before);
 const keep=ensureProfile(w,'keep','Visitor','#abcdee',now);prepareStarterChoice(keep);assert.equal(applyAction(w,actor('keep'),{action:'choose-starter',itemId:'keep-current'},{now}).starterSelected,'keep-current');assert.deepEqual(keep.inventory,[STARTER_LOADOUT.weapon]);
 const previouslyChosen=ensureProfile(w,'v360','Visitor','#abcdee',now,false,true);applyAction(w,actor('v360'),{action:'choose-starter',itemId:'white-cat'},{now});delete previouslyChosen.starterSelectionId;prepareStarterChoice(previouslyChosen);assert.equal(previouslyChosen.starterChoicePending,false);assert.equal(previouslyChosen.starterSelectionId,'white-cat');
});
