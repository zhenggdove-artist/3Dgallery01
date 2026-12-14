import {seededHouse,stuffPlan} from './shared/arena.js';
import * as THREE from 'three';
import {CITY_MAX_HP,cityRoofHeightAtHp} from './shared/city-layout.js';

// Exactly TWO GPU draws regardless of whether 1 or 432 houses burn.
// All motion, density gating and death fade are shader-based; CPU position
// attributes change only when an authoritative HP value changes.
const vertexShader=`
attribute vec4 aFlow;
attribute vec3 aBurn;
uniform float uTime;
uniform float uSmoke;
varying float vOpacity;
void main(){
 float power=aBurn.x;
 float age=max(0.,uTime-aBurn.y);
 float lifetime=mix(4.6,8.,uSmoke);
 float ending=mix(1.,clamp(1.-age/lifetime,0.,1.),step(.5,aBurn.z));
 // Critically, zero-damage and fully extinguished houses create NO pixel
 // fragments. All 432 houses share two batches but only active fire emits
 // actual rasterized quads. This is vital when enlarging smoke fivefold.
 if(power<=.0001 || power<aFlow.z || ending<=.0001){
  gl_Position=vec4(2.,2.,2.,1.);
  gl_PointSize=0.;
  vOpacity=0.;
  return;
 }
 float t=fract(uTime*aFlow.y+aFlow.x);
 float seed=aFlow.x*37.7;
 // At the 10%-HP peak, both the upward plume and its sideways billowing
 // envelope are exactly five times their previous size. No particles are
 // removed, and per-house density still grows continuously with damage.
 float spread=1.+4.*power;
 vec3 p=position;
 p.x+=sin(t*5.6+seed)*t*(.15+power*.68)*spread;
 p.z+=cos(t*6.3+seed)*t*(.13+power*.54)*spread;
 p.y+=t*mix(1.35+power*.9,2.2+power*3.8,uSmoke)*spread;
 vec4 view=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*view;
 float size=mix(aFlow.w,.99+aFlow.w*1.25,uSmoke)*(1.+power*.42);
 gl_PointSize=clamp(size*spread*260./max(1.,-view.z),0.,156.);
 vOpacity=ending*mix(1.,1.2,uSmoke)*max(0.,power)
  *(1.-smoothstep(.72,1.,t))*smoothstep(0.,.10,t);
}`;
const fragmentShader=`
uniform sampler2D uMap;
uniform float uSmoke;
varying float vOpacity;
void main(){
 vec4 texel=texture2D(uMap,gl_PointCoord);
 // Higher smoke alpha and soot contrast remain perceptible even when
 // the plume is spread over five times the former area.
 float alpha=min(.96,texel.a*vOpacity*mix(1.,1.7,uSmoke));
 if(alpha<.012)discard;
 vec3 tint=mix(vec3(1.,.94,.81),vec3(.33,.31,.30),uSmoke);
 gl_FragColor=vec4(texel.rgb*tint,alpha);
}`;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function seeded(seed){let v=seed>>>0;return ()=>((v=(Math.imul(v,1664525)+1013904223)>>>0)/4294967296);}
function layer(root,lots,texture,mobile,smoke){
 const count=smoke?(mobile?14:26):(mobile?11:18);
 const positions=new Float32Array(lots.length*count*3);
 const flow=new Float32Array(lots.length*count*4);
 const burn=new Float32Array(lots.length*count*3);
 const baseHeight=new Float32Array(lots.length*count);
 for(const lot of lots){
  const random=seeded(77891+lot.index*7919+(smoke?127:31));
  for(let i=0;i<count;i++){
   const at=lot.index*count+i,s=at*3,f=at*4;
   const wall=i%4,u=(random()-.5)*.88;
   const x=(wall===0||wall===2)?u*lot.width:(wall===1?1:-1)*lot.width*.49;
   const z=(wall===1||wall===3)?u*lot.depth:(wall===0?1:-1)*lot.depth*.49;
   const cs=Math.cos(lot.yaw),sn=Math.sin(lot.yaw);
   positions[s]=lot.x+cs*x+sn*z;
   positions[s+2]=lot.z-sn*x+cs*z;
   const y=.5+random()*Math.max(.2,lot.height-.8);
   positions[s+1]=y;baseHeight[at]=y;
   const ember=!smoke&&i%4===0;
   flow[f]=random();flow[f+1]=.14+random()*.35;
   flow[f+2]=i===0?0:random()*.9; // Density grows continuously with HP damage.
   flow[f+3]=smoke?1.2+random()*.95:ember?.13+random()*.16:.55+random()*.36;
  }
 }
 const geometry=new THREE.BufferGeometry();
 const pos=new THREE.BufferAttribute(positions,3);pos.setUsage(THREE.DynamicDrawUsage);
 const state=new THREE.BufferAttribute(burn,3);state.setUsage(THREE.DynamicDrawUsage);
 geometry.setAttribute('position',pos);
 geometry.setAttribute('aFlow',new THREE.BufferAttribute(flow,4));
 geometry.setAttribute('aBurn',state);
 const uniforms={uTime:{value:0},uSmoke:{value:smoke?1:0},uMap:{value:texture}};
 const material=new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,
  depthWrite:false,transparent:true,
  blending:smoke?THREE.NormalBlending:THREE.AdditiveBlending});
 const points=new THREE.Points(geometry,material);
 points.name=smoke?'Citywide continuous thickening smoke':'Citywide continuous flames and embers';
 points.frustumCulled=false;
 root.add(points);
 return {count,geometry,material,points,positions,baseHeight,burn,state,pos,uniforms};
}
export function cityFirePower(hp,maxHp=CITY_MAX_HP){
 if(!Number.isFinite(hp)||!Number.isFinite(maxHp)||maxHp<=0||hp>=maxHp)return 0;
 // 10% HP = maximum smoke, flame and sparks; 0 HP is handled separately.
 return clamp((maxHp-hp)/(maxHp*.9),0,1);
}
export class CityFireField{
 constructor(root,lots,textures,mobile=false,reserve=0){
  this.root=root;this.lots=lots;this.current=new Map();this.time=0;
  // Extra slots share the existing two GPU streams, texture and clock.
  // Unused slots are outside the draw range, even when the city is burning.
  this.homes=new Map();
  this.slots=Array.from({length:reserve},(_,i)=>({index:lots.length+i,x:0,z:0,yaw:0,width:1,depth:1,height:1,floors:1}));
  const all=lots.concat(this.slots);
  this.layers=[layer(root,all,textures.flame,mobile,false),layer(root,all,textures.smoke,mobile,true)];
  this.drawHomes();
 }
 drawHomes(){
  let n=this.slots.length;
  while(n&&!this.slots[n-1].id&&!(this.slots[n-1].until>this.time))n--;
  for(const c of this.layers)c.geometry.setDrawRange(0,(this.lots.length+n)*c.count);
 }
 syncHomes(records){
  if(!this.slots.length)return;
  const active=new Set();
  for(const s of records)if(s.stuff&&s.kind==='house'&&s.hp>0&&s.hp<(s.maxHp||220))active.add(s.id);
  for(const [id,lot] of this.homes)if(!active.has(id)){
   this.setLot(lot,0,220,{live:true});this.homes.delete(id);lot.id=null;lot.until=this.time+8;
  }
  for(const s of records){
   if(!active.has(s.id))continue;
   const lot=this.slotFor(s);if(!lot)continue;
   this.setLot(lot,s.hp,s.maxHp||220,{live:true});
  }
  this.drawHomes();
 }
 slotFor(s){
   let lot=this.homes.get(s.id);
   if(lot&&lot.y!==s.position[1]){lot.y=s.position[1];this.current.delete(lot.index);}
   if(!lot){
    lot=this.slots.find(l=>!l.id&&!(l.until>this.time))||this.slots.find(l=>!l.id);
    if(!lot)return null;
    const plan=seededHouse(s)?stuffPlan(s.seed):{width:5,height:3.8,depth:4,floors:2};
    Object.assign(lot,plan,{id:s.id,x:s.position[0],y:s.position[1],z:s.position[2],yaw:s.rotation||0,until:0});
    lot.lastId=s.id;this.homes.set(s.id,lot);this.current.delete(lot.index);
    const cs=Math.cos(lot.yaw),sn=Math.sin(lot.yaw);
    for(const c of this.layers){
     const first=lot.index*c.count,flow=c.geometry.attributes.aFlow.array;
     for(let i=0;i<c.count;i++){
      const j=first+i,u=(flow[j*4]-.5)*.86;
      const x=(i%2?(i%4===1?.5:-.5):u)*lot.width;
      const z=(i%2?u:i%4===0?.5:-.5)*lot.depth;
      c.positions[j*3]=lot.x+cs*x+sn*z;c.positions[j*3+2]=lot.z-sn*x+cs*z;
      c.baseHeight[j]=.38+flow[j*4+2]*(lot.height-.56);
     }
    }
   }
   return lot;
 }
 finalHome(s){
  // The first hit can destroy the house before a damaged snapshot exists.
  if(this.slots.some(l=>l.lastId===s.id&&!l.id))return;
  const lot=this.slotFor(s);if(!lot)return;
  this.setLot(lot,0,220,{live:true});this.homes.delete(s.id);
  lot.id=null;lot.until=this.time+8;this.drawHomes();
 }
 setLot(lot,hp,maxHp=CITY_MAX_HP,{snapshot=false,live=false}={}){
  if(!lot||!Number.isFinite(hp))return;
  const previous=this.current.get(lot.index);
  // Snapshots may overtake the final blow event. Only a live combat
  // event can start a death fade after the 0-HP snapshot was seen first.
  const lateFinalBlow=live&&hp<=0&&previous?.hp<=0&&!previous.dying;
  if(previous&&previous.hp===hp&&previous.maxHp===maxHp&&!lateFinalBlow)return;
  const dead=hp<=0;
  const previouslyLiving=!previous||previous.hp>0||lateFinalBlow;
  const dying=dead&&!snapshot&&!!previouslyLiving;
  const power=dead?(dying?1:0):cityFirePower(hp,maxHp);
  const deathStart=dying?this.time:0;
  const roof=cityRoofHeightAtHp(lot,Math.max(0,hp),maxHp);
  // Never restart an extinction timer when repeated world state arrives.
  this.current.set(lot.index,{hp,maxHp,dying});
  for(const cloud of this.layers){
   const {count,burn,positions,baseHeight,state,pos}=cloud;
   const first=lot.index*count,after=first+count;
   for(let i=first;i<after;i++){
    burn[i*3]=power;burn[i*3+1]=deathStart;burn[i*3+2]=dying?1:0;
    // Combustion emerges from remaining masonry, not from the old roof's
    // former height as the ruin descends.
    positions[i*3+1]=(lot.y||0)+Math.max(.22,Math.min(baseHeight[i],roof-.12));
   }
   state.addUpdateRange(first*3,count*3);state.needsUpdate=true;
   pos.addUpdateRange(first*3,count*3);pos.needsUpdate=true;
  }
 }
 update(time){
  this.time=time;
  for(const cloud of this.layers)cloud.uniforms.uTime.value=time;
 }
 reset(){
  const survivors=[...this.homes.values()].map(l=>[l,this.current.get(l.index)]);
  this.current.clear();
  for(const cloud of this.layers){
   cloud.burn.fill(0);cloud.state.clearUpdateRanges();cloud.state.needsUpdate=true;
   // Restore full base positions only on rare GM world resets.
   for(let i=0;i<cloud.baseHeight.length;i++)cloud.positions[i*3+1]=cloud.baseHeight[i];
   cloud.pos.clearUpdateRanges();cloud.pos.needsUpdate=true;
  }
  for(const [lot,prior] of survivors)if(prior)this.setLot(lot,prior.hp,prior.maxHp,{snapshot:true});
 }
 dispose(){
  for(const cloud of this.layers){
   cloud.points.removeFromParent();
   cloud.geometry.dispose();
   cloud.material.dispose();
  }
  this.layers=[];
 }
}
