import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {bindAttackInput} from '../src/attack-input.js';
import {PlayerController,bindGameCanvasZoomGuard} from '../src/player-controller.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('A native touch release and pointer-only fallback are idempotent with a simultaneous joystick',()=>{
 const events=[],handlers=new Map(),local=new Map(),a={contains(t){return t===this;},setPointerCapture(){},hasPointerCapture(){return false;},releasePointerCapture(){},addEventListener(type,fn){local.set(type,fn);}},other={};
 const win={addEventListener(type,fn){handlers.set(type,fn);}},doc={addEventListener(){}};
 bindAttackInput(a,{emit:n=>events.push(n),win,doc,nativeTouch:true});
 const touch=(identifier,target)=>({identifier,target}),native=(type,touches,changedTouches)=>handlers.get(type)({type,touches,changedTouches,cancelable:true,preventDefault(){}}),ptr=(type,pointerId,pointerType='touch')=>({type,pointerId,pointerType,button:0,preventDefault(){}});
 const t=touch(1,a),stick=touch(2,other);
 local.get('pointerdown')(ptr('pointerdown',101));native('touchstart',[t,stick],[t]);native('touchend',[stick],[t]);handlers.get('pointerup')(ptr('pointerup',101));
 native('touchstart',[t,stick],[t]);handlers.get('pointercancel')(ptr('pointercancel',102));native('touchcancel',[stick],[t]);
 local.get('pointerdown')(ptr('pointerdown',103,'mouse'));handlers.get('pointerup')(ptr('pointerup',103,'mouse'));local.get('lostpointercapture')(ptr('lostpointercapture',103,'mouse'));
 const source=read('src/ui.js'),start=source.indexOf("    const jump=document.querySelector"),end=source.indexOf('    jump.onclick=',start);
 assert.ok(start>=0&&end>start);
 const j={setPointerCapture(){},addEventListener(){}};
 new Function('document',source.slice(start,end)).call({emit:n=>events.push(n)},{querySelector:()=>j});j.onpointerdown(ptr('pointerdown',104));
 assert.deepEqual(events,['attack-start','attack-release','attack-start','attack-cancel','attack-start','attack-release','jump']);
});
test('camera substeps keep identical smoothing and final pose at positive and negative pitch',()=>{
 const make=()=>{const c=Object.create(PlayerController.prototype);Object.assign(c,{root:{position:new THREE.Vector3(),userData:{weaponId:'storm-test'}},camera:new THREE.PerspectiveCamera(50,1,0.1,500),target:new THREE.Vector3(1,2,3),role:'fighter',yaw:1.9,pitch:.2,distance:7});return c;};
 for(const pitch of [.2,-.4]){const old=make(),fresh=make();old.pitch=fresh.pitch=pitch;
  for(let i=0;i<10;i++){old.root.position.set(i*.3,Math.sin(i*.2),i*.2);fresh.root.position.copy(old.root.position);old.updateCamera(.02);fresh.updateCamera(.02,false,i===9);}
  assert.deepEqual(fresh.target.toArray(),old.target.toArray());assert.deepEqual(fresh.camera.position.toArray(),old.camera.position.toArray());assert.deepEqual(fresh.camera.quaternion.toArray(),old.camera.quaternion.toArray());
 }
});
test('context loss gates GPU submission after gameplay update, not the gameplay lane',()=>{
 const s=read('src/main.js'),frame=s.slice(s.indexOf('function frame(now)'),s.indexOf('requestAnimationFrame(frame);\n\nfunction playAttackAudio'));
 assert.ok(frame.indexOf('update(dt,now/1000')>=0);
 assert.ok(frame.indexOf('if(contextLost||gpuRecoveryWarmJob)')>frame.indexOf('update(dt,now/1000'));
 assert.doesNotMatch(frame,/!assetsReady\|\|!joined\|\|document\.hidden\|\|contextLost/);
});

test('game canvas prevents native double-tap before browser zoom without swallowing custom touch events',()=>{
 const handlers=new Map(),canvas={addEventListener(type,fn,options){handlers.set(type,{fn,options});}},other={};
 bindGameCanvasZoomGuard(canvas);
 for(const type of ['touchstart','touchend']){
  const {fn,options}=handlers.get(type);assert.deepEqual(options,{capture:true,passive:false});
  let prevented=0;
  const event={target:canvas,cancelable:true,preventDefault(){prevented++;},stopPropagation(){throw Error('custom gesture must still receive event');}};
  fn(event);assert.equal(prevented,1);
  fn({...event,target:other});fn({...event,cancelable:false});assert.equal(prevented,1);
 }
 assert.equal(handlers.size,2,'no page-wide touchend cancellation affecting BAG or forms');
});
