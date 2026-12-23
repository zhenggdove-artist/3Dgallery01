import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createInitialWorld,ensureProfile,applyAction,worldView,migrateWorld} from '../src/shared/temple-rules.js';
import {itemById,registerCustomWings} from '../src/shared/catalog.js';
import {normalizePaintedHeadgear} from '../src/shared/painted-headgear.js';
import {createHeadgear,attachHeadgear,disposeHeadgear} from '../src/reletter/headgear-model.js';
import {wearableResourceSnapshot,outfitTextureResources} from '../src/shared-render-resources.js';
import {totalCustomWingRates} from '../src/shared/custom-wings.js';
const now=1000000,actor={key:'guest:mask',name:'Mask test',color:'#abcdef',role:'fighter',position:[0,0,10]},mask={name:'Hand-painted face',strokes:[{tool:'brush',size:14,opacity:1,color:'#ff0033',points:[[.2,.2],[.5,.4],[.8,.2]]}]};
test('preview only: authenticated fighter receives one authoritative cosmetic head item, not a wing or a paid credit change',()=>{
 const world=createInitialWorld(now),profile=ensureProfile(world,actor.key,actor.name,actor.color,now,false),credits=profile.wingDesignCredits,inventory=profile.inventory.length;
 let result=applyAction(world,actor,{action:'create-preview-mask',mask},{now});
 assert.match(result.error,/preview-only/);assert.equal(world.customWings.length,0);
 result=applyAction(world,actor,{action:'create-preview-mask',mask:{...mask,bonuses:{attack:99999},tier:5}},{now,previewMask:true});
 assert.equal(result.error,undefined);assert.equal(profile.inventory.length,inventory+1);assert.equal(profile.equipment.head,result.personalMaskId);assert.equal(profile.wingDesignCredits,credits);
 const item=itemById(result.personalMaskId);assert.equal(item.slot,'head');assert.deepEqual(item.bonuses,{});assert.equal(item.tier,1);assert.equal(totalCustomWingRates(world.customWings),0);
 assert.equal(worldView(world,actor.key,now).customWings[0].id,item.id);
 const restored=migrateWorld(structuredClone(world),now+1);registerCustomWings(restored.customWings);assert.equal(itemById(item.id).name,mask.name);
 assert.equal(restored.profiles[actor.key].equipment.head,item.id);
});
test('reject malformed coordinates and oversized brush data',()=>{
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
