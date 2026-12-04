import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WeaponVFX} from '../src/weapon-vfx.js';
import {itemById} from '../src/shared/catalog.js';
import {projectileFlightMs} from '../src/shared/combat-balance.js';

const attack=(item,channel=false)=>({weapon:item.id,family:item.family,origin:[4,1,7],
 direction:[0,0,1],range:12,qualityScale:1,time:1234,ultimate:channel,channel});
test('each ordinary elemental staff tap creates a 3D sphere spell, not a spray',()=>{
 for(const id of ['water','tide-1','frost-1','ember-1','storm-1','bloom-1','nova-1']){
  const scene=new THREE.Scene(),vfx=new WeaponVFX(scene),item=itemById(id);
  vfx.play(attack(item),item);
  assert.equal(vfx.staffOrbs.length,1,id);
  assert.equal(vfx.particleSkills.active.length,0,id);
  const orb=vfx.staffOrbs[0];
  assert.match(orb.group.name,/Pulsing .* elemental orb/);
  assert.ok(orb.group.children.some(c=>c.isMesh&&c.geometry.type==='IcosahedronGeometry'),id);
  assert.equal(orb.duration*1000,projectileFlightMs(item,false,12),id);
  assert.ok(orb.group.children.some(c=>c.isPoints),'outer cloud is a particle shell');
  vfx.update(orb.duration/2);
  assert.ok(Math.abs(orb.group.position.x-4)<.001&&Math.abs(orb.group.position.y-1)<.001,id);
  assert.ok(orb.group.position.z>7&&orb.group.position.z<19,id);
  vfx.dispose();assert.equal(scene.children.length,0);
 }
});
test('full-charge fire and water staff streams point straight along server aim; no sideways prefab jets',()=>{
 for(const id of ['tide-1','ember-1','nova-1','frost-1','clam']){
  const scene=new THREE.Scene(),vfx=new WeaponVFX(scene),item=itemById(id);
  const event={...attack(item,true),owner:id,area:{
   mode:'area',center:[100,-4,-99],visualCenter:[100,-3.84,-99],radius:8}};
  vfx.play(event,item);
  assert.equal(vfx.staffOrbs.length,0);
  if(id==='tide-1'){
   assert.equal(vfx.waterStreams.size,1);
   assert.equal(vfx.active.length,1);
   const beam=[...vfx.waterStreams.values()][0];
   assert.equal(beam.id,'venom-stream');
   assert.equal(beam.fx.settings.color,'#2d9fff');
   assert.ok(beam.fx.group.position.distanceTo(new THREE.Vector3(4,1,13))<.001);
   vfx.dispose();assert.equal(scene.children.length,0);
   continue;
  }
  if(id==='frost-1'){
   const frost=vfx.active.find(e=>e.id==='ice-shatter');
   assert.ok(frost,'no travelling ice-lance; summon Shatter at the magic circle');
   assert.equal(frost.fx.group.position.x,100);
   assert.equal(frost.fx.group.position.z,-99);
   assert.equal(vfx.numberedEffects.active.length,0);
   vfx.dispose();assert.equal(scene.children.length,0);
   continue;
  }
  assert.equal(vfx.active.length,0,'no prefab with incorrect local axis for '+id);
  const numbered=vfx.numberedEffects.active.at(-1);
  const stream=numbered||vfx.particleSkills.active[0];
  assert.ok(stream,id);
  // Official #70 faces +X, #33 faces +Z. #73 uses its oblique
  // free-fire ray, with its nozzle separate from the native group centre.
  const authoredForward=id==='ember-1'?new THREE.Vector3(1,0,.42).normalize():
   id==='frost-1'?new THREE.Vector3(1,0,0):
   new THREE.Vector3(0,0,1);
  const forward=authoredForward.applyQuaternion((numbered?numbered.group:stream.root).quaternion);
  assert.ok(forward.distanceTo(new THREE.Vector3(0,0,1))<.001,'the '+id+' stream must move forward');
  if(id==='ember-1'){
   const actualNozzle=numbered.group.userData.flameAimRoot.localToWorld(new THREE.Vector3(-3.6,1.65,0));
   assert.ok(actualNozzle.distanceTo(new THREE.Vector3(4,1,7))<1e-6,'fire must originate from the correct socket');
   assert.ok(numbered.group.userData.flameAimTargets.every(mesh=>!mesh.parent.visible),'no neutral demo objects');
  }else assert.deepEqual((numbered?numbered.group:stream.root).position.toArray(),[4,1,7],id);
  if(!numbered)assert.ok(Math.abs(stream.root.scale.x-1.6/4.9)<1e-6,id+' lateral hitbox/particle width');
  vfx.dispose();assert.equal(scene.children.length,0);
 }
});
test('initial clam short press uses normal swing effects rather than a 3D spell orb',()=>{
 const scene=new THREE.Scene(),vfx=new WeaponVFX(scene),item=itemById('clam');
 vfx.play(attack(item),item);
 assert.equal(vfx.staffOrbs.length,0,'clam retains a normal melee attack');
 assert.ok(vfx.active.some(x=>x.id==='shockwave'),'starter clam normal swing must display its normal shockwave');
 vfx.dispose();
});


test('repeated server pulses do not restart the moving water stream',()=>{
 const scene=new THREE.Scene(),vfx=new WeaponVFX(scene),root=new THREE.Group();
 const item=itemById('tide-1');scene.add(root);
 const event={...attack(item,true)};
 vfx.play(event,item,root);
 const stream=vfx.waterStreams.get(root.uuid);
 assert.ok(stream);
 assert.equal(stream.id,'venom-stream');
 vfx.update(.6);
 const age=stream.fx.elapsed;
 vfx.play({...event,time:1700},item,root);
 assert.equal(vfx.waterStreams.get(root.uuid),stream);
 assert.equal(stream.fx.elapsed,age,'native GPU flow keeps its playback age on later pulses');
 vfx.update(3.1);
 assert.equal(vfx.active.includes(stream),true,'continuous water stream does not expire as a one-shot');
 vfx.stopChannel(root);
 assert.equal(vfx.active.includes(stream),false);
 vfx.dispose();root.removeFromParent();
 assert.equal(scene.children.length,0);
});

test('three overlapping frost ultimates reuse the exact eruption layout without a cold allocation',async()=>{
 const scene=new THREE.Scene(),vfx=new WeaponVFX(scene),item=itemById('frost-5');
 let warmDraws=0;
 await vfx.warmFrostSegments({compileAsync:async()=>{},render:stage=>{warmDraws+=stage.children.length;}},new THREE.PerspectiveCamera());
 assert.equal(warmDraws,24);
 const created=vfx.created;
 const segments=Array.from({length:10},(_,i)=>({position:[4,0,7+i],delayMs:i*140}));
 for(let i=0;i<3;i++)vfx.play({...attack(item),ultimate:true,fusionEcho:i>0,area:{mode:'area',radius:4,segments}},item);
 for(let i=0;i<10;i++)vfx.advanceIceEruptions(.141);
 assert.equal(vfx.replayed,30);
 assert.equal(vfx.created,created);
 assert.equal(vfx.active.length,24);
 assert.equal(vfx.iceEruptions.length,0);
 assert.ok(vfx.active.every(({fx})=>fx.settings.density===.65&&fx.settings.quantity===9));
 vfx.dispose();
 assert.equal(scene.children.length,0);
});
