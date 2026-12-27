import * as THREE from 'three';
import {registerRenderOwner,releaseWearable} from './shared-render-resources.js';

export const BOSS_VICTORY_SECONDS=7.2;
export const BOSS_VICTORY_POINTS=6000;
const rainbowVertex=`
 attribute vec3 velocity;
 uniform float age;
 uniform float viewport;
 varying vec3 tint;
 varying float alpha;
 vec3 hue(float h){return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);}
 void main(){
  float seed=color.b/max(.001,color.r*.2);
  float wave=floor(seed*2.999);
  float t=age-wave*1.55;
  if(t<0.||t>4.1){
   gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;tint=vec3(0.);alpha=0.;return;
  }
  float angle=atan(velocity.z,velocity.x)+t*(.7+wave*.12);
  float spread=(1.-exp(-t*.77))*(4.+length(velocity)*.38);
  float r=spread*(.68+.32*abs(velocity.y)/max(length(velocity),.001));
  float y=.2+(1.-exp(-t*1.55))*(1.2+abs(velocity.y)*.29)+sin(t*1.1)*.8;
  vec3 p=position*.35+vec3(cos(angle)*r,y,sin(angle)*r);
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  gl_PointSize=clamp((.16+seed*.15)*viewport/max(1.,-mv.z),1.,12.);
  tint=mix(hue(fract(angle/6.2831853+wave*.333+age*.15)),vec3(1.),.14);
  alpha=smoothstep(0.,.12,t)*(1.-smoothstep(2.55,4.1,t))*(.65+.35*sin(t*9.+seed*82.));
 }
`;
const rainbowFragment=`
 varying vec3 tint;
 varying float alpha;
 void main(){
  vec2 q=gl_PointCoord-.5;
  float r=length(q)*2.;
  float glow=pow(max(0.,1.-r),1.8);
  float star=max(0.,1.-min(abs(q.x),abs(q.y))*18.)*max(0.,1.-r);
  gl_FragColor=vec4(tint,alpha*min(1.,glow+star*.65));
 }
`;

// RELETTER index.html createBurst/updateBurst: 22,000 gold points, speed 6..22,
// drag .98 per 60Hz step, gravity 2, size .22, five-second fade. Same motion
// evaluated on the GPU instead of uploading 66,000 positions every frame.
export class GoldenBursts{
 constructor(scene){this.scene=scene;this.active=[];this.seen=new Set();const n=22000,p=[],v=[],c=[];for(let i=0;i<n;i++){const u=Math.random()*2-1,a=Math.random()*Math.PI*2,s=Math.sqrt(1-u*u),d=[s*Math.cos(a),u,s*Math.sin(a)],r=Math.cbrt(Math.random()),speed=6+Math.random()*16,b=.75+Math.random()*.25;p.push(...d.map(x=>x*r));v.push(...d.map(x=>x*speed));c.push(b,b*(.75+Math.random()*.25),b*Math.random()*.2);}this.geometry=new THREE.BufferGeometry();for(const [name,data]of [['position',p],['velocity',v],['color',c]])this.geometry.setAttribute(name,new THREE.Float32BufferAttribute(data,3));}
 // A single authoritative death event; delayed snapshots join the live
 // victory animation instead of replaying it from the beginning.
 playMonsterDeath(death,now=Date.now()){
  if(!Array.isArray(death?.position)||death.position.length!==3||!death.position.every(Number.isFinite)||!Number.isFinite(death.time)||!death.id)return;
  const boss=death.boss===true,age=Math.max(0,(now-death.time)/1000);
  if(age>(boss?BOSS_VICTORY_SECONDS:5))return;
  this.play(death.position,'monster-death-'+death.id,boss?{boss:true,age}:undefined);
 }
 rainbowGeometry(){
  if(!this.victoryGeometry){
   // A draw-range view of the existing buffers: no extra particle storage
   // or upload. Only 6,000 of the original 22,000 points reach the GPU.
   const view=new THREE.BufferGeometry();
   for(const [key,attribute] of Object.entries(this.geometry.attributes))view.setAttribute(key,attribute);
   view.setDrawRange(0,BOSS_VICTORY_POINTS);
   this.victoryGeometry=view;
  }
  return this.victoryGeometry;
 }
 setSuspended(value){this.suspended=!!value;if(this.suspended)while(this.active.length)this.remove(this.active[this.active.length-1]);}
 play(position,id=crypto.randomUUID(),{boss=false,age=0}={}){if(this.seen.has(id))return;this.seen.add(id);if(this.seen.size>128)this.seen.delete(this.seen.values().next().value);if(this.suspended)return;if(this.active.length>=8)this.remove(this.active.find(e=>!e.boss)||this.active[0]);const material=new THREE.ShaderMaterial({uniforms:{age:{value:age},viewport:{value:800}},vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:boss?rainbowVertex:`attribute vec3 velocity;uniform float age;uniform float viewport;varying vec3 tint;void main(){float n=age*60.,q=.98,decay=pow(q,n),sum=q*(1.-decay)/(1.-q);vec3 p=position+velocity*sum/60.;p.y-=2./3600.*q/(1.-q)*(n-sum);vec4 w=modelMatrix*vec4(p,1.);w.y=max(-.1,w.y);vec4 mv=viewMatrix*w;gl_Position=projectionMatrix*mv;gl_PointSize=.22*max(.3,1.-age*.08)*viewport*.5/max(.01,-mv.z);tint=color;}`,fragmentShader:boss?rainbowFragment:`uniform float age;varying vec3 tint;void main(){gl_FragColor=vec4(tint,max(0.,1.-age/5.));}`});const mesh=new THREE.Points(boss?this.rainbowGeometry():this.geometry,material);registerRenderOwner(mesh,'effect');mesh.position.fromArray(Array.isArray(position)?position:position.toArray());mesh.frustumCulled=false;mesh.name=boss?'BOSS victory rainbow fireworks':'RELETTER golden death burst';this.scene.add(mesh);this.active.push({mesh,age,boss});}
 remove(e){const index=this.active.indexOf(e);if(index<0)return;releaseWearable(e.mesh,()=>{e.mesh.removeFromParent();e.mesh.material.dispose();});this.active.splice(index,1);}
 update(dt,height){for(let i=this.active.length-1;i>=0;i--){const e=this.active[i];e.age+=dt;if(e.age>=(e.boss?BOSS_VICTORY_SECONDS:5.5)){this.remove(e);continue;}e.mesh.material.uniforms.age.value=e.age;e.mesh.material.uniforms.viewport.value=height;}}
}

const bossGlowMatrix=new THREE.Matrix4();
// One instanced, camera-facing golden beacon batch for authoritative boss drops.
// It needs no texture, lights, particles, timers, per-drop materials or animation.
export function syncBossRewardGlows(scene,previous,drops,time,hidden=()=>false){
 const records=drops.filter(d=>d.bossReward===true&&Array.isArray(d.position)&&!hidden(d.id));
 const signature=records.map(d=>d.id+':'+d.position.join(',')).join('|');
 if(previous?.userData.signature===signature)return previous;
 const dispose=mesh=>{if(mesh)releaseWearable(mesh,()=>{mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();});};
 if(!records.length){dispose(previous);return null;}
 let mesh=previous;
 if(!mesh||mesh.instanceMatrix.count<records.length){
  dispose(mesh);
  const geometry=new THREE.PlaneGeometry(1,1),material=new THREE.ShaderMaterial({
   uniforms:{time:{value:time}},transparent:true,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending,toneMapped:false,
   vertexShader:`
    varying vec2 vUV;
    void main(){
     vUV=uv;
     vec4 center=modelViewMatrix*instanceMatrix*vec4(0.0,0.0,0.0,1.0);
     // Screen-facing world-scale plane, raised just above the pickup.
     center.xy+=position.xy*vec2(3.2,5.0);
     gl_Position=projectionMatrix*center;
    }`,
   fragmentShader:`
    uniform float time;
    varying vec2 vUV;
    void main(){
     vec2 p=(vUV-vec2(.5,.30))*vec2(2.,2.);
     float r=length(p*vec2(1.,1.7));
     float halo=exp(-r*r*8.);
     float core=exp(-r*r*48.);
     float beam=exp(-p.x*p.x*38.)*smoothstep(.0,.13,vUV.y)*(1.-smoothstep(.25,.99,vUV.y));
     float flare=exp(-abs(p.x)*8.-abs(p.y)*72.)+exp(-abs(p.x)*69.-abs(p.y)*7.);
     float pulse=.82+.18*sin(time*3.1);
     vec3 gold=vec3(1.,.58,.06);
     vec3 warm=vec3(1.,.90,.44);
     float alpha=clamp((halo*.65+core+beam*.54+flare*.35)*pulse,0.,1.);
     gl_FragColor=vec4(mix(gold,warm,clamp(core+flare*.24,0.,1.)),alpha);
    }`
  });
  mesh=registerRenderOwner(new THREE.InstancedMesh(geometry,material,2**Math.ceil(Math.log2(records.length))),'pickup');
  mesh.name='BOSS reward · golden beacon batch';mesh.frustumCulled=false;scene.add(mesh);
 }
 mesh.count=records.length;
 for(let i=0;i<records.length;i++){
  const p=records[i].position;
  bossGlowMatrix.makeTranslation(p[0],p[1]+1.65,p[2]);mesh.setMatrixAt(i,bossGlowMatrix);
 }
 mesh.instanceMatrix.needsUpdate=true;mesh.userData.signature=signature;
 return mesh;
}
