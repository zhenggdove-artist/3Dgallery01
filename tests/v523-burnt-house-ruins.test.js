import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {stuffBatch, seededParts, poseHome, ruinedHouseTint} from '../src/stuff-house.js';
import {stuffPlan} from '../src/shared/arena.js';
import {recordRuin,pendingRuins,readRuin} from '../src/shared/ruin-record.js';
import {RuinView} from '../src/ruin-view.js';
const house=y=>({kind:'house',stuff:true,id:'fixture',seed:777,position:[70,y,0],rotation:0,hp:220,maxHp:220});
const pixel=(mesh,index)=>Array.from(mesh.instanceColor.array.slice(index*3,index*3+3));
const close=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1e-6);

test('final lower and raised remnants have identical live/archive burnt tones on every surviving part',()=>{
 for(const y of [0,7.2]){
  const s=house(y),w={};recordRuin(w,s);
  const bytes=pendingRuins(w)[0],view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),record=readRuin(view,0,0);
  const live=stuffBatch([s],()=>0),lot=live.userData.homes.get(s.id);lot.mesh=live;lot.ordinal=0;
  const pristine=live.instanceMatrix.array.slice(),colors=live.instanceColor.array.slice(),geometryAttrs=Object.keys(live.geometry.attributes);
  live.userData.pristineMatrices=Array.from({length:live.count},(_,i)=>{const m=new T.Matrix4();live.getMatrixAt(i,m);return m;});
  live.userData.baseMatrices=live.userData.pristineMatrices.map(m=>m.clone());
  poseHome(lot,0);assert.deepEqual(live.instanceMatrix.array,pristine);assert.deepEqual(live.instanceColor.array,colors);
  const before=live.instanceColor.version;
  poseHome(lot,9);assert.equal(live.instanceColor.version,before);assert.deepEqual(live.instanceColor.array,colors);
  poseHome(lot,10);assert.equal(live.instanceColor.version,before+1);
  const finalVersion=live.instanceColor.version,finalMatrix=live.instanceMatrix.array.slice();
  poseHome(lot,10);assert.equal(live.instanceColor.version,finalVersion);assert.deepEqual(live.instanceMatrix.array,finalMatrix);
  const scene=new T.Scene(),ruins=new RuinView(scene);ruins.append(view);
  assert.equal(scene.children.length,1);const archived=scene.children[0];
  assert.equal(archived.isInstancedMesh,true);assert.deepEqual(Object.keys(live.geometry.attributes),geometryAttrs);
  const visible=live.userData.parts.map((p,i)=>({p,i})).filter(({p})=>p.keep&(1<<record.form));
  assert.equal(archived.count,visible.length);
  for(let j=0;j<visible.length;j++){
   const {p,i}=visible[j],actual=pixel(live,i),old=Array.from(colors.slice(i*3,i*3+3));
   assert.ok(close(actual,pixel(archived,j)),'same archived and live soot tint');
   assert.ok(actual.reduce((a,b)=>a+b)<old.reduce((a,b)=>a+b),'final fragment is darker than pristine');
   const expected=ruinedHouseTint(new T.Color(),p).toArray();
   assert.ok(close(actual,expected));
  }
  poseHome(lot,0);assert.deepEqual(live.instanceColor.array,colors,'revert restores authored intact colors');
 }
});
test('all four fracture variants keep their original authored geometry and deterministic color treatment',()=>{
 const tint=new T.Color();
 for(let form=0;form<4;form++)for(const seed of [0,1,11,777,99999]){
  const parts=seededParts({...house(0),seed,ruin:true,form},stuffPlan(seed));
  assert.ok(parts.length>0);
  const original=JSON.stringify(parts),a=parts.map(p=>ruinedHouseTint(tint,p).toArray());
  const b=parts.map(p=>ruinedHouseTint(tint,p).toArray());
  assert.deepEqual(a,b);assert.equal(JSON.stringify(parts),original);
 }
});
