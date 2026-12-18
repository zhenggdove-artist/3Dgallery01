import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {ElementalStatusVisuals} from '../src/elemental-status-visuals.js';
import {WeaponVFX} from '../src/weapon-vfx.js';
import {updateHitFlash} from '../src/hit-flash.js';

test('elemental filters retain source sharing within one target and release once',()=>{
 const status=new ElementalStatusVisuals(),scene=new THREE.Scene(),geo=new THREE.BoxGeometry();
 const original=new THREE.MeshBasicMaterial(),shader=new THREE.ShaderMaterial(),replacement=new THREE.MeshBasicMaterial();
 const a=new THREE.Group(),b=new THREE.Group(),array=[original,shader,original];
 scene.add(a,b);
 for(const root of [a,b])for(let i=0;i<200;i++)root.add(new THREE.Mesh(geo,i?original:array));
 for(let turn=0;turn<12;turn++){
  for(const root of [a,b])status.sync(root,{freeze:{until:300}},100);
  const tint=a.children[1].material;
  assert.notEqual(tint,original);
  assert.ok(a.children.slice(1).every(m=>m.material===tint));
  assert.deepEqual(a.children[0].material,[tint,shader,tint]);
  assert.notEqual(tint,b.children[1].material);
  a.userData.hitFlashUntil=150;updateHitFlash(a,120);
  assert.equal(b.children[1].material.color.getHex(),0xffffff);
  updateHitFlash(a,160);
  status.sync(a,{soaked:{until:400}},200);
  assert.equal(a.children[1].material,tint);
  let disposed=0;tint.addEventListener('dispose',()=>disposed++);
  a.children[2].material=replacement;
  status.clear(a);status.clear(a);
  assert.equal(disposed,1);assert.equal(a.children[0].material,array);
  assert.equal(a.children[2].material,replacement);a.children[2].material=original;
  status.update(.016,301);assert.equal(status.entries.size,0);
 }
 status.dispose();geo.dispose();original.dispose();shader.dispose();replacement.dispose();
});

test('fatal vitals stop only the dead caster even without a channel-stop packet or model',()=>{
 const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 const scene=new THREE.Scene(),vfx=new WeaponVFX(scene),status=new ElementalStatusVisuals();
 const death=new Function('arena','statusVisuals','iphoneDiag',source.slice(source.indexOf('function syncAmbientDeath('),source.indexOf('function syncAmbientAppearance('))+';return syncAmbientDeath')({presentation:{vfx}},status,null);
 const owner='ambient-npc:1',event={owner,channel:true,ultimate:true,origin:[0,1,0],direction:[0,0,1],range:15};
 const item={family:'beam',id:'prism-2',cooldown:500},model=new THREE.Group();scene.add(model);
 try{
  vfx.play({...event,owner:'ambient-npc:2'},item,null);
  for(const root of [model,undefined]){
   const record={dirty:false};
   vfx.play(event,item,root);
   if(root){root.userData.staffCastingUntil=999;status.sync(root,{freeze:{until:500}},100);}
   death(owner,record,root,true);death(owner,record,root,true);
   assert.equal(status.entries.size,0);
   if(root)assert.equal(root.userData.staffCastingUntil,0);
   assert.deepEqual(vfx.numberedEffects.active.map(e=>e.owner),['ambient-npc:2']);
   death(owner,record,root,false);assert.ok(record.dirty);assert.equal(record.dead,false);
  }
 }finally{vfx.dispose();status.dispose();}
});
