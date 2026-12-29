import {cityCollapsePosition,cityDamageTier} from './shared/city-layout.js';
import {markMergedUpdateRange} from './visible-spans.js';
import {seededHouse,stuffPlan} from './shared/arena.js';
import * as THREE from 'three';
import {stuffMaterial,PLAYER_RUIN_BAY} from './build-style.js';
import {acquireOutfitTexture,releaseOutfitTexture} from './shared-render-resources.js';

// Coordinates are local to the existing 5 x 3.8 x 4 collision hull. Each box
// carries the wear fraction at which it gives way. The same kit drives ghost,
// damage, and collapse, without adding scene nodes, colliders, or room state.
const finishes=[
  ['#d8c7ae','#897460','#347363'],['#d5ddd7','#6b807f','#944639'],['#dcaf92','#906354','#355d7b']
 ];
// Use the original instance batch and keep the established 44-box limit
// for seeded houses. One projecting mullion per sash; the real sill,
// existing structural posts and slab supply the other frame edges.
const iron='#899693';
function sashIron(add,x,y,h,z,loss,yaw=0,depth=.09){
 add(x,y,z,.075,h,depth,iron,loss,-1,yaw);
}
function gateIron(add,x,y,w,h,z,loss){
 const t=.075;
 add(x-w*.5+t*.5,y,z,t,h,.11,iron,loss);
 add(x+w*.5-t*.5,y,z,t,h,.11,iron,loss);
}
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
  add(side*2.40,2.1,-.57,.20,.12,1.55,edge,.63);
  sashIron(add,side*2.47,2.56,.83,-.57,.55,side*Math.PI/2,.06);
  add(side*2.25,1.76,1.64,.29,3.28,.4,wall,side>0?.69:2);
  add(side*2.25,.37,1.64,.33,.43,.45,edge,side>0?.78:2);
 }
 add(0,1.73,-1.72,4.35,3.18,.09,dark);
 add(0,1.01,.01,.15,1.8,2.9,edge,.86);
 add(-.79,.98,1.31,2.65,1.64,.24,'#c2caca',.31,3);
 add(1.39,.98,1.46,1.5,1.64,.26,'#aeb8b5',.46,2);
 gateIron(add,1.39,.98,1.5,1.64,1.64,.46);
 add(.59,1,1.39,.18,1.72,.68,wall,.54);
 // Reuse the existing storefront beam as the physical sign board.
 add(-.79,1.76,1.43,2.7,.35,.51,'#e7e0d2',.43,-4);
 add(0,1.9,0,4.93,.19,3.94,edge,.91);
 // Upper gallery, sliding iron windows, spandrel, and freestanding rails.
 for(const side of [-1,1]){
  add(side*1.06,2.28,1.16,2.1,.6,.15,wall,side<0?.51:.72);
  const loss=side<0?.12:.27;
  add(side*1.06,2.91,.91,2.05,.86,.11,variant===2?'#ffdfa9':'#cfdee1',loss,side>0?1:0);
  add(side*1.06,2.47,1.15,2.1,.12,.62,edge,side<0?.42:.64);
  sashIron(add,side*1.06,2.91,.86,1.21,loss);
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
 // Masks select existing supports only. GGR1 replays this same kit without
 // allocating any of the windows, trims or shop fittings.
 const add=(x,y,z,a,b,c,t,loss=2,slot=-1,yaw=0,keep=0)=>{
  if(!s.ruin||keep&(1<<s.form))parts.push({x,y,z,w:a,h:b,d:c,c:t,loss,slot,yaw,keep});
 };
 const slab=(y,t,loss,keep)=>add(0,y,0,w,.15,d,t,loss,-1,0,keep);
 slab(.08,edge,2,15);
 const rise=h-.4;
 add(0,rise/2,-front+.11,w-.1,rise,.2,wall,2,-1,0,15);
 for(const dir of [-1,1]){
  add(side*dir,rise/2,-.32,.21,rise,d-.68,wall,dir===1?.79:2,-1,0,dir<0?5:10);
  add(side*dir,rise/2,front-.23,.26,rise,.38,edge,dir===1?.69:2,-1,0,dir<0?7:10);
  add(dir*(w/2-.03),level*.56,-.46,d*.35,level*.46,.025,'#bbcdcb',.47,1,dir*Math.PI/2);
  // Leave the load-bearing side wall intact; mount the cage outside it.
  // Archived ruins skip the ornamental kit entirely.
  if(!s.ruin){
   add(dir*(w/2-.07),level*.31,-.46,.14,.10,d*.38,edge,.47);
   sashIron(add,dir*(w/2-.02),level*.56,level*.46,-.46,.47,dir*Math.PI/2,.04);
  }
 }
 if(s.ruin){
  if(floors>1)slab(level,edge,.82,13);
  slab(h-.34,wall,2,15);
  return parts;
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
  const doorY=level*.5+.04,doorW=width-.055,doorH=level-.29;
  const doorZ=front-inset+(entry?.27:layout===1?0:.12);
  add(x,doorY,doorZ,doorW,doorH,entry?.24:layout===1?.13:.23,entry?'#aeb8b5':'#c3d0d3',entry?.43:.25,entry?2:layout===1?0:3);
  if(entry)gateIron(add,x,doorY,doorW,doorH,doorZ+.17,.43);
  left+=width;
 }
 // The existing awning fascia becomes the sign, below the floor slab.
 const signHeight=Math.min(.52,Math.max(.32,span/9));
 add(0,level-.075-signHeight*.5,front-.4,span,signHeight,.7,'#e7e0d2',.19,-4);
 for(let floor=1;floor<floors;floor++){
  const y=level*floor,balcony=layout===2||floor%2===layout;
  slab(y,edge,.82,floor===1?13:0);
  const z=front-(balcony?.72:.28);
  // The balcony spandrel also serves as its projecting window ledge,
  // avoiding an extra full-width instance.
  add(0,y+level*.21,z,span,level*.37,balcony?.48:.22,wall,.62);
  // Glazing is behind the structural spandrel; real bars and sill sit
  // forward of it. No new collision or network representation.
  for(const dir of [-1,1]){
   const loss=dir<0?.12:.35;
   add(dir*span*.25,y+level*.66,z-.22,span*.48,level*.52,.14,variant===2?'#ffe1ae':'#cfdee1',loss,dir<0?1:0);
   sashIron(add,dir*span*.25,y+level*.66,level*.52,z+.085,loss);
  }
  add(0,y+level*.67,z+.06,.12,level*.58,.21,edge,.51);
  if(balcony){
   add(0,y+.33,front-.16,span,.44,.115,wall,.28);
   add(0,y+.66,front-.16,span,.07,.11,steel,.16);
  }else add(0,y+level*.41,front-.245,span,.115,.49,edge,.29);
 }
 slab(h-.34,wall,2,15);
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

// Accessories are separate from the fixed 44-box facade kit. Pole and
// brackets reuse the existing solid box batch; cables share one line buffer.
// Each pole is a tiny kit of the original solid primitives: concrete shaft,
 // asymmetric double crossarms, ceramic insulators and a transformer.
 // Only the shared existing box/line batches are submitted to WebGL.
const WIRE_SEGMENTS=5,LINK_SEGMENTS=3;
export const STREET_POLE_PARTS=9,STREET_POLE_VERTICES=(6*WIRE_SEGMENTS+2*LINK_SEGMENTS)*2;
const sagSamples=Array.from({length:WIRE_SEGMENTS+1},(_,i)=>Math.sin(Math.PI*i/WIRE_SEGMENTS));
const linkSamples=Array.from({length:LINK_SEGMENTS+1},(_,i)=>Math.sin(Math.PI*i/LINK_SEGMENTS));
const poleAngle=tier=>Math.min(1,Math.max(0,(tier-2)/7.5))*Math.PI*.49;
const streetRandom=(seed,channel)=>{
 let n=Math.imul((seed^Math.imul(channel+1,0x9e3779b9))>>>0,0x45d9f3b);
 n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296;
};
export function seededStreetKit(s,plan=stuffPlan(s.seed)){
 if(s.ruin)return {parts:[],poles:[]};
 const {width:w,depth:d,height:h}=plan,seed=s.seed>>>0;
 const side=(seed&4)?1:-1,front=d/2,parts=[],poles=[];
 const add=(x,y,z,w,h,d,c,loss=2,slot=-1,poleZ=null,shaft=false)=>parts.push({x,y,z,w,h,d,c,loss,slot,yaw:0,keep:0,...(poleZ!==null?{utilityPoleZ:poleZ}:{}),...(shaft?{utilityShaft:true}:{})});
 const bladeH=Math.min(1.9,h*.53),bladeY=Math.min(h-bladeH*.5-.12,h*.69);
 add(side*(w/2+.43),bladeY,front-.28,.76,bladeH,.16,'#e7e0d2',.37,-5);
 for(const dy of [-.32,.32])add(side*(w/2+.04),bladeY+dy*bladeH,front-.28,.24,.085,.13,'#514b44',.37);
 const count=(seed&3)===0?0:(seed&3)===3?2:1;
 for(let i=0;i<count;i++){
  const r=k=>streetRandom(seed,i*24+k);
  const dir=i?-side:side;
  // Broad deterministic variation, including long spans and poles behind
  // the frontage. The seed and house footprint are the only inputs.
  const gap=1.25+9.25*r(0)**1.55,x=dir*(w/2+gap),z=(r(1)-.5)*(d+5.5);
  const top=Math.max(6.1,h+.75)+r(2)*1.65,upper=top-.42,lower=upper-.96-r(3)*.40;
  const arm=1.72+r(4)*.78,offset=(r(5)-.5)*.28,arm2=arm*.74;
  const steel='#514b44',ceramic='#b9ab90',concrete=r(6)<.5?'#5e5b54':'#81796a';
  const part=(xx,yy,zz,ww,hh,dd,cc,shaft=false)=>add(xx,yy,zz,ww,hh,dd,cc,2,-1,z,shaft);
  part(x,top/2,z,.26,top,.26,concrete,true);
  part(x+offset,upper,z,arm,.13,.19,steel);
  part(x-offset,lower,z+.13,arm2,.13,.19,steel);
  for(const k of [-1,0,1])part(x+offset+k*arm*.40,upper+.16,z,.16,.26,.16,ceramic);
  for(const k of [-1,1])part(x-offset+k*arm2*.37,lower+.15,z+.13,.16,.25,.16,ceramic);
  part(x+dir*.25,lower-.66,z+.07,.37,.65,.4,'#494b48');
  const links=[];
  // Six independently sagging spans at two levels, not four parallel lines.
  // Endpoints on the actual crossarm insulators; anchors spread across the facade.
  for(let j=0;j<6;j++){
   const hi=j<3,k=j%3,ex=hi?x+offset+(k-1)*arm*.40:x-offset+(k===0?-1:k===1?1:0)*arm2*.37;
   const ey=hi?upper+.29:lower+.27,ez=hi?z:z+.13;
   const ax=dir*w/2,ay=Math.max(.6,h*(.48+r(7+j)*.43)),az=(r(13+j)-.5)*d*.84;
   links.push({ax,ay,az,ex,ey,ez,sag:.33+gap*(.085+r(19+j%4)*.105),local:false});
  }
  // Short looped jumpers between the two crossarms, using the same line buffer.
  for(const k of [-1,1])links.push({ax:x+offset+k*arm*.40,ay:upper+.29,az:z,ex:x-offset+k*arm2*.37,ey:lower+.27,ez:z+.13,sag:.42,local:true});
  poles.push({dir,x,z,top,gap,links});
 }
 return {parts,poles};
}
// Exterior switchback stairs: at most three short flights, all in the
// existing box batch. Seeded ornaments never add collision or saved state.
export function seededHouseStairs(s,plan=stuffPlan(s.seed)){
 if(s.ruin||streetRandom(s.seed,81)>.66)return [];
 const {width:w,depth:d,height:h,floors}=plan,side=(s.seed&4)?-1:1;
 const parts=[],x=side*(w/2+.48),span=d*.69,level=(h-.32)/floors;
 const steel='#545f62',tread='#5e5b54';
 const add=(x,y,z,w,h,d,c,roll=0)=>parts.push({x,y,z,w,h,d,c,roll,yaw:Math.PI/2,slot:-1,keep:0,loss:.48,stair:true});
 for(let f=0;f<floors;f++){
  const dir=f%2?-1:1,y=f*level+.12,angle=dir*Math.atan2(level,span);
  // Steps and sloped outer stringer; stagger alternate flights.
  for(let j=0;j<6;j++){const t=(j+.5)/6;add(x,y+level*t,dir*(span*.5-span*t),span/6+.025,.075,.76,tread);}
  add(x+side*.35,y+level*.5-.10,0,Math.hypot(span,level),.10,.07,steel,angle);
  add(x+side*.37,y+level*.5+.58,0,Math.hypot(span,level),.055,.055,steel,angle);
  for(const t of [.08,.53,.92])add(x+side*.37,y+level*t+.27,dir*(span*.5-span*t),.047,.65,.047,steel);
  add(x,y+level-.035,-dir*(span*.5+.12),.45,.11,.88,tread);
 }
 return parts;
}

// One bounded, statically merged foliage mesh for the entire house batch.
// Weathered branch silhouettes, irregular foliage crowns and hanging vines
// are built once on the house-change path. One tiny shared cutout atlas, no blending,
// shadows, per-tree objects, animation, or extra world state.
const HARD_LEAF_LIMIT=288;
const greens=['#365039','#4d683d','#65824a','#8c9a55','#a9ad71'];
const blooms=['#92586e','#b7758b','#d296aa','#e5bac5','#f2d5d8'];
const FOLIAGE_TEXTURE_KEY='house-foliage-atlas-v549';
// Bake thousands of individual leaves into two tiny cutout atlas tiles once.
// Alpha-test, no blending or shadow pass; solid white corner also maps trunks.
function foliageTexture(){
 const size=256,w=512,h=256,data=new Uint8Array(w*h*4);
 let n=0x864365;const r=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
 for(let tile=0;tile<2;tile++){
  const pal=(tile?blooms:greens).map(hex=>hex.match(/[a-f0-9]{2}/gi).map(x=>parseInt(x,16)));
  const lobes=Array.from({length:9},(_,i)=>{const a=i*2.399;return [128+Math.sin(a)*(30+r()*48),132+Math.cos(a)*(22+r()*44),22+r()*28];});
  const leaves=[];
  for(let j=0;j<1100;j++){
   const l=lobes[Math.floor(r()*lobes.length)],a=r()*Math.PI*2,d=Math.sqrt(r())*l[2],x=l[0]+Math.cos(a)*d,y=l[1]+Math.sin(a)*d;
   const t=Math.max(0,Math.min(4,Math.floor(r()*4.2+y/160-.5)));
   leaves.push({x,y,a:r()*Math.PI,len:3+r()*9,wide:1.4+r()*4,col:pal[t]});
  }
  leaves.sort((a,b)=>a.y-b.y);
  for(const leaf of leaves){
   const {x,y,a,len,wide,col}=leaf,cs=Math.cos(a),sn=Math.sin(a),rad=Math.ceil(len+wide);
   for(let yy=Math.max(16,Math.floor(y-rad));yy<Math.min(240,y+rad);yy++)for(let xx=Math.max(16,Math.floor(x-rad));xx<Math.min(240,x+rad);xx++){
    const dx=xx-x,dy=yy-y,u=(dx*cs+dy*sn)/len,v=(-dx*sn+dy*cs)/wide;
    if(u*u+v*v>1)continue;
    const k=(yy*w+tile*size+xx)*4,light=(v>0?1.08:.88)*(1-Math.abs(u)*.08);
    data[k]=Math.min(255,col[0]*light);data[k+1]=Math.min(255,col[1]*light);data[k+2]=Math.min(255,col[2]*light);data[k+3]=255;
   }
  }
 }
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){const i=(y*w+x)*4;data.fill(255,i,i+4);}
 const tex=new THREE.DataTexture(data,w,h);tex.colorSpace=THREE.SRGBColorSpace;tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}
export function appendHouseFoliage(s,plan,positions,colors,uvs=[]){
 if(s.ruin||streetRandom(s.seed,99)>.72)return;
 const {width:w,depth:d,height:h}=plan,seed=s.seed>>>0;
 let channel=110;const r=()=>streetRandom(seed,channel++);
 const ox=positions.length/3,c=Math.cos(s.rotation||0),sn=Math.sin(s.rotation||0),[wx,wy,wz]=s.position;
 const tint=new THREE.Color(),solid=[.005,.01];
 const tri=(a,b,q,col,uvA=solid,uvB=solid,uvQ=solid)=>{
  if(positions.length/3-ox>=HARD_LEAF_LIMIT*3)return;
  tint.set(col);
  for(const [v,uv] of [[a,uvA],[b,uvB],[q,uvQ]]){positions.push(wx+c*v[0]+sn*v[2],wy+v[1],wz-sn*v[0]+c*v[2]);colors.push(tint.r,tint.g,tint.b);uvs.push(...uv);}
 };
 const twig=(a,b,width)=>{
  for(const phi of [0,Math.PI/2]){
   const dx=Math.cos(phi)*width,dz=Math.sin(phi)*width;
   const a1=[a[0]-dx,a[1],a[2]-dz],a2=[a[0]+dx,a[1],a[2]+dz],b1=[b[0]-dx*.6,b[1],b[2]-dz*.6],b2=[b[0]+dx*.6,b[1],b[2]+dz*.6];
   tri(a1,b1,a2,'#514b36');tri(a2,b1,b2,'#74654a');
  }
 };
 // Two intersecting, tilted cards per bough: silhouettes contain hundreds of
 // actual irregular leaf marks, rather than a polygon sphere or sparse diamonds.
 const clump=(x,y,z,rx,ry,tile,angle,tilt=0)=>{
  const u0=tile*.5+.018,u1=(tile+1)*.5-.018,v0=.035,v1=.965;
  for(const rot of [angle,angle+Math.PI*.5]){
   const dx=Math.cos(rot)*rx,dz=Math.sin(rot)*rx,vx=-Math.sin(rot)*tilt, vz=Math.cos(rot)*tilt;
   const a=[x-dx-vx,y-ry,z-dz-vz],b=[x+dx-vx,y-ry,z+dz-vz],q=[x+dx+vx,y+ry,z+dz+vz],d=[x-dx+vx,y+ry,z-dz+vz];
   const shade=r()<.45?'#e0e2d2':'#ffffff';
   tri(a,b,q,shade,[u0,v0],[u1,v0],[u1,v1]);tri(a,q,d,shade,[u0,v0],[u1,v1],[u0,v1]);
  }
 };
 const sx=(r()-.5)*w*.55,sz=(r()-.5)*d*.54,roof=h-.24;
 if(r()<.72){
  const height=.8+r()*.9,a=[sx,roof,sz],b=[sx+.12,roof+height*.58,sz-.08];
  twig(a,b,.072);
  const tile=r()<.28?1:0;
  for(let i=0;i<7;i++){
   const angle=i*2.399+r()*.72,reach=.35+r()*.72,
   t=[sx+Math.cos(angle)*reach,roof+height*(.66+r()*.43),sz+Math.sin(angle)*reach];
   twig(b,t,.035);clump(...t,.64+r()*.37,.40+r()*.30,tile,angle, .12+r()*.24);
  }
 }
 // Rooted at parapet or ledge, with asymmetrical trailing growth.
 const front=r()<.68?1:-1,x0=(r()-.5)*w*.62,z0=front*(d/2+.10);
 const lengths=[.62+r()*1.30,.4+r()*.96,.3+r()*1.45];
 for(let i=0;i<3;i++){
  const x=x0+(i-1)*.27,max=Math.min(h*.66,lengths[i]),y=roof-.04;
  const a=[x,y,z0],b=[x+(r()-.5)*.30,y-max,z0+front*.08];twig(a,b,.017);
  for(let j=0;j<4;j++){const t=(j+.2)/4;clump(x+(b[0]-x)*t+(r()-.5)*.22,y-max*t,z0+front*(.09+r()*.08),.20+r()*.16,.19+r()*.15,0,(r()-.5)*.7,.04);}
 }
}
function setFoliageVisible(lot,visible){
 const batch=lot.mesh?.userData.houseFoliage;
 if(!batch||lot.foliageFirst===lot.foliageEnd||lot.foliageVisible===visible)return;
 const index=batch.geometry.index;
 for(let i=lot.foliageFirst;i<lot.foliageEnd;i++)index.array[i]=visible?i:lot.foliageFirst;
 markMergedUpdateRange(index,lot.foliageFirst,lot.foliageEnd-lot.foliageFirst);lot.foliageVisible=visible;
}

const cablePoint=(array,at,c,s,x,y,z,lx,ly,lz)=>{
 array[at]=lx+c*x+s*z;array[at+1]=ly+y;array[at+2]=lz-s*x+c*z;
};
function fillUtilityWires(array,lot,tier){
 let at=lot.wireStart*3;
 const c=Math.cos(lot.yaw),s=Math.sin(lot.yaw),a=poleAngle(tier),ca=Math.cos(a),sa=Math.sin(a),base=-Math.max(0,lot.y);
 for(const p of lot.poles)for(const w of p.links){
  const dy0=w.ay-base,dz0=w.az-p.z,dy1=w.ey-base,dz1=w.ez-p.z;
  const y0=w.local?base+dy0*ca-dz0*sa:w.ay*Math.max(.08,1-tier*.092),z0=w.local?p.z+dy0*sa+dz0*ca:w.az;
  const y1=base+dy1*ca-dz1*sa,z1=p.z+dy1*sa+dz1*ca,n=w.local?LINK_SEGMENTS:WIRE_SEGMENTS,sag=w.local?linkSamples:sagSamples;
  for(let k=0;k<n;k++)for(let e=0;e<2;e++){
   const t=(k+e)/n;
   if(tier>=10)cablePoint(array,at,c,s,0,0,0,lot.x,lot.y,lot.z);
   else cablePoint(array,at,c,s,w.ax+(w.ex-w.ax)*t,Math.max(base+.07,y0+(y1-y0)*t-w.sag*sag[k+e]),z0+(z1-z0)*t,lot.x,lot.y,lot.z);
   at+=3;
  }
 }
}
// Static links between nearby seeded houses, sharing the original cable
// buffer. Spatial buckets and a strict degree limit keep a dense street
// from turning into an all-to-all web. Build only when geometry changes.
const NEIGHBOR_RADIUS=13,NEIGHBOR_DEGREE=3;
export const NEIGHBOR_CABLES=5,NEIGHBOR_VERTICES=NEIGHBOR_CABLES*WIRE_SEGMENTS*2;
const bucketKey=(x,y,z)=>x+','+y+','+z;
function sameHouseAnchor(a,b){
 return !!a&&!!b&&a.x===b.x&&a.z===b.z&&a.yaw===b.yaw&&a.width===b.width&&a.depth===b.depth&&a.height===b.height&&a.index===b.index;
}
function sameHouseTransform(a,b){return sameHouseAnchor(a,b)&&a.y===b.y;}
function neighborEdges(homes,records,offset,priorEdges=new Map()){
 const lots=[...homes.values()].filter(l=>seededHouse(records[l.first])&&!records[l.first].ruin&&(records[l.first].hp??220)>0).sort((a,b)=>a.id.localeCompare(b.id));
 const buckets=new Map(),centers=new Map();
 for(const l of lots){
  const cell=[Math.floor(l.x/NEIGHBOR_RADIUS),Math.floor((l.y+l.height*.7)/NEIGHBOR_RADIUS),Math.floor(l.z/NEIGHBOR_RADIUS)];
  centers.set(l,cell);const key=bucketKey(...cell);
  if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(l);
 }
 const candidates=new Map();
 for(const a of lots){
  const [x,y,z]=centers.get(a),nearest=[];
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
   const bucket=buckets.get(bucketKey(x+i,y+j,z+k));if(!bucket)continue;
   for(const b of bucket){
    const dx=b.x-a.x,dz=b.z-a.z,dy=(b.y+b.height*.7)-(a.y+a.height*.7);
    const horizontal=dx*dx+dz*dz,d2=horizontal+dy*dy*.6;
    if(a===b||horizontal<1.5*1.5||horizontal>NEIGHBOR_RADIUS**2||Math.abs(dy)>10||d2>NEIGHBOR_RADIUS**2)continue;
    // Retain only the closest bounded candidates, including stable tie breaks.
    const candidate={b,d2};let at=0;
    while(at<nearest.length&&(nearest[at].d2<d2||(nearest[at].d2===d2&&nearest[at].b.id<b.id)))at++;
    if(at<NEIGHBOR_DEGREE*2){nearest.splice(at,0,candidate);if(nearest.length>NEIGHBOR_DEGREE*2)nearest.pop();}
   }
  }
  for(const {b,d2} of nearest){
   const pair=a.id<b.id?[a,b]:[b,a],key=JSON.stringify([pair[0].id,pair[1].id]);
   if(!candidates.has(key))candidates.set(key,{a:pair[0],b:pair[1],d2,key});
  }
 }
 const edges=[],degree=new Map();
 for(const edge of [...candidates.values()].sort((a,b)=>a.d2-b.d2||a.key.localeCompare(b.key))){
  const {a,b}=edge;if((degree.get(a)||0)>=NEIGHBOR_DEGREE||(degree.get(b)||0)>=NEIGHBOR_DEGREE)continue;
  degree.set(a,(degree.get(a)||0)+1);degree.set(b,(degree.get(b)||0)+1);
  edge.first=offset+edges.length*NEIGHBOR_VERTICES;edge.end=edge.first+NEIGHBOR_VERTICES;
  // Offset wall anchors along the facing facade rather than connecting the
  // centres. Different anchor heights, lateral spreads, and sag per wire.
  const prior=priorEdges.get(edge.key);
  if(prior&&sameHouseAnchor(a,prior.a)&&sameHouseAnchor(b,prior.b))edge.cables=prior.cables;
  else{
  const dx=b.x-a.x,dz=b.z-a.z,seed=((a.index>>>0)^Math.imul(b.index>>>0,0x45d9f3b))>>>0;
  const anchor=(l,dx,dz,i,channel)=>{
   const c=Math.cos(l.yaw),s=Math.sin(l.yaw),lx=c*dx-s*dz,lz=s*dx+c*dz;
   const w=l.width*.5,d=l.depth*.5;
   const slide=(i-2)*.13+(streetRandom(seed,channel)-.5)*.15;
   let x,z;
   if(Math.abs(lx/w)>Math.abs(lz/d)){x=Math.sign(lx)*(w+.035);z=Math.max(-d*.8,Math.min(d*.8,lz/Math.max(.001,Math.abs(lx))*w+slide*d));}
   else{z=Math.sign(lz)*(d+.035);x=Math.max(-w*.8,Math.min(w*.8,lx/Math.max(.001,Math.abs(lz))*d+slide*w));}
   return [l.x+c*x+s*z,l.height*(.57+i*.074+(streetRandom(seed,channel+11)-.5)*.09),l.z-s*x+c*z];
  };
  edge.cables=[];
  for(let i=0;i<NEIGHBOR_CABLES;i++){
   const aa=anchor(a,dx,dz,i,200+i),bb=anchor(b,-dx,-dz,NEIGHBOR_CABLES-1-i,230+i);
   const gap=Math.hypot(bb[0]-aa[0],bb[2]-aa[2]);
   edge.cables.push({a:aa,b:bb,sag:Math.min(2,.17+gap*(.07+streetRandom(seed,250+i)*.10))});
  }
  }
  (a.neighborEdges??=[]).push(edge);(b.neighborEdges??=[]).push(edge);edges.push(edge);
 }
 return edges;
}
function fillNeighborEdge(array,edge,hidden){
 const a=edge.a,b=edge.b;let at=edge.first*3;
 for(const cable of edge.cables){
  const [ax,ah,az]=cable.a,[bx,bh,bz]=cable.b,ay=a.y+ah,by=b.y+bh;
  for(let k=0;k<WIRE_SEGMENTS;k++)for(let e=0;e<2;e++){
   const t=(k+e)/WIRE_SEGMENTS;
   array[at++]=hidden?ax:ax+(bx-ax)*t;
   array[at++]=hidden?ay:Math.max(Math.min(a.y,b.y)+.15,ay+(by-ay)*t-cable.sag*sagSamples[k+e]);
   array[at++]=hidden?az:az+(bz-az)*t;
  }
 }
}
function refreshNeighborWires(mesh,lot){
 const d=mesh.userData,attr=d.utilityWires?.geometry.attributes.position;if(!attr||!lot.neighborEdges)return;
 for(const edge of lot.neighborEdges){
  const {a,b}=edge,hidden=(a.visible??a.tier??0)>=4||(b.visible??b.tier??0)>=4||!!d.births?.has(a.id)||!!d.births?.has(b.id);
  if(edge.hidden===hidden&&edge.ay===a.y&&edge.by===b.y)continue;
  edge.hidden=hidden;edge.ay=a.y;edge.by=b.y;fillNeighborEdge(attr.array,edge,hidden);
  markMergedUpdateRange(attr,edge.first*3,(edge.end-edge.first)*3);
 }
}

export function disposeStuffUtility(mesh){
 for(const key of ['utilityWires','houseFoliage']){
  const child=mesh?.userData?.[key];if(!child)continue;
  if(key==='houseFoliage')releaseOutfitTexture(FOLIAGE_TEXTURE_KEY,child.material.map);
  child.removeFromParent();child.geometry.dispose();child.material.dispose();delete mesh.userData[key];
 }
}

const kits=[home(0),home(1),home(2)],block=[{x:0,y:1,z:0,w:2,h:2,d:2,c:'#c6a5dc',slot:-1,yaw:0}];
const transform=new THREE.Object3D(),parent=new THREE.Matrix4(),color=new THREE.Color();
// Burnt concrete, oxidised edges and soot-blackened fragments. Reuse the
// existing instance-color channel and original surface texture. Four shared
// swatches provide deterministic part-to-part variation without new media.
const ruinSoot=['#3e3530','#61584c','#4b3931','#514d47'].map(c=>new THREE.Color(c));
export function ruinedHouseTint(target,p){
 const index=(Math.round(Math.abs(p.x)*100)+Math.round(Math.abs(p.y)*100)*3+Math.round(Math.abs(p.z)*100)*7+Math.round(p.h*100))&3;
 return target.set(p.c).lerp(ruinSoot[index],p.h<.35?.70:.58).multiplyScalar(.75);
}

function place(p,elevation=0){
 const extend=p.utilityShaft?Math.max(0,elevation):0;
 transform.position.set(p.x,p.y-extend/2,p.z);transform.rotation.set(0,p.yaw,p.roll||0,'YXZ');transform.scale.set(p.w,p.h+extend,p.d);
}
// Reuse bay's existing Float32 slot. Only the baked wall mapping changes;
// the authored part slot remains untouched for damage, paint and previews.
const tileCount=n=>Math.min(63,Math.max(1,Math.round(n*4)));
function materialSlot(p,s,tiles,hash,bladeTiles){
 if(s.kind!=='house')return -1;
 if(p.slot===-5){
  if(!bladeTiles?.length)return -3;
  return 1024+bladeTiles[(Math.imul((s.seed??hash(s.id))^0x51ed,0x45d9f3b)>>>0)%bladeTiles.length];
 }
 if(p.slot===-4){
  if(!tiles?.length)return -3;
  const n=Math.imul((s.seed??hash(s.id))^0x9e3779b9,0x45d9f3b);
  return 4+tiles[((n^(n>>>16))>>>0)%tiles.length];
 }
 if(p.slot>=0)return p.slot;
 // Use authored finish colors, no extra part fields or GPU attributes.
 if(p.c===iron||p.c==='#586367'||p.c==='#545f62')return -3.25;
 if(finishes.some(f=>p.c===f[2]))return -3;
 if(p.h<.35||!finishes.some(f=>p.c===f[0]))return -2;
 return -(tileCount(p.w)*4096+tileCount(p.h)*64+tileCount(p.d));
}
// Reuse only the immediate predecessor's immutable authored data. All
// mutable draw buffers belong to the replacement; no prior mesh or texture
// reference is retained after construction.
export function stuffBatch(list,hash,ghost=null,signs=null,wireMaterial=null,previous=null){
 const parts=[],records=[],homes=new Map(),wireLots=[],foliageSpans=[];let wireCount=0,foliageCount=0;
 const priorData=!ghost?previous?.userData:null;
 const priorFoliage=priorData?.houseFoliage?.geometry?.attributes;
 const priorWires=priorData?.utilityWires?.geometry?.attributes?.position?.array;
 const priorLots=new Map(),priorEdges=new Map((priorData?.neighbors||[]).map(edge=>[edge.key,edge]));
 const tiles=signs?.userData.stuffSignTiles,bladeTiles=signs?.userData.stuffBladeTiles;
 const signSource=tiles?.length?{map:signs.material.map,height:signs.userData.stuffSignHeight}:null;
 for(const s of list){
  const seeded=seededHouse(s),plan=seeded?stuffPlan(s.seed):{width:5,depth:4,height:3.8,floors:2};
  const prior=seeded?priorData?.homes?.get(s.id):null;
  const reuseKit=prior&&prior.kitSeed===s.seed&&prior.kitRuin===!!s.ruin&&prior.kitForm===s.form;
  const core=reuseKit?null:seeded?seededParts(s,plan):s.kind==='house'?kits[hash(s.id)%kits.length]:block;
  const street=reuseKit?{poles:prior.poles||[]}:seeded?seededStreetKit(s,plan):null;
  const kit=reuseKit?priorData.parts.slice(prior.first,prior.end):street?core.concat(street.parts,seededHouseStairs(s,plan)):core;
  if(s.kind==='house'){
   const lot={...plan,seed:s.seed,index:s.seed??hash(s.id),id:s.id,playerHome:true,
    x:s.position[0],y:s.position[1],z:s.position[2],yaw:s.rotation||0,first:parts.length,end:parts.length+kit.length,
    kitSeed:s.seed,kitRuin:!!s.ruin,kitForm:s.form};
   if(reuseKit&&!prior.elevationAdjusted&&sameHouseTransform(lot,prior))priorLots.set(s.id,prior);
   if(street?.poles.length){lot.poles=street.poles;lot.wireStart=wireCount;wireCount+=street.poles.length*STREET_POLE_VERTICES;lot.wireEnd=wireCount;wireLots.push(lot);}
   if(!ghost){
    lot.foliageFirst=foliageCount;
    let pos=[],col=[],uv=[];
    // Elevation updates mutate prior position buffers. Reuse world-space
    // Float32 vertices only if never shifted, avoiding precision drift.
    const from=priorLots.get(s.id);
    if(from&&from.foliageBuiltY===from.y&&!from.foliageShifted){
     if(priorFoliage&&from.foliageEnd>from.foliageFirst){
      pos=priorFoliage.position.array.subarray(from.foliageFirst*3,from.foliageEnd*3);
      col=priorFoliage.color.array.subarray(from.foliageFirst*3,from.foliageEnd*3);
      uv=priorFoliage.uv.array.subarray(from.foliageFirst*2,from.foliageEnd*2);
     }else if(from.foliageEnd>from.foliageFirst&&seeded)appendHouseFoliage(s,plan,pos,col,uv);
    }else if(seeded)appendHouseFoliage(s,plan,pos,col,uv);
    if(pos.length){foliageSpans.push({pos,col,uv});foliageCount+=pos.length/3;}
    lot.foliageBuiltY=lot.y;lot.foliageEnd=foliageCount;lot.foliageVisible=true;homes.set(s.id,lot);
   }
  }
  for(const p of kit){parts.push(p);records.push(s);}
 }
 const neighbors=ghost?[]:neighborEdges(homes,records,wireCount,priorEdges);wireCount+=neighbors.length*NEIGHBOR_VERTICES;
 const g=new THREE.BoxGeometry(),mesh=new THREE.InstancedMesh(g,ghost||stuffMaterial(signSource),parts.length);
 if(!ghost)g.setAttribute('bay',new THREE.InstancedBufferAttribute(Float32Array.from(parts,(p,i)=>materialSlot(p,records[i],tiles,hash,bladeTiles)),1));
 mesh.name='Stuff';mesh.userData={records,parts,homes,neighbors};
 // Recompute authored bay only if a final ruin is reset; don't duplicate the
 // existing per-instance Float32 attribute or retain a second buffer.
 if(!ghost)mesh.userData.restoreBay=i=>materialSlot(parts[i],records[i],tiles,hash,bladeTiles);
 for(let i=0;i<parts.length;i++){
  const p=parts[i],s=records[i];
  if(i===0||s!==records[i-1])parent.makeRotationY(s.rotation||0).setPosition(...s.position);
  const prior=priorLots.get(s.id),lot=prior&&homes.get(s.id),j=prior?prior.first+i-lot.first:-1,m=priorData?.pristineMatrices?.[j];
  if(m)mesh.setMatrixAt(i,m);
  else if(prior&&prior.tier==null&&!priorData?.births?.has(s.id)&&!priorData?.lastHitIndices?.size)mesh.instanceMatrix.array.set(previous.instanceMatrix.array.subarray(j*16,j*16+16),i*16);
  else{place(p,s.position[1]);transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix.premultiply(parent));}
  if(!ghost)mesh.setColorAt(i,priorData?.pristineColors?.[j]||color.set(p.c));
 }
 if(wireCount){
  const positions=new Float32Array(wireCount*3);
  for(const lot of wireLots){
   const prior=priorLots.get(lot.id);
   if(priorWires&&prior&&prior.wireEnd-prior.wireStart===lot.wireEnd-lot.wireStart&&(prior.visible??0)===0&&!priorData.births?.has(lot.id)&&prior.birthWiresVisible!==false){
    positions.set(priorWires.subarray(prior.wireStart*3,prior.wireEnd*3),lot.wireStart*3);
   }else fillUtilityWires(positions,lot,0);
  }
  for(const edge of neighbors){
   const prior=priorEdges.get(edge.key);
   if(priorWires&&prior&&prior.cables===edge.cables&&!prior.hidden&&prior.ay===edge.a.y&&prior.by===edge.b.y){
    positions.set(priorWires.subarray(prior.first*3,prior.end*3),edge.first*3);
   }else fillNeighborEdge(positions,edge,false);
   edge.hidden=false;edge.ay=edge.a.y;edge.by=edge.b.y;
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
  geometry.computeBoundingSphere();
  // Include the full sweep of extended ground-rooted poles on elevated houses.
  const sweep=wireLots.reduce((max,l)=>Math.max(max,...l.poles.map(p=>p.top+Math.max(0,l.y))),0);
  geometry.boundingSphere.radius+=sweep;
  if(!ghost){mesh.computeBoundingSphere();mesh.boundingSphere.radius+=sweep;}
  // Clone only the original lightweight city line material for independent ownership.
  const material=ghost?new THREE.LineBasicMaterial({color:ghost.color,opacity:ghost.opacity,transparent:true,depthWrite:false}):wireMaterial?.clone()||new THREE.LineBasicMaterial({color:'#29271e',opacity:.85,transparent:true});
  const line=new THREE.LineSegments(geometry,material);line.name='Batched player-house overhead wires';mesh.add(line);mesh.userData.utilityWires=line;
 }
 if(foliageCount){
  const geometry=new THREE.BufferGeometry(),count=foliageCount;
  const positions=new Float32Array(count*3),colors=new Float32Array(count*3),uvs=new Float32Array(count*2);let offset=0;
  for(const span of foliageSpans){positions.set(span.pos,offset*3);colors.set(span.col,offset*3);uvs.set(span.uv,offset*2);offset+=span.pos.length/3;}
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geometry.setAttribute('uv',new THREE.BufferAttribute(uvs,2));
  const Index=count>65535?Uint32Array:Uint16Array;
  geometry.setIndex(new THREE.BufferAttribute(Index.from({length:count},(_,i)=>i),1).setUsage(THREE.DynamicDrawUsage));
  geometry.computeBoundingSphere();
  const map=acquireOutfitTexture(FOLIAGE_TEXTURE_KEY,foliageTexture);
  const foliage=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({map,alphaTest:.45,vertexColors:true,side:THREE.DoubleSide}));
  foliage.name='Static player-house roof and facade foliage';mesh.add(foliage);mesh.userData.houseFoliage=foliage;
 }
 return mesh;
}

// The placement ghost lives in house-local coordinates; only its shaft
// lengths need adjustment when the snapped roof elevation changes.
export function groundUtilityPreview(mesh,elevation){
 if(!mesh?.userData?.parts||mesh.userData.utilityPreviewY===elevation)return;
 const prev=mesh.userData.utilityPreviewY||0,delta=Math.max(0,elevation)-Math.max(0,prev);
 mesh.userData.utilityPreviewY=elevation;if(!delta)return;
 mesh.userData.utilityShaftIndices??=mesh.userData.parts.flatMap((p,i)=>p.utilityShaft?[i]:[]);
 for(const i of mesh.userData.utilityShaftIndices){
  mesh.getMatrixAt(i,parent);parent.elements[13]-=delta/2;parent.elements[5]+=delta;mesh.setMatrixAt(i,parent);
  markMergedUpdateRange(mesh.instanceMatrix,i*16,16);
 }
 mesh.boundingSphere=null;
}

// Sample the real city roof at four corners. A single affine transform per
// existing panel approximates the continuous vertex deformation of a street lot.
export function homeDeformation(lot,tier){
 const c=Math.cos(lot.yaw),s=Math.sin(lot.yaw);
 const w=lot.width/2,h=lot.height+.13,z=lot.depth/2;
 function roof(x,y){
  return Math.max(.15,cityCollapsePosition(lot,lot.x+c*x+s*y,h,lot.z-s*x+c*y,tier,true)[1]);
 }
 const a=roof(-w,-z),b=roof(w,-z),e=roof(-w,z),f=roof(w,z);
 const tiltX=(b+f-a-e)/(4*w),tiltZ=(e+f-a-b)/(4*z);
 const form=lot.form??((lot.index+(lot.ordinal??0))%4);
 // The street centre survives higher than its four cut corners. Sample it
 // too, so an intact post never has to grow back on the final step.
 const centre=roof(0,0),end=Math.max(0,tier-9),level=lot.height/lot.floors;
 const shift=((lot.index>>>2)%7)*.025;
 return (m,p)=>{
  if(p.utilityPoleZ!==undefined){
   if(tier>=10)return m.makeScale(0,0,0);
   if(tier<=0)return m;
   const angle=poleAngle(tier),ca=Math.cos(angle),sa=Math.sin(angle),z=p.z-p.utilityPoleZ;
   const extent=Math.max(0,lot.y),base=-extent,extend=p.utilityShaft?extent:0,cy=p.y-extend/2-base;
   transform.position.set(p.x,base+cy*ca-z*sa,p.utilityPoleZ+cy*sa+z*ca);
   transform.rotation.set(angle,p.yaw,0);transform.scale.set(p.w,p.h+extend,p.d);transform.updateMatrix();
   return m.copy(transform.matrix).premultiply(parent.makeRotationY(lot.yaw).setPosition(lot.x,lot.y||0,lot.z));
  }
  const v=m.elements,keep=p.keep&(1<<form);
  if((tier>=10&&!keep)||(!p.keep&&tier>=Math.max(1,Math.round(p.loss*10)))){
   m.makeScale(0,0,0);
  }else if(tier>0&&p.y>.1){
   const u=p.x/(2*w)+.5,t=p.z/(2*z)+.5;
   // Match the flat walking surface at every live tier.
   const rooftop=p.y>lot.height-.5&&p.d>lot.depth*.9;
   const k=rooftop?centre/h:(.72*centre+.28*((1-t)*(a+(b-a)*u)+t*(e+(f-e)*u)))/h;
   v[13]=Math.max(.08,p.y*k);v[5]*=k;
   if(p.h<.55&&!rooftop){
    v[1]=(tiltX*(c*v[0]-s*v[2])+tiltZ*(s*v[0]+c*v[2]))*p.y/h;
    v[9]=(tiltX*(c*v[8]-s*v[10])+tiltZ*(s*v[8]+c*v[10]))*p.y/h;
   }
   if(end&&p.keep){
    // Fold and shorten the very same panels. One variant keeps a header
    // on two columns, two lean against opposite walls, one lies flat.
    const deck=p.h<.55,top=deck&&p.y>lot.height-.5,back=p.z<-z*.7;
    const frame=form===1,flat=form===0,dir=form===2?-1:1;
    const height=flat?.38:Math.min(centre*.89,level*(frame?.78:form===2?.57:.42));
    let sx=1,sz=1,dx=0,dz=0;
    if(deck){
     const beam=frame&&top,drop=top?height-.18:.18;
     sx=beam?1:top?.68+shift:.55;sz=beam?.10:top?.74:.42;
     dx=beam?0:dir*w*(top?1-sx:-.34);
     dz=beam?z-.23:top?-.12:z*.45;
     v[13]+=end*((beam?height:drop*.5+.2)-v[13]);
     v[5]+=end*(.14-v[5]);
     v[1]+=end*((beam?-.07:top?dir*drop:-dir*.14)-v[1]);
     v[9]+=end*((beam?0:top?-.08:.08)-v[9]);
    }else{
     const post=p.z>0;
     const rise=!keep?.04:flat?(back?.31:.26+shift):frame?(post?height-(p.x>0?.04:0):.38):height*(post?.61:back?.85:1);
     if(back){sx=flat?.38:frame?.59:.78;dx=dir*w*(1-sx);}
     else if(!post){sz=flat?.44:frame?.22:.69;dz=-(1-sz)*p.d*.5;}
     v[5]+=end*(rise-v[5]);v[13]=v[5]*.5;
    }
    v[0]*=1+end*(sx-1);v[2]*=1+end*(sx-1);
    v[8]*=1+end*(sz-1);v[10]*=1+end*(sz-1);
    v[12]+=end*(dx*c+dz*s);v[14]+=end*(dz*c-dx*s);
   }
   v[13]+=lot.y||0;
  }
  return m;
 };
}
export function poseHome(lot,tier){
 const mesh=lot.mesh,d=mesh.userData,deform=homeDeformation(lot,tier);
 for(let i=lot.first;i<lot.end;i++){
  const m=d.baseMatrices[i].copy(d.pristineMatrices[i]);
  mesh.setMatrixAt(i,deform(m,d.parts[i]));
 }
 // Final player-house fragments receive the same soot tones as the
 // archived ruin after the animation settles. Rewrite only on transition,
 // never each collapse frame; the pristine intact colors stay unchanged.
 const burnt=tier>=10&&lot.playerHome===true;
 if(mesh.instanceColor&&lot.sootTinted!==burnt){
  if(burnt||lot.sootTinted===true){
   const bay=mesh.geometry.getAttribute('bay');
   for(let i=lot.first;i<lot.end;i++){
    const p=d.parts[i];mesh.setColorAt(i,burnt?ruinedHouseTint(color,p):color.set(p.c));
    if(bay)bay.setX(i,burnt?PLAYER_RUIN_BAY:d.restoreBay(i));
   }
   markMergedUpdateRange(mesh.instanceColor,lot.first*3,(lot.end-lot.first)*3);
   if(bay)markMergedUpdateRange(bay,lot.first,lot.end-lot.first);
  }
  lot.sootTinted=burnt;
 }
 if(lot.poles&&d.utilityWires){const position=d.utilityWires.geometry.getAttribute('position');fillUtilityWires(position.array,lot,tier);markMergedUpdateRange(position,lot.wireStart*3,(lot.wireEnd-lot.wireStart)*3);}
 setFoliageVisible(lot,tier<4&&!mesh.userData.births?.has(lot.id));
 lot.visible=tier;refreshNeighborWires(mesh,lot);
 if(lot.paintWalls)for(const pose of lot.paintWalls)pose();
 markMergedUpdateRange(mesh.instanceMatrix,lot.first*16,(lot.end-lot.first)*16);
}

// Rebind after another player's build changes the batch. Joining a damaged
// street restores its pose directly, without replaying old debris.
export function syncHomeTiers(mesh,city){
 for(const lot of mesh.userData.homes.values()){
  const s=mesh.userData.records[lot.first],tier=cityDamageTier(s.hp,s.maxHp||220);
  lot.mesh=mesh;lot.ordinal=s.ruinOrdinal??lot.ordinal;
  const active=city?.collapseAnimations?.get(lot.id);
  if(active){lot.visible=active.home.visible;lot.ordinal=active.home.ordinal??lot.ordinal;active.home=lot;}
  const dy=s.position[1]-lot.y;
  if(!dy&&lot.tier===tier&&lot.hp===s.hp)continue;
  if(dy){
   const extensionDelta=Math.max(0,s.position[1])-Math.max(0,lot.y);
   lot.y=s.position[1];lot.elevationAdjusted=true;
   if(mesh.userData.houseFoliage&&lot.foliageEnd>lot.foliageFirst){
    const geometry=mesh.userData.houseFoliage.geometry,attr=geometry.attributes.position;
    lot.foliageShifted=true;
    for(let i=lot.foliageFirst;i<lot.foliageEnd;i++)attr.array[i*3+1]+=dy;
    markMergedUpdateRange(attr,lot.foliageFirst*3,(lot.foliageEnd-lot.foliageFirst)*3);
    if(geometry.boundingSphere)geometry.boundingSphere.radius+=Math.abs(dy);
   }
   for(let i=lot.first;i<lot.end;i++){const m=mesh.userData.pristineMatrices[i];
    if(mesh.userData.parts[i].utilityShaft){m.elements[13]+=dy-extensionDelta/2;m.elements[5]+=extensionDelta;}else m.elements[13]+=dy;
   }
   // A support collapse changes height without replacing the batch.
   // Preserve conservative collapse sweep bounds; a rare upward move
   // expands them without an O(all houses) matrix/bounds rebuild.
   if(dy>0){if(mesh.boundingSphere)mesh.boundingSphere.radius+=dy;
    if(mesh.userData.utilityWires?.geometry.boundingSphere)mesh.userData.utilityWires.geometry.boundingSphere.radius+=dy;}
  }
  lot.hp=s.hp;
  if(lot.tier!=null&&tier>lot.tier&&city?.beginCollapse)city.beginCollapse(lot,lot.tier,tier);
  if(dy||tier>0||lot.tier>0)poseHome(lot,city?.collapseAnimations?.has(lot.id)?lot.visible??lot.tier:tier);
  lot.tier=tier;
 }
}


// Newly built houses assemble bottom-to-top, using the existing hit animation
// tick. No RAF/timer, simulation, shader, per-house mesh or long-lived animation.
// Joining an existing world is never animated. Batch replacement retains only
// the few currently active births; heavy build bursts remain immediately visible.
const BIRTH_MS=780,MAX_BIRTHS=3;
const birthMatrix=new THREE.Matrix4();
export function queueHouseBirths(mesh,previous,now,joined){
 if(!joined)return;
 const data=mesh.userData,active=new Map();
 for(const lot of data.homes.values()){
  const s=data.records[lot.first];if(!seededHouse(s)||s.ruin||s.hp<(s.maxHp||220))continue;
  const existing=previous?.userData.homes.has(lot.id),start=previous?.userData.births?.get(lot.id);
  if(start!==undefined&&now-start<BIRTH_MS&&active.size<MAX_BIRTHS)active.set(lot.id,start);
  else if(!existing&&active.size<MAX_BIRTHS)active.set(lot.id,now);
 }
 if(active.size){data.births=active;for(const id of active.keys())refreshNeighborWires(mesh,data.homes.get(id));}
}
export function animateHouseBirths(mesh,hits,now){
 const d=mesh.userData,active=d.births;if(!active?.size||!d.baseMatrices)return;
 for(const [id,start] of active){
  const lot=d.homes.get(id);if(!lot){active.delete(id);continue;}
  const done=now-start>=BIRTH_MS,damaged=lot.tier>0||hits.has(id);
  if(damaged){
   active.delete(id);setFoliageVisible(lot,lot.tier<4);refreshNeighborWires(mesh,lot);
   if(lot.poles&&d.utilityWires&&lot.birthWiresVisible===false){const attr=d.utilityWires.geometry.attributes.position;fillUtilityWires(attr.array,lot,lot.visible??lot.tier??0);markMergedUpdateRange(attr,lot.wireStart*3,(lot.wireEnd-lot.wireStart)*3);}
   continue;
  }
  const t=Math.max(0,(now-start)/BIRTH_MS);
  for(let i=lot.first;i<lot.end;i++){
   const p=d.parts[i],m=birthMatrix.copy(d.baseMatrices[i]),a=m.elements;
   if(!done){
    const structural=p.keep&&p.h>.6,stage=p.utilityPoleZ!==undefined||p.stair ? .45 : structural ? Math.min(.30,(p.y-p.h/2)/lot.height*.50) : Math.min(.67,p.y/lot.height*.66);
    const f=Math.max(0,Math.min(1,(t-stage)/.33)),ease=1-(1-f)**3;
    const scale=Math.max(.001,ease);
    if(structural){
     // Solid walls extrude upwards from their real lower edge, then smaller
     // fittings settle in staged order.
     a[4]*=scale;a[5]*=scale;a[6]*=scale;a[13]-=p.h*.5*(1-scale);
    }else{
     a[0]*=scale;a[1]*=scale;a[2]*=scale;a[4]*=scale;a[5]*=scale;a[6]*=scale;a[8]*=scale;a[9]*=scale;a[10]*=scale;
     a[13]=lot.y+(a[13]-lot.y)*ease;
    }
   }
   mesh.setMatrixAt(i,m);
  }
  markMergedUpdateRange(mesh.instanceMatrix,lot.first*16,(lot.end-lot.first)*16);
  setFoliageVisible(lot,done);
  if(lot.poles&&d.utilityWires&&lot.birthWiresVisible!==done){
   const attr=d.utilityWires.geometry.attributes.position;
   fillUtilityWires(attr.array,lot,done?0:10);
   markMergedUpdateRange(attr,lot.wireStart*3,(lot.wireEnd-lot.wireStart)*3);lot.birthWiresVisible=done;
  }
  if(done){active.delete(id);refreshNeighborWires(mesh,lot);}
 }
}
