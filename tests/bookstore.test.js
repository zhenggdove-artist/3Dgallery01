import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,migrateWorld,ensureProfile,applyAction,canPlaceBookstore} from '../src/shared/temple-rules.js';
import {gmHouseBlocked} from '../src/shared/arena.js';
test('GM bookstore permissions, collision, damage and removal',()=>{
 let now=19000000;
 const world=createInitialWorld(now);
 const gm={key:'gm',name:'GM',role:'fighter',admin:true,position:[75,0,0],color:'#ffffff'};
 const player={...gm,admin:false,key:'visitor'};
 for(const a of [gm,player])ensureProfile(world,a.key,a.name,a.color,now,a.admin);
 const act=(actor,body)=>applyAction(world,actor,body,{now:now+=1500,actors:[gm,player],rng:()=>.5});
 const position=[80,0,0],rotation=Math.PI/4;
 const create={action:'gm-create-house',bookstore:true,position,rotation};
 assert.ok(act(player,create).error);
 assert.ok(canPlaceBookstore(world,gm.position,position,[gm],rotation));
 const result=act(gm,create),s=result.structure;
 assert.ok(s?.house.bookstore,result.error);
 assert.ok(act(gm,create).error);
 const target={structureId:s.id};
 assert.ok(gmHouseBlocked(world.structures,80,0,0));
 assert.ok(gmHouseBlocked(world.structures,80,0,5));
 assert.ok(!gmHouseBlocked(world.structures,80,0,6.55));
 assert.ok(!gmHouseBlocked(world.structures,75,0,0));
 assert.ok(act(player,{action:'destroy',...target}).error);
 assert.ok(act(gm,{action:'destroy',...target}).error);
 assert.ok(act(player,{action:'remove-structure',...target}).error);
 assert.equal(s.hp,s.maxHp);
 assert.ok(!act(gm,{action:'gm-delete-house',...target}).error);
 assert.ok(!gmHouseBlocked(world.structures,80,0,0));
});
test('bookstores share one bake and release after final removal',async t=>{
 const {createGmHouseMesh,disposeGmHouseMesh,animateBookBurst}=await import('../src/build-style.js');
 const {bookstoreSpec}=await import('../src/shared/arena.js');
 const original=globalThis.document;
 t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original;});
 let canvases=0;
 const ctx={fillRect(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},fill(){},createRadialGradient(){return {addColorStop(){}};}};
 globalThis.document={createElement(){canvases++;return {getContext:()=>ctx};}};
 const shops=Array.from({length:64},()=>createGmHouseMesh({...bookstoreSpec(),bookstore:true}));
 const {geometry,material}=shops[0].children[0];
 geometry.computeBoundingBox();
 assert.ok(geometry.index.count>36&&geometry.index.count<=3600);
 for(const attr of Object.values(geometry.attributes))assert.ok(attr.array.every(Number.isFinite));
 assert.ok(geometry.boundingBox.max.y<=.501&&geometry.boundingBox.min.y>=-.501);
 assert.ok(geometry.boundingBox.max.z<=.501&&geometry.boundingBox.min.z>=-.501);
 let released=0;
 for(const item of [geometry,material,material.map])item.addEventListener('dispose',()=>released++);
 assert.equal(canvases,1);
 for(const shop of shops){
  assert.equal(shop.children[0].geometry,geometry);
  assert.equal(shop.children[0].material,material);
 }
 const last=shops.pop();
 for(const shop of shops){disposeGmHouseMesh(shop);disposeGmHouseMesh(shop);}
 assert.equal(released,0);
 animateBookBurst(last,{start:100},100);assert.equal(last.bookBurst.count,3);assert.ok(material.color.r>1);
 animateBookBurst(last,null,1500);assert.equal(last.bookBurst.visible,false);assert.equal(material.color.r,1);
 disposeGmHouseMesh(last);assert.equal(released,3);
 assert.equal(material.map.image.width,0);
});
test('a stored V412 shop gets a matching roof and collision exactly once',()=>{
 const w=createInitialWorld();
 delete w.ggBookstoreV2;
 w.structures.push({id:'old-shop',kind:'house',gmHouse:true,position:[80,0,0],hp:240,house:{bookstore:true,width:5.1,depth:4.25,height:2.96,floors:1}});
 migrateWorld(w);
 const revision=w.revision;
 assert.ok(gmHouseBlocked(w.structures,80,0,5));
 migrateWorld(w);
 assert.equal(w.revision,revision);
});
test('retain earliest bookstore across migration, preserving other houses',()=>{
 const w=createInitialWorld();delete w.ggOriginalShop;
 const house={bookstore:true,floors:3,height:6.4,width:5.1,depth:4.25};
 const base={kind:'house',gmHouse:true,hp:240,house,position:[80,0,0]};
 w.structures=[{...base,id:'new',createdAt:2},{...base,id:'old',createdAt:1},{...base,id:'regular',house:{...house,bookstore:false}}];
 migrateWorld(w);assert.deepEqual(w.structures.map(s=>s.id),['old','regular']);
});
