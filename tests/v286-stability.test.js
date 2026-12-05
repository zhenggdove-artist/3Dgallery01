import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {makePlant} from '../src/reletter/plants.js';
import {VitalModels} from '../src/vital-models.js';
import {ReletterPresentation} from '../src/reletter-presentation.js';
import {itemById} from '../src/shared/catalog.js';

test('V286 HUD warm rejection and repeated disposal release only owned resources',async()=>{
 const calls=new Map(),hit=k=>calls.set(k,(calls.get(k)||0)+1);
 const borrowedGeo=new THREE.PlaneGeometry(),borrowedMat=new THREE.MeshStandardMaterial();
 const heartGeo=new THREE.PlaneGeometry(),heartMat=new THREE.MeshStandardMaterial(),coinClone=borrowedMat.clone();
 for(const [k,o] of [['heartGeo',heartGeo],['heartMat',heartMat],['coinClone',coinClone],['borrowedGeo',borrowedGeo],['borrowedMat',borrowedMat]])o.addEventListener('dispose',()=>hit(k));
 const hud=Object.assign(Object.create(VitalModels.prototype),{disposed:false,heart:{geometry:heartGeo,material:heartMat},coin:{children:[{geometry:borrowedGeo,material:coinClone}]},coinMaterial:coinClone,
  canvas:{width:48,height:96,removeEventListener:k=>hit(k),remove:()=>hit('remove')},
  renderer:{compileAsync:async()=>{throw Error('injected warm rejection');},render:()=>assert.fail('render after rejection'),dispose:()=>hit('renderer'),forceContextLoss:()=>hit('loss')}});
 await assert.rejects(hud.warm(),/injected warm rejection/);hud.dispose();hud.dispose();
 for(const k of ['heartGeo','heartMat','coinClone','renderer','loss','remove','webglcontextlost','webglcontextrestored'])assert.equal(calls.get(k),1,k);
 assert.equal(calls.get('borrowedGeo'),undefined);assert.equal(calls.get('borrowedMat'),undefined);
 assert.equal(hud.canvas.width,0);assert.equal(hud.canvas.height,0);
 borrowedGeo.dispose();borrowedMat.dispose();
});
const plantSource=readFileSync(new URL('../src/reletter/plants.js',import.meta.url),'utf8');
const sortStart=plantSource.indexOf("  const positions = geo.getAttribute('position').array;");
const sortEnd=plantSource.indexOf('  return geo;',sortStart);
const oldSort=`  geo.setIndex(idx);
  const posArr=geo.getAttribute('position').array;
  const idxArr=Array.from(geo.getIndex().array);
  const tc=idxArr.length/3;
  const tris=[];
  for(let i=0;i<tc;i++){
    const a=idxArr[i*3],b=idxArr[i*3+1],c=idxArr[i*3+2];
    tris.push({a,b,c,y:(posArr[a*3+1]+posArr[b*3+1]+posArr[c*3+1])/3});
  }
  tris.sort((a,b)=>a.y-b.y);
  const sorted=[];
  for(const t of tris)sorted.push(t.a,t.b,t.c);
  geo.setIndex(sorted);
`;
function oldPlant(){
 assert.ok(sortStart>=0&&sortEnd>sortStart);
 const source=(plantSource.slice(0,sortStart)+oldSort+plantSource.slice(sortEnd)).replace("import * as THREE from 'three';",'').replaceAll('export const ','const ').replaceAll('export function ','function ').replace('export {makePlant};','return makePlant;');
 return new Function('THREE',source)(THREE);
}
function equalArray(a,b,label){assert.equal(a.constructor,b.constructor,label+' type');assert.equal(a.byteLength,b.byteLength,label+' length');assert.ok(Buffer.from(a.buffer,a.byteOffset,a.byteLength).equals(Buffer.from(b.buffer,b.byteOffset,b.byteLength)),label+' bytes');}
test('V286 plant sorting preserves original geometry and stable indices across 120 seeds',()=>{
 const prior=oldPlant();
 for(let seed=0;seed<120;seed++){
  const a=prior('V286 seed '+seed).children[0],b=makePlant('V286 seed '+seed).children[0];
  try{for(const key of ['position','normal','color'])equalArray(a.geometry.getAttribute(key).array,b.geometry.getAttribute(key).array,seed+' '+key);equalArray(a.geometry.index.array,b.geometry.index.array,seed+' index');}
  finally{for(const m of [a,b]){m.geometry.dispose();m.material.dispose();}}
 }
});
test('V286 typed sort preserves equal height order and exact 65534/65535 index boundary',()=>{
 const current=new Function('THREE','geo','idx',plantSource.slice(sortStart,sortEnd));
 for(const n of [65534,65535]){
  const a=new THREE.BufferGeometry(),b=new THREE.BufferGeometry(),positions=new Float32Array((n+1)*3),idx=[n,2,1,1,3,2];
  for(const geo of [a,b])geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
  new Function('THREE','geo','idx',oldSort)(THREE,a,idx);current(THREE,b,idx);
  equalArray(a.index.array,b.index.array,'boundary '+n);assert.deepEqual([...b.index.array],idx);
  a.dispose();b.dispose();
 }
});
function presentation(){
 const p=Object.create(ReletterPresentation.prototype),attempts=[],failures=new Set();
 Object.assign(p,{seen:new Set(),fusionEchoLast:new Map(),vfx:{numberedEffects:{active:[]},signatureEffects:{active:[]},play(data){const role=data.fusionEcho?'echo'+data.fusionSlot:'primary';attempts.push(role);if(failures.has(role))throw Error('injected '+role);},confirmNormalImpact(){throw Error('injected confirmation');}}});
 return {p,attempts,failures};
}
const item=itemById('saber-1'),root=()=>({userData:{weaponId:'saber-1'}}),event={id:'authority',inputId:'input',owner:'p',weapon:'saber-1',ultimate:true,charge:1,origin:[0,1,0],direction:[0,0,1],fusionEchoes:[{weapon:'frost-1',fusionEcho:true,fusionSlot:1},{weapon:'ember-1',fusionEcho:true,fusionSlot:2}]};
test('V286 composite prediction and authority isolate each failed visual and retry only missing layers',()=>{
 for(const failed of ['primary','echo1','echo2']){
  const {p,attempts,failures}=presentation(),actor=root();failures.add(failed);
  assert.equal(p.previewUltimate(actor,item,event.inputId,event),true);
  assert.deepEqual(attempts,['primary','echo1','echo2']);
  failures.clear();p.play(event,actor);assert.deepEqual(attempts,['primary','echo1','echo2',failed]);
  p.play(event,actor);assert.equal(attempts.length,4);
 }
 const {p,attempts,failures}=presentation();for(const x of ['primary','echo1','echo2'])failures.add(x);
 assert.equal(p.previewUltimate(root(),item,event.inputId,event),false);assert.equal(p.ultimatePreviews.size,0);
 failures.clear();p.play(event,root());assert.deepEqual(attempts,['primary','echo1','echo2','primary','echo1','echo2']);
});
test('V286 authority attempts siblings after primary/echo/normal-confirmation failure and only successful channel echoes throttle',()=>{
 for(const failed of ['primary','echo1','echo2']){
  const {p,attempts,failures}=presentation();failures.add(failed);
  p.play(event,root());assert.deepEqual(attempts,['primary','echo1','echo2']);
 }
 const {p,attempts,failures}=presentation();p.normalPreviews=new Map([[event.inputId,0]]);p.play(event,root());assert.deepEqual(attempts,['echo1','echo2']);
 const q=presentation();q.failures.add('echo1');
 q.p.play({...event,channel:true},root());q.failures.clear();
 q.p.play({...event,id:'pulse2',channel:true},root());
 assert.deepEqual(q.attempts,['primary','echo1','echo2','primary','echo1']);
});
