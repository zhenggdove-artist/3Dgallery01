import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CityVisibleIndices} from '../src/city-visible-indices.js';
import {GrassField} from '../src/grass-field.js';
import {residencyView} from '../src/render-residency.js';
import {WeaponSignatureEffects} from '../src/weapon-signature-effects.js';

test('city guard retains exact required lots and skips upload for small oscillations',()=>{
 const geo=new THREE.BufferGeometry(),positions=[],ids=[],indices=[];
 for(let i=0;i<24;i++){positions.push(i*30,0,0,i*30+1,0,0,i*30,1,0);ids.push(i,i,i);indices.push(i*3,i*3+1,i*3+2);}
 geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geo.setAttribute('cityLotId',new THREE.Float32BufferAttribute(ids,1));geo.setIndex(indices);
 const batch=new CityVisibleIndices(geo);
 const matches=ids=>({intersectsBox:b=>ids.includes(Math.round((b.min.x+8)/30))});
 const a=Array.from({length:10},(_,i)=>i),b=Array.from({length:10},(_,i)=>i+1),wide=Array.from({length:11},(_,i)=>i);
 batch.prepare(matches(a),matches(wide));assert.equal(geo.drawRange.count,33);
 const before=batch.stats.repacks,version=geo.index.version;
 for(let i=0;i<60;i++){
  const required=i%2?a:b;batch.prepare(matches(required),matches(wide));
  for(const n of required)assert.equal(batch.visibleBoxes[n],1);
 }
 assert.equal(batch.stats.repacks,before);assert.equal(geo.index.version,version);
 const far=[20,21,22,23];batch.prepare(matches(far),matches(far));
 assert.equal(geo.drawRange.count,12);assert.deepEqual([...geo.index.array.slice(0,12)],indices.slice(60,72));
 geo.dispose();
});

test('grass guard never excludes any required tile during rotation and moving player influence',()=>{
 const scene=new THREE.Scene(),grass=new GrassField(scene,{mobile:true,count:1800}),camera=new THREE.PerspectiveCamera(55,4/3,.1,400),players=new Map([['p',{visible:true,position:new THREE.Vector3()}]]);
 try{
  camera.position.set(55,3,35);
  for(let i=0;i<80;i++){
   const angle=i*.035;
   camera.lookAt(55+Math.sin(angle)*60,1,35+Math.cos(angle)*60);
   players.get('p').position.set(58+i*.08,0,33);
   grass.update(10+i*.016,players);
   const view=residencyView(camera);grass.prepareVisibility(camera,view);
   for(const [,d] of grass.visibilityPairs)for(let j=0;j<d.boxes.length;j++)if(view.frustum.intersectsBox(d.boxes[j].box))assert.equal(d.active[j],1);
  }
 }finally{grass.dispose();}
});

test('a borrowed signature reserve survives other skills filling the shared idle pool',()=>{
 const fx=new WeaponSignatureEffects(new THREE.Scene());
 fx.disposeGroup=obj=>{obj.userData.disposed=true;};
 const own=new THREE.Group();
 fx.warmReserve.set('goldfish',1);
 const surplus=Array.from({length:15},()=>new THREE.Group());
 fx.recycled.set('other',surplus);fx.recycledCount=15;
 const entry=fx.add(own,1,()=>{},'goldfish');fx.remove(entry);
 assert.equal(fx.recycledCount,15);
 assert.equal(fx.recycled.get('goldfish')[0],own);
 assert.equal(own.userData.disposed,undefined);
 assert.equal(surplus.length,14);
});
