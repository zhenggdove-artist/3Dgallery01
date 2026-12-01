import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {RenderMemoryManager,updateResidency} from '../src/render-residency.js';
import {updateHitFlash} from '../src/hit-flash.js';
import {IslandEnemies} from '../src/island-enemies.js';

const names=['arc-ray','energy-vortex','frost-wheel','tidal-surge','revival-bloom','darkchain-detonation','black-hole','radiant-beam'];
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('all eight shipped VFX aliases preserve original signed runtime and complete authored presets',()=>{
 const dir='vendor/00gamedevs/',marker='var __vfxModule = ',end='const createEffect = __vfxModule.createEffect;';
 const canonical=read(dir+'source/arc-ray.js');
 const body=canonical.slice(canonical.indexOf(marker),canonical.indexOf(end));
 const shared=read(dir+'runtime-exact/factory.js');
 assert.equal(shared.slice(shared.indexOf(marker),shared.lastIndexOf('return __vfxModule.createEffect;\n}')),body);
 const index=read('index.html');
 assert.ok(index.includes('imports["./vendor/00gamedevs/source/"+id+".js"]="./vendor/00gamedevs/runtime-exact/"+id+".js?temple-release="+release;'));
 for(const name of names){
  const original=read(dir+'source/'+name+'.js'),i=original.indexOf(marker),j=original.indexOf(end);
  assert.equal(original.slice(i,j),body,name+' exact runtime');
  const expected=original.slice(0,i)+"import {createVendorRuntime} from './factory.js';\nconst createEffect = createVendorRuntime();"+original.slice(j+end.length);
  assert.equal(read(dir+'runtime-exact/'+name+'.js'),expected,name+' exact wrapper');
  assert.ok(index.includes("'"+name+"'"));
 }
 assert.equal(body.length,622126);
});

test('scene retirement never runs in the render path, stale and visible candidates cancel, wake is immediate',()=>{
 const manager=new RenderMemoryManager({mobile:true,deferSceneRetirement:true});manager.maintenanceMs=Infinity;
 const state={};let sleeps=0,wakes=0,live=true;
 const run=(far,now)=>updateResidency(state,far,now,()=>sleeps++,()=>wakes++,true,manager,'test',()=>live);
 manager.beginFrame();run(true,0);
 manager.beginFrame();run(true,15000);
 assert.equal(sleeps,0);assert.equal(manager.sceneRetirements.size,1);
 run(false,15001);manager.beginMaintenance();assert.equal(manager.advanceSceneRetirement(),0);assert.equal(sleeps,0);
 run(true,15002);run(true,30002);live=false;manager.beginMaintenance();assert.equal(manager.advanceSceneRetirement(),0);
 live=true;run(true,30003);manager.beginFrame();manager.beginVisibilityPass();assert.equal(manager.advanceSceneRetirement(),0);
 run(true,30004);manager.beginMaintenance();assert.equal(manager.advanceSceneRetirement(1),1);assert.equal(sleeps,1);assert.equal(state.dormant,true);
 run(false,30005);assert.equal(wakes,1);assert.equal(state.dormant,false);
});

test('normal maintenance does not allocate a scene-accounting walk, and forced retirement is bounded',()=>{
 const manager=new RenderMemoryManager({mobile:true,deferSceneRetirement:true});manager.maintenanceMs=Infinity;
 const scene=new THREE.Scene(),list=Array.from({length:4},(_,i)=>({root:new THREE.Group(),since:i}));let disposed=0;
 const group={kind:'fx',list,keep:0,idleMs:10,root:e=>e.root,since:e=>e.since,dispose:()=>disposed++};
 manager.sweepPools([group],100,scene,false,1);assert.equal(disposed,1);assert.equal(manager.accounting,null);
 manager.beginMaintenance();manager.advancePoolRetirement(1);assert.equal(disposed,2);
 manager.beginMaintenance();manager.sweepPools([group],100,scene,true,1);assert.ok(manager.accounting);
});

test('hit flash preserves existing color restoration, shared materials and mid-flash attachments without per-frame allocations',()=>{
 const root=new THREE.Group(),a=new THREE.MeshStandardMaterial({color:0x123456}),b=new THREE.MeshStandardMaterial({color:0xabcdef});
 const first=new THREE.Mesh(new THREE.BoxGeometry(),a),second=new THREE.Mesh(first.geometry,a);root.add(first,second);
 for(let i=0;i<60;i++)updateHitFlash(root,i);assert.equal(root.userData.hitColors,undefined);
 root.userData.hitFlashUntil=300;updateHitFlash(root,100);
 const map=root.userData.hitColors,stored=map.get(a);assert.equal(a.color.getHex(),0xff182d);
 root.add(new THREE.Mesh(first.geometry,b));
 for(let i=101;i<300;i++){updateHitFlash(root,i);assert.equal(root.userData.hitColors,map);assert.equal(map.get(a),stored);assert.equal(a.color.getHex(),0xff182d);assert.equal(b.color.getHex(),0xff182d);}
 updateHitFlash(root,301);assert.equal(map.size,0);assert.equal(a.color.getHex(),0x123456);assert.equal(b.color.getHex(),0xabcdef);
 first.geometry.dispose();a.dispose();b.dispose();
});

test('extra monster health uses fast authoritative vital once instead of reverting to stale snapshot',()=>{
 const root=new THREE.Group(),state={id:'extra',active:true,hp:80,maxHp:100,skills:[]},view=Object.create(IslandEnemies.prototype);
 Object.assign(view,{state:null,current:null,extraLive:[{root,state}],spells:new Map(),placeModel(){},updateModel(){},attackEffects:{sync(){}}});
 let calls=0;view.update(.016,1000,800,null,(id,base)=>{calls++;assert.equal(id,'extra');assert.equal(base,state);return {hp:40,maxHp:100};});
 assert.equal(calls,1);assert.equal(root.userData.healthBar.userData.healthRatio,.4);
});
