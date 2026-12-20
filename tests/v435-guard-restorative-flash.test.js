import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {markMonsterVitalFlash,updateHitFlash} from '../src/hit-flash.js';
const fixture=()=>{
 const group=new THREE.Group(),mat=new THREE.MeshBasicMaterial({color:'#879ace'});
 group.add(new THREE.Mesh(new THREE.PlaneGeometry(1,1),mat));
 return {group,hex:()=>mat.color.getHexString()};
};
const heal={target:'guard',kind:'guard-heart',restorative:true,amount:5},hit={target:'guard',kind:'normal',amount:4};
test('confirmed guard healing is green, material restores at expiry, next damage is red',()=>{
 const {group,hex}=fixture();
 markMonsterVitalFlash(group,'guard',[hit,heal],100);updateHitFlash(group,100);assert.equal(hex(),'38ff67');
 updateHitFlash(group,350);assert.equal(hex(),'879ace');
 markMonsterVitalFlash(group,'guard',[heal,hit],400);updateHitFlash(group,400);assert.equal(hex(),'ff182d');
 updateHitFlash(group,650);assert.equal(hex(),'879ace');
});
test('zero healing and unrelated targets do not cause a false damage or healing flash',()=>{
 const {group,hex}=fixture();
 markMonsterVitalFlash(group,'guard',[{...heal,amount:0},{...hit,target:'other'}],100);
 updateHitFlash(group,100);assert.equal(hex(),'879ace');
});
