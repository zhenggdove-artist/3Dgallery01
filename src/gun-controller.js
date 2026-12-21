import {viewWidth,viewHeight,gmMobilePreviewActive,viewClientX,viewClientY,viewScale} from './gm-mobile-preview.js';
import * as THREE from 'three';
import {weaponMuzzle} from './weapon-muzzle.js';
import {SNIPER_RANGE} from './shared/combat-balance.js';
import {crosshairNdc} from './aiming.js';

// CSS uses a transparent 35vmin-radius circular sniper viewport. Touching
// the opaque mask exits on mobile; desktop mouse clicks always shoot.
export function outsideScopeCircle(x,y,width,height){
 const radius=.35*Math.min(width,height);
 return Math.hypot(x-width*.5,y-height*.5)>radius;
}
// Pointer-lock mouse coordinates are not meaningful screen hits. Only touch
// on the scope's dark mask is an exit gesture; a desktop click always fires.
export function shouldDismissScopePointer(pointerType,x,y,width,height){
 return pointerType==='touch'&&outsideScopeCircle(x,y,width,height);
}

// Scope mouse look is 150% of its previous gain. Touch and shoulder gain
// stay at their previous values; no changes to aim rays or FOV.
export function gunLookSensitivity(mode,pointerType){
 return .002*(mode===2?(pointerType==='mouse'? .9*1.5:.9):1);
}
// The wearable registry guarantees private mutable materials per owner (only
// immutable textures/geometry are shared). Fade these local attachments, not
// the avatar root, weapon, remote players or the shared texture itself.
// Keep authored opacity, alpha testing and animation uniforms intact: apply
// the factor after cutouts, just before the final material output.
export class ShoulderWearableFade {
 constructor(){this.saved=new Map();this.root=null;}
 clear(){for(const [material,state] of this.saved){
  material.transparent=state.transparent;material.depthWrite=state.depthWrite;
  material.onBeforeCompile=state.compile;material.customProgramCacheKey=state.key;
  material.needsUpdate=true;
 }this.saved.clear();this.root=this.head=this.outfit=this.wings=null;}
 update(root){const d=root?.userData;if(!d){this.clear();return;}
  if(this.root===root&&this.head===d.headgear&&this.outfit===d.outfit&&this.wings===d.wings)return;
  this.clear();this.root=root;this.head=d.headgear;this.outfit=d.outfit;this.wings=d.wings;
  const fade=(material,masked=false)=>{if(!material||material.userData?.sharedPreview||this.saved.has(material))return;
   const compile=material.onBeforeCompile,key=material.customProgramCacheKey,priorKey=key.call(material);
   this.saved.set(material,{transparent:material.transparent,depthWrite:material.depthWrite,compile,key});
   material.transparent=true;material.depthWrite=false;
   material.onBeforeCompile=function(shader,renderer){compile.call(this,shader,renderer);
    const factor=masked?'mix(1.0,0.1,smoothstep(0.35,0.8,vOutfitMask))':'0.1';
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`diffuseColor.a *= ${factor};\n#include <opaque_fragment>`);
   };
   material.customProgramCacheKey=()=>priorKey+(masked?'-shoulder-fade-mask':'-shoulder-fade');material.needsUpdate=true;
  };
  const part=node=>node?.traverse(o=>{if(Array.isArray(o.material))for(const m of o.material)fade(m);else fade(o.material);});
  part(d.headgear);part(d.wings);for(const p of d.outfit?.parts||[])part(p);
  for(const p of d.outfit?.headpieces||[])part(p);
  // A worn outfit may paint cloth directly onto a skinned mesh; only the
  // garment-covered region fades, not its uncovered face/skin.
  for(const surface of d.outfit?.surfaces||[])for(const material of surface.mats)fade(material,true);
 }
}

// RELETTER gun-additions: shoulder / sniper scope.
export class GunController {
  constructor({canvas,camera,controller,weapon,ui,attack}) {
    Object.assign(this,{canvas,camera,controller,weapon,ui,attack});this.mode=0;this.shoulderWearableFade=new ShoulderWearableFade();this.held=false;this.nextShot=0;this.recoilOffset=0;this.recoilAmount=0;this.lastKick=-Infinity;
    this.overlay=document.createElement('div');this.overlay.id='gun-overlay';this.overlay.hidden=true;
    this.overlay.innerHTML='<div class="gun-reticle"></div><div class="scope-lines"></div><button type="button" class="sniper-fire-button" aria-label="Fire sniper rifle">A</button><span>A/Q · CAMERA / TAP · FIRE</span>';document.body.append(this.overlay);
    this.fireButton=this.overlay.querySelector('.sniper-fire-button');
    this.fireButton.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(this.mode===2&&this.weapon()?.id==='black-cat'&&this.controller()?.enabled&&!this.controller()?.status?.freeze)this.ui.emit('gun-fire');});
    this.fireButton.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();});
    // Capture before canvas firing handlers: only a TOUCH on the black mask
    // dismisses zoom. Mouse buttons (including pointer lock) always fire.
    addEventListener('pointerdown',e=>{
      if(e.target.closest?.('.sniper-fire-button,#attack-button')||this.mode!==2||e.button>0||!shouldDismissScopePointer(e.pointerType,viewClientX(e.clientX),viewClientY(e.clientY),viewWidth(),viewHeight()))return;
      e.preventDefault();e.stopImmediatePropagation();this.end();
    },true);
    // Right mouse button cycles shoulder/scope without firing.
    addEventListener('contextmenu',e=>{if(weapon()?.firstPerson&&controller()?.enabled&&!e.target.closest?.('input,textarea,[contenteditable="true"]'))e.preventDefault();},true);
    addEventListener('pointerdown',e=>{if(ui.photoMode||e.button!==2||!weapon()?.firstPerson||!controller()?.enabled||controller()?.holdingArt||ui.panelName||e.target.closest?.('button,input,textarea,select,a,[contenteditable="true"],#panel,#entry,#chat-hud'))return;e.preventDefault();e.stopImmediatePropagation();this.cycle();},true);
    addEventListener('keydown',e=>{if(ui.photoMode||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName)||ui.panelName)return;if(e.code==='KeyV'&&weapon()?.firstPerson&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();this.cycle();}if(e.code==='Escape'&&this.mode){this.end();}},true);
    addEventListener('pointermove',e=>{if(!this.mode||controller()?.status?.freeze||(e.target!==canvas&&document.pointerLockElement!==canvas))return;e.stopImmediatePropagation();const c=controller(),s=gunLookSensitivity(this.mode,e.pointerType);const previous=this.lookPointer?.id===e.pointerId?this.lookPointer:null,dx=e.pointerType==='touch'?(previous?e.clientX-previous.x:0):e.movementX,dy=e.pointerType==='touch'?(previous?e.clientY-previous.y:0):e.movementY;if(e.pointerType==='touch')this.lookPointer={id:e.pointerId,x:e.clientX,y:e.clientY};c.yaw-=dx*s/viewScale();c.pitch=THREE.MathUtils.clamp(c.pitch+dy*s/viewScale(),-1.1,1.2);},true);
    for(const type of ['pointerdown','pointerup','pointercancel'])addEventListener(type,e=>{
      const button=e.target.closest?.('#attack-button');if(!weapon()?.firstPerson||!controller()?.enabled||controller()?.holdingArt)return;
      // A/Q cycles CAMERA only. Direct canvas taps shoot while aiming;
      // neither the first nor subsequent A presses may trigger gunfire.
      if(button)return;
      if(!this.mode||controller()?.status?.freeze||e.button>0)return;
      // Browser pointer-lock and translucent DOM layers can retarget desktop
      // clicks to BODY rather than CANVAS. In scoped mode, every unblocked
      // mouse click is a shot, regardless of aperture-screen coordinates.
      const onCanvas=e.target===canvas;
      const excluded=e.target.closest?.('button,input,textarea,select,a,[contenteditable="true"],#panel,#dock,#entry,#chat-hud,#mobile-stick');
      const aimSurface=((this.mode===2&&e.pointerType==='mouse')||
       (this.mode===1&&weapon()?.id==='goldfish'))&&!excluded;
      if(!onCanvas&&!aimSurface)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(type==='pointerdown'){this.lookPointer={id:e.pointerId,x:e.clientX,y:e.clientY};if(!document.pointerLockElement){try{canvas.setPointerCapture(e.pointerId);}catch{}}if(this.mode===2&&e.pointerType==='touch')return; // Touch inside the scope only aims; dedicated FIRE is the sole trigger.
        if(weapon().id==='white-cat'||weapon().id==='goldfish'){this.held=true;this.nextShot=0;}else ui.emit('gun-fire');}
      else{this.lookPointer=null;this.held=false;}
    },true);
    addEventListener('blur',()=>this.end());document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement){this.held=false;ui.emit('attack-cancel');}});
  }
  cycle(){const c=this.controller(),w=this.weapon();if(this.ui.photoMode||!c?.enabled||!w?.firstPerson)return;if(!this.mode){this.savedFov=this.camera.fov;this.weaponId=w.id;this.mode=w.id==='black-cat'?2:1;}else return this.end();this.held=false;this.ui.emit('attack-cancel');this.update();if(!gmMobilePreviewActive()&&matchMedia('(pointer:fine)').matches){try{this.canvas.requestPointerLock()?.catch(()=>{});}catch{}}}
  end(){this.shoulderWearableFade?.clear();document.body.classList.remove('sniper-scoped');if(!this.mode)return;this.mode=0;this.held=false;this.recoilAmount=0;this.recoilOffset=0;this.lookPointer=null;this.overlay.hidden=true;this.ui.emit('attack-cancel');this.camera.fov=this.savedFov;this.camera.updateProjectionMatrix();const root=this.controller()?.root;if(root){root.userData.model.visible=true;if(root.userData.blade)root.userData.blade.visible=true;}if(document.pointerLockElement===this.canvas)document.exitPointerLock();}
  direction(){const c=this.controller();return new THREE.Vector3(-Math.sin(c.yaw)*Math.cos(c.pitch),-Math.sin(c.pitch),-Math.cos(c.yaw)*Math.cos(c.pitch));}
  shot(){const ray=new THREE.Raycaster();this.camera.updateMatrixWorld();ray.setFromCamera(this.mode===2?new THREE.Vector2(0,0):crosshairNdc(),this.camera);const c=this.controller(),sniper=this.weapon().id==='black-cat',range=sniper?SNIPER_RANGE:(this.weapon().id==='goldfish'?this.weapon().range:(this.weapon().chargedRange||this.weapon().range)),origin=sniper?ray.ray.origin.clone():(weaponMuzzle(c.root,this.weapon())||c.root.position.clone().add(new THREE.Vector3(0,1,0)));let point=ray.ray.at(range,new THREE.Vector3());
    // Sniper uses the exact centre-camera ray, not a displaced muzzle aim point,
    // so a head under the reticle is also on the server's full-map collision ray.
    if(sniper)return {origin:origin.toArray(),aimPoint:point.toArray(),direction:ray.ray.direction.toArray()};const targets=[...c.arena.artworks.values(),c.arena.monster,...(c.arena.remoteAimTargets||[])].filter(o=>o?.visible&&o!==c.root);const hit=ray.intersectObjects(targets,true).find(h=>h.distance>.15&&h.distance<=range);if(hit)point.copy(hit.point);return {origin:origin.toArray(),aimPoint:point.toArray(),direction:point.clone().sub(origin).normalize().toArray()};}
  shotDirection(){return new THREE.Vector3(...this.shot().direction);}
  kick(weapon){if(!this.mode&&weapon?.id!=='calico-cat')return;const amount=weapon?.id==='black-cat'?.045:weapon?.id==='white-cat'||weapon?.id==='calico-cat'||weapon?.id==='goldfish'?.0018:0;if(!amount)return;this.recoilAmount=weapon?.id==='calico-cat'&&!this.mode?amount:Math.min(.4,this.recoilAmount+amount);this.lastKick=performance.now();}
  aimWithRecoil(){return this.direction().add(new THREE.Vector3(0,this.recoilOffset,0)).normalize();}
  pose(presentation){if(!this.mode&&!(this.weapon()?.id==='calico-cat'&&performance.now()-this.lastKick<500))return;const root=this.controller().root,d=root.userData,direction=this.aimWithRecoil(),right=new THREE.Vector3(Math.cos(this.controller().yaw),0,-Math.sin(this.controller().yaw));
    const solve=(side,target)=>{const hand=d.bones?.get(side+'Hand');if(!hand)return;const chain=[d.bones.get(side+'ForeArm'),d.bones.get(side+'Arm')].filter(Boolean);for(const bone of chain)presentation.restore.push([bone,'quaternion',bone.quaternion.clone()]);root.updateMatrixWorld(true);for(let i=0;i<3;i++)for(const bone of chain){const origin=bone.getWorldPosition(new THREE.Vector3()),actual=hand.getWorldPosition(new THREE.Vector3()).sub(origin),desired=target.clone().sub(origin);if(actual.lengthSq()<1e-8||desired.lengthSq()<1e-8)continue;const delta=new THREE.Quaternion().setFromUnitVectors(actual.normalize(),desired.normalize()),world=bone.getWorldQuaternion(new THREE.Quaternion()),parent=bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();bone.quaternion.copy(parent.multiply(delta).multiply(world));bone.updateMatrixWorld(true);}return hand;};
    const target=root.position.clone().add(new THREE.Vector3(0,.95,0)).addScaledVector(direction,.35-(this.weapon()?.id==='calico-cat'?this.recoilAmount*24*Math.exp(-Math.max(0,performance.now()-this.lastKick)/110):0)).addScaledVector(right,.2),hand=solve('Right',target);if(hand&&d.blade){root.updateMatrixWorld(true);d.blade.position.copy(root.worldToLocal(hand.getWorldPosition(new THREE.Vector3())));d.blade.quaternion.copy(root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),direction)));d.blade.updateMatrixWorld(true);solve('Left',d.blade.localToWorld(new THREE.Vector3(0,.45,0)));}
  }
  update(){if(!this.mode){if(this.weapon()?.id==='calico-cat'&&this.lastKick){const age=Math.max(0,(performance.now()-this.lastKick)/1000);if(age<.4)this.camera.rotateX(-this.recoilAmount*Math.exp(-age*9));}return;}const c=this.controller(),w=this.weapon();if(!c?.enabled||w?.id!==this.weaponId||this.ui.panelName||this.ui.photoMode||c.root.userData.deadUntil>Date.now()){this.end();return;}if(this.mode===1&&w.id==='white-cat')this.shoulderWearableFade.update(c.root);else this.shoulderWearableFade.clear();const recoilAge=Math.max(0,(performance.now()-this.lastKick)/1000);this.recoilOffset=this.recoilAmount*Math.exp(-recoilAge*9);if(recoilAge>1)this.recoilAmount=0;const scope=this.mode===2,d=this.aimWithRecoil(),right=new THREE.Vector3(Math.cos(c.yaw),0,-Math.sin(c.yaw));c.root.rotation.y=Math.atan2(d.x,d.z);this.camera.position.copy(c.root.position).add(new THREE.Vector3(0,1.05,0));if(!scope)this.camera.position.addScaledVector(d,-2.3).addScaledVector(right,.55).add(new THREE.Vector3(0,.35,0));this.camera.lookAt(this.camera.position.clone().add(d));this.camera.fov=scope?20:62;this.camera.updateProjectionMatrix();c.root.userData.model.visible=!scope;if(c.root.userData.blade)c.root.userData.blade.visible=!scope;this.overlay.hidden=false;this.overlay.className=scope?'scoped':'';document.body.classList.toggle('sniper-scoped',scope);if(scope&&document.activeElement?.closest?.('#chat-hud'))document.activeElement.blur();if(this.held&&(w.id!=='black-cat'||this.mode===2)&&!c.status?.freeze&&performance.now()>=this.nextShot){this.nextShot=performance.now()+w.cooldown;this.attack(0);}}
}
