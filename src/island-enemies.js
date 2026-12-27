import * as THREE from 'three';
import {MonsterAttackEffects} from './monster-attack-effects.js';
import {islandModel,animateIslandModel} from './reletter/island-actors.js';
import {createEnemySpellEffect,updateEnemySpellEffect} from './reletter/temple-spell-effects.js';
import {ISLAND_ENEMIES,ENEMY_HEIGHT,monsterBeamEndpoint} from './shared/island-combat.js';
import {MONSTER_PACK_SIZE} from './shared/monster-pack.js';
import {setHealthBar,faceHealthBar} from './health-bars.js';
import {samplePanBlastPosition} from './shared/pan-blast-flight.js';
import {cityBlocked,cityGuardianTraversalHeight} from './shared/city-layout.js';
import {trackImmutableAttributeUploads,staticAttributeArchiveInfo,recoverStaticAttribute} from './static-texture-archive.js';
import {useStablePaintPixels} from './paint-texture-source.js';

// One shared red anger mark, attached only after the first hit on a rig.
let angerMaterial;
export function showAnger(root,state,now){
 let mark=root.userData.angerMark;
 const age=now-state.lastHitAt;
 if(!state.lastHitAt||age>=900||age< -1000){
  if(mark?.visible)mark.visible=false;
  return;
 }
 if(!mark){
  if(!angerMaterial){
   if(root.userData.failedAngerHit===state.lastHitAt)return;
   const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
   const c=canvas.getContext('2d');
   if(!c||c.isContextLost?.()){
    canvas.width=canvas.height=0;root.userData.failedAngerHit=state.lastHitAt;
    globalThis.templeIphoneDiag?.rare('anger-canvas-unavailable');
    return;
   }
   c.translate(32,32);c.lineJoin='round';
   for(let i=0;i<4;i++){
    c.beginPath();c.moveTo(4,-27);c.quadraticCurveTo(5,-5,27,-4);
    c.lineTo(27,-11);c.quadraticCurveTo(11,-11,11,-27);c.closePath();
    c.strokeStyle='#600617';c.lineWidth=3;c.stroke();c.fillStyle='#ff2020';c.fill();
    c.rotate(Math.PI/2);
   }
   const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
   angerMaterial=new THREE.SpriteMaterial({map,depthWrite:false,toneMapped:false});
  }
  mark=root.userData.angerMark=new THREE.Sprite(angerMaterial);
  mark.scale.setScalar(.95);root.add(mark);
 }
 mark.visible=true;mark.position.set(.46,(state.bodyHeight||ENEMY_HEIGHT)+(root.paperPose?1.9:1.3),0);
}
const makeInvisible=root=>{root.visible=false;return root;};
// GLTF actor clones share geometry, but retain the original CPU arrays.
// Only immutable non-position, non-index attributes enter this archive.
// Do not touch morphs, interleaved attributes, instance data, or bone state.
export function islandImmutableAttributes(actors){
 const unique=new Set();
 for(const root of actors)root?.traverse(o=>{
  if(!o.isMesh||!o.geometry)return;
  for(const name of ['normal','uv','uv1','uv2','tangent','color','skinWeight']){
   const a=o.geometry.getAttribute(name);
   if(a?.isBufferAttribute&&!a.isInterleavedBufferAttribute&&a.usage===THREE.StaticDrawUsage)unique.add(a);
  }
 });
 return [...unique];
}
export class IslandEnemies{
 constructor(scene,{loadTestModel=islandModel}={}){
  this.loadTestModel=loadTestModel;this.testModels=new Map();
  this.scene=scene;this.models=new Map();this.spells=new Map();this.current=null;this.extraModels=[];
  this.extraStates=[];this.extraLive=[];this.attackEffects=new MonsterAttackEffects(scene);
 }
 async load(){
  await Promise.all([
   ...ISLAND_ENEMIES.map(async kind=>{
    const root=makeInvisible(await islandModel(kind,ENEMY_HEIGHT));
    root.name='Giant Nangan enemy: '+kind;this.models.set(kind,root);
   }),
   ...Array.from({length:MONSTER_PACK_SIZE},(_,i)=>(async()=>{
    const kind=ISLAND_ENEMIES[i%ISLAND_ENEMIES.length],root=makeInvisible(await islandModel(kind,ENEMY_HEIGHT));
    root.name='Sixfold outer monster '+(i+1)+' · '+kind;this.extraModels[i]=root;
   })())
  ]);
 }
 // Prewarm every real gameplay pose: upright Walk, frost Kick, Jump, Idle.
 // Compiling invisible geometry alone does not initialize GPU vertex buffers.
 restoreImmutableAttributes(){for(const a of this.immutableAttributes||[])recoverStaticAttribute(a);}
 immutableAttributeSavings(){return (this.immutableAttributes||[]).reduce((n,a)=>{const state=staticAttributeArchiveInfo(a);return n+(state?state.rawBytes-state.bytes:0);},0);}
 async warmModels(renderer,camera,wait=null){
  const actors=[...this.models.values(),...this.extraModels].filter(Boolean);
  const stage=new THREE.Scene(),view=camera.clone();
  view.position.set(0,14,38);view.lookAt(0,4,0);view.updateMatrixWorld(true);
  const stageLight=new THREE.HemisphereLight('#ffffff','#555555',1);stage.add(stageLight);
  const target=new THREE.WebGLRenderTarget(32,32),previous=renderer.getRenderTarget();
  const saved=actors.map(root=>({root,parent:root.parent,position:root.position.clone(),visible:root.visible}));
  const archive=useStablePaintPixels()&&wait?trackImmutableAttributeUploads(this.immutableAttributes=islandImmutableAttributes(actors)):null;
  try{
   for(let i=0;i<actors.length;i++){
    const root=actors[i];root.position.set((i%4-1.5)*7,0,(Math.floor(i/4)-.5)*5);
    root.visible=true;stage.add(root);
   }
   for(const pose of ['jump','walk','freeze','idle']){
    for(const root of actors)animateIslandModel(root,{
     moving:pose==='walk',leap:pose==='jump',patrolling:false,
     skills:pose==='freeze'?[{motion:'freeze',phase:'active'}]:[],
    },.017,0);
    // The original stage draws warm vertex/bone buffers. On the last pose,
    // also select the exact program used by the arena's lights and fog.
    if(pose==='idle'){
     // Three combines lights from both scenes when targetScene is passed.
     // Exclude the preview-only lamp for the live compile, then restore it
     // before the existing offscreen draw.
     stageLight.removeFromParent();
     try{await renderer.compileAsync(stage,view,this.scene);}finally{stage.add(stageLight);}
    }else await renderer.compileAsync(stage,view);
    renderer.setRenderTarget(target);renderer.render(stage,view);
   }
   return actors.length;
  }finally{
   renderer.setRenderTarget(previous);target.dispose();
   for(const {root,parent,position,visible} of saved){
    root.removeFromParent();if(parent)parent.add(root);
    root.position.copy(position);root.visible=visible;
    root.userData.pivot.position.y=0;root.userData.pivot.rotation.x=0;
   }
   if(archive)try{const bytes=await archive(renderer,wait);globalThis.templeIphoneDiag?.mark('island-immutable-archive',bytes,this.immutableAttributeSavings(),this.immutableAttributes.length);}catch(error){console.warn('Island immutable attribute archive unavailable',error);}
  }
 }
 sync(state,extras=[],paperRigs=null){
  this.state=state;
  const next=state?.active?this.models.get(state.model)||this.models.get(ISLAND_ENEMIES[0]):null;
  if(this.current!==next||this.generation!==state?.id){
   if(this.current){this.current.visible=false;this.current.removeFromParent();}
   this.current=next;this.generation=state?.id;
   if(next)next.position.fromArray(state.position);
  }
  // Park dormant rigs outside the scene so Three does not walk their bones.
  // Keep their models, mixers, textures and warmed GPU objects for reuse.
  if(next){next.visible=true;if(next.parent!==this.scene)this.scene.add(next);}
  this.extraStates=extras;
  this.extraLive=[];
  for(let i=0;i<this.extraModels.length;i++){
   const root=this.extraModels[i],mob=this.extraStates[i];
   if(!root)continue;
   root.visible=!!mob?.active&&!mob.gmTest;
   if(root.visible){
    if(root.parent!==this.scene)this.scene.add(root);
    if(root.userData.monsterId!==mob.id){root.userData.monsterId=mob.id;root.position.fromArray(mob.position);}
    this.extraLive.push({root,state:mob});
   }else if(root.parent===this.scene)root.removeFromParent();
  }
  this.syncTestModels(extras,paperRigs);
 }
 // Model clones are allocated only for real live command-spawned entities.
 // Geometry and textures belong to the existing shared GLTF cache.
 disposeTestModel(root){
  this.onTestRemoved?.(root);root.removeFromParent();
  if(root.releasePaper)return root.releasePaper();
  const u=root.userData;u.mixer?.stopAllAction();if(u.mixer)u.mixer.uncacheRoot(u.mixer.getRoot());
  for(const [material] of u.materials||[])material.dispose();
  const skeletons=new Set();root.traverse(o=>{if(o.isSkinnedMesh&&o.skeleton)skeletons.add(o.skeleton);});
  for(const skeleton of skeletons)skeleton.dispose();
 }
 syncTestModels(extras,paperRigs){
  if(!this.testModels.size&&!extras.at(-1)?.gmTest)return;
  const live=new Set();
  for(const mob of extras){
   if(!mob?.gmTest||!mob.active)continue;
   live.add(mob.id);let entry=this.testModels.get(mob.id);
   const paper=paperRigs?.[mob.id];
   if(entry&&paper&&entry.media!==paper.media){
    if(entry.root)this.disposeTestModel(entry.root);
    this.testModels.delete(mob.id);entry=null;
   }
   if(!entry){
    if(mob.drawn&&!paper)continue;
    entry={state:mob,root:null,media:paper?.media};this.testModels.set(mob.id,entry);
    Promise.resolve().then(()=>paper?
     import('./paper-model.js').then(({createPaperModel})=>createPaperModel(paper,ENEMY_HEIGHT)):
     this.loadTestModel(mob.model,ENEMY_HEIGHT)).then(root=>{
     if(this.testModels.get(mob.id)!==entry){this.disposeTestModel(root);return;}
     entry.root=root;root.name='GM test Art Master';root.userData.monsterId=mob.id;
     root.position.fromArray(entry.state.position);root.visible=true;this.scene.add(root);
     this.extraLive.push({root,state:entry.state});this.onTestAdded?.(root,entry.state);
    }).catch(error=>console.warn('Test Art Master model:',error.message));
   }
   entry.state=mob;
   if(entry.root)this.extraLive.push({root:entry.root,state:mob});
  }
  for(const [id,entry] of this.testModels)if(!live.has(id)){
   this.testModels.delete(id);if(entry.root)this.disposeTestModel(entry.root);
  }
 }
 updateModel(root,state,dt,now,camera){
  if(!root||!state?.active)return;
  if(root.paperPose)return root.paperPose(state,now,camera);
  const restore=root.userData.attackRestore??=new Map();
  for(const [bone,q] of restore)bone.quaternion.copy(q);
  restore.clear();root.userData.pivot.rotation.x=0;root.userData.pivot.position.y=0;
  // Store each joint's rest quaternion once; update it without per-frame GC.
  const poseCache=root.userData.attackPoseCache??=new WeakMap();
  const saveBone=bone=>{
   let q=poseCache.get(bone);
   if(!q){q=bone.quaternion.clone();poseCache.set(bone,q);}
   else q.copy(bone.quaternion);
   restore.set(bone,q);
  };
  const skill=state.skills?.find(s=>s.motion&&s.phase==='active');
  animateIslandModel(root,{...state,moving:state.moving,
   patrolling:skill?.motion==='beam'?true:state.patrolling,
   leap:skill?.motion==='stomp',skills:skill?[skill]:state.skills,
   lastHit:state.lastHitAt},dt,now);
  if(skill){
   const t=Math.min(1,Math.max(0,(now-skill.start)/Math.max(1,skill.end-skill.start))),pulse=Math.sin(Math.PI*t);
   root.userData.pivot.rotation.x=0;
   if(skill.motion==='swipe')root.traverse(b=>{
    if(b.isBone&&/RightArm$|RightForeArm$/i.test(b.name)){
     saveBone(b);
     b.rotateX(-1.1*pulse);b.rotateZ(-1.3*pulse);
    }
   });
  }
   const stomp=state.skills?.find(s=>s.motion==='stomp'&&(s.phase==='warning'||s.phase==='active'));
   if(stomp){
    const t=Math.max(0,Math.min(1,(now-stomp.start)/Math.max(1,stomp.end-stomp.start)));
    const windup=stomp.phase==='warning',rise=.55,landing=.76;
    const crouch=windup?Math.min(1,t*1.7):t<.08?1-t/.08:t>.76?Math.min(1,(t-.76)/.24)*.35:0;
    // Slow decelerating ascent; shorter, accelerating gravity-like fall.
    const height=windup?0:t<=rise?6.6*(1-(1-t/rise)**2):t<landing?6.6*(1-((t-rise)/(landing-rise))**2):0;
    root.userData.pivot.position.y=height-crouch*.30;
    root.userData.pivot.rotation.x=-.22*crouch;
    const bend=Math.max(crouch,!windup?Math.sin(Math.PI*t)*.38:0);
    for(const name of ['LeftUpLeg','RightUpLeg','LeftLeg','RightLeg']){
     const bone=root.userData.bones?.[name];if(!bone)continue;
     saveBone(bone);
     bone.rotateX((name.endsWith('UpLeg')?-.68:1.18)*bend);
    }
   }
 }
 mouthWorld(root,camera=null,viewportHeight=0){
  if(!root)return null;
  // The head and pivot world getters update their own ancestor chains.
  // The beam never reads any of the other bones or meshes in this rig.
  const bones=root.userData.bones||{},head=bones.Head||bones.head||bones.HeadTopEnd;
  const mouth=head?head.getWorldPosition(new THREE.Vector3()):root.position.clone().add(new THREE.Vector3(0,ENEMY_HEIGHT*.84,0));
  // The paper rig already has an explicit head socket updated by paperPose.
  // The native 3D mouth offset does not apply to its two-dimensional joint.
  if(root.paperPose&&head)return mouth;
  const facing=new THREE.Vector3(0,0,1).applyQuaternion(root.userData.pivot.getWorldQuaternion(new THREE.Quaternion()));
  facing.y=0;if(facing.lengthSq()<.001)facing.set(0,0,1);facing.normalize();
  mouth.addScaledVector(facing,.56).y-=.12;
  // Keep the beam on the rig's head/mouth socket, moved upward by 4
  // projected CSS pixels, independent of camera zoom and pixel density.
  const cssHeight=typeof innerHeight==='number'?innerHeight:viewportHeight;
  if(camera?.isPerspectiveCamera&&cssHeight>0){
   camera.updateWorldMatrix(true,false);
   const view=mouth.clone().applyMatrix4(camera.matrixWorldInverse);
   const depth=Math.max(.1,Math.abs(view.z));
   mouth.y+=8*depth*Math.tan(THREE.MathUtils.degToRad(camera.fov)*.5)/cssHeight;
  }
  return mouth;
 }
 placeModel(root,state,dt,now){
  const previous=root.userData.previousMonsterPosition??=new THREE.Vector3();
  previous.copy(root.position);
  const flight=state.panBlastFlight;
  const target=root.userData.monsterPositionTarget??=new THREE.Vector3();
  if(flight)target.fromArray(samplePanBlastPosition(flight,now).position);
  else target.fromArray(state.position);
  // Keep rendering motion continuous between discrete authoritative packets.
  const next=flight?target:(root.userData.interpolatedPosition??=new THREE.Vector3()).copy(root.position).lerp(target,1-Math.exp(-dt*10));
  const damage=this.cityDamage||{};
  // Server uses swept city collision. Client interpolation must respect the
  // same walls; otherwise two valid packet endpoints can visually cut through
  // a house during a dash.
  const guardian=!!state.paperBrain?.owner&&!flight;
  const radius=guardian?Math.max(.35,Math.min(1.2,(state.bodyRadius||.65)*.8)):.58;
  // The server now steps guardians onto fully ruined roofs. The interpolated
  // pose must not be held against that same roof until an exact-height packet.
  // Retain the original intact-wall/flight behavior for every other actor.
  const walkHeight=guardian?cityGuardianTraversalHeight(next.x,next.z,next.y,damage,radius):null;
  const blocked=(x,z)=>guardian?cityBlocked(x,z,next.y,damage,radius):cityBlocked(x,z,next.y,damage,.58);
  if(guardian&&walkHeight!==null){
   next.y=walkHeight;root.position.copy(next);
  }else if(!blocked(next.x,next.z)||blocked(root.position.x,root.position.z)){
   root.position.copy(next);
  }else{
   if(!blocked(next.x,root.position.z))root.position.x=next.x;
   if(!blocked(root.position.x,next.z))root.position.z=next.z;
   root.position.y=next.y;
  }
  const motion=state.skills?.find(s=>s.motion==='beam'&&(s.phase==='warning'||s.phase==='active'));
  if(motion){
   const end=motion.motion==='beam'?monsterBeamEndpoint(motion,now,state.position):motion.aim;
   const delta=previous.fromArray(end).sub(target.fromArray(state.position));
   if(delta.lengthSq()>.001)root.rotation.y=Math.atan2(delta.x,delta.z);
  }else{
   const delta=previous.subVectors(root.position,previous);
   if(delta.lengthSq()>.00025)root.rotation.y=Math.atan2(delta.x,delta.z);
  }
 }
 setCombatPresentationSuspended(value){
  this.combatPresentationSuspended=!!value;
  if(!value)return;
  this.attackEffects.sync([],Date.now());
  for(const mesh of this.spells.values()){mesh.removeFromParent();mesh.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});}
  this.spells.clear();
 }
 update(dt,now,viewport,camera,vitalFor=null){
  if(this.current&&this.state?.active)this.placeModel(this.current,this.state,dt,now);
  this.updateModel(this.current,this.state,dt,now);
  if(this.current&&this.state?.active)showAnger(this.current,this.state,now);
  const sources=this.frameSources??=[];sources.length=1;sources[0]=this.state?.active?this.state:null;
  for(const {root,state} of this.extraLive){
   this.placeModel(root,state,dt,now);
   this.updateModel(root,state,dt,now,camera);
   const vital=vitalFor?.(state.id,state)||state;
   setHealthBar(root,vital.hp,vital.maxHp,(state.bodyHeight||ENEMY_HEIGHT)+.65);
   if(root.paperName)root.paperName(root.userData.healthBar,state.name||('未命名 '+state.id.slice(0,5)),state.artistName);
   if(camera)faceHealthBar(root,camera);
   showAnger(root,state,now);
   sources.push(state);
  }
  if(this.combatPresentationSuspended)return;
  const live=this.frameSpells??=new Set();live.clear();
  const modelById=this.frameModels??=new Map();modelById.clear();
  if(this.state?.active&&this.current)modelById.set(this.state.id,this.current);
  for(const {root,state} of this.extraLive)if(state?.active)modelById.set(state.id,root);
  this.attackEffects.sync(sources,now,state=>this.mouthWorld(modelById.get(state.id),camera,viewport));
  for(const state of sources){
   if(!state?.active)continue;
   for(const spell of state.skills||[]){
    if(spell.motion)continue; // use the dedicated original 00GameDevs attack effects.
    if(now>=spell.end&&spell.phase==='active')continue;
    const key=state.id+':'+spell.id;live.add(key);
    let mesh=this.spells.get(key);
    if(!mesh){
     mesh=createEnemySpellEffect(THREE,spell,{mobile:matchMedia('(pointer:coarse)').matches});
     this.spells.set(key,mesh);this.scene.add(mesh);
    }
    updateEnemySpellEffect(THREE,mesh,spell,now,viewport);
   }
  }
  for(const [id,mesh] of this.spells)if(!live.has(id)){
   mesh.removeFromParent();mesh.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});this.spells.delete(id);
  }
 }
}
