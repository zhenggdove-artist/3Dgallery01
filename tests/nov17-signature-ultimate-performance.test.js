import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WeaponSignatureEffects} from '../src/weapon-signature-effects.js';
import {itemById} from '../src/shared/catalog.js';

const event={id:'ultimate-1',origin:[0,1,0],direction:[0,0,1],range:20,
 ultimate:true,qualityScale:1,qualityTier:2,qualityDuration:1,time:1400,
 area:{mode:'area',center:[0,.1,12],visualCenter:[0,.1,12],radius:4}};
for(const id of ['calico-cat','goldfish','bloom-1','giraffe']){
 test('signature ultimate replays the same GPU model without a synchronous geometry rebuild: '+id,()=>{
  const scene=new THREE.Scene(),effects=new WeaponSignatureEffects(scene);
  const item=itemById(id);
  assert.ok(item,id);
  assert.equal(effects.play(event,item),true);
  const first=effects.active[0],model=first.obj;
  const firstMesh=model.getObjectByProperty('isMesh',true)||model.children[0];
  effects.remove(first);
  assert.equal(scene.children.length,0);
  assert.equal(effects.play({...event,id:'ultimate-2'},item),true);
  assert.equal(effects.active[0].obj,model,'pool must reuse the precise original 3D group');
  const nextMesh=model.getObjectByProperty('isMesh',true)||model.children[0];
  assert.equal(nextMesh,firstMesh,'mesh identity and geometry must be preserved');
  if(id==='calico-cat')assert.equal(model.children[0].material.opacity,1,'rainbow sphere opacity must be reset');
  effects.dispose();
  assert.equal(scene.children.length,0);
  assert.equal(effects.recycledCount,0);
 });
}

test('every signature VFX shader and model is prepared before gameplay',async()=>{
 const scene=new THREE.Scene(),effects=new WeaponSignatureEffects(scene);
 const compiled=[];const unique=new Set();
 const renderer={compileAsync:async stage=>{
  const visible=[...stage.children].filter(e=>e.visible);compiled.push(visible.length);
  assert.ok(visible.length>=1&&visible.length<=2,'each native signature group stays bounded');
  for(const effect of visible){assert.ok(!unique.has(effect),'each original instance is compiled once');unique.add(effect);}
 }};
 await effects.warm(renderer,new THREE.PerspectiveCamera());
 assert.deepEqual(compiled,[2,2,1,2],'all signature groups are prepared before entry');
 assert.equal(unique.size,7,'all seven original signature examples are still compiled');
 assert.ok(effects.recycledCount>=6,'native signature models must be retained');
 assert.equal(scene.children.length,0);
 effects.dispose();
});

test('overlapping Calico volleys share the exact mesh buffers and own their fade separately',()=>{
 const scene=new THREE.Scene(),effects=new WeaponSignatureEffects(scene),item=itemById('calico-cat');
 for(let i=0;i<3;i++)assert.ok(effects.play({...event,id:'simultaneous-'+i},item));
 const [a,b,c]=effects.active.map(entry=>entry.obj);
 const pellet=a.children[0],halo=pellet.children[0];
 for(const group of [b,c]){
  assert.equal(group.children[0].geometry,pellet.geometry);
  assert.equal(group.children[0].children[0].geometry,halo.geometry);
  assert.notEqual(group.children[0].material,pellet.material);
 }
 let disposed=0;pellet.geometry.addEventListener('dispose',()=>disposed++);
 effects.disposeGroup(a);assert.equal(disposed,0);
 assert.equal(b.parent,scene);
 effects.dispose();assert.equal(disposed,1);
});
