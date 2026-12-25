import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ITEMS,SHOP_ITEMS,COMFORT_ITEMS,WELCOME_RESTORATIVES,CONSUMABLE_QUICK_SLOTS,itemById,inventoryCapacity} from '../src/shared/catalog.js';
import {createInitialWorld,ensureProfile,grantWelcomeRestoratives,applyAction,worldProfileView} from '../src/shared/temple-rules.js';
import {comfortCashImage} from '../src/comfort-cash-art.js';

const now=1000000;
const actor={key:'player',name:'player',color:'#123456',role:'fighter',position:[0,0,0]};
const counts=profile=>WELCOME_RESTORATIVES.map(id=>profile.inventory.filter(x=>x===id).length);
test('canonical four percentage restores, old 30% health and regular loot unchanged',()=>{
 assert.equal(CONSUMABLE_QUICK_SLOTS,3);
 assert.deepEqual(WELCOME_RESTORATIVES.map(id=>[itemById(id).healFraction??null,itemById(id).manaFraction??null]),[[.5,null],[1,null],[null,.5],[null,1]]);
 assert.equal(new Set(WELCOME_RESTORATIVES).size,4);
 assert.equal(itemById('comfort-dollar-20').healFraction,.30);
 assert.equal(COMFORT_ITEMS.length,3);
 for(const id of ['comfort-health-50','comfort-mana-100']){
  assert.ok(ITEMS.some(i=>i.id===id));assert.ok(!SHOP_ITEMS.some(i=>i.id===id));
 }
 assert.match(decodeURIComponent(comfortCashImage(itemById('comfort-health-50'))),/HP 50%/);
 assert.match(decodeURIComponent(comfortCashImage(itemById('comfort-mana-100'))),/MP 100%/);
});
test('welcome grants exactly 50 physical instances per item for new/existing and guest profiles; reload marker preserves edits',()=>{
 for(const key of ['player','guest:existing','firebase:existing']){
  const world=createInitialWorld(now),p=ensureProfile(world,key,'Pilgrim','#123456',now);
  if(key!=='player'){p.inventory.push('comfort-dollar-50');ensureProfile(world,key,null,null,now);}
  const prior=[...p.inventory],uids=p.inventoryInstances.map(r=>r.uid);
  const initial=counts(p);
  assert.equal(grantWelcomeRestoratives(p),true);
  assert.deepEqual(counts(p),initial.map(n=>n+50));assert.deepEqual(p.quickSlots,WELCOME_RESTORATIVES.slice(0,3));
  assert.deepEqual(p.inventory.slice(0,prior.length),prior);
  assert.deepEqual(p.inventoryInstances.slice(0,uids.length).map(r=>r.uid),uids);
  assert.equal(new Set(p.inventoryInstances.map(r=>r.uid)).size,p.inventory.length);
  p.quickSlots[0]=null;
  world.profiles[key]=JSON.parse(JSON.stringify(p));
  const restored=ensureProfile(world,key,null,null,now+1000);
  assert.equal(grantWelcomeRestoratives(restored),false);
  assert.deepEqual(counts(restored),initial.map(n=>n+50));assert.equal(restored.quickSlots[0],null);
 }
});
test('full bag grants all 200 while preserving preexisting capacity and physical identity; ambient NPC excluded',()=>{
 const world=createInitialWorld(now),p=ensureProfile(world,'player','Pilgrim','#123456',now);
 p.inventory.push(...Array(inventoryCapacity(p)-p.inventory.length).fill('comfort-dollar-20'));
 ensureProfile(world,'player',null,null,now);
 const original=p.inventoryInstances.map(x=>x.uid),before=p.inventory.length;
 assert.equal(grantWelcomeRestoratives(p),true);
 assert.equal(p.inventory.length,before+200);
 assert.deepEqual(p.inventoryInstances.slice(0,before).map(x=>x.uid),original);
 assert.deepEqual(counts(p),[50,50,50,50]);
 const npc=ensureProfile(world,'ambient-npc:fixture','NPC','#123456',now);npc.ambientNpc=true;
 assert.equal(grantWelcomeRestoratives(npc),false);
});
test('three quickslots support all four items through BAG assignment; exact percent recovery and consume one',()=>{
 const world=createInitialWorld(now),p=ensureProfile(world,actor.key,actor.name,actor.color,now);
 grantWelcomeRestoratives(p);
 for(let i=0;i<4;i++){
  const time=now+(i+1)*5000,slot=Math.min(i,2);
  if(i===3)assert.ok(!applyAction(world,actor,{action:'assign-consumable',slot,itemId:WELCOME_RESTORATIVES[i]},{now:time}).error);
  p.hp=1;p.mana=0;p.manaAt=time;p.restorativeCooldowns={health:0,mana:0};
  const result=applyAction(world,actor,{action:'use-consumable',slot},{now:time});
  assert.ok(!result.error,result.error);
  const item=itemById(WELCOME_RESTORATIVES[i]);
  if(item.healFraction!==undefined)assert.equal(p.hp,Math.min(p.maxHp,1+Math.ceil(p.maxHp*item.healFraction)));
  else assert.equal(p.mana,Math.ceil(p.maxMana*item.manaFraction));
  assert.equal(result.remaining,49);
 }
 assert.ok(applyAction(world,actor,{action:'assign-consumable',slot:3,itemId:WELCOME_RESTORATIVES[0]},{now:now+30000}).error);
 assert.ok(!applyAction(world,actor,{action:'assign-consumable',slot:2,itemId:WELCOME_RESTORATIVES[0]},{now:now+30000}).error);
 assert.equal(p.quickSlots[2],WELCOME_RESTORATIVES[0]);
});
test('production authenticated join grants inside persisted transaction, all HUD/bag/keyboard lanes restore three slots',()=>{
 const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const worker=file('cloudflare/worker.js');
 assert.match(worker,/grantWelcomeRestoratives\(profile\)[\s\S]*?this\.ctx\.storage\.transactionSync\(\(\)=>\{\s*this\.save\(world\)/);
 assert.match(file('src/ui.js'),/Digit\[123\]/);
 assert.match(file('src/main.js'),/slot>2\|\|pendingQuickUses/);
 assert.match(file('index.html'),/data-quick-use="2"/);
 assert.doesNotMatch(file('index.html'),/data-quick-use="3"/);
 assert.match(file('src/bag-view.js'),/length:CONSUMABLE_QUICK_SLOTS/);
 assert.match(file('src/control-layout.js'),/\(r\.w-8\)\/3/);
 assert.match(file('sketch-hud.css'),/3 \* var\(--comfort-slot-size\) \+ 8px/);
});

test('welcome supplies never enable keep-current for new profiles before choosing a weapon',()=>{
 const world=createInitialWorld(now);
 const p=ensureProfile(world,actor.key,actor.name,actor.color,now,false,true);
 grantWelcomeRestoratives(p);
 assert.equal(p.inventory.length,200);
 const invalid=applyAction(world,actor,{action:'choose-starter',itemId:'keep-current'},{now:now+10});
 assert.ok(invalid.error);assert.equal(p.starterChoicePending,true);
 const selected=applyAction(world,actor,{action:'choose-starter',itemId:'black-cat'},{now:now+20});
 assert.equal(selected.starterSelected,'black-cat');
 assert.equal(p.inventory.length,201);assert.deepEqual(counts(p),[50,50,50,50]);
});

test('returning account with previously equipped weapon can still keep it after one-time grants',()=>{
 const world=createInitialWorld(now),p=ensureProfile(world,actor.key,actor.name,actor.color,now);
 const previous=p.equipment.weapon,previousUid=p.equippedInstanceIds.weapon;
 p.starterChoicePending=true;p.starterSelectionId=null;
 grantWelcomeRestoratives(p);
 const retained=applyAction(world,actor,{action:'choose-starter',itemId:'keep-current'},{now:now+20});
 assert.equal(retained.starterSelected,'keep-current');assert.equal(p.starterChoicePending,false);
 assert.equal(p.equipment.weapon,previous);assert.equal(p.equippedInstanceIds.weapon,previousUid);
 assert.deepEqual(counts(p),[50,50,50,50]);
});

test('migrating a four-slot profile keeps first three custom assignments and every inventory instance',()=>{
 const world=createInitialWorld(now),p=ensureProfile(world,actor.key,actor.name,actor.color,now);
 grantWelcomeRestoratives(p);
 p.quickSlots=['comfort-mana-100',null,'comfort-dollar-100','comfort-dollar-50'];
 const inventory=[...p.inventory],uids=p.inventoryInstances.map(x=>x.uid);
 assert.deepEqual(worldProfileView(world,actor.key).quickSlots,['comfort-mana-100',null,'comfort-dollar-100']);
 const restored=ensureProfile(world,actor.key,null,null,now+1000);
 assert.equal(grantWelcomeRestoratives(restored),false);
 assert.deepEqual(restored.quickSlots,['comfort-mana-100',null,'comfort-dollar-100']);
 assert.deepEqual(restored.inventory,inventory);assert.deepEqual(restored.inventoryInstances.map(x=>x.uid),uids);
 assert.deepEqual(counts(restored),[50,50,50,50]);
});
