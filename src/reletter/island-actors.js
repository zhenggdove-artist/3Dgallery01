// Original Nangan actor loader/animation; unrelated island scene intentionally excluded.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {chimeraById} from './chimera-catalog.js';
import {attachChimera,animateChimera} from './chimera-art.js';
const gltfs=new Map(),filteredClips=new WeakMap();
// Retain only the assets actually consumed by actor cloning. GLTFLoader's
// parser owns dependency promises, intermediate buffers and unused scenes;
// never pin that parser in our long-lived cache after loadAsync settles.
export function retainIslandAsset(asset){return {scene:asset.scene,animations:asset.animations,nanganClipYaw:asset.nanganClipYaw};}
const loadIslandAsset=file=>new GLTFLoader().loadAsync(file).then(retainIslandAsset);
// AnimationMixer/Action own independent playback state. Track times and
// values are immutable asset data; preserve the exact prior filtering.
export function sharedIslandClips(asset){let clips=filteredClips.get(asset);if(!clips){clips=asset.animations.map(clip=>new T.AnimationClip(clip.name,clip.duration,clip.tracks.filter(t=>!t.name.endsWith('.position')||!/hips|root|armature|mixamorig/i.test(t.name)),clip.blendMode));filteredClips.set(asset,clips);}return clips;}
// A skinned vertex is a weighted average of points transformed by its bones.
// The union of each bone's transformed influence box encloses that average.
const islandSkinEnvelopes=new WeakMap();
export function installIslandSkinBounds(mesh){
 const geometry=mesh.geometry,skeleton=mesh.skeleton,{position,skinIndex,skinWeight}=geometry.attributes;
 if(!mesh.isSkinnedMesh||!skeleton?.bones.length||!position?.count||!skinIndex||!skinWeight||geometry.morphAttributes.position?.length)return false;
 const binding=[...mesh.bindMatrix.elements,...skeleton.boneInverses.flatMap(m=>m.elements)].join(',');
 let layouts=islandSkinEnvelopes.get(geometry);
 if(!layouts){layouts=new Map();islandSkinEnvelopes.set(geometry,layouts);}
 let layout=layouts.get(binding);
 if(layout===undefined){
  const boxes=skeleton.bones.map(()=>new T.Box3());
  const local=skeleton.boneInverses.map(m=>m.clone().multiply(mesh.bindMatrix));
  const base=new T.Vector3(),point=new T.Vector3(),indices=new T.Vector4(),weights=new T.Vector4();
  let maxError=0,valid=true;
  for(let i=0;i<position.count&&valid;i++){
   base.fromBufferAttribute(position,i);
   indices.fromBufferAttribute(skinIndex,i);weights.fromBufferAttribute(skinWeight,i);
   const error=Math.abs(weights.x+weights.y+weights.z+weights.w-1);
   if(!Number.isFinite(error)||error>.001){valid=false;break;}
   maxError=Math.max(maxError,error);
   for(let j=0;j<4;j++){
    const weight=weights.getComponent(j),bone=indices.getComponent(j);
    if(weight===0)continue;
    if(weight<0||!boxes[bone]){valid=false;break;}
    boxes[bone].expandByPoint(point.copy(base).applyMatrix4(local[bone]));
   }
  }
  layout=valid?{influences:boxes.flatMap((box,index)=>box.isEmpty()?[]:[{
   index,center:box.getCenter(new T.Vector3()),extent:box.getSize(new T.Vector3()).multiplyScalar(.5)
  }]),maxError}:null;
  layouts.set(binding,layout);
 }
 if(!layout)return false;
 const bounds=new T.Box3(),point=new T.Vector3(),transform=new T.Matrix4(),sphere=new T.Sphere();
 mesh.computeBoundingSphere=function(){
  bounds.makeEmpty();
  for(const {index,center,extent} of layout.influences){
   transform.multiplyMatrices(this.bindMatrixInverse,this.skeleton.bones[index].matrixWorld);
   const e=transform.elements,{x,y,z}=point.copy(center).applyMatrix4(transform);
   // An affine box maps to the transformed center plus the absolute linear
   // transform of its half-extents. This avoids transforming eight corners.
   const dx=Math.abs(e[0])*extent.x+Math.abs(e[4])*extent.y+Math.abs(e[8])*extent.z;
   const dy=Math.abs(e[1])*extent.x+Math.abs(e[5])*extent.y+Math.abs(e[9])*extent.z;
   const dz=Math.abs(e[2])*extent.x+Math.abs(e[6])*extent.y+Math.abs(e[10])*extent.z;
   bounds.expandByPoint(point.set(x-dx,y-dy,z-dz));
   bounds.expandByPoint(point.set(x+dx,y+dy,z+dz));
  }
  const a=bounds.min,b=bounds.max;
  const extent=Math.max(Math.abs(a.x),Math.abs(a.y),Math.abs(a.z),Math.abs(b.x),Math.abs(b.y),Math.abs(b.z));
  bounds.expandByScalar(.001+extent*(layout.maxError+.00001));
  this.boundingSphere=bounds.getBoundingSphere(sphere);
 };
 mesh.boundingSphere=null;
 mesh.frustumCulled=true;
 return true;
}
export async function preloadIslandModels(progress=()=>{}){const files=['art/island-auntie.glb','art/island-uncle.glb','art/island-flower.glb',...['cow','deer','fox'].map(k=>'art/kenney-animals/'+k+'.glb')];let done=0;for(const file of files){if(!gltfs.has(file))gltfs.set(file,loadIslandAsset(file));try{await gltfs.get(file);}catch(e){gltfs.delete(file);throw e;}progress(++done,files.length);}return Promise.all(files.map(file=>gltfs.get(file)));}
export async function islandModel(kind,targetHeight=1){const definition=chimeraById(kind);if(definition){const root=await islandModel(definition.base,targetHeight);attachChimera(root,definition,targetHeight);return root;}const file=['cow','deer','fox'].includes(kind)?'art/kenney-animals/'+kind+'.glb':kind==='auntie'?'art/island-auntie.glb':kind==='foreman'?'art/foreman-rig.glb':'art/island-'+kind+'.glb';let task=gltfs.get(file);if(!task){task=loadIslandAsset(file);gltfs.set(file,task);}const asset=await task,model=clone(asset.scene),root=new T.Group(),pivot=new T.Group();model.updateMatrixWorld(true);const box=new T.Box3().setFromObject(model),height=box.max.y-box.min.y;model.position.y-=box.min.y;model.position.x-=(box.min.x+box.max.x)/2;model.position.z-=(box.min.z+box.max.z)/2;pivot.add(model);pivot.scale.setScalar(targetHeight/height);pivot.rotation.y=0;root.add(pivot);const materials=[],boundedSkins=[];model.traverse(o=>{if(o.isMesh){o.frustumCulled=false;if(installIslandSkinBounds(o))boundedSkins.push(o);o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();for(const m of Array.isArray(o.material)?o.material:[o.material])materials.push([m,m.color?.clone()]);}});const mixer=new T.AnimationMixer(model),actions={};for(const c of sharedIslandClips(asset))actions[c.name]=mixer.clipAction(c);const bones={};model.traverse(o=>{if(o.isBone)bones[o.name.replace(/[^a-z0-9]/gi,'').replace(/^mixamorig\d*/i,'')]=o;});const clipYaw=asset.nanganClipYaw||{};if(!asset.nanganClipYaw){const forward=new T.Vector3(),toe=new T.Vector3(),foot=new T.Vector3();for(const [name,action] of Object.entries(actions)){mixer.stopAllAction();action.reset().play();forward.set(0,0,0);for(let i=0;i<8;i++){mixer.setTime(action.getClip().duration*(i+.5)/8);model.updateMatrixWorld(true);for(const side of ['Left','Right']){const a=bones[side+'Foot'],b=bones[side+'ToeBase'];if(a&&b){b.getWorldPosition(toe);a.getWorldPosition(foot);toe.sub(foot);toe.y=0;if(toe.lengthSq()>.000001)forward.add(toe.normalize());}}}clipYaw[name]=forward.lengthSq()>.001?-Math.atan2(forward.x,forward.z):0;}mixer.stopAllAction();mixer.setTime(0);asset.nanganClipYaw=clipYaw;}
root.userData={mixer,actions,clipYaw,materials,boundedSkins,pivot,bones,kind,nanganActor:true,nanganHeight:targetHeight,active:null};return root;}
// Prefer the asset's true WALK cycle. When a legacy human GLB contains only
// Run and Idle, use an Idle-backed procedural leg/arm gait instead of Run.
export function animateIslandModel(root,b,dt,now){
 animateChimera(root,now,b.moving&&!b.paused);
 const u=root.userData,activeMotion=b.skills?.find(s=>s.phase==='active')?.motion;
 const freezing=activeMotion==='freeze';
 // Never select the imported Run clip at runtime: its uncle torso pitches
 // forward and feet trail behind. Laser strafing uses the walk cycle; only
 // the freezing attack can use Kick.
 const walking=!b.leap&&!freezing&&(!!b.moving||activeMotion==='beam');
 const walk=u.actions.Walk||u.actions.walk||u.actions.Walking||u.actions.walking||u.actions.stroll;
 const idle=u.actions.Idle||u.actions.idle;
 const jump=u.actions.Jump||u.actions.jump;
 const kick=u.actions.Kick||u.actions.kick;
 const action=b.leap?(jump||idle||walk):freezing?(kick||idle||walk):
  walking?(walk||idle):(idle||walk||Object.values(u.actions)[0]);
 if(action&&u.active!==action){
  u.active?.fadeOut(.12);u.pivot.rotation.y=u.clipYaw[action.getClip().name]||0;
  action.reset().fadeIn(.12).play();u.active=action;u.mixer.update(.001);
 }
 if(u.active)u.active.setEffectiveTimeScale(1);
 const procedural=walking&&!walk&&!!idle&&action===idle;
 if(!procedural&&u.walkGait){
  for(const [bone,rest] of u.walkGait)bone.quaternion.copy(rest);
  u.walkGait=null;
 }
 if(!b.paused)u.mixer.update(dt);
 if(procedural){
  if(!u.walkGait){
   u.walkGait=[['LeftUpLeg',.29],['RightUpLeg',-.29],
    ['LeftArm',-.19],['RightArm',.19]].map(([part,amount])=>
     u.bones?.[part]?[u.bones[part],u.bones[part].quaternion.clone(),amount]:null).filter(Boolean);
  }
  const phase=Math.sin(u.mixer.time*5.0);
  for(const [bone,rest,amount] of u.walkGait){
   bone.quaternion.copy(rest);bone.rotateX(amount*phase);
  }
 }
 for(const mesh of u.boundedSkins||[])mesh.boundingSphere=null;
 for(const [m,color] of u.materials){
  if(!color)continue;m.color.copy(color);
  if(b.lastHit&&u.seenHit!==b.lastHit){u.seenHit=b.lastHit;u.flashUntil=now+300;}
  if(now<(u.flashUntil||0))m.color.set('#ff253b');
  else if(b.effects?.slow?.until>now)m.color.lerp(new T.Color('#56aaff'),.6);
 }
}
