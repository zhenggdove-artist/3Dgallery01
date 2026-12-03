import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {PlayerController} from '../src/player-controller.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('native A and JUMP survive pointer cancellation, missing touchend and simultaneous joystick',()=>{
 const s=read('src/ui.js'),start=s.indexOf("    const charge=$('attack-button'),jump="),end=s.indexOf('    jump.onclick=',start);
 assert.ok(start>=0&&end>start);
 const events=[],handlers=new Map(),button=()=>({contains(t){return t===this;},setPointerCapture(){},hasPointerCapture(){return false;},releasePointerCapture(){}}),a=button(),j=button(),other=button();
 new Function('$','document','addEventListener',s.slice(start,end)).call({emit:n=>events.push(n)},()=>a,{querySelector:()=>j},(type,fn)=>{const list=handlers.get(type)||[];list.push(fn);handlers.set(type,list);});
 const touch=(identifier,target)=>({identifier,target}),native=(type,touches,changedTouches)=>{for(const fn of handlers.get(type)||[])fn({type,touches,changedTouches,cancelable:true,preventDefault(){}});},ptr=pointerId=>({pointerId,pointerType:'touch',preventDefault(){}});
 const t=touch(1,a),stick=touch(2,other),jump=touch(3,j);
 native('touchstart',[stick],[stick]);a.onpointerdown(ptr(101));native('touchstart',[stick,t],[t]);a.onpointercancel(ptr(101));native('touchstart',[stick,t,jump],[jump]);native('touchend',[stick,t],[jump]);native('touchend',[stick],[t]);native('touchstart',[stick,t],[t]);native('touchmove',[stick],[stick]);native('touchstart',[stick,t],[t]);native('touchcancel',[stick],[t]);
 assert.deepEqual(events,['attack-start','jump','attack-release','attack-start','attack-cancel','attack-start','attack-cancel']);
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
 assert.ok(frame.indexOf('if(contextLost||!gpuFrames.canSubmit())')>frame.indexOf('update(dt,now/1000'));
 assert.doesNotMatch(frame,/!assetsReady\|\|!joined\|\|document\.hidden\|\|contextLost/);
});
