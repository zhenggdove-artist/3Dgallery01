import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {GunController,ShoulderWearableFade} from '../src/gun-controller.js';

function wearable(material=new THREE.MeshStandardMaterial()){
 const root=new THREE.Group();root.add(new THREE.Mesh(new THREE.BoxGeometry(),material));return root;
}
function compile(material,fragmentShader='#include <opaque_fragment>'){
 const shader={fragmentShader,vertexShader:'',uniforms:{}};material.onBeforeCompile(shader);return shader.fragmentShader;
}
test('SMG shoulder fade affects only local equipped wearables without replacing materials, alpha cutouts or authored opacity',()=>{
 const root=new THREE.Group(),remote=new THREE.Group(),head=wearable(),clothing=wearable(),wing=wearable(new THREE.MeshStandardMaterial({opacity:.7,alphaTest:.08,transparent:true})),body=wearable(),weapon=wearable(),remoteWing=wearable();
 const mask=new THREE.MeshStandardMaterial();mask.onBeforeCompile=shader=>{shader.fragmentShader='varying float vOutfitMask;\n'+shader.fragmentShader;};
 root.userData={headgear:head,outfit:{parts:[clothing],surfaces:[{mats:[mask]}]},wings:wing,model:body,blade:weapon};remote.userData.wings=remoteWing;
 const original=head.children[0].material,originalCompile=original.onBeforeCompile,originalKey=original.customProgramCacheKey,wingMaterial=wing.children[0].material;
 const fade=new ShoulderWearableFade();fade.update(root);
 assert.equal(head.children[0].material,original);assert.equal(original.transparent,true);assert.equal(original.depthWrite,false);
 assert.match(compile(original),/diffuseColor\.a \*= 0\.1;/);
 assert.match(compile(mask),/vOutfitMask;[\s\S]+mix\(1\.0,0\.1,smoothstep\(0\.35,0\.8,vOutfitMask\)\)/);
 assert.equal(wingMaterial.opacity,.7);assert.equal(wingMaterial.alphaTest,.08);assert.equal(wingMaterial.depthWrite,false);
 assert.equal(body.children[0].material.transparent,false);assert.equal(weapon.children[0].material.transparent,false);assert.equal(remoteWing.children[0].material.transparent,false);
 const version=original.version;fade.update(root);assert.equal(original.version,version);
 wingMaterial.opacity=.35; // authored animation remains live
 const replacement=wearable();root.userData.headgear=replacement;fade.update(root);
 assert.equal(original.transparent,false);assert.equal(original.depthWrite,true);assert.equal(original.onBeforeCompile,originalCompile);assert.equal(original.customProgramCacheKey,originalKey);
 assert.match(compile(replacement.children[0].material),/diffuseColor\.a \*= 0\.1/);
 fade.clear();fade.clear();assert.equal(replacement.children[0].material.transparent,false);assert.equal(wingMaterial.transparent,true);assert.equal(wingMaterial.opacity,.35);assert.equal(wingMaterial.alphaTest,.08);assert.equal(wingMaterial.depthWrite,true);
});

test('real gun mode update fades only White Cat shoulder, restores on switching, death, and exiting',()=>{
 const priorDocument=globalThis.document,priorMatchMedia=globalThis.matchMedia;
 globalThis.document={body:{classList:{toggle(){},remove(){}}},activeElement:null,pointerLockElement:null};
 globalThis.matchMedia=()=>({matches:false});
 try{
  const r=new THREE.Group(),head=wearable();r.userData={headgear:head,model:wearable(),blade:wearable()};const mat=head.children[0].material;
  const controller={root:r,enabled:true,pitch:0,yaw:0},camera=new THREE.PerspectiveCamera();let item={id:'white-cat',firstPerson:true,cooldown:100};
  const gun=Object.assign(Object.create(GunController.prototype),{canvas:{},camera,controller:()=>controller,weapon:()=>item,ui:{emit(){},panelName:null},mode:0,overlay:{},shoulderWearableFade:new ShoulderWearableFade(),held:false,lastKick:-Infinity,recoilAmount:0,recoilOffset:0});
  gun.cycle();assert.equal(gun.mode,1);assert.equal(mat.transparent,true);
  gun.cycle();assert.equal(gun.mode,0);assert.equal(mat.transparent,false);
  gun.cycle();item={id:'goldfish',firstPerson:true};gun.update();assert.equal(gun.mode,0);assert.equal(mat.transparent,false);
  gun.cycle();assert.equal(gun.mode,1);assert.equal(mat.transparent,false);gun.end();
  item={id:'white-cat',firstPerson:true};gun.cycle();assert.equal(mat.transparent,true);
  r.userData.deadUntil=Date.now()+10000;gun.update();assert.equal(gun.mode,0);assert.equal(mat.transparent,false);
 }finally{globalThis.document=priorDocument;globalThis.matchMedia=priorMatchMedia;}
});
