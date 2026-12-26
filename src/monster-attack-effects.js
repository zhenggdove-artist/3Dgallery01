import * as THREE from 'three';
import {monsterBeamEndpoint} from './shared/island-combat.js';
import pulseBeam from '../vendor/00gamedevs/pulse-beam.js';
import venomPool from '../vendor/00gamedevs/venom-pool.js';
import groundFreezeStudy from '../vendor/00gamedevs/source/ground-freeze-study.js';
import {ENEMY_HEIGHT} from './shared/island-combat.js';

const TAU=Math.PI*2;
const range2=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const BEAM_RANGE=38;
const toVec=a=>new THREE.Vector3(a[0],a[1]||0,a[2]);
const softMat=(color)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity:.50,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,toneMapped:false});
const warningRect=new THREE.PlaneGeometry(1,1),warningCircle=new THREE.CircleGeometry(1,64);
export class MonsterAttackEffects {
 constructor(scene){
  this.scene=scene;this.live=new Map();this.pool=new Map();this.completed=new Set();
  this.scratch={mat:new THREE.Matrix4(),pos:new THREE.Vector3(),rot:new THREE.Quaternion(),
   scale:new THREE.Vector3(),axis:new THREE.Vector3(.4,.8,.3).normalize()};this.failedSkills=new Set();
  this.retryAfter=new Map();
 }
 make(motion){
  const root=new THREE.Group();root.name='Monster skill '+motion;
  const marker=new THREE.Mesh(motion==='beam'||motion==='paper-aim'?warningRect:warningCircle,softMat('#ff242c'));
  marker.rotation.x=-Math.PI/2;marker.position.y=.12;root.add(marker);
  const fringe=new THREE.Mesh(warningCircle,softMat('#ff242c'));
  fringe.rotation.x=-Math.PI/2;fringe.position.y=.125;root.add(fringe);
  const native=motion==='beam'?pulseBeam({size:1.8,density:.48,color:'#ff2020',quantity:4}):
   motion==='venom'?venomPool({size:1.8,density:.5,color:'#b4f745',quantity:7}):
   motion==='freeze'?groundFreezeStudy({size:1,speed:1,bloom:1.1,color:'#d4e8ed'}):null;
  if(native){native.group.visible=false;root.add(native.group);}
  const wave=new THREE.Mesh(new THREE.RingGeometry(.84,1,48),softMat('#ffe8ab'));
  wave.rotation.x=-Math.PI/2;wave.position.y=.18;wave.visible=false;root.add(wave);
  // Impact debris uses a single instanced mesh instead of dozens of draw calls.
  let rubble=null,fractures=null;
  if(motion==='stomp'){
   rubble=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.18,0),
    new THREE.MeshStandardMaterial({color:'#82776b',roughness:.95,flatShading:true}),32);
   rubble.name='Stomp shattered rocks';rubble.frustumCulled=false;root.add(rubble);
   // One batched draw: 26 jagged primary fractures, with two branch levels.
   // Deterministic precomputed geometry adds detail without frame allocations.
   const segments=[],line=(x,z,nx,nz)=>segments.push(x,.17,z,nx,.17,nz);
   for(let ray=0;ray<26;ray++){
    const angle=ray*TAU/26,tip=5.85+.75*Math.sin(ray*15.71);
    let x=0,z=0;
    for(let step=1;step<=7;step++){
     const f=step/7,offset=(Math.sin(ray*7.7+step*2.8)*.22+
      Math.sin(ray*3.2-step*5.1)*.15)*f;
     const nx=Math.cos(angle)*tip*f-Math.sin(angle)*offset;
     const nz=Math.sin(angle)*tip*f+Math.cos(angle)*offset;
     line(x,z,nx,nz);x=nx;z=nz;
     if(step===2||step===4||step===6){
      for(const side of [-1,1]){
       const bend=angle+side*(.53+.16*Math.sin(ray*1.9+step));
       let bx=nx,bz=nz;
       for(let j=1;j<=3;j++){
        const reach=.43*j*(step===6?.76:1),jitter=.13*Math.sin(ray*4.3+j*2.2+step);
        const tx=nx+Math.cos(bend)*reach-Math.sin(bend)*jitter;
        const tz=nz+Math.sin(bend)*reach+Math.cos(bend)*jitter;
        line(bx,bz,tx,tz);bx=tx;bz=tz;
        if(j===2&&step===4){
         const spur=bend+side*.85;
         line(bx,bz,bx+Math.cos(spur)*.38,bz+Math.sin(spur)*.38);
        }
       }
      }
     }
    }
   }
   fractures=new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(segments,3)),
    new THREE.LineBasicMaterial({color:'#382a2a',transparent:true,opacity:.9,depthWrite:false}));
   fractures.name='Stomp branching floor cracks';root.add(fractures);
   rubble.visible=false;fractures.visible=false;
  }
  const entry={root,motion,marker,fringe,wave,native,rubble,fractures,last:0};
  root.userData.weaponVfxSource=native?'00GameDevs':'Temple warning';
  root.userData.vfxId=motion==='beam'?'pulse-beam':motion==='venom'?'venom-pool':motion==='freeze'?'ground-freeze-study':motion;
  this.scene.add(root);
  return entry;
 }
 take(motion){
  const arr=this.pool.get(motion);const e=arr?.pop()||this.make(motion);
  e.root.visible=true;
  if(e.native){e.native.reset?.();e.native.group.visible=false;}
  e.last=0;return e;
 }
 put(e){
  e.root.visible=false;e.root.removeFromParent();e.native?.stop?.();
  let list=this.pool.get(e.motion);if(!list){list=[];this.pool.set(e.motion,list);}
  if(list.length<6){list.push(e);return;}
  e.native?.dispose?.();e.root.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.isMesh&&o!==e.marker&&o!==e.fringe&&o!==e.wave&&o.geometry!==warningCircle&&o.geometry!==warningRect)o.geometry?.dispose();o.material?.dispose?.();});
 }
 async warm(renderer,camera,waitForGpu=null){
  // First use is GPU-warmed behind the loading screen, not in the combat frame.
  // The boot camera was historically left at (0,0,0), causing all the
  // hidden floor impacts to be culled by the first actual GPU draw.
  const view=camera.clone();view.position.set(0,10,23);view.lookAt(0,1,0);view.updateMatrixWorld(true);
  const target=new THREE.WebGLRenderTarget(32,32),before=renderer.getRenderTarget();
  try{
   for(const motion of ['beam','venom','freeze','stomp','swipe']){
    const count=motion==='stomp'?6:motion==='beam'?4:motion==='venom'?3:motion==='freeze'?2:2;
    for(let i=0;i<count;i++){
     const e=this.make(motion),stage=new THREE.Scene();
     try{
     stage.add(e.root);e.native?.group&&(e.native.group.visible=true);
      // Prewarm both the real 32-piece instanced rubble and the crack mesh.
      // Hidden materials previously compiled when stomp first hit the floor.
      if(e.rubble){
       e.rubble.visible=true;e.fractures.visible=true;e.wave.visible=true;
       const matrix=new THREE.Matrix4();
       for(let j=0;j<e.rubble.count;j++)e.rubble.setMatrixAt(j,matrix);
       e.rubble.instanceMatrix.needsUpdate=true;
      }
     if(e.native&&motion==='beam')e.native.setEndpoints(new THREE.Vector3(0,7,0),new THREE.Vector3(10,7,6));
     e.native?.update(.016);
     if(motion==='freeze'&&i===count-1){
      // The first pooled copy already warmed the detached variant. Pre-link
      // the live light/fog variant for the native ice planes and clusters.
      renderer.setRenderTarget(target);await renderer.compileAsync(stage,view,this.scene);
     }else await renderer.compileAsync(stage,view);
     renderer.setRenderTarget(target);renderer.render(stage,view);
     if(waitForGpu)await waitForGpu(renderer);
     }finally{renderer.setRenderTarget(before);this.put(e);}
    }
   }
  }finally{renderer.setRenderTarget(before);target.dispose();}
 }
 updateEntry(e,s,now,mouth=null,position=null,drawn=false){
  const {marker,fringe,wave,native}=e,aim=s.aim||s.origin,origin=s.origin;
  const dx=aim[0]-origin[0],dz=aim[2]-origin[2],length=Math.max(.01,Math.hypot(dx,dz));
  const warning=s.phase==='warning',active=s.phase==='active';
  const line=s.motion==='beam'||s.motion==='paper-aim';
  const telegraph=drawn&&(warning||s.motion==='stomp'&&active&&now<s.start+(s.end-s.start)*.76);
  marker.visible=warning||telegraph;fringe.visible=warning&&!line&&!drawn;
  marker.material.opacity=telegraph?.66+.14*Math.sin(now*.014):.36+.28*Math.sin(now*.024);
  if(e.highlight!==telegraph){
   e.highlight=telegraph;
   marker.material.blending=telegraph?THREE.NormalBlending:THREE.AdditiveBlending;
   marker.material.color.set(telegraph?'#ff1737':'#ff242c');
   marker.renderOrder=telegraph?6:0;wave.renderOrder=telegraph?7:0;
  }
  const r=s.radius||5;
  if(line){
   const reach=s.motion==='beam'?BEAM_RANGE:length;
   marker.scale.set(r*2,reach,1);
   marker.position.set(origin[0]+dx/length*reach/2,.16,origin[2]+dz/length*reach/2);
   // Plane's local +Y maps to world -Z; orient along the marked world path.
   marker.rotation.set(-Math.PI/2,0,Math.atan2(dx,dz)+Math.PI);
   if(telegraph)marker.rotation.z=Math.atan2(-dx,-dz);
  }else{
   marker.position.set(s.motion==='swipe'?origin[0]:aim[0],.16,s.motion==='swipe'?origin[2]:aim[2]);
   marker.scale.setScalar(r);marker.rotation.set(-Math.PI/2,0,0);
   fringe.position.copy(marker.position);fringe.scale.setScalar(r*1.02);
  }
  const stompLanded=s.motion==='stomp'&&active&&now>=s.start+(s.end-s.start)*.76;
  wave.visible=active&&(s.motion==='swipe'||stompLanded);
  if(wave.visible){
   const t=Math.min(1,Math.max(0,(now-(s.motion==='stomp'?s.start+(s.end-s.start)*.76:s.start))/Math.max(1,(s.end-s.start)*(s.motion==='stomp'?.24:1))));
   const c=s.motion==='stomp'?aim:origin;
   wave.position.set(c[0],.20,c[2]);
   wave.scale.setScalar(Math.max(.01,r*t));wave.material.opacity=.90*(1-t);
  }
  if(telegraph){
   // The existing wave doubles as a bright boundary or a moving aim reticle.
   marker.position.y=(origin[1]||0)+.24;
   wave.visible=true;wave.material.opacity=.98;
   wave.position.set(line?aim[0]:marker.position.x,marker.position.y+.04,line?aim[2]:marker.position.z);
   wave.scale.setScalar(line?Math.max(1,r*.6):r);
  }
  if(e.rubble){
   e.rubble.visible=stompLanded;e.fractures.visible=stompLanded;
   if(stompLanded){
    const phase=Math.min(1,Math.max(0,(now-(s.start+(s.end-s.start)*.76))/Math.max(1,(s.end-s.start)*.24)));
    const origin=s.aim||s.origin;
    const {mat,pos,rot,scale,axis}=this.scratch;
    e.fractures.position.set(origin[0],.03,origin[2]);
    e.fractures.scale.setScalar(Math.max(.01,(s.radius||7)/7*Math.min(1,phase*5)));
    for(let j=0;j<32;j++){
     const angle=j*2.3999632297,r=(.4+(j%11)/10)*Math.min(1,phase*4)*(s.radius||7)*.8;
     const lift=Math.sin(Math.PI*phase)*(1+(j%7)*.34);
     pos.set(origin[0]+Math.cos(angle)*r,.22+lift,origin[2]+Math.sin(angle)*r);
     rot.setFromAxisAngle(axis,phase*(j%2?9:-7)+j);
     scale.setScalar(.42+(j%5)*.22);
     mat.compose(pos,rot,scale);e.rubble.setMatrixAt(j,mat);
    }
    e.rubble.instanceMatrix.needsUpdate=true;
   }
  }
  if(!native)return;
  native.group.visible=active;
  if(!active)return;
  if(s.motion==='beam'){
   const a=mouth?.isVector3?mouth:new THREE.Vector3(origin[0],ENEMY_HEIGHT*.86,origin[2]);
   const sweep=monsterBeamEndpoint(s,now,position||origin);
   const b=new THREE.Vector3(sweep[0],sweep[1]+1.3,sweep[2]);
   native.group.position.set(0,0,0);native.group.quaternion.identity();
   native.setEndpoints(a,b);
  }else{
   native.group.position.set(aim[0],.05,aim[2]);
   native.group.quaternion.identity();
   native.group.scale.setScalar(s.motion==='freeze'?r/2.8:Math.max(.35,r/3.4));
  }
  const dt=e.last?Math.min(.06,Math.max(.001,(now-e.last)/1000)):.016;
  e.last=now;native.update(dt);
  // Official frost scene rewrites root transforms while advancing.
  // Reapply the authored world-scale only after the native simulation tick.
  if(s.motion==='freeze')native.group.scale.setScalar(r/2.8);
  if(s.motion==='beam'){
   // The vendor clamps shader option size to 2. Double *world* thickness
   // instead (after update/endpoints so it never accumulates exponentially).
   native.group.scale.y=2;native.group.scale.z=2;
  }
 }
 sync(states,now,mouthForState=()=>null){
  const needed=new Set();
  for(const state of states){
   if(!state?.active)continue;
   const count=state.skills?.length||0;
   for(let i=0;i<count+(state.paperAim?1:0);i++){
    const s=i<count?state.skills[i]:state.paperAim;
    if(!s.motion||now>=s.end)continue;
    const key=state.id+':'+s.id;needed.add(key);
    // A failed effect constructor can throw before updateEntry starts.
    // Back off instead of retrying an expensive GPU allocation every frame.
    if(now<(this.retryAfter.get(s.motion)||0)){needed.delete(key);continue;}
    let e=this.live.get(key);
    try{
     if(!e){e=this.take(s.motion);this.scene.add(e.root);this.live.set(key,e);}
     this.updateEntry(e,s,now,s.motion==='beam'?mouthForState(state,s):null,state.position,state.drawn);
    }catch(error){
     this.live.delete(key);needed.delete(key);
     if(e)try{this.put(e);}catch(cleanupError){e.root.removeFromParent();}
     this.retryAfter.set(s.motion,now+3000);
     if(!this.failedSkills.has(s.motion)){
      this.failedSkills.add(s.motion);
      console.error('Monster VFX creation/update failed; temporarily disabled',s.motion,error);
     }
    }
   }
  }
  for(const [key,e] of this.live)if(!needed.has(key)){this.put(e);this.live.delete(key);}
 }
}
