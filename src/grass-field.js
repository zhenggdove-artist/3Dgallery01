import * as THREE from 'three';
import {repackVisibleSpans,StableSpanStream,flushStableRanges} from './visible-spans.js';
import {visibilityGuard} from './render-residency.js';
import {CityVisibilityTree} from './city-visible-indices.js';
import {CITY_INNER_RADIUS,CITY_OUTER_RADIUS} from './shared/city-layout.js';
import {TERRAIN_DEFAULTS,terrainStyle,terrainColorDelta} from './shared/terrain-style.js';

// Instanced GPU vegetation; shared wind and player positions, no per-plant objects.
// All meshes and wind/trample rules are generated in JS; no external assets.
export function grassPositions(count=97500,seed=17331,inner=11,outer=CITY_INNER_RADIUS-2,stratified=false){
 const points=new Float32Array(count*2),heights=new Float32Array(count),angles=new Float32Array(count),phases=new Float32Array(count),shades=new Float32Array(count);
 let state=seed>>>0;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 // Equal-area cells in independently rotated annuli. Keep the same six
 // random draws per tuft and leave wildflower scatter completely unchanged.
 const area=outer*outer-inner*inner,step=Math.sqrt(Math.PI*area/count);
 let end=0,sectors=0,turn=0;
 for(let i=0;i<count;i++){
  if(stratified&&i===end){
   const radius=Math.sqrt(inner*inner+area*i/count);
   sectors=Math.max(1,Math.round(Math.PI*(2*radius+step)/step));
   if(count-i<1.5*sectors)sectors=count-i;
   end+=sectors;turn+=2.39996323;
  }
  const u=rand(),v=rand();
  const fraction=stratified?(end-sectors*(.86-.72*u))/count:u;
  const r=Math.sqrt(inner*inner+area*fraction);
  const a=stratified?turn+(end-i-.5+(v-.5)*.72)*(2*Math.PI/sectors):v*Math.PI*2;
  points[i*2]=Math.cos(a)*r;points[i*2+1]=Math.sin(a)*r;
  const patch=.5+.5*Math.sin(points[i*2]*.19+Math.sin(points[i*2+1]*.23)*1.4);
  const h=rand();
  // Short groundcover, ordinary meadow leaves and occasional tall clumps.
  heights[i]=(.24+1.66*Math.pow(h,1.45))*(.76+.24*patch);angles[i]=rand()*Math.PI*2;
  phases[i]=rand()*100;shades[i]=rand();
 }
 return {points,heights,angles,phases,shades};
}
// Tapered, curved leaves with staggered crowns and distinct blade silhouettes.
function bladeGeometry({segments=3,blades=4,dense=false}={}){
 const positions=[],indices=[],uvs=[],coarse=[];
 for(let j=0;j<blades;j++){
  const phi=j*2.39996,cs=Math.cos(phi),sn=Math.sin(phi);
  const lean=(dense ? .15 : .19)+(dense ? .22 : .23)*(.5+.5*Math.sin(j*4.17)),yScale=[.52,.79,1.05,.66][j%4];
  const spread=dense ? .115+.068*(j%3) : .06+.07*(j%3);
  const base=positions.length/3;
  if(segments===3){const mid=base+4;coarse.push(base,base+1,mid,base+1,mid+1,mid,mid,mid+1,base+6);}
  else if(segments===2)coarse.push(base,base+1,base+4);
  for(let i=0;i<=segments;i++){
   const t=i/segments,w=(1-t)**1.07*(.12+.045*Math.cos(j*2.7)),drift=spread+lean*t*t;
   if(i===segments){positions.push(-drift*sn,t*yScale,drift*cs);uvs.push(.5,t);const b=base+(i-1)*2;indices.push(b,b+1,b+2);continue;}
   for(const side of [-1,1]){
    const x=side*w,z=drift;
    positions.push(x*cs-z*sn,t*yScale,x*sn+z*cs);
    uvs.push(side<0?0:1,t);
   }
   if(i>0){const b=base+(i-1)*2;indices.push(b,b+1,b+2,b+1,b+3,b+2);}
  }
 }
 const geo=new THREE.InstancedBufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
 geo.setIndex(indices);
 if(coarse.length){geo.userData.coarseIndex=new THREE.Uint16BufferAttribute(coarse,1);geo.userData.lodErrorFactor=segments===3?1/9:1/4;}
 return geo;
}
// Small individual wildflowers, with crossed stems, leaves, faceted petals and a raised centre.
function flowerGeometry(){
 const positions=[],uvs=[],indices=[],vertices=new Map();
 const tri=(part,a,b,c)=>{for(const v of [a,b,c]){const key=part+':'+v.join(',');let i=vertices.get(key);if(i===undefined){i=positions.length/3;vertices.set(key,i);positions.push(...v);uvs.push(part,0);}indices.push(i);}};
 for(let j=0;j<2;j++){const a=j*Math.PI/2,x=Math.cos(a)*.012,z=Math.sin(a)*.012;
  tri(0,[-x,0,-z],[x,0,z],[-x*.45,.86,-z*.45]);tri(0,[x,0,z],[x*.45,.86,z*.45],[-x*.45,.86,-z*.45]);
 }
 for(let j=0;j<3;j++){const a=j*2.4,x=Math.cos(a),z=Math.sin(a),y=.24+j*.14;
  tri(0,[0,y,0],[x*.09-z*.035,y+.06,z*.09+x*.035],[x*.18,y+.14,z*.18]);
  tri(0,[0,y,0],[x*.18,y+.14,z*.18],[x*.09+z*.035,y+.055,z*.09-x*.035]);
 }
 for(let j=0;j<5;j++){const a=j*2*Math.PI/5,x=Math.cos(a),z=Math.sin(a);
  const b=[x*.025,.86,z*.025],l=[x*.087-z*.045,.89,z*.087+x*.045],r=[x*.087+z*.045,.89,z*.087-x*.045],tip=[x*.135,.94,z*.135],ridge=[x*.075,.925,z*.075];
  tri(1,b,l,ridge);tri(1,l,tip,ridge);tri(1,tip,r,ridge);tri(1,r,b,ridge);
  const next=a+2*Math.PI/5;tri(2,[0,.911,0],[x*.036,.884,z*.036],[Math.cos(next)*.036,.884,Math.sin(next)*.036]);
 }
 const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);return g;
}
const vertex=`
attribute vec2 aOffset;
attribute float aHeight;
attribute float aAngle;
attribute float aPhase;
attribute float aShade;
uniform float uTime;
uniform vec2 uMeadowFade;
uniform float uGrassLength;
uniform float uPlantWidth;
uniform float uNearCoverage;
uniform float uWindSpeed;
uniform float uWindStrength;
uniform float uPushRadius;
uniform float uPushStrength;
uniform vec3 uPlayers[6];
uniform float uPlayerCount;
uniform vec4 uPlayerBounds;
#ifdef GRASS_SIGHT
uniform vec4 uGrassSight;
uniform vec4 uGrassSightDirection;
uniform vec4 uGrassSightBounds;

#endif
uniform vec2 uNearPlantFade;
varying float vSightOpacity;
varying float vHeight;
varying float vShade;
varying float vWind;
varying float vLeafEdge;
varying float vFogDepth;
void main(){
 vSightOpacity=1.;
 float t=position.y;
 vec2 fromEye=aOffset-cameraPosition.xz;
 float distanceSquared=dot(fromEye,fromEye);
 if(uMeadowFade.y>0.&&distanceSquared>=uMeadowFade.y*uMeadowFade.y){
  vec4 eye=modelViewMatrix*vec4(aOffset.x,.014,aOffset.y,1.);
  vHeight=t;vShade=aShade;vWind=0.;vLeafEdge=uv.x;vFogDepth=-eye.z;
  gl_Position=projectionMatrix*eye;return;
 }
 float c=cos(aAngle),s=sin(aAngle);
 vec2 blade=vec2(position.x*c-position.z*s,position.x*s+position.z*c)*uPlantWidth;
 // Expand the footprint of existing clumps, not the number of instances.
 // No stochastic per-frame changes, new buffers, or extra draw calls.
 if(uNearCoverage>1.)blade*=mix(uNearCoverage,1.,smoothstep(576.,3025.,distanceSquared));
 float clock=uTime*uWindSpeed;
 vec2 wind=vec2(0.);
 // When the existing GM setting disables wind, skip its entire trig path.
 if(uWindStrength!=0.){
  float gust=sin(clock*1.25+aOffset.x*.12+aOffset.y*.09);
  wind=vec2(.095+.13*gust,.055+.075*gust);
  wind+=vec2(sin(clock*2.1+aPhase),cos(clock*1.7+aPhase))*.035;
  wind*=uWindStrength;
 }
 vec2 trample=vec2(0.);float pressure=0.;
 // A plant outside the union of all player influence rectangles cannot bend.
 // A small margin protects the original smoothstep at floating-point boundaries.
 if(uPlayerCount>0.&&uPushStrength>0.&&
    all(greaterThanEqual(aOffset,uPlayerBounds.xy-vec2(uPushRadius+.01)))&&
    all(lessThanEqual(aOffset,uPlayerBounds.zw+vec2(uPushRadius+.01)))){
 for(int i=0;i<6;i++){
  if(float(i)>=uPlayerCount)break;
  vec2 push=aOffset-uPlayers[i].xz;
  float d2=dot(push,push);
  if(d2>=uPushRadius*uPushRadius)continue;
  float dist=sqrt(d2);
  float press=1.-smoothstep(.12,uPushRadius,dist);
  trample+=push/max(.15,dist)*press*1.05*uPushStrength;
  pressure=max(pressure,press);
 }
 }
 vec2 bend=(wind+trample)*t*t;
 vec3 p=vec3(aOffset.x+blade.x+bend.x,.014+t*aHeight*uGrassLength*(1.-min(.48,pressure*.34*uPushStrength)*t),aOffset.y+blade.y+bend.y);
 if(uMeadowFade.y>0.){
  if(distanceSquared>uMeadowFade.x*uMeadowFade.x){
   float retention=1.-smoothstep(uMeadowFade.x,uMeadowFade.y,sqrt(distanceSquared));
   p.xz=mix(aOffset,p.xz,retention);
   p.y=mix(.014,p.y,retention);
  }
 }
 // Independent near-camera fade applies to all plants, including flowers.
 if(uNearPlantFade.y<1.&&distanceSquared<uNearPlantFade.x*uNearPlantFade.x){
  float nearY=max(0.,max(.014-cameraPosition.y,cameraPosition.y-(.014+aHeight*uGrassLength)));
  if(distanceSquared+nearY*nearY<uNearPlantFade.x*uNearPlantFade.x)vSightOpacity=uNearPlantFade.y;
 }
#ifdef GRASS_SIGHT
 if(uGrassSight.w<1.&&all(greaterThanEqual(p.xz,uGrassSightBounds.xy))&&all(lessThanEqual(p.xz,uGrassSightBounds.zw))){
  vec3 delta=p-cameraPosition;
  float along=dot(delta,uGrassSightDirection.xyz);
  // Fade entire tufts intersecting the near plane, including their bases
  // behind the eye. Otherwise opaque vertices interpolate across the clip.
  if(distanceSquared<1.0||dot(delta,delta)<1.0)vSightOpacity=min(vSightOpacity,uGrassSight.w);
  else if(along>0.&&along<uGrassSightDirection.w){
   vec3 lateral=delta-along*uGrassSightDirection.xyz;
   if(dot(lateral,lateral)<1.)vSightOpacity=min(vSightOpacity,uGrassSight.w);
  }
 }
#endif
 vHeight=t;vShade=aShade;vWind=length(wind+trample);vLeafEdge=uv.x;
 vec4 eye=modelViewMatrix*vec4(p,1.);vFogDepth=-eye.z;gl_Position=projectionMatrix*eye;
}`;
const fragment=`
precision mediump float;
varying float vSightOpacity;
varying float vHeight;
varying float vShade;
varying float vWind;
varying float vLeafEdge;
uniform vec3 uGrassDelta;
varying float vFogDepth;
uniform vec3 uDistanceFogColor;
uniform float uDistanceFogDensity;
vec3 distanceFog(vec3 rgb){float d=max(0.,vFogDepth)*uDistanceFogDensity;return mix(rgb,uDistanceFogColor,1.-exp(-d*d));}
void main(){
 // Screen-door opacity preserves opaque depth writes and the existing batched draws.
 if(vSightOpacity<1.){
  vec2 pixel=mod(floor(gl_FragCoord.xy),4.);
  float threshold=mod(pixel.x*5.+pixel.y*12.,16.)/16.;
  if(threshold>=vSightOpacity)discard;
 }
 vec3 dark=vec3(.075,.19,.075),green=vec3(.32,.53,.20),straw=vec3(.65,.66,.31);
 vec3 tone=mix(dark,green,clamp(vHeight*.78+vShade*.38,0.,1.));
 tone=mix(tone,straw,smoothstep(.68,1.,vShade)*vHeight*.38);
 float rib=1.-smoothstep(.02,.19,abs(vLeafEdge-.5));
 float edge=smoothstep(.34,.5,abs(vLeafEdge-.5));
 tone+=vec3(.035,.055,.012)*rib*vHeight;
 tone-=vec3(.018,.026,.009)*edge;
 tone+=vec3(.06,.08,.02)*clamp(vWind*.3,0.,1.)*vHeight;
 gl_FragColor=vec4(distanceFog(clamp(tone+uGrassDelta,0.,1.)),1.);
}`;
const flowerFragment=`
precision mediump float;
varying float vSightOpacity;
varying float vHeight;
varying float vShade;
varying float vLeafEdge;
uniform vec3 uGrassDelta;
uniform vec3 uFlowerYellow;
uniform vec3 uFlowerPurple;
uniform vec3 uFlowerBlue;
varying float vFogDepth;
uniform vec3 uDistanceFogColor;
uniform float uDistanceFogDensity;
vec3 distanceFog(vec3 rgb){float d=max(0.,vFogDepth)*uDistanceFogDensity;return mix(rgb,uDistanceFogColor,1.-exp(-d*d));}
void main(){
 if(vSightOpacity<1.){vec2 pixel=mod(floor(gl_FragCoord.xy),4.);if(mod(pixel.x*5.+pixel.y*12.,16.)/16.>=vSightOpacity)discard;}
 vec3 tone;
 if(vLeafEdge<.5){tone=mix(vec3(.09,.24,.08),vec3(.34,.53,.17),vHeight)+uGrassDelta;}
 else if(vLeafEdge<1.5){tone=vShade<.3333?uFlowerYellow:(vShade<.6667?uFlowerPurple:uFlowerBlue);tone*=.8+.2*vHeight;}
 else{tone=vShade<.3333?vec3(.83,.46,.08):vec3(.94,.78,.36);}
 gl_FragColor=vec4(distanceFog(clamp(tone,0.,1.)),1.);
}`;
const GRASS_TILE=24,GRASS_BOUND_PAD=13;
// Mobile middle-distance representation: one wider clump stands for four.
// The near field and every player-influenced tile retain original geometry.
export const MEADOW_PATCH_RATIO=4,MEADOW_PATCH_WIDTH=2.4;
// Retain the previous far-stream address whenever it still fits. Slack is
// existing unused capacity, not an additional CPU/GPU allocation.
export function meadowFarOffset(capacity,near,far,previous){
 if(!far)return capacity;
 if(previous>=near&&previous+far<=capacity)return previous;
 const slack=capacity-near-far,headroom=Math.floor(Math.min(far,slack/2)/6)*6;
 return capacity-far-headroom;
}
export function meadowPatchSpan(span){return span.subarray(0,Math.ceil(span.length/6/MEADOW_PATCH_RATIO)*6);}
export function useMeadowPatch(depth,projectedHeight,pushes,previous=false){return !pushes&&Number.isFinite(depth)&&Number.isFinite(projectedHeight)&&depth>(previous?30:35)&&projectedHeight<=(previous?45:38);}
export const MEADOW_COUNTS=Object.freeze({mobile:37500,desktop:97500,outerMobile:110000,outerDesktop:250000});
function tileWithinMeadowRange(tile,x,z,radius){
 const dx=Math.max(tile.minX-x,0,x-tile.maxX),dz=Math.max(tile.minZ-z,0,z-tile.maxZ);
 return dx*dx+dz*dz<radius*radius;
}
// The shader only pushes a blade if its root is within uPushRadius of a
// player. Count only players that could influence this tile, using a padded
// rectangle (never an approximate distance to its center). The old global
// six-player envelope remains the upper bound and invalid inputs fall back
// to it. All blade/flower coordinates, order and shader arithmetic stay intact.
export function tilePushCount(tile,players,count,radius){
 if(!Number.isFinite(radius)||radius<0||!Number.isInteger(count)||count<0||count>6)return 6;
 const r=radius+.02;let n=0;
 for(let i=0;i<count;i++){
  const p=players[i];if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z))return 6;
  if(p.x>=tile.minX-r&&p.x<=tile.maxX+r&&p.z>=tile.minZ-r&&p.z<=tile.maxZ+r)n++;
 }
 return n;
}
// Exact broad phase for the existing tilePushCount rectangle test. A blade
// never leaves its seed tile; only tiles within the padded player rectangle
// can contribute. Large radii use the original scan instead of a huge grid.
export function fillTilePushCounts(tiles,index,out,players,count,radius,touched=null,tileSize=GRASS_TILE){
 out.fill(0);if(touched)touched.length=0;
 const finish=()=>{if(touched){touched.length=0;for(let j=0;j<out.length;j++)if(out[j])touched.push(j);}return out;};
 if(!Number.isFinite(radius)||radius<0||!Number.isInteger(count)||count<0||count>6){out.fill(6);return finish();}
 for(let i=0;i<count;i++){const p=players[i];if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z)){out.fill(6);return finish();}}
 const r=radius+.02;
 for(let i=0;i<count;i++){
  const p=players[i],x0=Math.floor((p.x-r)/tileSize),x1=Math.floor((p.x+r)/tileSize),z0=Math.floor((p.z-r)/tileSize),z1=Math.floor((p.z+r)/tileSize);
  if(![x0,x1,z0,z1].every(Number.isSafeInteger)||(x1-x0+1)*(z1-z0+1)>tiles.length){
   for(let j=0;j<tiles.length;j++)out[j]=tilePushCount(tiles[j],players,count,radius);
   return finish();
  }
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
   const j=index.get(x+':'+z);if(j===undefined)continue;
   const t=tiles[j];
   if(p.x>=t.minX-r&&p.x<=t.maxX+r&&p.z>=t.minZ-r&&p.z<=t.maxZ+r){if(touched&&out[j]===0)touched.push(j);out[j]++;}
  }
 }
 return out;
}
class GrassVisibility{
 constructor(geometry,seed,count,lod=false,stable=false,grouped=false,tileSize=GRASS_TILE){
  this.tileSize=tileSize;
  this.geometry=geometry;this.count=count;this.stable=stable;this.lod=lod&&!!geometry.userData.coarseIndex;this.grouped=this.lod&&grouped;const tileOf=new Uint16Array(count);
  const position=geometry.getAttribute('position');this.maxT=0;this.maxR=0;
  for(let i=0;i<position.count;i++){this.maxT=Math.max(this.maxT,position.getY(i));this.maxR=Math.max(this.maxR,Math.hypot(position.getX(i),position.getZ(i)));}
  this.boxes=[];this.covered=count;
  const index=new Map();
  for(let i=0;i<count;i++){
   const x=Math.floor(seed.points[i*2]/tileSize),z=Math.floor(seed.points[i*2+1]/tileSize),key=x+':'+z;
   let tile=index.get(key);
   if(tile===undefined){
    tile=this.boxes.length;index.set(key,tile);
    // Bounds cover all six simultaneous maximum-strength pushes, max wind and width.
    const box=new THREE.Box3(new THREE.Vector3(x*tileSize-GRASS_BOUND_PAD,-.1,z*tileSize-GRASS_BOUND_PAD),
     new THREE.Vector3((x+1)*tileSize+GRASS_BOUND_PAD,4.3,(z+1)*tileSize+GRASS_BOUND_PAD));
    this.boxes.push({box,lod:0,count:0,minX:Infinity,minZ:Infinity,maxX:-Infinity,maxZ:-Infinity,maxHeight:0});
   }
   tileOf[i]=tile;const b=this.boxes[tile];b.count++;
   const px=seed.points[i*2],pz=seed.points[i*2+1];b.minX=Math.min(b.minX,px);b.maxX=Math.max(b.maxX,px);b.minZ=Math.min(b.minZ,pz);b.maxZ=Math.max(b.maxZ,pz);b.maxHeight=Math.max(b.maxHeight,seed.heights[i]);
  }
  this.tileIndex=index;this.pushCounts=new Uint8Array(this.boxes.length);this.pushTouched=[];this.nextPushTouched=[];
  this.active=new Uint8Array(this.boxes.length);this.active.fill(1);
  this.next=new Uint8Array(this.boxes.length);
  // Group instances by spatial tile once. Within each tile the seed order is stable.
  // Repacking on camera movement copies only contiguous visible tile spans.
  this.packed=new Float32Array(count*6);
  let offset=0;for(const tile of this.boxes){tile.start=offset;tile.cursor=offset;offset+=tile.count*6;}
  for(let i=0;i<count;i++){const tile=this.boxes[tileOf[i]],j=tile.cursor;tile.cursor+=6;
   this.packed[j]=seed.points[i*2];this.packed[j+1]=seed.points[i*2+1];this.packed[j+2]=seed.heights[i];this.packed[j+3]=seed.angles[i];this.packed[j+4]=seed.phases[i];this.packed[j+5]=seed.shades[i];}
  for(const tile of this.boxes){tile.full=this.packed.subarray(tile.start,tile.cursor);tile.selected=tile.full;if(this.grouped)tile.patch=meadowPatchSpan(tile.selected);}
  this.buffer=new THREE.InstancedInterleavedBuffer(this.packed.slice(),6,1).setUsage(THREE.DynamicDrawUsage);
  for(const [name,size,offset] of [['aOffset',2,0],['aHeight',1,2],['aAngle',1,3],['aPhase',1,4],['aShade',1,5]])
   geometry.setAttribute(name,new THREE.InterleavedBufferAttribute(this.buffer,size,offset));
  geometry.instanceCount=count;this.instances=count;this.density=1;this.packedSpans=this.boxes.map(tile=>tile.selected);this.nextSpans=[];this.stats={repacks:0,copiedBytes:0,dirtyBytes:0};this.pushTiles=0;
  if(stable){this.nearStream=new StableSpanStream(this.packedSpans);this.farStream=new StableSpanStream();this.farSpans=[];this.dirtyRanges=[];}
 }
 setDensity(density){
  if(density===this.density)return;this.density=density;
  // Density changes only on GM settings, not each camera frame.
  // Keep the selection deterministic and nested as density increases.
  const selected=i=>(Math.imul(i/6+1,0x9e3779b1)>>>0)/4294967296<density;
  if(density>0&&density<1){
   let size=0;for(let i=0;i<this.packed.length;i+=6)if(selected(i))size+=6;
   // A density filter is not a second full meadow. Keep only selected records;
   // reuse capacity for small GM slider changes and drop it when disabled/full.
   if(!this.filtered||this.filtered.length<size||this.filtered.length>size*2)this.filtered=new Float32Array(size);
  }else this.filtered=null;
  let n=0;
  for(const tile of this.boxes){
   if(density===1){tile.selected=tile.full;if(this.grouped)tile.patch=meadowPatchSpan(tile.selected);continue;}
   if(density===0){tile.selected=tile.full.subarray(0,0);if(this.grouped)tile.patch=tile.selected;continue;}
   const start=n;
   for(let i=tile.start;i<tile.cursor;i+=6)if(selected(i)){
    for(let k=0;k<6;k++)this.filtered[n+k]=this.packed[i+k];n+=6;
   }
   tile.selected=this.filtered.subarray(start,n);if(this.grouped)tile.patch=meadowPatchSpan(tile.selected);
  }
  this.repack();this.lastView=null;
 }
 prepare(frustum,length,pad,influence=null,guard=null,lodContext=null,fade=null,sameView=false){
  let needed=0,uncovered=false,pushTiles=0;
  const firstVisibility=this.exactNeeded===undefined;
  const boundsChanged=this.boundsLength!==length||this.boundsPad!==pad||this.basePad!==influence?.basePad||this.perPlayerPad!==influence?.perPlayerPad;
  const influenceChanged=this.influenceRevision!==influence?.revision||this.influenceRadius!==influence?.radius||boundsChanged;
  if(influenceChanged){const touched=this.nextPushTouched;touched.length=0;if(!influence){this.pushCounts.fill(6);for(let i=0;i<this.boxes.length;i++)touched.push(i);}else if(influence.perPlayerPad>0)fillTilePushCounts(this.boxes,this.tileIndex,this.pushCounts,influence.players,influence.count,influence.radius,touched,this.tileSize);else this.pushCounts.fill(0);}
  // Immutable maximum-displacement envelope: reject entire tile groups
  // before testing their exact (possibly player-inflated) boxes.
  if(boundsChanged||!this.tileTree){
   this.tileTree=new CityVisibilityTree(this.boxes.map(tile=>new THREE.Box3(new THREE.Vector3(tile.minX-pad,-.1,tile.minZ-pad),new THREE.Vector3(tile.maxX+pad,tile.maxHeight*this.maxT*length+.10,tile.maxZ+pad))));
   this.exactBoxes=this.boxes.map(tile=>tile.box);
  }
  // Refresh dynamic leaf bounds only when the displacement envelope changes.
  let envelopesChanged=boundsChanged||!this.tileTree;
  if(influenceChanged){
   const refresh=i=>{
   const tile=this.boxes[i],{box}=tile;
   const pushes=this.pushCounts[i];
   if(boundsChanged||tile.pushes!==pushes){
    envelopesChanged=true;
    const localPad=influence?Math.min(pad,influence.basePad+pushes*influence.perPlayerPad):pad;
    box.min.set(tile.minX-localPad,-.1,tile.minZ-localPad);box.max.set(tile.maxX+localPad,tile.maxHeight*this.maxT*length+.10,tile.maxZ+localPad);
    tile.pushes=pushes;
   }
  
   };
   // Only previously or currently influenced tiles can change bounds.
   if(boundsChanged){for(let i=0;i<this.boxes.length;i++)refresh(i);}
   else{for(const i of this.pushTouched)if(!this.pushCounts[i])refresh(i);for(const i of this.nextPushTouched)refresh(i);}
   const previous=this.pushTouched;this.pushTouched=this.nextPushTouched;this.nextPushTouched=previous;
  }
  // A player can move within the same push envelope without changing any
  // tile bounds or LOD eligibility. Preserve the exact submitted selection;
  // wind and player uniforms still advance every gameplay frame.
  if(sameView&&!envelopesChanged){
   this.influenceRevision=influence?.revision;this.influenceRadius=influence?.radius;return;
  }
  // One exact leaf predicate, and no predicate for entirely included/excluded subtrees.
  this.tileTree.mark(frustum,this.next,this.exactBoxes);
  for(let i=0;i<this.boxes.length;i++){
   const tile=this.boxes[i];if(tile.pushes)pushTiles++;
   if(this.next[i]&&fade&&!tileWithinMeadowRange(tile,fade.x,fade.z,fade.radius))this.next[i]=0;
   if(this.next[i]){needed+=tile.count;uncovered||=!this.active[i];}
  }
  this.boundsLength=length;this.boundsPad=pad;this.basePad=influence?.basePad;this.perPlayerPad=influence?.perPlayerPad;
  this.influenceRevision=influence?.revision;this.influenceRadius=influence?.radius;this.pushTiles=pushTiles;this.exactNeeded=needed;
  // A previous superset is safe when it still contains the visible tiles.
  // Don't upload new buffers for minor movement while turning or shaking.
  // Initial allocation covers the entire meadow. Do not retain a large
  // initial superset just because it fits the steady-state hysteresis.
  if(!uncovered&&needed>=this.covered*.74&&(!firstVisibility||this.covered<=needed*1.10)){if(this.lod&&this.updateLod(lodContext))this.repack();return;}
  // Only retain a bounded superset of the exact visible tiles. No delayed
  // visibility or density change; any newly visible tile is included NOW.
  // Limit speculative triangles to 10% of required instances.
  let covered=needed;
  if(guard&&needed>0){const limit=needed*1.10;for(let i=0;i<this.boxes.length&&covered<limit;i++){
   const tile=this.boxes[i];if(!this.next[i]&&covered+tile.count<=limit&&guard.intersectsBox(tile.box)&&(!fade||tileWithinMeadowRange(tile,fade.x,fade.z,fade.radius))){this.next[i]=1;covered+=tile.count;}
  }}
  let changed=false;for(let i=0;i<this.active.length;i++)if(this.active[i]!==this.next[i]){changed=true;break;}
  if(changed)this.active.set(this.next);this.covered=covered;
  const lodChanged=this.lod&&this.updateLod(lodContext);
  if(changed||lodChanged)this.repack();
 }
 attachLod(host){
  if(!this.lod)return;
  const geometry=new THREE.InstancedBufferGeometry();
  const original=this.geometry.getAttribute('position');
  // A tiny shared mesh, not a second instance buffer. Widen XZ silhouettes
  // only in the middle-distance batch; heights/UV and shader stay original.
  if(this.grouped){const wider=original.clone();for(let i=0;i<wider.count;i++)wider.setXYZ(i,original.getX(i)*MEADOW_PATCH_WIDTH,original.getY(i),original.getZ(i)*MEADOW_PATCH_WIDTH);geometry.setAttribute('position',wider);}
  else geometry.setAttribute('position',original);geometry.setAttribute('uv',this.geometry.getAttribute('uv'));geometry.setIndex(this.geometry.userData.coarseIndex);geometry.instanceCount=0;
  this.farMesh=new THREE.Mesh(geometry,host.material);this.farMesh.name=host.name+' · distant blade batch';this.farMesh.frustumCulled=false;this.farMesh.visible=false;host.add(this.farMesh);this.setFarOffset(0);
 }
 setFarOffset(offset){
  if(this.farOffset===offset)return;this.farOffset=offset;
  // Both LOD draws reference the SAME dynamic GPU buffer. Replacing the five
  // lightweight attribute views invalidates Three's VAO binding, not the buffer.
  const g=this.farMesh.geometry;
  for(const [name,size,field] of [['aOffset',2,0],['aHeight',1,2],['aAngle',1,3],['aPhase',1,4],['aShade',1,5]])g.setAttribute(name,new THREE.InterleavedBufferAttribute(this.buffer,size,offset+field));
 }
 updateLod(context){
  if(!context)return false;
  const {camera,pixelHeight,uniforms}=context,e=camera.matrixWorldInverse.elements,scale=Math.abs(camera.projectionMatrix.elements[5])*pixelHeight*.5;
  const coverage=uniforms.uNearCoverage.value;
  const error=this.geometry.userData.lodErrorFactor*(.42*uniforms.uPlantWidth.value*coverage+.34*uniforms.uWindStrength.value*this.maxT**2)+.025*uniforms.uPlantWidth.value*coverage;
  let changed=false;
  // Pushed tiles always use the near mesh. No projected-size calculation
  // is needed; both LOD branches already reject every influenced tile.
  const positiveX=e[2]>=0,positiveY=e[6]>=0,positiveZ=e[10]>=0;
  for(let i=0;i<this.boxes.length;i++){const tile=this.boxes[i];if(!this.active[i]||!tile.selected.length)continue;
   if(tile.pushes){if(tile.lod!==0){tile.lod=0;changed=true;}continue;}
   const b=tile.box,depth=-(e[2]*(positiveX?b.max.x:b.min.x)+e[6]*(positiveY?b.max.y:b.min.y)+e[10]*(positiveZ?b.max.z:b.min.z)+e[14]);
   // Retain the original near mesh and every player-influenced tile. A
   // subpixel projected error with hysteresis selects only distant geometry.
   const use=this.grouped?scale>0&&useMeadowPatch(depth,tile.maxHeight*this.maxT*uniforms.uGrassLength.value*scale/Math.max(1,depth),tile.pushes,!!tile.lod):Number.isFinite(scale)&&scale>0&&depth>45&&!tile.pushes&&error*scale*1.35/depth<=(tile.lod ? .9 : .65);
   if(tile.lod!==+use){tile.lod=+use;changed=true;}
  }
  return changed;
 }
 repack(){
  const {geometry,buffer,active,boxes}=this,next=this.nextSpans;next.length=0;
  let near=0;
  for(let i=0;i<boxes.length;i++)if(active[i]&&boxes[i].selected.length&&(!this.lod||!boxes[i].lod)){next.push(boxes[i].selected);near+=boxes[i].selected.length;}
  let total,farOffset=near;
  this.stats.repacks++;
  if(this.stable){
   const far=this.farSpans;far.length=0;let farSize=0;
   if(this.lod)for(let i=0;i<boxes.length;i++)if(active[i]&&boxes[i].selected.length&&boxes[i].lod){const span=this.grouped?boxes[i].patch:boxes[i].selected;far.push(span);farSize+=span.length;}
   farOffset=meadowFarOffset(buffer.array.length,near,farSize,this.farStream.start);
   this.nearStream.pack(buffer,next,0,this.dirtyRanges,this.stats);
   this.farStream.pack(buffer,far,farOffset,this.dirtyRanges,this.stats);
   flushStableRanges(buffer,this.dirtyRanges,this.stats);total=near+farSize;
  }else{
   if(this.lod)for(let i=0;i<boxes.length;i++)if(active[i]&&boxes[i].selected.length&&boxes[i].lod)next.push(this.grouped?boxes[i].patch:boxes[i].selected);
   total=repackVisibleSpans(buffer,this.packedSpans,next,this.stats);
  }
  geometry.instanceCount=near/6;this.instances=total/6;
  if(this.farMesh){const far=(total-near)/6;this.farMesh.visible=far>0;this.farMesh.geometry.instanceCount=far;if(far>0)this.setFarOffset(farOffset);this.simplifiedInstances=far;this.submittedTriangles=near/6*geometry.index.count/3+far*this.farMesh.geometry.index.count/3;}
  this.nextSpans=this.packedSpans;this.packedSpans=next;this.nextSpans.length=0;
 }
 disposeLod(){if(this.farMesh){this.farMesh.removeFromParent();this.farMesh.geometry.dispose();this.farMesh=null;}}
}
// One tileable mipmapped texture encodes soil granules, compacted earth,
// small stones, moss and dry plant fibres. Generated once, never per frame.
export function meadowGroundTexture(size=512,understory=false){
 const bytes=new Uint8Array(size*size*4);
 const hash=(x,y)=>{let h=Math.imul(x+17,374761393)^Math.imul(y+91,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295;};
 // Evaluate each deterministic lattice point and axis weight once, not
 // four integer hashes and two smoothsteps for every texel and octave.
 // Float64 preserves the previous JS arithmetic and exact RGBA bytes.
 const makeNoise=(n,offsetX=0,offsetY=0)=>{
  const lattice=new Float64Array(n*n),m=n-1;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)lattice[y*n+x]=hash(x,y);
  const axis=offset=>{const low=new Uint16Array(size),high=new Uint16Array(size),weight=new Float64Array(size);
   for(let i=0;i<size;i++){const p=(i/size+offset)*n,j=Math.floor(p),a=p-j;low[i]=j&m;high[i]=(j+1)&m;weight[i]=a*a*(3-2*a);}
   return {low,high,weight};
  };
  const X=axis(offsetX),Y=axis(offsetY);
  return (x,y)=>{const a=X.weight[x],b=Y.weight[y],r0=Y.low[y]*n,r1=Y.high[y]*n,x0=X.low[x],x1=X.high[x];
   const h0=lattice[r0+x0],h1=lattice[r0+x1],h2=lattice[r1+x0],h3=lattice[r1+x1];
   return (h0+(h1-h0)*a)*(1-b)+(h2+(h3-h2)*a)*b;
  };
 };
 const broad=makeNoise(8),clods=makeNoise(32),grains=makeNoise(128),fibres=makeNoise(64),moss=makeNoise(16,.17,.31);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const n=broad(x,y),clod=clods(x,y),grain=grains(x,y),speck=hash(x,y);
  const stone=grain>.68&&clod>.48?Math.min(1,(grain-.68)*4):0;
  const fibre=fibres(x,y)>.70&&speck>.78?.16:0;
  const i=(y*size+x)*4;
  bytes[i]=Math.round(255*Math.min(1,.25+.28*n+.23*clod+.15*grain+.075*speck+.15*stone));
  bytes[i+1]=Math.round(255*Math.min(1,.18+.63*moss(x,y)+.15*grain));
  bytes[i+2]=Math.round(255*Math.min(1,stone+fibre));
  bytes[i+3]=255;
 }
 // Bake short interlocking leaf strokes directly into the existing 2 m
 // ground repeat. Integer wrapping keeps every stroke continuous at seams.
 // Reuse the light channel; stone masks and the two samples stay intact.
 if(understory&&size===512){
  let state=7193;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)>>>8)/16777216;
  for(let i=0;i<5400;i++){
   const x=rand()*512,y=rand()*512,dx=rand()*2-1,dy=rand()*2-1;
   const n=6+(rand()*17|0),delta=(rand()-.47)*126;
   for(let j=0;j<n;j++){
    const k=((((y+j*dy)&511)<<9)|((x+j*dx)&511))*4;
    bytes[k]=Math.max(0,Math.min(255,bytes[k]+delta));
   }
  }
 }
 const t=new THREE.DataTexture(bytes,size,size,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
// Same two surfaces and 1 mm height offset. Only position and indices
// are used by the shader, so do not upload unused normals or UVs.
function joinMeadowGround(inner,ring){
 const p=inner.attributes.position,q=ring.attributes.position;
 const xyz=new Float32Array(p.array.length+q.array.length);
 xyz.set(p.array);xyz.set(q.array,p.array.length);
 for(let i=p.array.length+2;i<xyz.length;i+=3)xyz[i]=.001;
 const ids=new Uint16Array(inner.index.count+ring.index.count);
 ids.set(inner.index.array);
 for(let i=0;i<ring.index.count;i++)ids[inner.index.count+i]=p.count+ring.index.array[i];
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.BufferAttribute(xyz,3));
 g.setIndex(new THREE.BufferAttribute(ids,1));
 inner.dispose();ring.dispose();return g;
}
export class GrassField{
 constructor(scene,{mobile=false,count,lod=false,stable=false,stableInner=false,distantMeadow=false,groupedMeadow=false,denseGroundCover=false}={}){
  this.count=count??(mobile?MEADOW_COUNTS.mobile:MEADOW_COUNTS.desktop);
  this.distantMeadow=distantMeadow;this.denseGroundCover=denseGroundCover;
  this.meadowFade={value:new THREE.Vector2()};
  const geo=bladeGeometry({dense:denseGroundCover}),seed=grassPositions(this.count,17331,11,CITY_INNER_RADIUS-2,denseGroundCover);
  // A portrait camera near the centre used to submit entire 24 m blocks
  // behind it. Split only the inner mobile grass. Preserve the blade count,
  // player envelopes and projection thresholds, and reuse the same buffers.
  const innerTile=mobile&&denseGroundCover&&groupedMeadow?8:GRASS_TILE;
  this.innerVisibility=new GrassVisibility(geo,seed,this.count,lod,stable||stableInner,groupedMeadow,innerTile);
  const positions=Array.from({length:6},()=>new THREE.Vector3(10000,0,10000));
  const material=new THREE.ShaderMaterial({defines:{GRASS_SIGHT:1},vertexShader:vertex,fragmentShader:fragment,side:THREE.DoubleSide,depthWrite:true,
   uniforms:{uTime:{value:0},uPlayers:{value:positions},uPlayerCount:{value:0},uPlayerBounds:{value:new THREE.Vector4()},uGrassSight:{value:new THREE.Vector4(0,0,0,1)},uGrassSightDirection:{value:new THREE.Vector4()},uGrassSightBounds:{value:new THREE.Vector4()},uNearPlantFade:{value:new THREE.Vector2(1,TERRAIN_DEFAULTS.grassNearOpacity)},uDistanceFogColor:{value:new THREE.Color()},uDistanceFogDensity:{value:0},uGrassLength:{value:1},uPlantWidth:{value:1},uNearCoverage:{value:1},uWindSpeed:{value:1},uWindStrength:{value:1},uPushRadius:{value:2.4},uPushStrength:{value:1},uGrassDelta:{value:new THREE.Vector3()}}});
  material.uniforms.uMeadowFade=this.meadowFade;
  this.mesh=new THREE.Mesh(geo,material);this.mesh.name='JS procedural wind and footsteps grass';this.mesh.frustumCulled=false;
  scene.add(this.mesh);
  // Match central grass with living wind/trample blades across every street,
  // backed by an unbroken green canopy, so the sandy ground never leaks out.
  // Instanced GPU rendering keeps all 432 collision buildings intact.
  this.outerCount=mobile?MEADOW_COUNTS.outerMobile:MEADOW_COUNTS.outerDesktop;
  const cityGeo=bladeGeometry({segments:2,blades:3,dense:denseGroundCover}),city=grassPositions(this.outerCount,73917,
   CITY_INNER_RADIUS-.5,CITY_OUTER_RADIUS+.5,denseGroundCover);
  this.outerVisibility=new GrassVisibility(cityGeo,city,this.outerCount,lod,stable,groupedMeadow);
  this.outerMesh=new THREE.Mesh(cityGeo,material);
  this.outerMesh.name='Dense living wind-blown city grass - full ruined district';
  this.outerMesh.frustumCulled=false;scene.add(this.outerMesh);
  // Flowers use two additional batched draws, not individual meshes. They share
  // exactly the same wind and player uniforms as the grass.
  const flowerUniforms={...material.uniforms,uGrassLength:{value:1},uPlantWidth:{value:1},uNearCoverage:{value:1},uNearPlantFade:{value:new THREE.Vector2(1,TERRAIN_DEFAULTS.flowerNearOpacity)},
   uFlowerYellow:{value:new THREE.Vector3()},uFlowerPurple:{value:new THREE.Vector3()},uFlowerBlue:{value:new THREE.Vector3()}};
  const flowerMaterial=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:flowerFragment,side:THREE.DoubleSide,depthWrite:true,uniforms:flowerUniforms});
  const addFlowers=(count,seed,inner,outer)=>{
   const g=flowerGeometry(),samples=grassPositions(count,seed,inner,outer,false);
   for(let i=0;i<count;i++){const shade=samples.shades[i];samples.heights[i]=(.38+samples.heights[i]*.75)*(shade>=.3333&&shade<.6667?1.12:.82);}
   const visibility=new GrassVisibility(g,samples,count,false,stable),mesh=new THREE.Mesh(g,flowerMaterial);
   mesh.name='Interactive instanced wildflowers';mesh.frustumCulled=false;scene.add(mesh);return {mesh,visibility};
  };
  const innerFlowers=addFlowers(Math.ceil(this.count*.11),48119,11,CITY_INNER_RADIUS-2);
  const outerFlowers=addFlowers(Math.ceil(this.outerCount*.11),84227,CITY_INNER_RADIUS-.5,CITY_OUTER_RADIUS+.5);
  this.flowerMesh=innerFlowers.mesh;this.flowerVisibility=innerFlowers.visibility;
  this.outerFlowerMesh=outerFlowers.mesh;this.outerFlowerVisibility=outerFlowers.visibility;
  // Continuous terrain underneath the 3D meadow, with naturally exposed soil.
  this.groundTexture=meadowGroundTexture(512,denseGroundCover);
  this.canopy=new THREE.Mesh(new THREE.CircleGeometry(CITY_INNER_RADIUS,128),new THREE.ShaderMaterial({
   uniforms:{uMeadowDelta:{value:new THREE.Vector3()},uFloorDelta:{value:new THREE.Vector3()},uGround:{value:this.groundTexture},uSoilExposure:{value:.4},uGroundCoverBias:{value:0},uOuterCover:{value:new THREE.Vector2()},uDistanceFogColor:material.uniforms.uDistanceFogColor,uDistanceFogDensity:material.uniforms.uDistanceFogDensity,uMeadowFade:this.meadowFade,uGrassDelta:material.uniforms.uGrassDelta,uDistantCover:{value:0}},
   vertexShader:`varying vec2 grassPoint;varying float vFogDepth;
    uniform float uGroundCoverBias,uDistantCover;uniform vec2 uOuterCover;varying vec2 vCover;
    void main(){grassPoint=position.xy;
     vCover=position.z>0.?uOuterCover:vec2(uGroundCoverBias,uDistantCover);vec4 eye=modelViewMatrix*vec4(position,1.);vFogDepth=-eye.z;gl_Position=projectionMatrix*eye;}`,
   fragmentShader:`precision highp float;varying vec2 grassPoint;uniform vec3 uMeadowDelta;uniform vec3 uFloorDelta;uniform sampler2D uGround;varying vec2 vCover;
    uniform vec2 uMeadowFade;uniform vec3 uGrassDelta;
    varying float vFogDepth;
uniform vec3 uDistanceFogColor;
uniform float uDistanceFogDensity;
vec3 distanceFog(vec3 rgb){float d=max(0.,vFogDepth)*uDistanceFogDensity;return mix(rgb,uDistanceFogColor,1.-exp(-d*d));}
    void main(){
     vec3 fine=texture2D(uGround,grassPoint*.48).rgb;
     vec3 macro=texture2D(uGround,grassPoint*.047+vec2(.37,.19)).rgb;
     float cover=smoothstep(.33,.67,mix(fine.g,macro.g,.62)+vCover.x);
     vec3 soil=mix(vec3(.105,.074,.043),vec3(.43,.32,.20),fine.r);
     soil=mix(soil,vec3(.48,.44,.35),fine.b*.65)+uFloorDelta;
     vec3 moss=mix(${denseGroundCover?'vec3(.048,.115,.041),vec3(.265,.416,.136)':'vec3(.065,.12,.034),vec3(.24,.32,.10)'},fine.r)+uMeadowDelta;
     vec3 col=mix(soil,moss,cover);
     if(vCover.y>0.){
      float distanceToEye=length(grassPoint-vec2(cameraPosition.x,-cameraPosition.z));
      float fade=smoothstep(uMeadowFade.x,uMeadowFade.y,distanceToEye)*vCover.y;
      vec3 distantMoss=mix(vec3(.11,.24,.065),vec3(.29,.43,.16),mix(fine.r,macro.r,.65))+uMeadowDelta+uGrassDelta*.5;
      col=mix(col,mix(soil,distantMoss,.58+cover*.36),fade);
     }
     gl_FragColor=vec4(distanceFog(clamp(col,0.,1.)),1.);
    }`,side:THREE.DoubleSide,depthWrite:true}));
  this.canopy.name='Continuous dense grass canopy';
  this.canopy.rotation.x=-Math.PI/2;this.canopy.position.y=.006;scene.add(this.canopy);
  const ring=new THREE.RingGeometry(CITY_INNER_RADIUS-.25,CITY_OUTER_RADIUS+1,192);
  if(denseGroundCover){
   this.canopy.geometry=joinMeadowGround(this.canopy.geometry,ring);
  }else{
   this.outerCanopy=new THREE.Mesh(ring,this.canopy.material);
   this.outerCanopy.name='Full city meadow and textured natural soil';
   this.outerCanopy.rotation.x=-Math.PI/2;this.outerCanopy.position.y=.007;scene.add(this.outerCanopy);
  }
  const applyGround=grass=>{
   const m=this.canopy.material,u=m.uniforms;
   u.uDistantCover.value=this.distantMeadow&&grass.visible?this.grassDensity:0;
   u.uGroundCoverBias.value=grass.visible?this.groundCoverBias:this.originalGroundCoverBias;
   u.uOuterCover.value.set(this.outerMesh.visible?this.groundCoverBias:this.originalGroundCoverBias,
    this.distantMeadow&&this.outerMesh.visible?this.grassDensity:0);
   m.uniformsNeedUpdate=true;
  };
  this.canopy.onBeforeRender=()=>applyGround(this.mesh);
  if(this.outerCanopy)this.outerCanopy.onBeforeRender=()=>applyGround(this.outerMesh);
  // The grass edge meets the full-sphere nebula directly. No ocean or horizon mesh.
  this.influenceRevision=0;this.tileInfluence={players:positions,count:0,radius:0,basePad:0,perPlayerPad:0,revision:0};
  this.visibilityPairs=[[this.mesh,this.innerVisibility],[this.outerMesh,this.outerVisibility],[this.flowerMesh,this.flowerVisibility],[this.outerFlowerMesh,this.outerFlowerVisibility]];
  for(const [mesh,data] of this.visibilityPairs)data.attachLod(mesh);
  this.setTerrainStyle({});
 }
 setSceneQuality(profile){
  const enabled=[profile.innerGrass,profile.outerGrass,profile.flowers,profile.flowers];
  for(let i=0;i<this.visibilityPairs.length;i++){const [mesh,data]=this.visibilityPairs[i];if(mesh.visible!==enabled[i]){mesh.visible=enabled[i];data.lastView=null;}}
 }
 prepareVisibility(camera,sharedView=null,pixelHeight=0){
  // Called after the final camera position/screen shake and before uploading
  // attributes. It does not change the animation uniforms or grass shader.
  const local=this.visibilityLocal??=new THREE.Matrix4();
  let view=sharedView?.matrix,worldFrustum=sharedView?.frustum;
  if(!view){
   camera.updateWorldMatrix(true,false);
   view=(this.visibilityView??=new THREE.Matrix4()).multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
   worldFrustum=(this.visibilityWorldFrustum??=new THREE.Frustum()).setFromProjectionMatrix(view);
  }
  const frustum=this.visibilityFrustum??=new THREE.Frustum();
  const guardMatrix=this.visibilityGuardMatrix??=new THREE.Matrix4(),guardFrustum=this.visibilityGuardFrustum??=new THREE.Frustum();
  const fade=this.distantMeadow?(this.fadeView??={x:0,z:0,radius:0}):null;
  if(fade){const eye=sharedView?.eye||camera.position;fade.x=eye.x;fade.z=eye.z;fade.radius=this.meadowFade.value.y;}
  for(const [mesh,data] of this.visibilityPairs){
   if(!mesh.visible||data.density===0)continue;
   const u=mesh.material.uniforms,length=u.uGrassLength.value;
   // Exact conservative displacement envelope: blade width + maximum wind +
   // six simultaneous pushes, multiplied by the highest authored bend weight.
   const bend=data.maxT**2,width=data.maxR*u.uPlantWidth.value*(data.grouped?MEADOW_PATCH_WIDTH:1)*u.uNearCoverage.value,basePad=width+.34*u.uWindStrength.value*bend+.06,perPlayerPad=1.05*u.uPushStrength.value*bend;
   const pad=width+(.34*u.uWindStrength.value+6*1.05*u.uPushStrength.value)*bend+.06;
   mesh.updateWorldMatrix(true,false);
   local.multiplyMatrices(view,mesh.matrixWorld);
   const influence=this.tileInfluence;
   influence.count=u.uPlayerCount.value;influence.radius=u.uPushRadius.value;influence.revision=this.influenceRevision;
   influence.basePad=basePad;influence.perPlayerPad=perPlayerPad;
   const sameView=!!data.lastView?.equals(local)&&data.lastLength===length&&data.lastPad===pad&&data.basePad===basePad&&data.perPlayerPad===perPlayerPad&&data.lastPixelHeight===pixelHeight&&data.lastMeadowRadius===fade?.radius;
   const unchanged=sameView&&data.influenceRevision===influence.revision&&data.influenceRadius===influence.radius;
   // V214: preserve the already-uploaded conservative visibility set across
   // pauses. Exact compaction at rest discards the guard and forces GPU
   // uploads again when the player resumes turning. No visible tile is deferred.
   if(unchanged)continue;
   // Identity world transforms share the exact camera frustum.
   const identity=local.equals(view),exact=identity?worldFrustum:frustum.setFromProjectionMatrix(local);
   const guard=identity&&sharedView?.guardFrustum?sharedView.guardFrustum:visibilityGuard(local,guardMatrix,guardFrustum);
   data.prepare(exact,length,pad,influence,guard,data.lod?{camera,pixelHeight,uniforms:u}:null,fade,sameView);
   // Commit the cache only after a successful visibility pass.
   (data.lastView??=new THREE.Matrix4()).copy(local);data.lastLength=length;data.lastPad=pad;data.lastPixelHeight=pixelHeight;data.lastMeadowRadius=fade?.radius;
  }
 }
 setDistanceFog(fog){const u=this.mesh.material.uniforms;fog.color.getRGB(u.uDistanceFogColor.value,THREE.SRGBColorSpace);u.uDistanceFogDensity.value=fog.density;}
 setTerrainStyle(environment){
  const s=terrainStyle(environment),key=JSON.stringify(s);if(key===this.terrainSignature)return;this.terrainSignature=key;
  const grass=this.mesh.material.uniforms,canopy=this.canopy.material.uniforms;
  grass.uGrassLength.value=s.grassLength;grass.uPlantWidth.value=s.grassWidth;grass.uNearCoverage.value=s.grassCoverage;
  grass.uWindSpeed.value=s.windSpeed;grass.uWindStrength.value=s.windStrength;grass.uPushRadius.value=s.grassPushRadius;grass.uPushStrength.value=s.grassPushStrength;
  grass.uNearPlantFade.value.y=s.grassNearOpacity;this.flowerMesh.material.uniforms.uNearPlantFade.value.y=s.flowerNearOpacity;
  this.grassDensity=s.grassDensity;this.grassOccluderOpacity=s.grassOccluderOpacity;
  if(this.distantMeadow){const detail=Math.max(1,s.grassLength,s.flowerSize);this.meadowFade.value.set(72*detail,105*detail);}
  this.innerVisibility.setDensity(s.grassDensity);this.outerVisibility.setDensity(s.grassDensity);
  this.flowerVisibility.setDensity(s.flowerDensity);this.outerFlowerVisibility.setDensity(s.flowerDensity);
  const flowers=this.flowerMesh.material.uniforms;flowers.uGrassLength.value=s.flowerSize;flowers.uPlantWidth.value=s.flowerSize;
  for(const [key,name] of [['flowerYellow','uFlowerYellow'],['flowerPurple','uFlowerPurple'],['flowerBlue','uFlowerBlue']])flowers[name].value.set(...s[key].slice(1).match(/../g).map(x=>parseInt(x,16)/255));
  grass.uGrassDelta.value.fromArray(terrainColorDelta(s.grassColor,TERRAIN_DEFAULTS.grassColor));
  canopy.uMeadowDelta.value.fromArray(terrainColorDelta(s.meadowColor,TERRAIN_DEFAULTS.meadowColor));
  canopy.uFloorDelta.value.fromArray(terrainColorDelta(s.floorColor,TERRAIN_DEFAULTS.floorColor));
  canopy.uSoilExposure.value=s.soilExposure;
  // Fold visual ground cover into the existing blend offset once per setting.
  // Same two texture reads, fragment expression, opaque mesh and blade counts.
  this.originalGroundCoverBias=(.4-s.soilExposure)*.55;
  this.groundCoverBias=this.originalGroundCoverBias+(this.denseGroundCover ? .39*s.grassDensity*(1-s.soilExposure) : 0);
  canopy.uGroundCoverBias.value=this.groundCoverBias;
 }
 setSightPlayer(root,camera){
  const uniforms=this.mesh.material.uniforms,u=uniforms.uGrassSight.value;
  if(!root?.visible||!camera||this.grassOccluderOpacity>=1){u.w=1;return;}
  const p=root.position,eye=camera.position,dx=p.x-eye.x,dy=p.y+1.5-eye.y,dz=p.z-eye.z,len=Math.hypot(dx,dy,dz);
  // Above the entire blade envelope, no vegetation can intersect the corridor.
  if(len<.001||Math.min(eye.y,p.y+1.5)>1.014+1.995*uniforms.uGrassLength.value){u.w=1;return;}
  u.set(p.x,p.y+1.5,p.z,this.grassOccluderOpacity);
  uniforms.uGrassSightDirection.value.set(dx/len,dy/len,dz/len,len);
  uniforms.uGrassSightBounds.value.set(Math.min(eye.x,p.x)-1,Math.min(eye.z,p.z)-1,Math.max(eye.x,p.x)+1,Math.max(eye.z,p.z)+1);
 }
 update(time,roots){
  if(!this.mesh.visible&&!this.outerMesh.visible&&!this.flowerMesh.visible&&!this.outerFlowerMesh.visible)return;
  const uniform=this.mesh.material.uniforms;uniform.uTime.value=time;
  let i=0,minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity,changed=false;
  for(const root of roots.values()){
   if(i>=6)break;if(!root?.visible)continue;
   const pos=root.position,previous=uniform.uPlayers.value[i];if(previous.x!==pos.x||previous.z!==pos.z)changed=true;previous.copy(pos);i++;
   minX=Math.min(minX,pos.x);minZ=Math.min(minZ,pos.z);maxX=Math.max(maxX,pos.x);maxZ=Math.max(maxZ,pos.z);
  }
  if(changed||uniform.uPlayerCount.value!==i)this.influenceRevision++;
  uniform.uPlayerCount.value=i;uniform.uPlayerBounds.value.set(i?minX:0,i?minZ:0,i?maxX:0,i?maxZ:0);
 }
 visibilityDiagnostics(){return this.visibilityPairs.map(([mesh,d])=>({name:mesh.name,instances:mesh.visible?d.instances:0,tiles:d.boxes.length,pushTiles:d.pushTiles,sourceBytes:d.packed.byteLength,streamBytes:d.buffer.array.byteLength,filterBytes:d.filtered?.byteLength||0,simplifiedInstances:d.simplifiedInstances||0,submittedTriangles:mesh.visible?(d.submittedTriangles??d.instances*mesh.geometry.index.count/3):0,...d.stats}));}
 dispose(){for(const [,data] of this.visibilityPairs)data.disposeLod();this.flowerMesh.removeFromParent();this.flowerMesh.geometry.dispose();this.outerFlowerMesh.removeFromParent();this.outerFlowerMesh.geometry.dispose();this.flowerMesh.material.dispose();this.mesh.removeFromParent();this.mesh.geometry.dispose();this.outerMesh.removeFromParent();this.outerMesh.geometry.dispose();this.mesh.material.dispose();this.canopy.removeFromParent();this.canopy.geometry.dispose();this.outerCanopy?.removeFromParent();this.outerCanopy?.geometry.dispose();this.canopy.material.dispose();this.groundTexture.dispose();}
}
