import * as THREE from 'three';
import {stuffMaterial} from './build-style.js';

// Coordinates are local to the existing 5 x 3.8 x 4 collision hull. Each box
// carries the wear fraction at which it gives way. The same kit drives ghost,
// damage, and collapse, without adding scene nodes, colliders, or room state.
function home(variant){
 const [wall,edge,awning]=[
  ['#d8c7ae','#897460','#347363'],['#d5ddd7','#6b807f','#944639'],['#dcaf92','#906354','#355d7b']
 ][variant];
 const dark='#292f31',steel='#586367',parts=[],flip=variant===1?-1:1;
 const add=(x,y,z,w,h,d,c,loss=2,slot=-1,yaw=0)=>parts.push({x:x*flip,y,z,w,h,d,c,loss,slot,yaw:yaw*flip});
 add(0,.08,0,4.96,.16,4,edge);
 // Split the structural envelope so an opening exposes a shadowed interior.
 add(0,1.76,-1.89,4.84,3.3,.18,wall);
 for(const side of [-1,1]){
  add(side*2.32,1.76,-.25,.18,3.3,3.18,wall,side>0?.79:2);
  add(side*2.425,2.56,-.57,1.38,.83,.06,'#bbcdcb',.55,1,side*Math.PI/2);
  add(side*2.4,2.06,-.57,.18,.09,1.55,edge,.63);
  add(side*2.25,1.76,1.64,.29,3.28,.4,wall,side>0?.69:2);
  add(side*2.25,.37,1.64,.33,.43,.45,edge,side>0?.78:2);
 }
 add(0,1.73,-1.72,4.35,3.18,.09,dark);
 add(0,1.01,.01,.15,1.8,2.9,edge,.86);
 add(-.79,.98,1.19,2.65,1.64,.15,'#c2caca',.31,3);
 add(1.39,.98,1.04,1.5,1.64,.12,'#ffdeb0',.46,2);
 add(.59,1,1.39,.18,1.72,.68,wall,.54);
 add(-.79,1.76,1.43,2.7,.19,.51,steel,.43);
 add(0,1.9,0,4.93,.19,3.94,edge,.91);
 // Upper gallery, sliding iron windows, spandrel, and freestanding rails.
 for(const side of [-1,1]){
  add(side*1.06,2.28,1.16,2.1,.6,.15,wall,side<0?.51:.72);
  add(side*1.06,2.91,1.15,2.05,.86,.11,variant===2?'#ffdfa9':'#cfdee1',side<0?.12:.27,side>0?1:0);
  add(side*1.06,2.47,1.26,2.1,.095,.37,edge,side<0?.42:.64);
  add(side*1.06,2.31,1.87,2.12,.065,.09,steel,side<0?.19:.39);
 }
 add(0,2.7,1.24,.13,1.43,.32,wall,.58);
 for(let j=-4;j<=4;j++)add(j*.51,2.14,1.87,.039,.35,.045,steel,.11+.035*(j+4));
 add(0,3.46,-.08,4.98,.18,3.84,wall);
 add(0,3.665,1.61,4.88,.23,.21,edge,.71);
 add(0,3.32,1.65,4.3,.09,.68,awning,.36);
 add(0,3.25,1.96,4.3,.12,.07,awning,.21);
 add(-2.08,1.68,1.89,.074,3.22,.074,steel,.48);
 add(1.54,2.65,1.51,.81,.49,.43,'#ebe5d6',.18);
 add(1.45,2.65,1.74,.51,.36,.042,steel,.14);
 return parts;
}
const kits=[home(0),home(1),home(2)],block=[{x:0,y:1,z:0,w:2,h:2,d:2,c:'#c6a5dc',slot:-1,yaw:0}];
const transform=new THREE.Object3D(),parent=new THREE.Matrix4(),color=new THREE.Color();
function place(p){
 transform.position.set(p.x,p.y,p.z);transform.rotation.set(0,p.yaw,0);transform.scale.set(p.w,p.h,p.d);
}
export function stuffBatch(list,hash,ghost=null){
 const parts=[],records=[];
 for(const s of list){
  const kit=s.kind==='house'?kits[hash(s.id)%kits.length]:block;
  for(const p of kit){parts.push(p);records.push(s);}
 }
 const g=new THREE.BoxGeometry(),mesh=new THREE.InstancedMesh(g,ghost||stuffMaterial(),parts.length);
 if(!ghost)g.setAttribute('bay',new THREE.InstancedBufferAttribute(Float32Array.from(parts,p=>p.slot),1));
 mesh.name='Stuff';mesh.userData={records,parts};
 for(let i=0;i<parts.length;i++){
  const p=parts[i],s=records[i];
  if(i===0||s!==records[i-1])parent.makeRotationY(s.rotation||0).setPosition(...s.position);
  place(p);transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix.premultiply(parent));
  if(!ghost)mesh.setColorAt(i,color.set(p.c));
 }
 return mesh;
}
const hinge=new THREE.Matrix4(),pivot=new THREE.Matrix4();
export function damagePart(base,p,s,wear){
 if(wear>=p.loss){
  // Reuse heavy panels as tilted rubble. Smaller hardware disappears.
  if(p.w*p.h>.45&&p.z>0){
   rubble(p);transform.updateMatrix();
   base.makeRotationY(s.rotation||0).setPosition(...s.position).multiply(transform.matrix);
  }else base.scale(transform.scale.setScalar(0));
  return;
 }
 // Shift the upper floor around a surviving corner, in building coordinates.
 if(wear<.31||p.y<1.8||p.z<0&&p.h>2)return;
 const sag=(wear-.31)*.68;
 hinge.makeRotationY(s.rotation||0).setPosition(...s.position);
 pivot.copy(hinge).invert();
 transform.position.set(-sag*.32,-sag*1.8,sag*.49);
 transform.rotation.set(sag*.28,0,-sag);transform.scale.setScalar(1);transform.updateMatrix();
 base.premultiply(hinge.multiply(transform.matrix).multiply(pivot));
}
export function fallParts(mesh,t){
 const {parts}=mesh.userData;
 for(let i=0;i<parts.length;i++){
  const p=parts[i];
  if(p.loss<.75){
   if(p.w*p.h>.45&&p.z>0){rubble(p);transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);}
   else mesh.setMatrixAt(i,hinge.makeScale(0,0,0));
   continue;
  }
  place(p);damagePartLocal(p);
  const u=Math.max(0,t-.025*(i%6)),drop=9*u*u;
  transform.position.y=Math.max(.08,transform.position.y-drop);
  transform.position.x+=u*(i%2?1:-1)*.92;transform.position.z+=u*(i%3-1)*1.34;
  transform.rotation.z+=u*(i%2?-1:1)*1.52;transform.rotation.x+=u*(i%3-1)*1.2;
  transform.scale.y*=1-u*.7;
  transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
 }
 mesh.instanceMatrix.needsUpdate=true;mesh.material.opacity=1-t*t;
}
function damagePartLocal(p){
 if(p.y<1.8)return;
 transform.position.y-=.54+p.x*.28;transform.rotation.z=-.3;
}

function rubble(p){
 transform.position.set(p.x*.87,.22+p.loss*.22,1.23+(p.loss-.4)*.75);
 transform.rotation.set(1.25+p.loss*.61,p.x*.11,p.loss*1.13-.58);
 transform.scale.set(p.w*.52,p.h*.47,Math.min(.18,p.d));
}
