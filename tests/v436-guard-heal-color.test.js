import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {applyAction,createInitialWorld,worldView} from '../src/shared/temple-rules.js';
import {applyWorldPatch,createWorldPatch} from '../src/shared/world-patch.js';
import {DEFAULT_GUARD_HEAL_FLASH_COLOR} from '../src/shared/damage-events.js';
import {markMonsterVitalFlash,updateHitFlash} from '../src/hit-flash.js';

test('only an authoritative GM can persist a valid guardian-heal color; observers receive the patch',()=>{
 const world=createInitialWorld(1000);
 world.profiles.gm={admin:true};world.profiles.player={admin:false};
 const prior=worldView(world,null,1000);
 assert.equal(prior.guardHealFlashColor,DEFAULT_GUARD_HEAL_FLASH_COLOR);
 const patch={action:'gm-guard-heal-flash-color',color:'#1AB29C'};
 const call=(actor,input=patch)=>applyAction(world,actor,input,{now:1000});
 assert.ok(call({key:'player',admin:true,role:'fighter'}).error);
 assert.ok(call({key:'gm',admin:false,role:'fighter'}).error);
 assert.ok(call({key:'gm',admin:true,role:'fighter'},{...patch,color:'url(bad)'}).error);
 assert.equal(world.guardHealFlashColor,undefined);
 const gm={key:'gm',admin:true,role:'fighter'};
 assert.equal(call(gm).guardHealFlashColor,'#1ab29c');
 const next=worldView(world,null,1000);
 assert.equal(next.guardHealFlashColor,'#1ab29c');
 assert.equal(applyWorldPatch(prior,createWorldPatch(prior,next)).guardHealFlashColor,'#1ab29c');
 const revision=world.revision;call(gm);assert.equal(world.revision,revision);
});

test('configured healing tint never replaces the fixed red damage tint',()=>{
 const body=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({color:'#887799'}));
 const guard=new THREE.Group();guard.add(body);
 const heal={target:'guard',kind:'guard-heart',restorative:true,amount:10};
 const hit={target:'guard',kind:'normal',amount:10};
 markMonsterVitalFlash(guard,'guard',[heal],100,'#22bbcc');
 updateHitFlash(guard,101);assert.equal(body.material.color.getHexString(),'22bbcc');
 markMonsterVitalFlash(guard,'guard',[hit],120,'#22bbcc');
 updateHitFlash(guard,121);assert.equal(body.material.color.getHexString(),'ff182d');
 updateHitFlash(guard,400);assert.equal(body.material.color.getHexString(),'887799');
});
