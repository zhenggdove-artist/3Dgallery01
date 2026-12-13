import {cityCollapsePosition,cityDamageTier} from './shared/city-layout.js';
import {markMergedUpdateRange} from './visible-spans.js';
import {seededHouse,stuffPlan} from './shared/arena.js';
import * as THREE from 'three';
import {stuffMaterial} from './build-style.js';

// Coordinates are local to the existing 5 x 3.8 x 4 collision hull. Each box
// carries the wear fraction at which it gives way. The same kit drives ghost,
// damage, and collapse, without adding scene nodes, colliders, or room state.
const finishes=[
  ['#d8c7ae','#897460','#347363'],['#d5ddd7','#6b807f','#944639'],['#dcaf92','#906354','#355d7b']
 ];
function home(variant){
 const [wall,edge,awning]=finishes[variant];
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
// Only build the pieces when placing or changing a batch. Every floor uses
// the same box and the same four existing facade insets.
export function seededParts(s,plan=stuffPlan(s.seed)){
 const {width:w,depth:d,height:h,layout,variant,floors}=plan;
 const [wall,edge,awning]=finishes[variant],steel='#545f62',dark='#303638';
 const parts=[],front=d/2,side=w/2-.14,level=(h-.32)/floors;
 const add=(x,y,z,a,b,c,t,loss=2,slot=-1,yaw=0,tilt=0)=>parts.push({x,y,z,w:a,h:b,d:c,c:t,loss,slot,yaw,tilt});
 const slab=(y,t,loss)=>add(0,y,0,w,.15,d,t,loss);
 slab(.08,edge);
 if(s.ruin){
  // Freeze only the surviving pieces. No physics, no collision, no timer.
  const form=s.form,dir=(s.seed+s.ordinal)%3===0?1:-1;
  const post=(x,z,height)=>add(x,height/2,z,.23,height,.23,edge);
  if(form===1){
   const top=Math.min(h-.35,2*level);
   for(const x of [-side,side])for(const z of [front-.24,-front+.24])post(x,z,top);
   for(const z of [front-.24,-front+.24])add(0,top,z,w,.21,.24,wall);
   add(-side,top,0,.24,.2,d,edge);
   add(side,.45,0,.18,.9,d*.74,dark);
  }else if(form===2){
   const top=Math.min(h-.3,level*1.4);
   add(-dir*side,top/2,0,.2,top,d-.1,wall);
   add(0,top*.36,-front+.16,w-.3,top*.72,.22,edge);
   add(0,.36+w*.15,0,w*.96,.21,d*.84,wall,2,-1,0,-dir*.31);
   post(dir*side,front-.21,.64);
  }else if(form===3){
   add(0,level*.45,-front+.12,w-.09,level*.9,.19,wall);
   post(side,front-.23,level*.62);post(-side,front-.23,level*.93);
   add(-side*.46,.47,0,w*.45,.83,d*.72,edge);
   add(0,.48,front-.36,w*.78,.16,.25,dark,2,-1,0,-.13);
  }
  for(let j=0;j<3;j++){
   const v=(((s.seed^Math.imul(s.ordinal+1,2654435761))>>>(j*4))&15)/15;
   add((j-1)*w*.28,.21+v*.09,(v-.5)*d*.65,w*(.11+.08*v),.14+.11*v,.45,j===1?edge:wall,2,-1,v*2,.18-v*.36);
  }
  return parts;
 }
 const rise=h-.4;
 add(0,rise/2,-front+.11,w-.1,rise,.2,wall);
 for(const dir of [-1,1]){
  add(side*dir,rise/2,-.32,.21,rise,d-.68,wall,dir===1?.79:2);
  add(side*dir,rise/2,front-.23,.26,rise,.38,edge,dir===1?.69:2);
  add(dir*(w/2-.03),level*.56,-.46,d*.35,level*.46,.055,'#bbcdcb',.47,1,dir*Math.PI/2);
 }
 const span=w-.56;
 // Wide roller shutter with side entry, centred entry with two shop windows,
 // or a deep recessed arcade with two equal bays.
 const bays=layout===1?[.32,.36,.32]:layout===2?[.5,.5]:[.68,.32];
 let left=-span/2;
 for(let j=0;j<bays.length;j++){
  const width=bays[j]*span,x=left+width/2,entry=layout===1?j===1:j===(variant===1?0:1);
  const inset=layout===2?1.08:entry?.69:.42;
  if(j)add(left,level*.5,front-.65,.13,level,.91,edge,.54);
  if(!entry&&layout===1)add(x,.41,front-.39,width,.54,.33,wall,.49);
  add(x,level*.5+.04,front-inset,width-.055,level-.29,.13,entry?'#ffe3b7':'#c3d0d3',entry?.43:.25,entry?2:layout===1?0:3);
  left+=width;
 }
 add(0,level*.94,front-.4,span,.17,.7,layout===1?steel:awning,.19);
 for(let floor=1;floor<floors;floor++){
  const y=level*floor,balcony=layout===2||floor%2===layout;
  slab(y,edge,.82);
  const z=front-(balcony?.72:.28);
  add(0,y+level*.21,z,span,level*.37,.22,wall,.62);
  for(const dir of [-1,1])add(dir*span*.25,y+level*.66,z,span*.48,level*.52,.14,variant===2?'#ffe1ae':'#cfdee1',dir<0?.12:.35,dir<0?1:0);
  add(0,y+level*.67,z+.06,.12,level*.58,.21,edge,.51);
  if(balcony){
   add(0,y+.33,front-.16,span,.44,.115,wall,.28);
   add(0,y+.66,front-.16,span,.07,.11,steel,.16);
  }else add(0,y+level*.41,front-.19,span,.115,.38,edge,.29);
 }
 slab(h-.34,wall);
 if(layout===0)add(0,h-.14,front-.16,w-.1,.26,.23,edge,.73);
 else{
  const x=(layout===1?1:-1)*w*.19;
  add(x,h-.13,-d*.19,w*.57,.24,d*.48,awning,.57);
  add(0,h-.17,-front+.14,w-.15,.22,.26,edge,.75);
 }
 add(-side+.17,rise/2,front-.07,.065,rise,.07,steel,.56);
 if(floors>1)add(side-.54,level*1.77,front-.19,.79,.42,.37,'#dfdacb',.17);
 return parts;
}

const kits=[home(0),home(1),home(2)],block=[{x:0,y:1,z:0,w:2,h:2,d:2,c:'#c6a5dc',slot:-1,yaw:0}];
const transform=new THREE.Object3D(),parent=new THREE.Matrix4(),color=new THREE.Color();
function place(p){
 transform.position.set(p.x,p.y,p.z);transform.rotation.set(0,p.yaw,0);transform.scale.set(p.w,p.h,p.d);
}
export function stuffBatch(list,hash,ghost=null){
 const parts=[],records=[],homes=new Map();
 for(const s of list){
  const kit=seededHouse(s)?seededParts(s):s.kind==='house'?kits[hash(s.id)%kits.length]:block;
  if(!ghost&&s.kind==='house'){
   const plan=seededHouse(s)?stuffPlan(s.seed):{width:5,depth:4,height:3.8,floors:2};
   homes.set(s.id,{...plan,index:s.seed??hash(s.id),id:s.id,playerHome:true,
    x:s.position[0],z:s.position[2],yaw:s.rotation||0,first:parts.length,end:parts.length+kit.length});
  }
  for(const p of kit){parts.push(p);records.push(s);}
 }
 const g=new THREE.BoxGeometry(),mesh=new THREE.InstancedMesh(g,ghost||stuffMaterial(),parts.length);
 if(!ghost)g.setAttribute('bay',new THREE.InstancedBufferAttribute(Float32Array.from(parts,p=>p.slot),1));
 mesh.name='Stuff';mesh.userData={records,parts,homes};
 for(let i=0;i<parts.length;i++){
  const p=parts[i],s=records[i];
  if(i===0||s!==records[i-1])parent.makeRotationY(s.rotation||0).setPosition(...s.position);
  place(p);transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix.premultiply(parent));
  if(!ghost)mesh.setColorAt(i,color.set(p.c));
 }
 return mesh;
}

// Sample the real city roof at four corners. A single affine transform per
// existing panel approximates the continuous vertex deformation of a street lot.
export function poseHome(lot,tier){
 const mesh=lot.mesh,d=mesh.userData,c=Math.cos(lot.yaw),s=Math.sin(lot.yaw);
 const w=lot.width/2,h=lot.height+.13,z=lot.depth/2;
 function roof(x,y){
  return Math.max(.15,cityCollapsePosition(lot,lot.x+c*x+s*y,h,lot.z-s*x+c*y,tier,true)[1]);
 }
 const a=roof(-w,-z),b=roof(w,-z),e=roof(-w,z),f=roof(w,z);
 const tiltX=(b+f-a-e)/(4*w),tiltZ=(e+f-a-b)/(4*z);
 for(let i=lot.first;i<lot.end;i++){
  const p=d.parts[i],m=d.baseMatrices[i].copy(d.pristineMatrices[i]),v=m.elements;
  if(tier>=10||tier>=Math.max(1,Math.round(p.loss*10))){
   m.makeScale(0,0,0);
  }else if(tier>0&&p.y>.1){
   const u=p.x/(2*w)+.5,t=p.z/(2*z)+.5;
   const k=((1-t)*(a+(b-a)*u)+t*(e+(f-e)*u))/h;
   v[13]=Math.max(.08,p.y*k);v[5]*=k;
   // Tilt slabs and rails to follow the broken supports. Keep posts upright.
   if(p.h<.55){
    v[1]=(tiltX*(c*v[0]-s*v[2])+tiltZ*(s*v[0]+c*v[2]))*p.y/h;
    v[9]=(tiltX*(c*v[8]-s*v[10])+tiltZ*(s*v[8]+c*v[10]))*p.y/h;
   }
  }
  mesh.setMatrixAt(i,m);
 }
 lot.visible=tier;
 markMergedUpdateRange(mesh.instanceMatrix,lot.first*16,(lot.end-lot.first)*16);
}

// Rebind after another player's build changes the batch. Joining a damaged
// street restores its pose directly, without replaying old debris.
export function syncHomeTiers(mesh,city){
 for(const lot of mesh.userData.homes.values()){
  const s=mesh.userData.records[lot.first],tier=cityDamageTier(s.hp,s.maxHp||220);
  lot.mesh=mesh;
  const active=city?.collapseAnimations?.get(lot.id);
  if(active){lot.visible=active.home.visible;active.home=lot;}
  if(lot.tier===tier&&lot.hp===s.hp)continue;
  lot.hp=s.hp;
  if(lot.tier!=null&&tier>lot.tier&&city?.beginCollapse)city.beginCollapse(lot,lot.tier,tier);
  if(tier>0||lot.tier>0)poseHome(lot,city?.collapseAnimations?.has(lot.id)?lot.visible??lot.tier:tier);
  lot.tier=tier;
 }
}
