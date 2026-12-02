import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CityVisibilityTree} from '../src/city-visible-indices.js';
import {NumberedWeaponEffects} from '../src/numbered-weapon-effects.js';
const layout=(detail,density)=>({detail,density,size:1.2,speed:1,quality:1,theme:'solar',quantity:5,spread:1});
test('native fixed-layout fusion reserves are reusable without creating extra objects',()=>{
 const view=new NumberedWeaponEffects(new THREE.Scene());
 for(const [asset,number,copies] of [['rolling-fireburst',68,3],['energy-sword-wave',0,2]]){
  const spec={asset,number},pool=[];
  for(let i=0;i<copies;i++){
   const group=new THREE.Group();group.userData.templeNativeDetail=i===copies-1?.55:1;group.userData.templeNativeDensity=i===copies-1?.3:.5;
   pool.push({group,reset(){},setOptions(options){this.options=options;}});
  }
  view.prewarmed.set(asset,pool);view.warmReserve.set(asset,new Map([['fixed',copies]]));
  const previous=[...pool];view.create=()=>{throw Error('Unexpected first-use allocation');};
  const first=view.acquire(spec,layout(.55,.3)),second=view.acquire(spec,layout(.55,.3));
  assert.ok(previous.includes(first)&&previous.includes(second));assert.notEqual(first,second);
  assert.equal(first.options.detail,.55);assert.equal(second.options.detail,.55);
  if(copies===3)assert.ok(previous.includes(view.acquire(spec,layout(1,.5))));
 }
 assert.notEqual(view.optionsLayoutKey('black-hole',layout(.55,.3)),view.optionsLayoutKey('black-hole',layout(1,.5)));
});
test('fixed-layout pan and sword vendor buffers stay identical when detail switches',()=>{
 const view=new NumberedWeaponEffects(new THREE.Scene());
 const ids=group=>{const ids=[];group.traverse(n=>{if(n.geometry)ids.push(n.geometry.uuid);});return ids;};
 for(const [asset,number] of [['rolling-fireburst',68],['energy-sword-wave',0]]){
  const fx=view.create({asset,number},layout(1,.5));
  try{const before=ids(fx.group);assert.ok(before.length);fx.setOptions(layout(.55,.3));assert.deepEqual(ids(fx.group),before);fx.setOptions(layout(1,.5));assert.deepEqual(ids(fx.group),before);}
  finally{fx.dispose();}
 }
});
test('city plane-mask leaves match every original lot through 240 camera rotations',()=>{
 const boxes=[];for(let x=-12;x<=12;x++)for(let z=-12;z<=12;z++)boxes.push(new THREE.Box3(new THREE.Vector3(x*17-6,-128,z*17-6),new THREE.Vector3(x*17+6,20+((x*z+200)%15),z*17+6)));
 const tree=new CityVisibilityTree(boxes),out=new Uint8Array(boxes.length),cam=new THREE.PerspectiveCamera(55,1.5,.1,130);
 for(let i=0;i<240;i++){const a=i*Math.PI/120;cam.position.set(Math.sin(a)*100,4,Math.cos(a)*100);cam.lookAt(cam.position.x+Math.sin(a)*40,2,cam.position.z+Math.cos(a)*40);cam.updateMatrixWorld(true);const f=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));tree.mark(f,out);assert.deepEqual([...out],boxes.map(b=>+f.intersectsBox(b)));}
});
