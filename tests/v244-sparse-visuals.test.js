import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {updateStructureInstanceBases,animateStructureInstanceHits} from '../src/structure-instance-visuals.js';
import {flushStableRanges} from '../src/visible-spans.js';
function referenceFlush(attribute,dirty,stats=null,limit=8){
 if(!dirty.length)return;
 for(const r of attribute.updateRanges||[])dirty.push({start:r.start,count:r.count});
 dirty.sort((a,b)=>a.start-b.start);
 let n=0;for(const r of dirty){const p=dirty[n-1];if(p&&p.start+p.count>=r.start)p.count=Math.max(p.count,r.start+r.count-p.start);else dirty[n++]=r;}
 dirty.length=n;
 if(dirty.length>limit){
  // Keep the largest gaps, merging the others in one linear pass. Avoid a
  // quadratic search/splice loop during a full 360-degree camera turn.
  const gaps=[];for(let i=1;i<dirty.length;i++)gaps.push({i,size:dirty[i].start-dirty[i-1].start-dirty[i-1].count});
  gaps.sort((a,b)=>b.size-a.size||a.i-b.i);const keep=new Set(gaps.slice(0,limit-1).map(g=>g.i));
  let j=1;for(let i=1;i<dirty.length;i++){const r=dirty[i],p=dirty[j-1];if(keep.has(i))dirty[j++]=r;else p.count=r.start+r.count-p.start;}dirty.length=j;
 }
 attribute.clearUpdateRanges();for(const r of dirty){attribute.addUpdateRange(r.start,r.count);if(stats)stats.dirtyBytes+=r.count*attribute.array.BYTES_PER_ELEMENT;}
 attribute.needsUpdate=true;dirty.length=0;
}

const hashText=s=>s.charCodeAt(s.length-1);
const tempPosition=new THREE.Vector3(),tempQuaternion=new THREE.Quaternion(),tempScale=new THREE.Vector3(),tempMatrix=new THREE.Matrix4();
const reference={
registerStructureMeshes(){
    for(const mesh of this.structureGroup.children){
     if(!mesh.isInstancedMesh||!Array.isArray(mesh.userData.records))continue;
     const records=mesh.userData.records;
     // Preserve UNWORN reference transforms/material colors for future HP
     // updates; never compound permanent damage scale onto old transforms.
     mesh.userData.pristineMatrices??=records.map((_,i)=>{
      const matrix=new THREE.Matrix4();mesh.getMatrixAt(i,matrix);return matrix;
     });
     mesh.userData.pristineColors??=records.map((_,i)=>{
      const color=new THREE.Color('#ffffff');
      if(mesh.instanceColor)mesh.getColorAt(i,color);
      return color;
     });
     mesh.userData.baseMatrices=records.map((record,i)=>{
      const matrix=mesh.userData.pristineMatrices[i].clone();
      const maxHp=record.maxHp|| (record.kind==='house'?220:record.kind==='tree'?90:140);
      const wear=THREE.MathUtils.clamp(1-(record.hp??maxHp)/maxHp,0,1);
      if(wear){
       matrix.decompose(tempPosition,tempQuaternion,tempScale);
       const direction=hashText(record.id)%2?1:-1;
       tempQuaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(wear*.11,0,wear*.28*direction)));
       tempPosition.y-=wear*tempScale.y*.09;
       tempScale.multiply(new THREE.Vector3(1-wear*.12,1-wear*.32,1-wear*.14));
       matrix.compose(tempPosition,tempQuaternion,tempScale);
      }
      if(mesh.userData.signIds&&(record.signDamage?.[mesh.userData.signIds[i]]??42)<=0){matrix.scale(new THREE.Vector3(0,0,0));}
      mesh.setMatrixAt(i,matrix);
      return matrix;
     });
     mesh.userData.baseColors=records.map((record,i)=>{
      const color=mesh.userData.pristineColors[i].clone();
      const maxHp=record.maxHp|| (record.kind==='house'?220:record.kind==='tree'?90:140);
      const wear=THREE.MathUtils.clamp(1-(record.hp??maxHp)/maxHp,0,1);
      // Scarred surfaces darken persistently while each hit also shakes
      // the object and throws chips. Damage is reconstructed from world HP.
      color.lerp(new THREE.Color('#332328'),wear*.68);
      mesh.setColorAt(i,color);
      return color.clone();
     });
     mesh.instanceMatrix.needsUpdate=true;
     mesh.instanceColor.needsUpdate=true;
    }
   },
animate(mesh,structureHitTimes,now){
 const owner={structureHitTimes};
     const records=mesh.userData?.records,bases=mesh.userData?.baseMatrices;
    if(!records||!bases)return;
    let changed=false;
    mesh.userData.lastHitIndices??=new Set();
    for(let i=0;i<records.length;i++){
     const hit=owner.structureHitTimes.get(records[i].id),wasHit=mesh.userData.lastHitIndices.has(i);
     if(!hit&&!wasHit)continue;
     const age=hit?Math.min(1,(now-hit.start)/550):1;
     tempMatrix.copy(bases[i]);
     if(hit){
      const jitter=Math.sin(age*26)*(1-age)*.23;
      tempMatrix.elements[12]+=jitter;
      tempMatrix.elements[14]+=Math.cos(age*32)*(1-age)*.13;
      mesh.userData.lastHitIndices.add(i);
     }else mesh.userData.lastHitIndices.delete(i);
     mesh.setMatrixAt(i,tempMatrix);
     const baseColor=mesh.userData.baseColors?.[i]||new THREE.Color('#ffffff');mesh.setColorAt(i,hit?new THREE.Color('#ff253d').lerp(baseColor,age):baseColor);
     changed=true;
    }
    if(changed){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
}
};
function make(n){
 const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),n);
 mesh.userData.records=Array.from({length:n},(_,i)=>({id:'s'+i,kind:'house',hp:220,maxHp:220,signDamage:{a:42}}));
 mesh.userData.signIds=Array(n).fill('a');
 for(let i=0;i<n;i++){const m=new THREE.Matrix4().compose(new THREE.Vector3(i*1.3,.5,i*.04),new THREE.Quaternion().setFromEuler(new THREE.Euler(0,i*.11,0)),new THREE.Vector3(1.3,2.4,.7));mesh.setMatrixAt(i,m);mesh.setColorAt(i,new THREE.Color().setRGB(.2,.5,i/n));}
 return mesh;
}
function same(a,b){assert.deepEqual(a.instanceMatrix.array,b.instanceMatrix.array);assert.deepEqual(a.instanceColor.array,b.instanceColor.array);assert.deepEqual(a.userData.baseMatrices.map(m=>m.elements),b.userData.baseMatrices.map(m=>m.elements));assert.deepEqual(a.userData.baseColors.map(c=>c.toArray()),b.userData.baseColors.map(c=>c.toArray()));}
function clear(mesh){mesh.instanceMatrix.clearUpdateRanges();mesh.instanceColor.clearUpdateRanges();}
test('sparse damage snapshots and hit animation preserve every matrix/color exactly, including broken signs and flash expiry',()=>{
 const a=make(128),b=make(128),owner={structureGroup:{children:[a]}};
 reference.registerStructureMeshes.call(owner);updateStructureInstanceBases(b,hashText);same(a,b);clear(b);
 const hits=new Map();
 for(let frame=0;frame<120;frame++){
  const i=(frame*17)%128,now=frame*17;
  if(frame%4===0){for(const mesh of [a,b]){const d=mesh.userData;d.records=d.records.map((r,j)=>j===i?{...r,hp:Math.max(0,r.hp-40),signDamage:{a:frame%12===0?0:42}}:r);}reference.registerStructureMeshes.call(owner);updateStructureInstanceBases(b,hashText);same(a,b);}
  if(frame%5===0)hits.set('s'+i,{start:now,until:now+550});
  for(const [id,h] of hits)if(now>=h.until)hits.delete(id);
  reference.animate(a,hits,now);animateStructureInstanceHits(b,hits,now);same(a,b);
  if(frame%3===0)clear(b);
 }
 reference.animate(a,new Map(),5000);animateStructureInstanceHits(b,new Map(),5000);same(a,b);
 clear(b);const version=b.instanceMatrix.version;
 updateStructureInstanceBases(b,hashText);assert.equal(b.instanceMatrix.version,version);
});
test('one damaged building in 1000 uploads only its 16 matrix and 3 color components, retaining pending writes',()=>{
 const mesh=make(1000);updateStructureInstanceBases(mesh,hashText);clear(mesh);
 mesh.userData.records[143]={...mesh.userData.records[143],hp:120};
 updateStructureInstanceBases(mesh,hashText);assert.deepEqual(mesh.instanceMatrix.updateRanges,[{start:143*16,count:16}]);assert.deepEqual(mesh.instanceColor.updateRanges,[{start:143*3,count:3}]);
 mesh.userData.records[900]={...mesh.userData.records[900],hp:80};updateStructureInstanceBases(mesh,hashText);
 assert.deepEqual(mesh.instanceMatrix.updateRanges,[{start:143*16,count:16},{start:900*16,count:16}]);assert.deepEqual(mesh.instanceColor.updateRanges,[{start:143*3,count:3},{start:900*3,count:3}]);
});
test('bounded largest-gap selection exactly matches previous upload ranges including ties and pending ranges',()=>{
 let seed=7831;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const a=new THREE.BufferAttribute(new Float32Array(16000),1),b=new THREE.BufferAttribute(new Float32Array(16000),1);
 for(let frame=0;frame<2000;frame++){
  const ranges=Array.from({length:1+Math.floor(rand()*320)},()=>({start:Math.floor(rand()*15500),count:1+Math.floor(rand()*30)}));
  const sa={dirtyBytes:0},sb={dirtyBytes:0},limit=1+frame%12;
  referenceFlush(a,ranges.map(r=>({...r})),sa,limit);flushStableRanges(b,ranges.map(r=>({...r})),sb,limit);
  assert.deepEqual(b.updateRanges,a.updateRanges);assert.deepEqual(sb,sa);
  if(frame%3===0){a.clearUpdateRanges();b.clearUpdateRanges();}
 }
});
