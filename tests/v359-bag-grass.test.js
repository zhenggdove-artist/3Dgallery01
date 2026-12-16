import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {bagSwapOrder,reorderBag} from '../src/bag-drag.js';
import {createInitialWorld,ensureProfile,applyAction} from '../src/shared/temple-rules.js';
import {GrassField} from '../src/grass-field.js';
import {readFileSync} from 'node:fs';

test('sorted visible stack exchange retains the whole stack, not just its representative',()=>{
 const groups=[{index:3,indices:[3,5]},{index:1,indices:[1]},{index:0,indices:[0,4]}];
 assert.deepEqual(bagSwapOrder(groups,3,0),[0,4,1,3,5]);
 assert.deepEqual(groups.map(g=>g.index),[3,1,0]);
 assert.equal(bagSwapOrder(groups,1,1),null);assert.equal(bagSwapOrder(groups,99,1),null);
 const items=Array.from({length:6},(_,i)=>({uid:'u'+i})),events=[];
 const ui={world:{profile:{inventoryInstances:items}},bagReorderGroups:groups,bagSort:'recent',emit:(name,body)=>events.push([name,body])};
 reorderBag(ui,3,0,'stale');assert.equal(events.length,0);
 reorderBag(ui,3,0,'u3');assert.equal(events.length,1);
 assert.deepEqual(events[0],['server-action',{action:'swap-inventory',fromIndex:3,toIndex:0,sourceUid:'u3',targetUid:'u0',expectedCount:6,order:[0,4,1,3,5]}]);
 assert.equal(ui.bagSort,'recent');
});
test('authoritative visible stack exchange preserves all identities, hidden slots, fusion and equipment',()=>{
 const now=11000000,w=createInitialWorld(now),p=ensureProfile(w,'p','p','#aabbcc',now);
 p.inventory.push('ember-1','frost-1','storm-1','ember-1','frost-1');
 ensureProfile(w,'p','p','#aabbcc',now+1);
 const n=p.inventory.length,offset=n-5,indices=[offset,offset+1,offset+2,offset+3,offset+4];
 const before=p.inventoryInstances.map(x=>({...x})),groups=[{index:offset+1,indices:[offset+1,offset+4]},{index:offset+2,indices:[offset+2]},{index:offset,indices:[offset,offset+3]}];
 const from=offset+1,to=offset,order=bagSwapOrder(groups,from,to),actor={key:'p',name:'p',color:'#aabbcc',role:'fighter',position:[70,0,12]};
 const request={action:'swap-inventory',fromIndex:from,toIndex:to,sourceUid:before[from].uid,targetUid:before[to].uid,expectedCount:n,order};
 const snapshot=JSON.stringify(p.inventoryInstances);
 for(const bad of [{...request,sourceUid:'stale'},{...request,expectedCount:n+1},{...request,order:[from,to,to]},{...request,order:[from,to,n]}]){
  assert.ok(applyAction(w,actor,bad,{now:now+2}).error);assert.equal(JSON.stringify(p.inventoryInstances),snapshot);
 }
 const equipment=structuredClone(p.equippedInstanceIds),fusion=structuredClone(p.fusionByInstance);
 const result=applyAction(w,actor,request,{now:now+3});
 assert.equal(result.inventoryReordered,true);
 assert.deepEqual(p.inventoryInstances.slice(0,offset),before.slice(0,offset));
 assert.deepEqual(p.inventoryInstances.slice(offset).map(x=>x.uid),order.map(i=>before[i].uid));
 assert.deepEqual(p.inventory,p.inventoryInstances.map(x=>x.itemId));
 assert.deepEqual(p.equippedInstanceIds,equipment);assert.deepEqual(p.fusionByInstance,fusion);
 assert.deepEqual(p.inventoryInstances.map(x=>x.uid).sort(),before.map(x=>x.uid).sort());
 assert.equal(indices.length,5);
});
test('native and touch swap use the same reorder helper, manual display only after server acceptance',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.match(read('src/ui.js'),/else reorderBag\(this,sourceIndex/);
 assert.match(read('src/bag-drag.js'),/reorderBag\(ui,source.index/);
 assert.match(read('src/main.js'),/action==='swap-inventory'&&result.inventoryReordered&&data.order\)ui.bagSort='manual'/);
 assert.match(read('src/bag-view.js'),/ui\.bagReorderGroups=listing\?null:grouped/);
});
test('ground visual coverage changes only precomputed blend, not grass counts or GPU resources',()=>{
 const scene=new THREE.Scene(),f=new GrassField(scene,{mobile:true,count:500,lod:true,stable:true,distantMeadow:true,groupedMeadow:true,denseGroundCover:true});
 try{
  const geo=f.mesh.geometry,tex=f.groundTexture,buf=f.innerVisibility.buffer,shader=f.canopy.material.fragmentShader;
  assert.equal((shader.match(/texture2D\(/g)||[]).length,2);
  assert.ok(f.groundCoverBias>f.originalGroundCoverBias);
  assert.equal(f.mesh.material.uniforms.uNearCoverage.value,1);
  const prior=f.groundCoverBias;
  f.setTerrainStyle({terrain:{soilExposure:1}});assert.equal(f.groundCoverBias,f.originalGroundCoverBias);
  f.setTerrainStyle({terrain:{grassDensity:0}});assert.equal(f.groundCoverBias,f.originalGroundCoverBias);
  f.setTerrainStyle({});assert.equal(f.groundCoverBias,prior);
  assert.equal(f.mesh.geometry,geo);assert.equal(f.groundTexture,tex);assert.equal(f.innerVisibility.buffer,buf);assert.equal(f.innerVisibility.count,500);
 }finally{f.dispose();}
});
