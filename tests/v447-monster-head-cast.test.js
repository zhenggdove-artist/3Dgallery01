import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WeaponVFX,paperHeadWorld,paperHeadVisualEvent} from '../src/weapon-vfx.js';
import {IslandEnemies} from '../src/island-enemies.js';
import {itemById} from '../src/shared/catalog.js';
function rig(scene){const root=new THREE.Group(),pivot=new THREE.Group(),head=new THREE.Group();root.add(pivot);pivot.add(head);pivot.scale.set(1.4,.75,1);head.position.set(.45,3,.1);root.position.set(4,2,6);root.rotation.y=.6;root.paperPose=()=>{};root.userData.bones={Head:head};root.userData.pivot=pivot;scene.add(root);return {root,pivot,head};}
test('drawn monster single spell originates at actual animated head, with unchanged authoritative event',()=>{
 const scene=new THREE.Scene(),{root,head}=rig(scene),fx=new WeaponVFX(scene),item=itemById('ember-1');
 const event={owner:'paper:one',origin:[4,3.16,6],direction:[0,0,1],range:12,weapon:item.id,ultimate:false,channel:false,qualityScale:1,impactPoint:[4,3,18],area:{mode:'area',center:[4,3,18],radius:5}};
 const before=JSON.stringify(event),pos=head.getWorldPosition(new THREE.Vector3()),visual=paperHeadVisualEvent(event,item,root);
 assert.deepEqual(visual.origin,pos.toArray());assert.equal(visual.area,event.area);assert.equal(JSON.stringify(event),before);
 fx.play(event,item,root);assert.equal(fx.staffOrbs.length,1);assert.ok(fx.staffOrbs[0].origin.distanceTo(pos)<1e-7);
 fx.dispose();
});
test('drawn monster continuous spell follows each distinct head, including scale, motion and rotation',()=>{
 const scene=new THREE.Scene(),{root,pivot,head}=rig(scene),fx=new WeaponVFX(scene),item=itemById('ember-1');
 const event={owner:'paper:one',origin:[4,3.16,6],direction:[0,0,1],range:12,weapon:item.id,ultimate:true,channel:true,qualityScale:1};
 fx.play(event,item,root);assert.equal(fx.numberedEffects.active.length,1);const entry=fx.numberedEffects.active[0];
 root.position.z+=5;pivot.scale.y=1.9;head.position.y+=.3;fx.update(.08);
 const pos=head.getWorldPosition(new THREE.Vector3());const actual=entry.group.userData.flameAimRoot.localToWorld(new THREE.Vector3(-3.6,1.65,0));
 assert.ok(actual.distanceTo(pos)<.01);assert.ok(fx.channelMuzzle(root,item).distanceTo(pos)<1e-7);
 const other=rig(scene);other.root.position.x+=8;assert.ok(paperHeadWorld(other.root).distanceTo(pos)>1);
 assert.ok(IslandEnemies.prototype.mouthWorld.call({},root).distanceTo(pos)<1e-7);
 fx.dispose();
});
test('player muzzle, absent model, and authoritative footprint remain unchanged',()=>{
 const ordinary=new THREE.Group(),event={origin:[0,1,0],direction:[0,0,1],range:10,area:{mode:'area',center:[0,0,10]}};
 assert.equal(paperHeadVisualEvent(event,itemById('ember-1'),ordinary),event);
 assert.equal(paperHeadVisualEvent(event,itemById('ember-1'),null),event);
});
