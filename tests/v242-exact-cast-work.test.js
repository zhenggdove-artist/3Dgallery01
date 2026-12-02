import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {writeWaterStreamParticles} from '../src/water-stream-particles.js';
import {poseOverheadStaff} from '../src/staff-raise-pose.js';
import {referenceStaffPose} from './fixtures/v241-staff-raise-reference.js';
import {titleDistanceToAvatar} from '../src/artwork-surface.js';
function oldParticles(a,count,ends,source,age,width){
 const n=ends.length;
 for(let i=0;i<count;i++){
  const beam=i%n,end=ends[beam],ordinal=Math.floor(i/n),span=Math.ceil((count-beam)/n);
  const progress=(ordinal/Math.max(1,span)+age*(.48+.055*(i%7)))%1;
  const theta=i*2.399963+age*11;
  const dx=end.x-source.x,dy=end.y-source.y,dz=end.z-source.z,length=Math.max(.001,Math.hypot(dx,dz));
  const sx=dz/length,sz=-dx/length,radius=(.08+.20*progress)*width,splash=progress>.88?(progress-.88)/.12:0;
  const curve=Math.sin(theta)*radius+Math.cos(age*8+i)*splash*.5;
  a[i*3]=source.x+dx*progress+sx*curve;
  a[i*3+1]=source.y+dy*progress+Math.cos(theta)*radius*.75+splash*Math.sin(theta*3)*.38;
  a[i*3+2]=source.z+dz*progress+sz*curve;
 }
}
test('all water particle slots remain bit-identical for 1–3 beams, including vertical and degenerate rays',()=>{
 const source={x:-8.4,y:2.3,z:17.5},targets=[{x:11.2,y:-3.1,z:5.4},{x:source.x,y:40,z:source.z},{...source}];
 for(let n=1;n<=3;n++)for(const count of [1,127,128,256])for(const width of [1,3])for(let frame=0;frame<180;frame++){
  const a=new Float32Array(count*3),b=new Float32Array(count*3),ends=targets.slice(0,n),age=frame/60;
  oldParticles(a,count,ends,source,age,width);writeWaterStreamParticles(b,count,ends,source,age,width);
  assert.deepEqual(new Uint32Array(b.buffer),new Uint32Array(a.buffer));
 }
});
function rig(i){
 const scene=new THREE.Scene(),root=new THREE.Group(),torso=new THREE.Group(),blade=new THREE.Group(),bones=new Map();
 scene.add(root);root.add(torso,blade);root.position.set(i*.2,2,-4);root.rotation.set(.03,i*.4,.08);root.scale.set(1+i*.04,.9,1.2);torso.rotation.set(.08,-.12,.05);
 for(const side of ['Right','Left']){
  const arm=new THREE.Bone(),fore=new THREE.Bone(),hand=new THREE.Bone();
  arm.position.set(side==='Right'?.3:-.3,1.4,0);fore.position.set(0,-.4,.09);hand.position.set(0,-.34,.08);
  arm.rotation.set(i*.06,.12,.18);fore.rotation.set(-.15,i*.08,.07);hand.rotation.set(.11,-.09,.05);
  torso.add(arm);arm.add(fore);fore.add(hand);bones.set(side+'Arm',arm);bones.set(side+'ForeArm',fore);bones.set(side+'Hand',hand);
 }
 blade.userData.family=i%2?'beam':'fire';root.userData.staffAimDirection=[.2,.7,-.8];return {root,blade,bones};
}
test('staff IK and restored authored poses match V241 exactly across transformed rigs',()=>{
 for(let i=0;i<8;i++)for(const progress of [0,.1,.5,.9,1]){
  const a=rig(i),b=rig(i),old=[],fresh=[];
  referenceStaffPose(a.root,a.blade,a.bones,old,progress);poseOverheadStaff(b.root,b.blade,b.bones,fresh,progress);
  for(const [name,bone] of a.bones)assert.deepEqual(b.bones.get(name).quaternion.toArray(),bone.quaternion.toArray());
  assert.deepEqual(b.blade.position.toArray(),a.blade.position.toArray());assert.deepEqual(b.blade.quaternion.toArray(),a.blade.quaternion.toArray());
  assert.deepEqual(fresh.map(e=>e[2].toArray()),old.map(e=>e[2].toArray()));
 }
});
test('artwork label world bounds remain equivalent under parent rotation and nonuniform scale',()=>{
 const root=new THREE.Group(),plate=new THREE.Object3D(),label=new THREE.Object3D();root.add(plate);plate.add(label);plate.userData.textSprite=label;
 root.rotation.set(.2,.8,.3);root.scale.set(2,.5,1.3);root.position.set(5,2,-4);plate.position.set(.8,-1,.2);plate.scale.set(2,.4,1);label.scale.set(3,.3,1);
 for(const point of [new THREE.Vector3(0,0,0),new THREE.Vector3(5,2,-4),new THREE.Vector3(8,8,8)]){
  const pos=plate.getWorldPosition(new THREE.Vector3()),p=plate.getWorldScale(new THREE.Vector3()),q=label.getWorldScale(new THREE.Vector3()),hw=Math.max(Math.abs(p.x),Math.abs(q.x))*.5,hh=Math.max(Math.abs(p.y),Math.abs(q.y))*.5;
  const expected=Math.hypot(Math.max(0,Math.hypot(pos.x-point.x,pos.z-point.z)-hw),Math.max(0,pos.y-hh-(point.y+1.6),point.y-(pos.y+hh)));
  assert.equal(titleDistanceToAvatar(plate,point),expected);
 }
});
