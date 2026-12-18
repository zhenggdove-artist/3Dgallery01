import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WeaponVFX} from '../src/weapon-vfx.js';
import {itemById} from '../src/shared/catalog.js';

const cast={channel:true,ultimate:true,origin:[0,1,0],direction:[0,0,1],range:15,owner:'ambient-npc:1'};
test('ambient pulses share one effect across view transitions and stop even without a model',()=>{
 const scene=new THREE.Scene(),root=new THREE.Group(),v=new WeaponVFX(scene);
 scene.add(root);
 try{
  for(const family of ['beam','lightning','fire','petal','clam','water']){
   const item=family==='water'?itemById('tide-2'):{family,id:family==='clam'?'clam':family+'-2',cooldown:500};
   const live=()=>family==='water'?[...v.waterStreams.values()]:v.numberedEffects.active;
   for(let i=0;i<3;i++){
    v.play(cast,item,null);
    const first=live()[0];assert.ok(first,family);
    for(const host of [null,root,null]){
     v.play(cast,item,host);
     assert.equal(live().length,1,family);
     assert.equal(live()[0],first);
    }
    v.stopChannel(undefined,cast.owner);
    assert.equal(live().length,0,family);
   }
  }
 }finally{v.dispose();}
});
test('lost channel stop expires offscreen and one caster cannot retire another',()=>{
 const v=new WeaponVFX(new THREE.Scene()),item={family:'beam',id:'prism-2',cooldown:500};
 try{
  v.play(cast,item,null);
  v.play({...cast,owner:'ambient-npc:2'},item,null);
  const fx=v.numberedEffects;
  assert.equal(fx.active.length,2);
  v.stopChannel(null,cast.owner);
  assert.equal(fx.active.length,1);
  assert.equal(fx.active[0].owner,'ambient-npc:2');
  fx.active[0].lastPulse-=10000;
  fx.update(.016);
  assert.equal(fx.active.length,0);
 }finally{v.dispose();}
});
