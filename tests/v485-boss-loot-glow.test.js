import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {syncBossRewardGlows} from '../src/golden-burst.js';
import {wearableResourceSnapshot} from '../src/shared-render-resources.js';

test('boss reward glow shares one instanced batch; ordinary drops do not glow; pickup/expiry retires the batch',()=>{
 const scene=new THREE.Scene(),ordinary={id:'a',kind:'coin',position:[0,.4,0]},boss={id:'b',kind:'coin',position:[1,.4,0],bossReward:true},gear={...boss,id:'c',kind:'equipment',position:[2,.4,0]},artifact={...boss,id:'d',kind:'artist-boss-reward',position:[3,.4,0]};
 const baseline=wearableResourceSnapshot().pickup.active;
 assert.equal(syncBossRewardGlows(scene,null,[ordinary],0),null);
 let mesh=syncBossRewardGlows(scene,null,[ordinary,boss,gear,artifact],0);
 assert.equal(scene.children.length,1);assert.equal(mesh.count,3);
 assert.equal(wearableResourceSnapshot().pickup.active,baseline+1);
 assert.equal(syncBossRewardGlows(scene,mesh,[ordinary,boss,gear,artifact],1),mesh);
 const matrix=new THREE.Matrix4();mesh.getMatrixAt(1,matrix);assert.deepEqual([matrix.elements[12],matrix.elements[14]],[2,0]);
 let g=0,m=0,i=0;
 mesh.geometry.addEventListener('dispose',()=>g++);
 mesh.material.addEventListener('dispose',()=>m++);
 mesh.addEventListener('dispose',()=>i++);
 assert.equal(syncBossRewardGlows(scene,mesh,[ordinary,boss,gear,artifact],1,id=>id==='b'),mesh);assert.equal(mesh.count,2);
 assert.equal(syncBossRewardGlows(scene,mesh,[ordinary,boss,gear,artifact],2),mesh);assert.equal(mesh.count,3);
 assert.equal(syncBossRewardGlows(scene,mesh,[ordinary],3),null);assert.equal(scene.children.length,0);assert.deepEqual([g,m,i],[1,1,1]);
 assert.equal(wearableResourceSnapshot().pickup.active,baseline);
 for(let n=0;n<8;n++){mesh=syncBossRewardGlows(scene,null,[boss],n);assert.ok(mesh);assert.equal(syncBossRewardGlows(scene,mesh,[],n),null);}
 assert.equal(scene.children.length,0);assert.equal(wearableResourceSnapshot().pickup.active,baseline);
});
