import * as THREE from 'three';
export const ART_RANGE=1,ART_SURFACE=2,ART_LABEL=4;
const center=new THREE.Vector3();
// Camera distance is independent of fog; editing is exempt. Distance
// uses the exhibit root center, not mutable mesh bounds.
export function artworkWithinRange(root,eye,limit=60){
 if(root.userData.editing)return true;
 if(!eye||!Number.isFinite(limit))return true;
 root.getWorldPosition(center);return center.distanceToSquared(eye)<=limit*limit;
}
// For animated/model geometry retain Three's native per-mesh frustum
// tests; never guess static bounds for skinned animation.
export function artworkRenderClass(root,view,limit=60){
 if(!root.visible)return 0;if(root.userData.editing)return ART_RANGE|ART_SURFACE|ART_LABEL;
 if(!artworkWithinRange(root,view.eye,limit))return 0;
 const d=root.userData.depthParts;
 if(!d)return ART_RANGE|ART_SURFACE;
 let result=ART_RANGE;const frustum=view.frustum;
 for(let i=0;i<3;i++){const part=i===0?d.front:i===1?d.back:d.side;if(!part?.visible)continue;part.updateWorldMatrix(false,false);if(part.frustumCulled===false||frustum.intersectsObject(part)){result|=ART_SURFACE;break;}}
 const plate=root.userData.titlePlate;
 if(plate?.visible){plate.updateWorldMatrix(false,false);const text=plate.userData.textSprite;if(plate.frustumCulled===false||frustum.intersectsSprite(plate))result|=ART_LABEL;else if(text?.visible){text.updateWorldMatrix(false,false);if(text.frustumCulled===false||frustum.intersectsSprite(text))result|=ART_LABEL;}}
 return result;
}

// Entry runs once. Keep the world manifest immutable and rank by the placed
// position, not upload time. Full-quality decoding still uses the same lanes.
export function orderArtworkEntry(records,layouts,eye){
 if(!records?.length||![eye?.x,eye?.y,eye?.z].every(Number.isFinite))return records;
 const rank=record=>{
  const p=layouts?.[record.id]?.position??record.position;
  if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))return Infinity;
  return (p[0]-eye.x)**2+(p[1]-eye.y)**2+(p[2]-eye.z)**2;
 };
 return records.map((record,index)=>({record,index,rank:rank(record)}))
  .sort((a,b)=>(a.rank-b.rank)||a.index-b.index).map(({record})=>record);
}

// Background media may wait only when its authoritative root is completely
// outside the already-established camera range. Unknown positions never defer.
// Apple native-pressure uses the existing 75m artwork guard so a fast turn or
// approach can admit the original before it enters the ordinary render range.
export function deferColdArtworkInstall(position,eye,range,{busy=false,pressure=false,guardRange=75}={}){
 if(!busy&&!pressure||!Array.isArray(position)||position.length!==3||!position.every(Number.isFinite)||![eye?.x,eye?.y,eye?.z,range].every(Number.isFinite)||range<0)return false;
 const distance=(position[0]-eye.x)**2+(position[1]-eye.y)**2+(position[2]-eye.z)**2,guard=Math.max(range,guardRange);
 return busy&&distance>range*range||pressure&&distance>guard*guard;
}
// A single center-ray test per artwork jump. No triangle raycast or frame polling.
export function artworkOccluders(artworks,target,eye,center){
 const direction=new THREE.Vector3().subVectors(center,eye),distance=direction.length(),hits=[];
 if(distance<.001)return hits;
 const ray=new THREE.Ray(eye,direction.divideScalar(distance)),box=new THREE.Box3(),point=new THREE.Vector3();
 for(const [id,root] of artworks){
  if(id===target||!root.visible||root.userData.editing)continue;
  const parts=root.userData.depthParts;
  if(parts){root.updateWorldMatrix(true,false);box.makeEmpty();for(const part of [parts.front,parts.back,parts.side])if(part?.visible)box.expandByObject(part);}
  else box.setFromObject(root);
  if(!box.isEmpty()&&(box.containsPoint(eye)||(ray.intersectBox(box,point)&&point.distanceToSquared(eye)<distance*distance)))hits.push(root);
 }
 return hits;
}
export function setArtworkOcclusion(roots,opacity,originals){
 if(opacity>=1){restoreArtworkOcclusion(originals);return;}
 for(const root of roots)root.traverse(part=>{
  if(!part.isMesh)return;
  const materials=Array.isArray(part.material)?part.material:[part.material];
  for(const m of materials){
   if(!m)continue;
   let original=originals.get(m);
   if(!original){original={opacity:m.opacity,transparent:m.transparent,depthWrite:m.depthWrite};originals.set(m,original);}
   m.opacity=original.opacity*opacity;
   if(!m.transparent){m.transparent=true;m.needsUpdate=true;}
   m.depthWrite=false;
  }
 });
}
export function restoreArtworkOcclusion(originals){
 for(const [m,old] of originals){
  m.opacity=old.opacity;m.depthWrite=old.depthWrite;
  if(m.transparent!==old.transparent){m.transparent=old.transparent;m.needsUpdate=true;}
 }
 originals.clear();
}
