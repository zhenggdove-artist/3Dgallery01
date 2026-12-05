import test from 'node:test';
import {Worker} from 'node:worker_threads';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {makePlant,preparePlantData,createPlantFromData} from '../src/reletter/plants.js';
import {PlantPreparation} from '../src/plant-preparation.js';
import {AdventureView} from '../src/adventure-view.js';
import * as THREE from 'three';
import {wearableResourceSnapshot,renderOwnerKind} from '../src/shared-render-resources.js';
import {disposeGardenModel} from '../src/reletter/garden-art.js';

test('prepared geometry preserves seeded positions, normals, colors, index type/order and independent growth',()=>{
 for(let i=0;i<32;i++){
  const text='plant seed '+i,data=preparePlantData(text),a=makePlant(text),b=createPlantFromData(text,data);
  for(const key of ['position','normal','color'])assert.deepEqual(a.children[0].geometry.getAttribute(key).array,b.children[0].geometry.getAttribute(key).array);
  const ai=a.children[0].geometry.index,bi=b.children[0].geometry.index;
  assert.deepEqual(ai.array,bi.array);assert.equal(ai.array.constructor,bi.array.constructor);
  assert.deepEqual(a.rotation.toArray(),b.rotation.toArray());assert.deepEqual(a.scale.toArray(),b.scale.toArray());
  assert.equal(a.children[0].material.emissive.getHex(),b.children[0].material.emissive.getHex());
  assert.equal(a.children[0].userData.plantH,b.children[0].userData.plantH);
  let last=-Infinity;
  for(let j=0;j<data.index.length;j+=3){const y=(data.position[data.index[j]*3+1]+data.position[data.index[j+1]*3+1]+data.position[data.index[j+2]*3+1])/3;assert.ok(y>=last);last=y;}
  a.children[0].geometry.setDrawRange(0,0);assert.equal(b.children[0].geometry.drawRange.count,Infinity);
  disposeGardenModel(a);disposeGardenModel(b);
 }
});
test('single preparation slot retains live work and ignores obsolete owner/seed results',()=>{
 const sent=[],fake={postMessage(j){sent.push(j)},terminate(){this.terminated=true}};
 const q=new PlantPreparation(()=>fake),a={id:'a',text:'a'},b={id:'b',text:'b'};
 assert.equal(q.request(a,1),true);assert.equal(q.request(b,2),false);
 q.retain(new Map([['a',a]]));assert.equal(q.job.obsolete,false);
 q.retain(new Map([['b',b]]));assert.equal(q.job.obsolete,true);
 fake.onmessage({data:{serial:sent[0].serial,data:{}}});assert.equal(q.job,null);
 q.request(b,2);fake.onmessage({data:{serial:sent[0].serial,data:{}}});assert.equal(q.job.ready,false);
 fake.onmessage({data:{serial:sent[1].serial,data:{},buildMs:3}});
 assert.equal(q.take(new Map([['b',b]])).id,'b');assert.equal(q.job,null);
 q.dispose();assert.equal(fake.terminated,true);
});
test('worker unavailable compatibility path has one bounded slot and can discard stale results',()=>{
 const q=new PlantPreparation(()=>{throw Error('not available')});
 const a={id:'a',text:'seed'},changed={...a,text:'changed'};
 q.request(a,123);assert.equal(q.job.ready,true);
 assert.equal(q.take(new Map([['a',changed]])),null);
 q.request(changed,456);assert.equal(q.take(new Map([['a',changed]])).growStart,456);
});
test('commit swaps only one model, retains old until replacement, and releases retired geometry',()=>{
 const view=Object.create(AdventureView.prototype);
 const scene=new THREE.Scene(),old={id:'old',text:'old',position:[0,0,0]},fresh={id:'fresh',text:'fresh',position:[1,0,1],createdAt:1};
 const root=makePlant('old');root.userData.entry=old;scene.add(root);
 let released=0;root.children[0].geometry.addEventListener('dispose',()=>released++);
 Object.assign(view,{scene,plants:new Map([['old',root]]),plantWanted:new Map([['fresh',fresh]]),world:{serverTime:10000},plantPreparation:new PlantPreparation(()=>{throw Error('no worker')})});
 const before=wearableResourceSnapshot()['message-plant'].active;
 view.requestNextPlant();assert.equal(view.plants.get('old'),root);assert.equal(view.commitPreparedPlant(1),true);
 assert.equal(view.plants.size,1);assert.equal(view.plants.has('fresh'),true);assert.equal(root.parent,null);assert.equal(released,1);
 assert.equal(renderOwnerKind(view.plants.get('fresh')),'message-plant');
 assert.equal(wearableResourceSnapshot()['message-plant'].active,before+1);
 disposeGardenModel(view.plants.get('fresh'));view.plantPreparation.dispose();
 assert.equal(wearableResourceSnapshot()['message-plant'].active,before);
});

test('actual module worker imports vendored Three and transfers identical seeded geometry', {timeout:15000},async()=>{
 const url=new URL('../src/plant-data-worker.js',import.meta.url);
 url.search='?temple-release=test';
 const source=`import {parentPort} from 'node:worker_threads';
 globalThis.self={postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)};
 await import(${JSON.stringify(url.href)});
 parentPort.on('message',data=>self.onmessage({data}));`;
 const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(source)));
 try{
  const response=once(worker,'message');
  worker.postMessage({serial:1,seed:'actual worker geometry'});
  const [result]=await response;
  assert.equal(result.serial,1);assert.equal(result.error,undefined);
  const expected=preparePlantData('actual worker geometry');
  for(const k of ['position','normal','color','index','rotation'])assert.deepEqual(result.data[k],expected[k]);
  for(const k of ['scale','emissive','plantH'])assert.equal(result.data[k],expected[k]);
 }finally{await worker.terminate();}
});
test('settled plant selection does not scan the working set on every render frame',()=>{
 const view=Object.create(AdventureView.prototype);let scans=0;
 Object.assign(view,{plantPreparation:{job:null},plantWanted:{values(){scans++;return [][Symbol.iterator]();}},plants:new Map()});
 view.requestNextPlant();for(let i=0;i<100;i++)view.requestNextPlant();
 assert.equal(scans,1);assert.equal(view.plantWorkRemaining,false);
});
