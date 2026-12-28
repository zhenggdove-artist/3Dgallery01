import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createInitialWorld,ensureProfile,applyAction,worldView,migrateWorld,tickWorld} from '../src/shared/temple-rules.js';
import {itemById,registerCustomWings,groundDropRoll,groundDropVisualKind} from '../src/shared/catalog.js';
import {playerStats} from '../src/shared/player-stats.js';
import {normalizePaintedHeadgear,grantPreviewMaskScroll,maskScoreBonuses,MASK_SCROLL_ITEM_ID} from '../src/shared/painted-headgear.js';
import {createHeadgear,attachHeadgear,disposeHeadgear} from '../src/reletter/headgear-model.js';
import {wearableResourceSnapshot,outfitTextureResources} from '../src/shared-render-resources.js';
import {totalCustomWingRates} from '../src/shared/custom-wings.js';
const now=1000000,actor={key:'guest:mask',name:'Mask test',color:'#abcdef',role:'fighter',position:[0,0,10]},mask={name:'Hand-painted face',strokes:[{tool:'brush',size:14,opacity:1,color:'#ff0033',points:[[.2,.2],[.5,.4],[.8,.2]]}]};
test('Production: authenticated fighter receives one authoritative head item using a real mask scroll, not paid wing credit',()=>{
 const world=createInitialWorld(now),profile=ensureProfile(world,actor.key,actor.name,actor.color,now,false),credits=profile.wingDesignCredits,inventory=profile.inventory.length;
 let result=applyAction(world,actor,{action:'create-preview-mask',mask},{now});
 assert.match(result.error,/No mask drawing scroll/);assert.equal(world.customWings.length,0);
 assert.match(applyAction(world,actor,{action:'create-preview-mask',mask},{now}).error,/No mask drawing scroll/);
 assert.equal(grantPreviewMaskScroll(profile),true);assert.equal(grantPreviewMaskScroll(profile),false);
 result=applyAction(world,actor,{action:'create-preview-mask',mask:{...mask,bonuses:{attack:99999},tier:5}},{now});
 assert.equal(result.error,undefined);assert.equal(profile.inventory.length,inventory+1);assert.equal(profile.equipment.head,result.personalMaskId);assert.equal(profile.wingDesignCredits,credits);
 const item=itemById(result.personalMaskId);assert.equal(item.slot,'head');assert.deepEqual(item.bonuses,maskScoreBonuses(0));assert.equal(profile.maskScrolls,0);assert.equal(result.drawingScore,0);assert.equal(item.tier,1);assert.equal(totalCustomWingRates(world.customWings),0);
 assert.equal(worldView(world,actor.key,now).customWings[0].id,item.id);
 const restored=migrateWorld(structuredClone(world),now+1);registerCustomWings(restored.customWings);assert.equal(itemById(item.id).name,mask.name);
 assert.equal(restored.profiles[actor.key].equipment.head,item.id);
});
test('reject malformed coordinates and oversized brush data',()=>{
 assert.throws(()=>normalizePaintedHeadgear({...mask,strokes:[{...mask.strokes[0],size:50.5}]},'id','owner',now),/brush/);
 assert.throws(()=>normalizePaintedHeadgear({...mask,name:'<bad>'},'id','owner',now),/name/);
 assert.throws(()=>normalizePaintedHeadgear({...mask,strokes:[{...mask.strokes[0],points:[[2,0]]}]},'id','owner',now),/coordinate/);
 assert.throws(()=>normalizePaintedHeadgear({...mask,strokes:[{...mask.strokes[0],points:Array(8193).fill([0,0])}]},'id','owner',now),/brush/);
});
test('painted mask is nonplanar with UVs, attached to head and shares immutable texture until final disposal',()=>{
 const saved=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)})})};
 try{
  const item=normalizePaintedHeadgear(mask,'painted-mask-test','owner',now),before=wearableResourceSnapshot().head.active,refs=outfitTextureResources.snapshot().references;
  const model=new T.Group(),head=new T.Bone(),top=new T.Bone();head.name='Head';top.name='HeadTop_End';top.position.y=.3;model.add(head);head.add(top);
  const equipped=attachHeadgear(T,model,item),preview=createHeadgear(T,item);assert.equal(equipped.parent,head);
  const a=equipped.children[0],b=preview.children[0],pos=a.geometry.attributes.position;
  assert.equal(pos.count,1681);assert.ok([...pos.array].every(Number.isFinite));assert.ok(a.geometry.attributes.uv.array.every(v=>v>=0&&v<=1));assert.ok(Math.max(...[...pos.array].filter((_,i)=>i%3===2))-Math.min(...[...pos.array].filter((_,i)=>i%3===2))>.4);
  assert.equal(a.material.map,b.material.map);assert.ok(a.material.map);let disposed=0;a.material.map.addEventListener('dispose',()=>disposed++);
  assert.equal(disposeHeadgear(equipped),true);assert.equal(disposed,0);assert.equal(disposeHeadgear(equipped),false);assert.equal(disposeHeadgear(preview),true);assert.equal(disposed,1);assert.equal(wearableResourceSnapshot().head.active,before);assert.equal(outfitTextureResources.snapshot().references,refs);
 }finally{globalThis.document=saved;}
});

test('preview scroll spawns through existing drop lane, is picked up once, then funds artwork based stats',()=>{
 const w=createInitialWorld(now),p=ensureProfile(w,actor.key,actor.name,actor.color,now,false);
 const drop=groundDropRoll(()=>.01,{}, {},true);
 assert.equal(drop.itemId,MASK_SCROLL_ITEM_ID);assert.equal(groundDropVisualKind(drop),'equipment');
 assert.notEqual(groundDropRoll(()=>.01).itemId,MASK_SCROLL_ITEM_ID);assert.notEqual(groundDropRoll(()=>.09,{}, {},true).itemId,MASK_SCROLL_ITEM_ID);
 w.groundDrops.push({...drop,id:'scroll',position:actor.position,expiresAt:now+10000});
 const before=p.inventory.length;const picked=applyAction(w,actor,{action:'pickup-drop',dropId:'scroll'},{now});
 assert.equal(picked.error,undefined);assert.equal(p.maskScrolls,1);assert.equal(p.inventory.length,before);
 assert.ok(applyAction(w,actor,{action:'pickup-drop',dropId:'scroll'},{now}).error);assert.equal(p.maskScrolls,1);
 const statsBefore=playerStats(w,p,now);
 const drawing={name:'careful face',strokes:Array.from({length:25},(_,j)=>({...mask.strokes[0],size:5+j,points:Array.from({length:81},(_,k)=>[k/80,j/25])})),evaluation:{version:2,trace:{steps:2000,strokes:25,activeMs:160000,slowMs:70000,fastMs:10000,short:10,long:10,length:3200,lengthSq:800000,changes:12,colorChanges:6,sizeChanges:6,erasures:3,undos:3,pauses:8,cellVisits:300},pixels:{coverage:.35,grid:14,balance:.9,hues:7,dominant:.25,edges:.1}}};
 const result=applyAction(w,actor,{action:'create-preview-mask',mask:drawing},{now});
 assert.equal(result.error,undefined);assert.ok(result.drawingScore>60);assert.equal(p.maskScrolls,0);assert.deepEqual(result.savedWing.bonuses,maskScoreBonuses(result.drawingScore));assert.ok(result.drawingComment);
 const stats=playerStats(w,p,now);assert.ok(stats.maxHp>statsBefore.maxHp);assert.ok(stats.attack>statsBefore.attack);assert.ok(stats.defense<statsBefore.defense);
 assert.ok(stats.speed>statsBefore.speed);assert.ok(stats.jump>statsBefore.jump);
 assert.match(applyAction(w,actor,{action:'create-preview-mask',mask:drawing},{now}).error,/No mask drawing scroll/);
});

test('production ground spawn uses the existing random drop lane and no free credit',()=>{
 const w=createInitialWorld(now),p=ensureProfile(w,actor.key,actor.name,actor.color,now,false);
 assert.equal(p.maskScrolls,0);w.nextGroundDropAt=now;
 tickWorld(w,{now,activeFighters:1,actors:[],rng:()=>.01,maskScrollDrops:true});
 const drop=w.groundDrops.find(d=>d.itemId===MASK_SCROLL_ITEM_ID);assert.ok(drop);
 const nearby={...actor,position:drop.position};assert.equal(applyAction(w,nearby,{action:'pickup-drop',dropId:drop.id},{now}).error,undefined);
 assert.equal(p.maskScrolls,1);const result=applyAction(w,nearby,{action:'create-preview-mask',mask},{now});assert.equal(result.error,undefined);assert.equal(p.maskScrolls,0);
});

test('mask layer indices are bounded and persist through existing equipment save and world migration',()=>{
 const strokes=[{...mask.strokes[0],layer:0},{...mask.strokes[0],layer:2,color:'#0000ff'},{...mask.strokes[0],layer:2,tool:'eraser'}];
 const w=createInitialWorld(now),p=ensureProfile(w,actor.key,actor.name,actor.color,now,false);grantPreviewMaskScroll(p);
 const result=applyAction(w,actor,{action:'create-preview-mask',mask:{...mask,strokes}},{now});assert.equal(result.error,undefined);
 assert.deepEqual(result.savedWing.strokes.map(s=>s.layer),[0,2,2]);
 assert.deepEqual(migrateWorld(structuredClone(w),now+1).customWings.find(x=>x.id===result.personalMaskId).strokes.map(s=>s.layer),[0,2,2]);
 for(const layer of [-1,6,1.5,'1',null])assert.throws(()=>normalizePaintedHeadgear({...mask,strokes:[{...mask.strokes[0],layer}]},'id','owner',now),/layer/);
 assert.equal(Object.hasOwn(normalizePaintedHeadgear(mask,'id','owner',now).strokes[0],'layer'),false);
});
