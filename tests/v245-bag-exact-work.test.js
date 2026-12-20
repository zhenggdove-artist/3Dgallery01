import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('wallet-only combat snapshots do not rebuild BAG; SHOP still updates affordability',()=>{
 const ui=read('src/ui.js');
 const code=ui.slice(ui.indexOf('export function inventoryPanelSignature'),ui.indexOf('\n\nexport class TempleUI')).replace('export function','function');
 const signature=new Function(code+'\nreturn inventoryPanelSignature;')();
 const p={inventory:['a'],equipment:{weapon:'a'},wallet:1,inventoryInstances:[{uid:'x',itemId:'a',shopTier:1}]};
 assert.equal(signature(p,'bag'),signature({...p,wallet:900},'bag'));
 assert.notEqual(signature(p,'shop'),signature({...p,wallet:900},'shop'));
 assert.notEqual(signature(p,'bag'),signature({...p,inventory:['b']},'bag'));
 assert.notEqual(signature(p,'bag'),signature({...p,equipment:{weapon:'b'}},'bag'));
 const withGuard={...p,guards:[{id:'ink',name:'Ink',media:'a',level:7,xp:100,equipped:true}]};
 assert.equal(signature(withGuard,'bag'),signature({...withGuard,guards:[{...withGuard.guards[0],xp:250}]},'bag'),'XP-only change does not rebuild BAG');
 assert.notEqual(signature(withGuard,'bag'),signature({...withGuard,guards:[{...withGuard.guards[0],level:8}]},'bag'),'level change refreshes BAG');
 assert.match(ui,/inventoryPanelSignature\(world.profile,this.panelName\)/);
 assert.match(ui,/inventoryPanelSignature\(this.world\?\.profile,this.panelName\)/);
});
test('BAG sort keys retain previous order and avoid repeated work for large stacks',()=>{
 const bag=read('src/bag-view.js'),start=bag.indexOf(" if(ui.bagSort!=='manual'){");
 const block=bag.slice(start,bag.indexOf('\n body=',start));
 const run=new Function('ui','grouped','profile','listing',block);
 const ranks={common:1,uncommon:2,rare:3,relic:4,epic:5};
 const rows=Array.from({length:80},(_,i)=>({item:{rarity:['common','rare','epic'][i%3]},indices:[i,i+80],index:i}));
 const profile={inventoryInstances:Array.from({length:160},(_,i)=>({acquiredAt:i%8}))};
 for(const mode of ['recent','quality','manual']){
  const prev=rows.map(x=>({...x})),next=rows.map(x=>({...x}));
  if(mode!=='manual')prev.sort((a,b)=>(mode==='quality'?(ranks[b.item.rarity]||1)-(ranks[a.item.rarity]||1):0)||Math.max(...b.indices.map(i=>profile.inventoryInstances?.[i]?.acquiredAt??i))-Math.max(...a.indices.map(i=>profile.inventoryInstances?.[i]?.acquiredAt??i))||b.index-a.index);
  const ui={bagSort:mode,bagReorderGroups:null};run(ui,next,profile,false);assert.deepEqual(next.map(x=>x.index),prev.map(x=>x.index));assert.equal(ui.bagReorderGroups,next);const listingUi={bagSort:mode,bagReorderGroups:null};run(listingUi,next,profile,true);assert.equal(listingUi.bagReorderGroups,null);
 }
 const large=[{item:{rarity:'common'},indices:Array.from({length:200000},(_,i)=>i),index:0}];
 run({bagSort:'recent'},large,{inventoryInstances:[]});assert.equal(large[0].sortRecent,199999);
});

test('V339 BAG shows all weapons in one category and migrates legacy tabs',()=>{
 const bag=read('src/bag-view.js');
 const start=bag.indexOf('const tabs='),end=bag.indexOf('// An explicit three-way choice',start);
 const {bagTabRows,selectBagCategory}=new Function(bag.slice(start,end).replaceAll('export function','function')+';return {bagTabRows,selectBagCategory};')();
 for(const tab of ['all','equipment','weapons','near','mid','far','head','outfit','wings','shields','comfort']){
  const ids=bagTabRows(tab).flat().map(([id])=>id);
  assert.ok(ids.includes('weapons'));
  for(const range of ['near','mid','far'])assert.ok(!ids.includes(range));
 }
 const ui={bagWeaponTab:'far'};assert.equal(selectBagCategory(ui,'weapons'),'weapons');
 for(const range of ['near','mid','far'])assert.equal(selectBagCategory(ui,range),'weapons');
 assert.equal(selectBagCategory(ui,'head'),'head');
 assert.match(bag,/weapons:\['weapon'\]/);
 assert.doesNotMatch(bag,/weaponClass\(i\)===tab/);
});
