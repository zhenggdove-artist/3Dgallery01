import {manageNativeEffect,disposeOwnedVisual,registerRenderOwner} from './shared-render-resources.js';
import * as THREE from 'three';
import {createOddEffect,updateOddEffect} from './reletter/odd-weapon-effects.js';
import {chargedArea} from './shared/charge-area.js';
import {ElementalCharge} from './elemental-charge.js';
import {SaberImpact} from './saber-impact.js';
import {WeaponParticleEffects} from './weapon-particle-effects.js';
import {WeaponSignatureEffects} from './weapon-signature-effects.js';
import {NumberedWeaponEffects,drawNativeWarmStage} from './numbered-weapon-effects.js';
import {VerdantRestorationChannel} from './verdant-restoration-channel.js';
import {PlantUltimateEffects} from './plant-ultimate-effects.js';
import {isChannelStaff,STAFF_ORB_SHELL_RADIUS,STAFF_ORB_SHELL_PULSE,staffOrbVisualScale} from './shared/weapon-abilities.js';
import {projectileFlightMs} from './shared/combat-balance.js';
import {writeWaterStreamParticles} from './water-stream-particles.js';
import sweep from '../vendor/00gamedevs/azure-sweep.js';
import smear from '../vendor/00gamedevs/weapon-smear.js';
import plasma from '../vendor/00gamedevs/plasma-bolt.js';
import ice from '../vendor/00gamedevs/ice-shard.js';
import arcane from '../vendor/00gamedevs/arcane-missile.js';
import pulse from '../vendor/00gamedevs/pulse-beam.js';
import charged from '../vendor/00gamedevs/charged-beam.js';
import arc from '../vendor/00gamedevs/arc-ray.js';
import burst from '../vendor/00gamedevs/energy-burst.js';
import shock from '../vendor/00gamedevs/shockwave.js';
import shatter from '../vendor/00gamedevs/ice-shatter.js';
import flame from '../vendor/00gamedevs/flame-surge.js';
import tidal from '../vendor/00gamedevs/tidal-surge.js';
import venomStream from '../vendor/00gamedevs/venom-stream.js';
import thorn from '../vendor/00gamedevs/thorn-crown.js';
import gale from '../vendor/00gamedevs/spiral-gale.js';
import astral from '../vendor/00gamedevs/astral-convergence.js';
import barrier from '../vendor/00gamedevs/magic-barrier.js';
import burning from '../vendor/00gamedevs/burning-ground.js';

// Drawn monsters have an authored animated head joint, not a held staff.
export function paperHeadWorld(root,target=new THREE.Vector3()){
 const head=root?.paperPose&&root.userData?.bones?.Head;
 return head?head.getWorldPosition(target):null;
}
// Presentation only: leave the Worker hit event, footprint, timing and
// damage untouched. Retarget the cosmetic emitter at the same aim point.
export function paperHeadVisualEvent(data,item,root){
 const head=paperHeadWorld(root);
 if(!head||!Array.isArray(data.origin))return data;
 const original=new THREE.Vector3(...data.origin);
 const direction=new THREE.Vector3(...(data.direction||[0,0,1])).normalize();
 const end=Array.isArray(data.aimPoint)?new THREE.Vector3(...data.aimPoint):
  Array.isArray(data.impactPoint)?new THREE.Vector3(...data.impactPoint):original.clone().addScaledVector(direction,Math.max(1,data.range||4));
 const aim=end.sub(head);if(aim.lengthSq()>.000001)direction.copy(aim.normalize());
 const area=data.area||(data.ultimate?chargedArea(item,data.origin,data.direction,data):null);
 return {...data,origin:head.toArray(),direction:direction.toArray(),...(area?{area}:{})};
}

const ACTIVE_NATIVE_LIMIT=24;
const FROST_POOL='frost-segment';
const FROST_OPTIONS=Object.freeze({color:'#a7e4ff',size:1,density:.65,quantity:9,speed:1});
const factories={'azure-sweep':sweep,'weapon-smear':smear,'plasma-bolt':plasma,'ice-shard':ice,'arcane-missile':arcane,'pulse-beam':pulse,'charged-beam':charged,'arc-ray':arc,'energy-burst':burst,shockwave:shock,'ice-shatter':shatter,'flame-surge':flame,'tidal-surge':tidal,'venom-stream':venomStream,'thorn-crown':thorn,'spiral-gale':gale,'astral-convergence':astral,'magic-barrier':barrier,'burning-ground':burning};
const projectiles=new Set(['plasma-bolt','ice-shard','arcane-missile']);
const beams=new Set(['pulse-beam','charged-beam','arc-ray']);
const continuous=new Set([...projectiles,...beams,'magic-barrier','burning-ground','flame-surge','tidal-surge','thorn-crown','spiral-gale']);
export const WEAPON_VFX=Object.freeze({
 water:['venom-stream','venom-stream'],ice:['ice-shard','ice-shatter'],fire:['flame-surge','flame-surge'],lightning:['arc-ray','energy-burst'],beam:['pulse-beam','charged-beam'],petal:['arcane-missile','arcane-missile'],wave:['tidal-surge','spiral-gale'],
 saber:['azure-sweep','azure-sweep'],whip:['azure-sweep','arc-ray'],swatter:['azure-sweep','spiral-gale'],pan:['shockwave','energy-burst'],planter:['thorn-crown','golden-chain-rain'],palm:['shockwave','lightning-fire-tornado'],
 'white-cat':['plasma-bolt','pulse-beam'],'black-cat':['pulse-beam','charged-beam'],'calico-cat':['plasma-bolt','energy-burst'],giraffe:['azure-sweep','arc-ray'],goldfish:['tidal-surge','tidal-surge'],clam:['shockwave','tidal-surge'],accordion:['shockwave','spiral-gale'],fan:['azure-sweep','spiral-gale'],telephone:['arc-ray','energy-burst'],jellybrella:['arcane-missile','magic-barrier'],'chiang-token':['arcane-missile','astral-convergence']
});
export function effectFor(item,ultimate=false){const pair=WEAPON_VFX[item.id]||WEAPON_VFX[item.family];if(!pair)throw Error('Unmapped weapon: '+item.id);return pair[ultimate?1:0];}
// Startup only. A real GPU completion barrier bounds queued upload work, not
// the authored effect, shader variants, retained pool or live frame cadence.
// Never call gl.finish or request context loss; unsupported fences retain the
// previous compile/draw behavior. Delete the fence even on timeout or loss.
export async function awaitNativeWarmGpu(renderer,{timeoutMs=30000,clock=()=>performance.now(),pause=()=>new Promise(resolve=>setTimeout(resolve,10))}={}){
 const gl=renderer.getContext?.();
 if(!gl||typeof gl.fenceSync!=='function'||typeof gl.clientWaitSync!=='function'||typeof gl.deleteSync!=='function'||typeof gl.flush!=='function')return false;
 if(gl.isContextLost?.())throw Error('VFX warmup context lost');
 const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
 if(!fence)throw Error('VFX warmup fence unavailable');
 try{
  gl.flush();const deadline=clock()+timeoutMs;
  for(;;){
   if(gl.isContextLost?.())throw Error('VFX warmup context lost');
   const status=gl.clientWaitSync(fence,0,0);
   if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED)return true;
   if(status!==gl.TIMEOUT_EXPIRED)throw Error('VFX warmup fence failed');
   if(clock()>=deadline)throw Error('VFX warmup GPU completion timed out');
   await pause();
  }
 }finally{gl.deleteSync(fence);}
}
// Loading only: do not start another native warm pass while the browser is
// still restoring the context. An actual restore, not a timer, opens the lane.
export async function awaitWarmContext(renderer,{timeoutMs=8000}={}){
 const lost=()=>renderer.getContext?.()?.isContextLost?.()===true;
 if(!lost())return;
 const canvas=renderer.domElement;
 if(!canvas?.addEventListener)throw Error('VFX warmup context lost');
 await new Promise((resolve,reject)=>{
  let timer;
  const clean=()=>{clearTimeout(timer);canvas.removeEventListener('webglcontextrestored',restored);};
  const restored=()=>{if(lost())return;clean();resolve();};
  canvas.addEventListener('webglcontextrestored',restored);
  timer=setTimeout(()=>{clean();reject(Error('VFX warmup context restore timed out'));},timeoutMs);
  restored();
 });
}
export class WeaponVFX{
 constructor(scene){this.scene=scene;this.active=[];this.snipers=[];this.staffOrbs=[];this.orbPools=new Map();this.channelStreams=new Map();this.waterStreams=new Map();this.iceEruptions=[];this.pools=new Map();this.charger=null;this.aura=new ElementalCharge(scene);this.saberImpact=new SaberImpact(scene);this.created=0;this.replayed=0;this.particleSkills=new WeaponParticleEffects(scene);this.signatureEffects=new WeaponSignatureEffects(scene);this.numberedEffects=new NumberedWeaponEffects(scene,(root,item,fallback)=>this.channelMuzzle(root,item,fallback));this.restoration=new VerdantRestorationChannel(scene);this.plantUltimates=new PlantUltimateEffects(scene);}
 create(id,options){this.created++;const fx=manageNativeEffect(factories[id](options));fx.group.userData.vfxSource='00GameDevs';fx.group.userData.vfxId=id;return fx;}
 async warm(renderer,camera){
  const view=camera.clone(),diag=globalThis.templeIphoneDiag;
  view.position.set(8,6,14);view.lookAt(0,1,0);view.updateMatrixWorld(true);
  const ids=Object.keys(factories);
  const frequentlyLayered=['tidal-surge','flame-surge','energy-burst','shockwave',
   'ice-shatter','azure-sweep','arc-ray','charged-beam','thorn-crown',
   'spiral-gale','plasma-bolt'];
  // Reuse one startup target across the exact existing three reserve groups.
  // Keep both original base shader variants and actual uploads; do not retain
  // extra effect instances, temporary stages or framebuffers.
  const target=new THREE.WebGLRenderTarget(32,32,{type:THREE.HalfFloatType}),prior=renderer.getRenderTarget();
  try{
   await this.warmNativeBatches(renderer,view,target,prior,ids,{phase:'base',compileDefault:true});
   diag?.mark('vfx-sniper-start');
   const stage=new THREE.Scene(),sniper=createOddEffect(THREE,{charge:1,range:50,origin:[0,0,0],direction:[0,0,-1]},{pattern:'sniper',color:'#ffffff'});
   try{
    stage.add(sniper.root);renderer.setRenderTarget(prior);await renderer.compileAsync(stage,view,this.scene);
    renderer.setRenderTarget(target);await renderer.compileAsync(stage,view,this.scene);drawNativeWarmStage(renderer,stage,view);await awaitNativeWarmGpu(renderer);
    this.sniperWarmMaterial?.dispose();this.sniperWarmMaterial=sniper.root.material;
   }finally{sniper.root.removeFromParent();if(this.sniperWarmMaterial!==sniper.root.material)sniper.root.material.dispose();renderer.setRenderTarget(prior);}
   diag?.mark('vfx-sniper-done');
   await this.warmNativeBatches(renderer,view,target,prior,frequentlyLayered,{phase:'layered'});
   await this.warmFrostSegments(renderer,view,target,prior);
  }finally{renderer.setRenderTarget(prior);target.dispose();}
  let numbered=0;
  diag?.mark('vfx-numbered-start');
  try{numbered=await this.numberedEffects.warm(renderer,camera,awaitNativeWarmGpu);diag?.mark('vfx-numbered-done',numbered);}catch(error){diag?.mark('vfx-numbered-failed');console.warn('Ultimate shader prewarm incomplete',error);await awaitWarmContext(renderer);await awaitNativeWarmGpu(renderer);}
  diag?.mark('vfx-particles-start');
  try{await this.particleSkills.warm(renderer,camera);diag?.mark('vfx-particles-done');}catch(error){diag?.mark('vfx-particles-failed');console.warn('Particle shader prewarm incomplete',error);}
  diag?.mark('vfx-signature-start');
  try{await awaitNativeWarmGpu(renderer);await this.signatureEffects.warm(renderer,camera,awaitNativeWarmGpu);diag?.mark('vfx-signature-done');}catch(error){diag?.mark('vfx-signature-failed');console.warn('Signature shader prewarm incomplete',error);}
  await awaitWarmContext(renderer);
  diag?.mark('vfx-plant-start');
  try{await this.plantUltimates.warm(renderer,camera,awaitNativeWarmGpu);diag?.mark('vfx-plant-done');}catch(error){diag?.mark('vfx-plant-failed');console.warn('Green botanical ultimate GPU prewarm incomplete',error);}
  await awaitWarmContext(renderer);
  diag?.mark('vfx-orbs-start');
  try{await this.warmStaffOrbs(renderer,camera,awaitNativeWarmGpu);diag?.mark('vfx-orbs-done');}catch(error){diag?.mark('vfx-orbs-failed');console.warn('Orb GPU warmup incomplete',error);}
  await awaitWarmContext(renderer);
  diag?.mark('vfx-restoration-start');
  try{await this.restoration.warm(renderer,camera,awaitNativeWarmGpu);diag?.mark('vfx-restoration-done');}catch(error){diag?.mark('vfx-restoration-failed');console.warn('Original Verdant Restoration warmup incomplete',error);}
  await awaitWarmContext(renderer);
  return {source:'00GameDevs',effects:ids.length,numbered};
 }
 async warmNativeBatches(renderer,view,target,prior,ids,{phase,compileDefault=false,options,poolKey}={}){
  const diag=globalThis.templeIphoneDiag,stage=new THREE.Scene(),batchSize=4;
  for(let i=0;i<ids.length;i+=batchSize){
   const batch=[];
   diag?.mark('vfx-'+phase+'-batch-start',i,ids.length,renderer.info?.memory?.geometries,renderer.info?.memory?.textures);
   try{
    for(const id of ids.slice(i,i+batchSize)){const fx=this.create(id,options);batch.push([id,fx]);fx.update(.18);stage.add(fx.group);}
    if(compileDefault){renderer.setRenderTarget(prior);await renderer.compileAsync(stage,view,this.scene);}
    if(target!==undefined)renderer.setRenderTarget(target);await renderer.compileAsync(stage,view,this.scene);
    drawNativeWarmStage(renderer,stage,view);
    diag?.mark('vfx-'+phase+'-gpu-wait',i,renderer.info?.memory?.geometries,renderer.info?.memory?.textures);
    await awaitNativeWarmGpu(renderer);
    // Commit only fully prepared instances; mutable state is never shared.
    for(const [,fx] of batch){fx.reset();fx.group.visible=false;}
    for(const [id,fx] of batch){const key=poolKey||id,pool=this.pools.get(key)||[];pool.push(fx);this.pools.set(key,pool);}
   }catch(error){for(const [,fx] of batch)fx.dispose();diag?.mark('vfx-'+phase+'-batch-failed',i);throw error;}
   finally{stage.clear();if(target!==undefined)renderer.setRenderTarget(prior);}
  }
  diag?.mark('vfx-'+phase+'-done',ids.length);
 }
 async warmFrostSegments(renderer,view,target,prior){
  // Same native settings and reserve count as V283; complete each original
  // four-instance batch before allocating the next native GPU upload.
  this.pools.set(FROST_POOL,[]);
  await this.warmNativeBatches(renderer,view,target,prior,Array(ACTIVE_NATIVE_LIMIT).fill('ice-shatter'),{phase:'frost',options:FROST_OPTIONS,poolKey:FROST_POOL});
 }
 acquire(id,options={}){
  if(this.active.length>=ACTIVE_NATIVE_LIMIT)this.release(this.active[0]);
  const fixed=options===FROST_OPTIONS,poolKey=fixed?FROST_POOL:id;
  const pool=this.pools.get(poolKey)||[],fx=pool.pop()||this.create(id,fixed?options:undefined);
  this.pools.set(poolKey,pool);
  fx.detachWeapon?.();fx.reset();fx.group.position.set(0,0,0);fx.group.quaternion.identity();fx.group.scale.setScalar(1);fx.group.visible=true;
  if(!fixed)fx.setOptions({size:1,speed:1,color:options.color||'#a5eaff',...options});
  const entry={id,fx,poolKey,age:0,stopAt:Infinity,stopped:false};this.scene.add(fx.group);this.active.push(entry);this.replayed++;return entry;
 }
 release(entry){const i=this.active.indexOf(entry);if(i<0)return;this.active.splice(i,1);
  if(entry.waterKey)this.waterStreams.delete(entry.waterKey);
  if(entry.waterParticles){
   entry.waterParticles.removeFromParent();
   entry.waterParticles.geometry.dispose();
   entry.waterParticles.material.dispose();
   entry.waterParticles=null;
  }
  if(entry.tideCores){
   entry.tideCores.removeFromParent();
   entry.tideCores.dispose();
   entry.tideCores.geometry.dispose();
   entry.tideCores.material.dispose();
   entry.tideCores=null;
  }
  const {id,fx,poolKey=id}=entry;fx.detachWeapon?.();fx.group.removeFromParent();fx.group.visible=false;
  const capacity=poolKey===FROST_POOL?ACTIVE_NATIVE_LIMIT:3;
  const pool=this.pools.get(poolKey)||[];if(pool.length<capacity){fx.group.userData.templeIdleSince=performance.now();pool.push(fx);this.pools.set(poolKey,pool);}else fx.dispose();if(this.charger===entry)this.charger=null;
 }
 // The local geometry origin of a real held staff (or clam). Unlike
 // a fixed server event origin, this socket follows walking and hand poses.
 channelMuzzle(root,item,fallback=new THREE.Vector3()){
  if(!root)return fallback;
  const head=paperHeadWorld(root,fallback);if(head)return head;
  const blade=root.userData?.blade;
  if(blade){
   const tip=item?.id==='clam'?new THREE.Vector3(0,.68,.28):new THREE.Vector3(0,Number(blade.userData.muzzleHeight)||1.18,0);
   // localToWorld updates ancestor matrices itself.
   return blade.localToWorld(tip);
  }
  const result=root.getWorldPosition(new THREE.Vector3());result.y+=1.1;return result;
 }
 playWaterStream(data,item,root,origin,direction,range){
  // Native 00GameDevs venom-stream beam. One recycled source per caster,
  // blue re-tint only; collisions remain exclusively server-owned.
  const key=data.owner?.startsWith?.('ambient-npc:')?data.owner:root?.uuid||data.owner;
  if(!key)return;
  let entry=this.waterStreams.get(key);
  if(entry&&!this.active.includes(entry)){this.waterStreams.delete(key);entry=null;}
  if(!entry){
   entry=this.acquire('venom-stream',{
    color:'#2d9fff',quantity:8,density:.55,
    size:Math.max(.35,Math.min(2,(Number(data.radius)||1.05)/1.5))
   });
   entry.waterChannel=true;
   // The hand-authored venom preset previously produced no visible pixels
   // on some GPUs despite returning a valid native effect. Retain the native
   // shader, but provide a guaranteed bright blue liquid slug/splash volume.
   const count=128,geometry=new THREE.BufferGeometry();
   const positions=new Float32Array(count*3),colors=new Float32Array(count*3);
   const shades=['#239cff','#68d9ff','#b5f7ff','#0872d9'];
   for(let i=0;i<count;i++){
    const color=new THREE.Color(shades[(i*3+Math.floor(i/8))%shades.length]);
    colors[i*3]=color.r;colors[i*3+1]=color.g;colors[i*3+2]=color.b;
   }
   geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
   geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
   entry.waterParticles=new THREE.Points(geometry,new THREE.PointsMaterial({
    size:.19,vertexColors:true,transparent:true,opacity:.88,depthWrite:false,
    depthTest:true,blending:THREE.AdditiveBlending,toneMapped:false,
    sizeAttenuation:true
   }));
   entry.waterParticles.frustumCulled=false;
   entry.waterParticles.name='Visible blue Venom Stream liquid slugs and impact droplets';
   this.scene.add(entry.waterParticles);
   this.waterStreams.set(key,entry);
  }
  entry.waterKey=key;entry.host=root;entry.waterWeapon=item;
  entry.waterOwner=data.owner||null;
  entry.waterWidthFactor=/^tide-[1-5]$/.test(item.id)?3:1;
  if(entry.waterParticles)entry.waterParticles.material.size=.19*entry.waterWidthFactor;
  if(entry.waterWidthFactor===3&&!entry.tideCores){
   // Three translucent guided tubes share one draw call and one geometry.
   // 8 radial segments keep the curved Venom nozzle mobile-friendly.
   const coreGeo=new THREE.CylinderGeometry(.36,.36,1,8,1,true);
   const coreMat=new THREE.MeshBasicMaterial({color:'#62d8ff',transparent:true,
    opacity:.35,depthWrite:false,blending:THREE.AdditiveBlending,
    side:THREE.DoubleSide,toneMapped:false});
   entry.tideCores=new THREE.InstancedMesh(coreGeo,coreMat,3);
   entry.tideCores.name='Three targeted Tide Staff luminous water rays';
   entry.tideCores.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
   entry.tideCores.frustumCulled=false;
   entry.tideScratch={m:new THREE.Matrix4(),pos:new THREE.Vector3(),
    dir:new THREE.Vector3(),q:new THREE.Quaternion(),scale:new THREE.Vector3(),
    up:new THREE.Vector3(0,1,0)};
   this.scene.add(entry.tideCores);
  }
  entry.waterOrigin??=origin.clone();
  entry.waterDirection??=direction.clone();
  entry.waterOrigin.copy(origin); // overwritten by live weapon tip when present
  entry.waterDirection.copy(direction);
  entry.waterRange=range;
  entry.lastWaterPulseAt=performance.now();
  // Initialize the first frame immediately. Subsequent network pulses renew
  // lifetime without aligning to an empty world and flashing toward the camera.
  if(!entry.waterSmooth)this.alignWaterStream(entry,null,0);
 }
 alignWaterStream(entry,world=null,dt=0){
  if(!this.active.includes(entry))return;
  const rawSource=entry.host?this.channelMuzzle(entry.host,entry.waterWeapon,entry.waterOrigin.clone()):entry.waterOrigin.clone();
  entry.waterSmooth??={source:rawSource.clone(),ends:new Map(),x:new THREE.Vector3(),y:new THREE.Vector3(),z:new THREE.Vector3(),basis:new THREE.Matrix4(),heading:new THREE.Vector3(-1,0,0)};
  const smooth=entry.waterSmooth,alpha=1-Math.exp(-Math.max(.001,dt)*22);
  const source=smooth.source.lerp(rawSource,alpha);
  const ray=entry.host?.userData?.staffAimDirection;
  const dir=Array.isArray(ray)&&ray.length===3&&ray.every(Number.isFinite)?
   new THREE.Vector3(...ray).normalize():entry.waterDirection;
  const straight=source.clone().addScaledVector(dir,entry.waterRange);
  const lock=entry.waterOwner&&world?.tidalLocks?.[entry.waterOwner];
  const live=(lock?.targets||[]).slice(0,3).filter(t=>Array.isArray(t.position)&&t.position.length===3&&t.position.every(Number.isFinite));
  const ids=live.length?live.map(t=>t.targetKey):['forward'];
  const ends=ids.map((key,i)=>{const target=live.length?new THREE.Vector3(...live[i].position):straight;
   let value=smooth.ends.get(key);if(!value){value=(smooth.primary||target).clone();smooth.ends.set(key,value);}
   return value.lerp(target,alpha);
  });
  for(const key of smooth.ends.keys())if(!ids.includes(key))smooth.ends.delete(key);
  smooth.primary=ends[0];
  // Retain one native blue Venom Stream, connected to the closest locked
  // target. Two additional guided rays share ONE buffered 128-point cloud.
  entry.fx.setEndpoints(source,ends[0]);
  this.orientWaterStream(entry,source,ends[0]);
  if(entry.tideCores){
   const {m,pos,dir,q,scale,up}=entry.tideScratch;
   entry.tideCores.count=Math.min(3,ends.length);
   for(let i=0;i<entry.tideCores.count;i++){
    dir.copy(ends[i]).sub(source);
    const len=Math.max(.001,dir.length());
    q.setFromUnitVectors(up,dir.divideScalar(len));
    pos.copy(source).add(ends[i]).multiplyScalar(.5);
    scale.set(1,len,1);m.compose(pos,q,scale);
    entry.tideCores.setMatrixAt(i,m);
   }
   entry.tideCores.instanceMatrix.needsUpdate=true;
  }
  const buffer=entry.waterParticles?.geometry?.attributes?.position;
  if(!buffer)return;
  writeWaterStreamParticles(buffer.array,buffer.count,ends,source,entry.age,entry.waterWidthFactor||1);
  buffer.needsUpdate=true;
 }
 orientWaterStream(entry,source,end){
  const s=entry.waterSmooth;if(!s)return;
  s.x.copy(end).sub(source);if(s.x.lengthSq()<1e-8)return;s.x.normalize();
  s.z.set(-s.x.z,0,s.x.x);if(s.z.lengthSq()<1e-6)s.z.copy(s.heading);else{s.z.normalize();s.heading.copy(s.z);}
  s.y.crossVectors(s.z,s.x).normalize();s.z.crossVectors(s.x,s.y).normalize();
  entry.fx.group.quaternion.setFromRotationMatrix(s.basis.makeBasis(s.x,s.y,s.z));
 }
 advanceIceEruptions(dt){
  for(const cast of this.iceEruptions){cast.age+=dt*1000;
   while(cast.next<cast.segments.length&&cast.segments[cast.next].delayMs<=cast.age){
    const segment=cast.segments[cast.next++],spell=this.acquire('ice-shatter',FROST_OPTIONS);
    spell.fx.group.position.fromArray(segment.position);spell.fx.group.position.y+=.28;
    spell.fx.group.rotation.set(0,Math.atan2(cast.forward[0],cast.forward[1]),0);
    spell.fx.update(.02);spell.iceRadius=Math.max(.35,cast.radius/2.5);
    spell.iceScale=new THREE.Vector3(spell.iceRadius,spell.iceRadius,Math.max(spell.iceRadius,cast.spacing/5));
    spell.fx.group.scale.copy(spell.iceScale);spell.stopAt=3;
   }
  }
  this.iceEruptions=this.iceEruptions.filter(c=>c.next<c.segments.length);
 }
 stopChannel(root,ambientOwner=null){
  if(root)this.restoration.stop(root);
  for(const entry of [...this.waterStreams.values()])
   if(ambientOwner?entry.waterOwner===ambientOwner:root&&entry.host===root)this.release(entry);
  this.numberedEffects.stop(root,ambientOwner);
  if(!root)return;
  for(const [key,entry] of [...this.channelStreams])if(entry.channelKey===key&&entry.host===root){
   this.particleSkills.remove(entry);this.channelStreams.delete(key);
  }
 }
 // Each ordinary tap launches ONE volumetric elemental orb, visibly flying
 // on exactly the same server-owned ray and duration as the damage hitbox.
 // Pooled three-draw elemental globes replace per-cast geometry and
 // physical-material allocations. The shell and the spark cloud pulsate.
 staffOrb(data,item,origin,direction){
  if(this.staffOrbs.length>=28)this.releaseStaffOrb(this.staffOrbs[0]);
  const palette={water:['#35c9ff','#d7ffff'],ice:['#9eeaff','#ffffff'],
   fire:['#ff581d','#ffd063'],lightning:['#42aaff','#e1ffff'],
   beam:['#fff2a3','#ffffff'],petal:['#ff8dcc','#fff1fd'],wave:['#44dccb','#e4fffb']};
  const family=item.family,colors=palette[family]||palette.water;
  const pool=this.orbPools.get(family)||[];let entry=pool.pop();
  if(!entry){
   const group=new THREE.Group();group.name='Pulsing '+family+' elemental orb';
   const core=new THREE.Mesh(new THREE.IcosahedronGeometry(.35,2),
    new THREE.MeshBasicMaterial({color:colors[0],toneMapped:false}));
   const shell=new THREE.Mesh(new THREE.IcosahedronGeometry(STAFF_ORB_SHELL_RADIUS,1),
    new THREE.MeshBasicMaterial({color:colors[1],transparent:true,opacity:.24,
     depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide}));
   const n=64,positions=new Float32Array(n*3);
   for(let i=0;i<n;i++){
    const a=i*2.39996323,h=1-2*(i+.5)/n,r=.45*Math.sqrt(Math.max(0,1-h*h));
    positions[i*3]=Math.cos(a)*r;positions[i*3+1]=h*.47;positions[i*3+2]=Math.sin(a)*r;
   }
   const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
   const cloud=new THREE.Points(geometry,new THREE.PointsMaterial({color:colors[1],size:.14,
    transparent:true,opacity:.64,depthWrite:false,blending:THREE.AdditiveBlending,sizeAttenuation:true}));
   cloud.frustumCulled=false;group.add(core,shell,cloud);registerRenderOwner(group,'effect');entry={group,core,shell,cloud,family};
   if(family==='lightning'){
    // Local crackling arcs revolve around the projectile itself, never a laser
    // extending from the staff. Construct once and reuse from the orb pool.
    const points=[];
    for(let arc=0;arc<4;arc++)for(let i=0;i<12;i++){
     const segment=t=>{
      const a=(i+t)*Math.PI/6+arc*.42,r=.49+.06*Math.sin(i*3.1+arc*2.2+t);
      return [r*Math.cos(a),r*Math.sin(a)*Math.cos(arc*1.23),
       r*Math.sin(a)*Math.sin(arc*1.23)];
     };
     points.push(...segment(0),...segment(1));
    }
    const arcGeometry=new THREE.BufferGeometry();
    arcGeometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    const arcs=new THREE.LineSegments(arcGeometry,new THREE.LineBasicMaterial({
     color:'#bceaff',transparent:true,opacity:.95,depthWrite:false,
     blending:THREE.AdditiveBlending,toneMapped:false}));
    arcs.frustumCulled=false;group.add(arcs);entry.arcs=arcs;
   }
  }
  this.orbPools.set(family,pool);
  entry.origin=origin.clone();entry.direction=direction.clone();
  entry.age=0;entry.range=Math.max(1,Number(data.range)||12);
  entry.duration=Math.max(.16,Number(data.flightMs)||projectileFlightMs(item,false,entry.range))/1000;
  entry.group.position.copy(origin);entry.group.scale.setScalar(staffOrbVisualScale(data.qualityScale));
  entry.firstFramePending=!!data.localPredicted;entry.group.visible=true;this.scene.add(entry.group);this.staffOrbs.push(entry);
 }
 releaseStaffOrb(entry){
  const index=this.staffOrbs.indexOf(entry);if(index<0)return;this.staffOrbs.splice(index,1);
  entry.group.removeFromParent();entry.group.visible=false;
  const pool=this.orbPools.get(entry.family)||[];
  if(pool.length<12){entry.idleSince=performance.now();pool.push(entry);this.orbPools.set(entry.family,pool);}
  else disposeOwnedVisual(entry.group);
 }
 async warmStaffOrbs(renderer,camera,waitForGpu=async()=>{}){
  const stage=new THREE.Scene(),entries=[];
  for(const family of ['water','ice','fire','lightning','beam','petal','wave']){
   for(let i=0;i<2;i++){
    this.staffOrb({range:14,flightMs:420},{family,range:14},new THREE.Vector3(0,1,i*2),new THREE.Vector3(0,0,1));
    const entry=this.staffOrbs[this.staffOrbs.length-1];
    stage.add(entry.group);entries.push(entry);
   }
  }
  const target=new THREE.WebGLRenderTarget(16,16,{type:THREE.HalfFloatType}),previous=renderer.getRenderTarget();
  try{await renderer.compileAsync(stage,camera);renderer.setRenderTarget(target);renderer.render(stage,camera);await waitForGpu(renderer);}
  finally{renderer.setRenderTarget(previous);target.dispose();for(const entry of entries)this.releaseStaffOrb(entry);}
 }
 play(data,item,root){
  if(root?.paperPose)data=paperHeadVisualEvent(data,item,root);
  // Sustained beams use only the authentic 00GameDevs #08 / #29 animations.
  // Short taps are orb projectiles; no independently fabricated ray.
  // Native ground healing ring is independent of #43's travelling blossom.
  // Repeated server pulses refresh ONE pooled ring, never spawn duplicates.
  if(data.channel&&!data.fusionEcho&&item.family==='petal'&&root)this.restoration.pulse(root);
  const id=effectFor(item,data.ultimate),direction=new THREE.Vector3(...(data.direction||[0,0,1])).normalize(),origin=new THREE.Vector3(...data.origin),range=Math.max(1,data.range||4),end=data.aimPoint?new THREE.Vector3(...data.aimPoint):data.impactPoint?new THREE.Vector3(...data.impactPoint):origin.clone().addScaledVector(direction,range);
  if(item.id==='accordion'&&!data.ultimate&&!data.fusionEcho){
   const notes=createOddEffect(THREE,{
    ...data,charge:0,origin:origin.toArray(),direction:direction.toArray(),range:3.2
   },{...item,pattern:'score'});
   notes.root.position.copy(root?.position||origin);
   if(this.snipers.length>=24){
    const old=this.snipers.shift();old.root.removeFromParent();old.root.material.dispose();
   }
   this.scene.add(notes.root);this.snipers.push(notes);
  }
  // Charged ground spells are placed on the *server validated impact area*.
  // Previously every non-projectile preset was spawned one metre below
  // the caster, leaving distant spells invisible or buried in terrain.
  const impactArea=data.area||(data.ultimate?chargedArea(item,data.origin,data.direction,data):null);
  const groundEffect=!!data.ultimate&&impactArea?.mode==='area';
  const remoteCharged=!!data.ultimate&&(groundEffect||impactArea?.mode==='corridor');
  // Scoped firearm rounds and charged White Cat bullets must converge from
  // the physical muzzle on the camera reticle, never at a ground-AoE marker.
  if(data.ultimate&&Array.isArray(impactArea?.visualCenter)&&!item.firstPerson)
   end.copy(new THREE.Vector3(...impactArea.visualCenter));
  // Retire the palm thorn crowns/binding curse and planter thorn forest.
  // Server-authoritative collision, warning and fusion footprints are unchanged.
  if(data.ultimate&&!item.exotic&&['palm','planter'].includes(item.family)){
   this.plantUltimates.play({...data,area:impactArea},item);return;
  }
  // Every ordinary staff shot, including beam, is a pulsing elemental orb.
  if(isChannelStaff(item)&&item.id!=='clam'&&!data.channel&&(!data.ultimate||['lightning','beam'].includes(item.family))){
   this.staffOrb(data,item,origin,direction);return;
  }
  // Reuse the original Shattering Frostburst at every server-authored
  // floor point, in order. No synthetic ice geometry or replacement art.
  if(item.family==='ice'&&data.ultimate&&impactArea?.mode==='area'){
   const segments=impactArea.segments||[{position:impactArea.visualCenter||impactArea.center||origin.toArray(),delayMs:0}];
   const cast={age:0,next:0,segments,radius:Math.max(.1,Number(impactArea.radius)||2),
    spacing:Number(impactArea.spacing)||0,forward:impactArea.forward||[direction.x,direction.z]};
   this.iceEruptions.push(cast);this.advanceIceEruptions(0);
   return;
  }
  // Water staff projects the actual 00GameDevs Corrosive Venom Jet in blue.
  // Do not stack the former tidal-surge prefab or custom stream.
  if(item.family==='water'&&data.channel&&!data.fusionEcho){
   this.playWaterStream(data,item,root,origin,direction,range);
   return;
  }
  // Charged and sustained spells keep their original 00GameDevs effects.
  if(this.numberedEffects.play(data,item,root))return;
  if(this.signatureEffects.play({...data,origin:origin.toArray(),direction:direction.toArray()},item,root))return;
  if(isChannelStaff(item)&&(data.channel||data.ultimate&&['water','fire','wave'].includes(item.family))){
   // Reuse ONE continuously moving emitter per owner. The weapon tip, not
   // the first network attack position, is the live emission source.
   const source=data.channel?this.channelMuzzle(root,item,origin.clone()):origin;
   const forwardEnd=source.clone().addScaledVector(direction,range);
   const key=root?root.uuid+':'+item.id+':'+(data.fusionEcho?'fusion'+(data.fusionSlot||0):'main'):null,existing=key?this.channelStreams.get(key):null;
   if(data.channel&&existing&&existing.channelKey===key&&this.particleSkills.active.includes(existing)){
    // Damage pulse renews the hitbox only, never restart the visual clock.
    existing.direction.copy(direction);
    existing.range=range;
    existing.heading=root?.rotation.y||0;
    existing.material.uniforms.uReach.value=range;
    existing.lastPulseAt=performance.now();
   }else{
    const entry=this.particleSkills.play(data,item,source,forwardEnd);
    if(data.channel&&root&&entry){
     entry.host=root;entry.weapon=item;entry.direction=direction.clone();entry.heading=root.rotation.y;
     entry.range=range;entry.lastPulseAt=performance.now();entry.channelKey=key;
     this.channelStreams.set(key,entry);
    }
   }
   return;
  }
  this.particleSkills.play(data,item,origin,end);
  // Dedicated point-cloud ultimates: do not summon a shared physical object.
  if(data.ultimate&&(item.id==='accordion'||item.family==='petal'||item.id==='giraffe'))return;
  // Orient actual 00GameDevs flame/tidal presets along the weapon muzzle.
  // The companion GPU streams travel from the player toward the target.
  const spray=item.family==='fire'||item.family==='water'||item.family==='wave'||item.id==='goldfish'||item.id==='clam'&&data.ultimate;
  if(spray&&!['white-cat','black-cat','calico-cat'].includes(item.id)){
   const fireJet=item.family==='fire',effect=fireJet?'flame-surge':'tidal-surge';
   for(let i=0;i<(item.id==='clam'&&data.ultimate?10:data.ultimate?2:1);i++){
    const jet=this.acquire(effect,{color:fireJet?'#ff6d2d':'#70e5ff',size:(data.ultimate?3.8:2.6)*(data.qualityScale||1),speed:2.6,density:1,quantity:10});
    jet.fx.group.position.copy(origin).addScaledVector(direction,.4+i*(item.id==='clam'?1.1:2.4));
    if(item.id==='clam'&&data.ultimate){const side=new THREE.Vector3(direction.z,0,-direction.x).normalize();jet.fx.group.position.addScaledVector(side,((i%5)-2)*.92);}
    jet.fx.group.quaternion.setFromUnitVectors(fireJet?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1),direction);
    jet.fx.update(jet.fx.lifecycle.start||0);
    jet.stopAt=item.id==='clam'?2.25:data.channel?1.35:data.ultimate?1.4:.75;
   }
   return;
  }
  // Calico uses only its three-dimensional rainbow shot cloud. Do not layer
  // the former plasma bolt or electrical burst on top of the shotgun pellets.
  if(item.id==='calico-cat')return;
  if(data.ultimate&&item.family==='saber')this.saberImpact.play(data,origin,direction);
  if(item.id==='black-cat'){
   if(this.snipers.length>=4){
    const old=this.snipers.shift();
    old.root.removeFromParent();
    old.root.material.dispose();
   }
   // Project exactly from the server-owned muzzle, not the old -1.8m
   // camera-relative offset which caused premature / detached bullet traces.
   const f=createOddEffect(THREE,{...data,origin:origin.toArray(),direction:direction.toArray(),range},{...item,pattern:'sniper'});
   this.scene.add(f.root);this.snipers.push(f);return;
  }
  const meleeColor=({dark:'#18121e',light:'#ffe65b',fire:'#ff5f1d',
   water:'#4fbaff',wind:'#96e6ba',earth:'#d9a761'})[item.element];
  const entry=this.acquire(id,{color:meleeColor&&['saber','whip','swatter','pan','planter','palm'].includes(item.family)?meleeColor:item.color,size:(data.ultimate?Math.min(3.6,Math.max(1.2,(impactArea?.radius||5)/3.5)):.6)*(data.qualityScale||1),speed:data.ultimate?1:1.8}),fx=entry.fx;
  fx.group.position.copy(origin);fx.group.rotation.y=Math.atan2(direction.x,direction.z)-Math.PI/2;
  if(beams.has(id)){fx.group.position.set(0,0,0);fx.group.quaternion.identity();fx.setEndpoints(origin,end);fx.update(fx.lifecycle.start||0);entry.stopAt=data.channel?1.1:data.ultimate?.65:.12;}
  else if(projectiles.has(id)){fx.setDirection(direction,0);fx.update(fx.lifecycle.start||0);entry.start=origin;entry.end=end;entry.travel=Math.min(.45,Math.max(.12,origin.distanceTo(end)/45));entry.stopAt=entry.travel;entry.hit=!!data.impactPoint;}
  else {
   if(remoteCharged){fx.group.position.copy(end);fx.group.position.y=Math.max(.7,end.y);}
   else if(data.impactPoint){fx.group.position.copy(end);fx.group.position.y=Math.max(.16,end.y);}
   else {fx.group.position.y=Math.max(.7,origin.y-.15);}
   if(id==='azure-sweep'&&!data.ultimate){
    // The weapon grip is a world-space anchor, including jumps/platforms.
    // Do not inherit the target's head-height impact point.
    const grip=root?.userData?.blade?.getWorldPosition(new THREE.Vector3());
    fx.group.position.copy(origin);
    fx.group.position.y=grip&&Number.isFinite(grip.y)?grip.y:origin.y-.15;
   }
   if(continuous.has(id))fx.update(fx.lifecycle.start||0);
   else if(data.localPredicted&&!data.ultimate){
    // The V035 native swipe asset has an authored 80ms startup phase. Prime
    // to its first active sample instead of adding that delay after input.
    fx.update(Math.max(0,Number(fx.lifecycle?.start)||0)+.016);
   }
   if(groundEffect){
    // Prefab local geometry sometimes extends below its origin. Raise the
    // visible effect instead of allowing a frozen half-buried animation.
    fx.group.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(fx.group);
    if(Number.isFinite(bounds.min.y)&&Number.isFinite(bounds.max.y))
     fx.group.position.y+=Math.max(0,Math.min(14,end.y+.3-bounds.min.y));
   }
   entry.stopAt=data.channel?1.3:data.ultimate?1.35:.35;
  }
  if(data.localPredicted&&!data.ultimate)entry.firstFramePending=true;
  if(root?.userData.blade&&!beams.has(id)&&!projectiles.has(id)){
   let trail=this.active.find(e=>e.id==='weapon-smear'&&e.weapon===root.userData.blade&&!e.stopped);
   if(!trail){trail=this.acquire('weapon-smear',{color:item.color,size:.8});trail.fx.attachWeapon(root.userData.blade,{base:[0,0,0],tip:[0,1.1,0]});trail.weapon=root.userData.blade;}
   trail.stopAt=trail.age+(root.userData.attack?.duration||.5);
  }
  // Fusion echoes are complete server-authored source weapon events, not placeholder flashes.
  if(data.impactPoint&&!projectiles.has(id)){const impact=this.acquire(item.family==='ice'?'ice-shatter':'energy-burst',{size:.3,color:item.color,speed:2});impact.fx.group.position.copy(end);}
 }
 markPresented(){for(const e of this.active)e.firstFramePending=false;for(const orb of this.staffOrbs)orb.firstFramePending=false;}
 confirmNormalImpact(data,item){
  if(!data.impactPoint||isChannelStaff(item)||item.id==='calico-cat'||item.id==='goldfish'||item.id==='black-cat'||projectiles.has(effectFor(item,false)))return;
  const impact=this.acquire(item.family==='ice'?'ice-shatter':'energy-burst',{size:.3,color:item.color,speed:2});
  impact.fx.group.position.fromArray(data.impactPoint);
 }
 charging(root,progress,item){
  // No arcane-missile emitter here: that effect used to float to the right
  // and remain suspended as a stuck particle cloud.
  this.aura.charging(root,progress,item);
 }

 update(dt,camera=null,world=null){
  this.restoration.update(dt,camera);
  for(const [key,entry] of [...this.channelStreams]){
   if(entry.channelKey!==key||!this.particleSkills.active.includes(entry)){
    this.channelStreams.delete(key);continue;
   }
   if(!entry.host?.parent){this.particleSkills.remove(entry);this.channelStreams.delete(key);continue;
   }
   const now=performance.now();
   if(now-entry.lastPulseAt>Math.max(3100,entry.weapon.cooldown*2+650)){
    this.particleSkills.remove(entry);this.channelStreams.delete(key);continue;
   }
   entry.root.position.copy(this.channelMuzzle(entry.host,entry.weapon,entry.root.position));
   // The character does not necessarily rotate while standing still and
   // aiming the mouse. Sample the active camera ray every frame, not a
   // handful of server pulse headings or its old body orientation.
   const ray=entry.host.userData?.staffAimDirection;
   const target=Array.isArray(ray)&&ray.length===3&&ray.every(Number.isFinite)?
    (entry.liveRayScratch??=new THREE.Vector3()).fromArray(ray).normalize():entry.direction;
   entry.aimDirection??=entry.direction.clone();
   entry.aimDirection.lerp(target,1-Math.exp(-dt*28)).normalize();
   entry.root.quaternion.setFromUnitVectors(this.forwardAxis??=new THREE.Vector3(0,0,1),entry.aimDirection);
   // No stale detached beam: the currently drawn particles remain weapon-bound.
  }
  // An exception in one animation subsystem must never abort the gameplay frame.
  for(const [label,system] of [['saber',this.saberImpact],['particles',this.particleSkills],
    ['signature',this.signatureEffects],['numbered',this.numberedEffects],['botanical',this.plantUltimates]]){
   try{if(label==='signature')system.update(dt,world);else system.update(dt,camera,label==='numbered'?world:null);}catch(error){
    this.failedAnimationSystems??=new Set();
    if(!this.failedAnimationSystems.has(label)){
     this.failedAnimationSystems.add(label);
     console.error('VFX subsystem update failed without blocking other effects',label,error);
    }
   }
  }
  for(const orb of [...this.staffOrbs]){
   if(orb.firstFramePending)continue;
   orb.age+=dt;
   const t=Math.min(1,orb.age/orb.duration);
   orb.group.position.copy(orb.origin).addScaledVector(orb.direction,orb.range*t);
   orb.group.rotation.z=orb.age*2.8;orb.cloud.rotation.y=orb.age*7;
    if(orb.arcs){orb.arcs.rotation.x=orb.age*5.4;orb.arcs.rotation.y=orb.age*9.3;orb.arcs.material.opacity=.72+.23*Math.sin(orb.age*36);}
    orb.shell.scale.setScalar(1+STAFF_ORB_SHELL_PULSE*Math.sin(orb.age*18));
    orb.core.scale.setScalar(.93+.11*Math.sin(orb.age*22));
    orb.cloud.material.opacity=.52+.12*Math.sin(orb.age*16);
   if(orb.age>=orb.duration)this.releaseStaffOrb(orb);
  }
  for(let i=this.snipers.length-1;i>=0;i--){
   const f=this.snipers[i];
   try{
    if(!updateOddEffect(f,dt)){f.root.removeFromParent();f.root.material.dispose();this.snipers.splice(i,1);}
   }catch(error){
    this.snipers.splice(i,1);
    try{f.root.removeFromParent();f.root.material.dispose();}catch{}
    this.reportAnimationFailure('sniper',error);
   }
  }
  this.advanceIceEruptions(dt);
  for(const e of [...this.active]){
   try{
    if(e.waterChannel){
     if((e.host&&!e.host.parent)||performance.now()-e.lastWaterPulseAt>Math.max(3100,Number(e.waterWeapon?.cooldown||650)*2+650)){
      this.release(e);continue;
     }
     this.alignWaterStream(e,world,dt);
    }
    if(e.firstFramePending)continue;
    e.age+=dt;if(e.weapon)e.weapon.updateWorldMatrix(true,false);
    if(e.start&&!e.stopped)e.fx.group.position.lerpVectors(e.start,e.end,Math.min(1,e.age/e.travel));
    if(!e.stopped&&e.age>=e.stopAt){
     if(e.hit)e.fx.hit(e.end);
     else if(continuous.has(e.id)||e.id==='weapon-smear')e.fx.stop();
     e.stopped=true;
    }
    e.fx.update(dt);
    if(e.waterChannel&&e.waterSmooth?.primary)this.orientWaterStream(e,e.waterSmooth.source,e.waterSmooth.primary);
    if(e.iceScale)e.fx.group.scale.copy(e.iceScale);else if(e.iceRadius)e.fx.group.scale.setScalar(e.iceRadius);
    if(e.fx.finished||(!e.waterChannel&&e.age>12))this.release(e);
   }catch(error){
    // The failed native instance cannot go back to the reusable GPU pool.
    const index=this.active.indexOf(e);if(index>=0)this.active.splice(index,1);
    if(e.waterKey)this.waterStreams.delete(e.waterKey);
    if(e.waterParticles){e.waterParticles.removeFromParent();e.waterParticles.geometry.dispose();e.waterParticles.material.dispose();}
    if(e.tideCores){e.tideCores.removeFromParent();e.tideCores.dispose();e.tideCores.geometry.dispose();e.tideCores.material.dispose();}
    if(this.charger===e)this.charger=null;
    try{e.fx.group.removeFromParent();e.fx.dispose();}catch{}
    this.reportAnimationFailure(e.id,error);
   }
  }
 }
 idlePoolGroups(){
  const groups=[];
  for(const [key,list] of this.pools)groups.push({kind:'nativeVfx',list,keep:key===FROST_POOL?ACTIVE_NATIVE_LIMIT:2,idleMs:30000,root:e=>e.group,since:e=>e.group.userData.templeIdleSince,dispose:e=>e.dispose()});
  for(const list of this.orbPools.values())groups.push({kind:'staffOrb',list,keep:2,idleMs:30000,root:e=>e.group,since:e=>e.idleSince,dispose:e=>disposeOwnedVisual(e.group)});
  return groups.concat(this.numberedEffects.idlePoolGroups(),this.particleSkills.idlePoolGroups(),this.signatureEffects.idlePoolGroups(),this.plantUltimates.idlePoolGroups(),this.restoration.idlePoolGroups());
 }
 trimIdlePools(now=performance.now()){
  for(const g of this.idlePoolGroups())for(let i=g.list.length-1;i>=g.keep;i--){const e=g.list[i],since=g.since(e);if(!g.root(e)?.parent&&Number.isFinite(since)&&now-since>=g.idleMs){g.list.splice(i,1);g.dispose(e);}}
 }
 reportAnimationFailure(id,error){
  this.failedAnimations??=new Set();
  if(this.failedAnimations.has(id))return;
  this.failedAnimations.add(id);
  console.error('Weapon animation failed; quarantined this instance',id,error);
 }
 dispose(){
  this.sniperWarmMaterial?.dispose();this.sniperWarmMaterial=null;
  // Dispose the actual active native beam wrappers, liquid clouds and
  // additional instanced channels as a unit, including aborted casts.
  for(const e of [...this.waterStreams.values()])this.release(e);
  this.waterStreams.clear();this.plantUltimates.dispose();this.restoration.dispose();this.numberedEffects.dispose();this.channelStreams.clear();for(const orb of [...this.staffOrbs])this.releaseStaffOrb(orb);
  for(const pool of this.orbPools.values())for(const entry of pool)disposeOwnedVisual(entry.group);
  this.orbPools.clear();this.saberImpact.dispose();this.aura.dispose();this.particleSkills.dispose();this.signatureEffects.dispose();for(const f of this.snipers){f.root.removeFromParent();f.root.material.dispose();}this.snipers=[];for(const e of [...this.active]){e.fx.dispose();e.fx.group.removeFromParent();}this.active=[];for(const pool of this.pools.values())for(const fx of pool)fx.dispose();this.pools.clear();}
}
