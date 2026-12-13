import * as THREE from 'three';
import {damagePart} from './stuff-house.js';
import {flushStableRanges} from './visible-spans.js';

// Weak ownership: removing a mesh also releases its indexing metadata.
// Instance transforms and color arithmetic remain exactly the old authored
// formulas; only unchanged instances and untouched GPU ranges are skipped.
const states=new WeakMap();
const position=new THREE.Vector3(),rotation=new THREE.Quaternion(),scale=new THREE.Vector3();
const euler=new THREE.Euler(),wearRotation=new THREE.Quaternion(),wearScale=new THREE.Vector3();
const matrix=new THREE.Matrix4(),flashColor=new THREE.Color(),damageColor=new THREE.Color('#332328');
const white=new THREE.Color('#ffffff');
function stateFor(mesh,records,verify=false){
 let s=states.get(mesh);
 if(!s){s={indices:new Map(),wear:[],hidden:[],ids:[],matrixDirty:[],colorDirty:[],hits:new Set()};states.set(mesh,s);}
 if(!verify&&s.source===records&&s.ids.length===records.length)return s;
 s.source=records;
 if(s.ids.length!==records.length||records.some((r,i)=>s.ids[i]!==r.id)){
  s.indices.clear();s.ids=records.map(r=>r.id);s.wear.length=s.hidden.length=0;
  for(let i=0;i<records.length;i++){const id=records[i].id;let list=s.indices.get(id);if(!list)s.indices.set(id,list=[]);list.push(i);}
 }
 return s;
}
function mark(s,i){s.matrixDirty.push({start:i*16,count:16});s.colorDirty.push({start:i*3,count:3});}
function upload(mesh,s){flushStableRanges(mesh.instanceMatrix,s.matrixDirty);if(mesh.instanceColor)flushStableRanges(mesh.instanceColor,s.colorDirty);else s.colorDirty.length=0;}
export function updateStructureInstanceBases(mesh,hashText){
 const d=mesh.userData,records=d.records,s=stateFor(mesh,records,true);
 d.pristineMatrices??=records.map((_,i)=>{const m=new THREE.Matrix4();mesh.getMatrixAt(i,m);return m;});
 d.pristineColors??=records.map((_,i)=>{const c=new THREE.Color('#ffffff');if(mesh.instanceColor)mesh.getColorAt(i,c);return c;});
 const bases=d.baseMatrices??=[],colors=d.baseColors??=[];
 bases.length=colors.length=records.length;
 for(let i=0;i<records.length;i++){
  const record=records[i],maxHp=record.maxHp||(record.kind==='house'?220:record.kind==='tree'?90:140);
  const wear=THREE.MathUtils.clamp(1-(record.hp??maxHp)/maxHp,0,1);
  const hidden=!!d.signIds&&(record.signDamage?.[d.signIds[i]]??42)<=0;
  if(s.wear[i]!==wear||s.hidden[i]!==hidden||!bases[i]||!colors[i]){
   const base=(bases[i]??=new THREE.Matrix4()).copy(d.pristineMatrices[i]);
   if(wear&&d.parts&&record.kind==='house')damagePart(base,d.parts[i],record,wear);
   else if(wear){
    base.decompose(position,rotation,scale);
    const direction=hashText(record.id)%2?1:-1;
    rotation.multiply(wearRotation.setFromEuler(euler.set(wear*.11,0,wear*.28*direction)));
    position.y-=wear*scale.y*.09;
    scale.multiply(wearScale.set(1-wear*.12,1-wear*.32,1-wear*.14));
    base.compose(position,rotation,scale);
   }
   if(hidden)base.scale(wearScale.set(0,0,0));
   (colors[i]??=new THREE.Color()).copy(d.pristineColors[i]).lerp(damageColor,wear*.68);
   s.wear[i]=wear;s.hidden[i]=hidden;
  }else if(!d.lastHitIndices?.has(i))continue;
  // The old snapshot path resets any active flash to the base before the
  // animation tick, so retain that ordering for the currently hit slots.
  mesh.setMatrixAt(i,bases[i]);mesh.setColorAt(i,colors[i]);mark(s,i);
 }
 upload(mesh,s);
}
export function animateStructureInstanceHits(mesh,hits,now){
 const d=mesh.userData,records=d.records,bases=d.baseMatrices;
 if(!records||!bases)return;
 const previous=d.lastHitIndices??=new Set();
 if(!hits.size&&!previous.size)return;
 const s=stateFor(mesh,records),active=s.hits;active.clear();
 for(const i of previous)active.add(i);
 for(const id of hits.keys())for(const i of s.indices.get(id)||[])active.add(i);
 for(const i of active){
  const record=records[i];if(!record)continue;
  const hit=hits.get(record.id),wasHit=previous.has(i);if(!hit&&!wasHit)continue;
  const age=hit?Math.min(1,(now-hit.start)/550):1;
  matrix.copy(bases[i]);
  if(hit){
   matrix.elements[12]+=Math.sin(age*26)*(1-age)*.23;
   matrix.elements[14]+=Math.cos(age*32)*(1-age)*.13;
   previous.add(i);
  }else previous.delete(i);
  mesh.setMatrixAt(i,matrix);
  const base=d.baseColors?.[i]||white;mesh.setColorAt(i,hit?flashColor.set('#ff253d').lerp(base,age):base);
  mark(s,i);
 }
 active.clear();upload(mesh,s);
}
