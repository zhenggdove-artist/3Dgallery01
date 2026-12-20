import {PLATFORMS,SAFE_ZONE} from './shared/arena.js';
import {monsterScrollFaceAttributes,monsterScrollFacePath} from './monster-scroll-icon.js';

const SVG_NS='http://www.w3.org/2000/svg';
const VIEW_SPAN=132; // Follow the local player: the former 500m overview made every icon subpixel.
const BOSS_WIDTH=21,BOSS_HEIGHT=27;
// Keep the whole head inside the circular CSS clip, preserving true bearings.
const BOSS_EDGE_RADIUS=VIEW_SPAN*.49-Math.hypot(BOSS_WIDTH/2,BOSS_HEIGHT/2);
const GUARDIAN_COLOR='#0089ff',GUARDIAN_BORDER='#12395e';
const PLAYER_COLORS=['#1785dc','#ffb332','#30a66d','#ec5799','#8056e9','#14a6aa','#bf4b38'];
const svgElement=tag=>document.createElementNS(SVG_NS,tag);

function circle(x,z,r,color){
 const element=svgElement('circle');
 for(const [key,value] of Object.entries({cx:x,cy:z,r,fill:color}))element.setAttribute(key,value);
 return element;
}
function mapPosition(value){
 if(Array.isArray(value))return value.length>=3&&Number.isFinite(value[0])&&Number.isFinite(value[2])?
  {x:value[0],z:value[2]}:null;
 return value&&Number.isFinite(value.x)&&Number.isFinite(value.z)?{x:value.x,z:value.z}:null;
}
function star(){const e=svgElement('path');e.setAttribute('d','M 0 -5 L 1.3 -1.3 L 5 0 L 1.3 1.3 L 0 5 L -1.3 1.3 L -5 0 L -1.3 -1.3 Z');e.setAttribute('fill','#ffdd32');e.setAttribute('stroke','#846000');e.setAttribute('stroke-width','.65');return e;}
function triangle(color,stroke){
 const element=svgElement('path');
 element.setAttribute('d','M 0 9 L -6.5 -6 L 6.5 -6 Z');
 element.setAttribute('fill',color);
 element.setAttribute('stroke',stroke);
 element.setAttribute('stroke-width','2');
 element.setAttribute('stroke-linejoin','round');
 return element;
}

function guardianDot(){
 // Blue diamond: distinguish an owned guard from a blue, white-rimmed
 // player circle even at the 80px mobile minimap minimum.
 const node=svgElement('path');node.setAttribute('d','M 0 -6 L 6 0 L 0 6 L -6 0 Z');
 node.setAttribute('fill',GUARDIAN_COLOR);node.setAttribute('stroke',GUARDIAN_BORDER);
 node.setAttribute('stroke-width','1.6');node.setAttribute('stroke-linejoin','round');
 node.setAttribute('aria-label','Your summoned guardian');return node;
}

function bossHead(){
 const marker=svgElement('svg');
 for(const [key,value] of Object.entries(monsterScrollFaceAttributes))marker.setAttribute(key,value);
 marker.setAttribute('width',BOSS_WIDTH);marker.setAttribute('height',BOSS_HEIGHT);
 marker.setAttribute('role','img');marker.setAttribute('aria-label','BOSS');
 marker.style.pointerEvents='none';
 // At the 80px mobile minimum the original 21-unit pen is subpixel. A
 // map-only red stroke and subtle pale keyline retain the exact head path
 // and colour while remaining readable over the pasture and other dots.
 const backing=svgElement('path');backing.setAttribute('d',monsterScrollFacePath);
 backing.setAttribute('stroke','#fffdf5');backing.setAttribute('stroke-width','76');
 const path=svgElement('path');path.setAttribute('d',monsterScrollFacePath);path.setAttribute('stroke-width','48');
 marker.append(backing,path);
 return marker;
}
function constrainBossPoint(p,origin){
 if(!origin)return;
 const dx=p.x-origin.x,dz=p.z-origin.z,d2=dx*dx+dz*dz;
 if(d2>BOSS_EDGE_RADIUS*BOSS_EDGE_RADIUS){
  const f=BOSS_EDGE_RADIUS/Math.sqrt(d2);
  p.x=origin.x+dx*f;p.z=origin.z+dz*f;p.offscreen=true;
 }
}

export class Minimap{
 constructor(){
  this.svg=document.getElementById('minimap');
  this.layer=document.getElementById('map-dynamic');
  this.nodes=new Map();
  this.playerColors=new Map();
  this.equippedGuardIds=new Set();
  this.nextColor=0;
  this.next=0;
  const base=document.getElementById('map-static');
  base.append(circle(0,0,SAFE_ZONE.radius,'#b5c7ad'));

 }
 update(time,roots,selfKey,monster,monsters=[],collector=null,teamKeys=null,teamColor=null,artworks=null,world=null){
  const ambient=this.ambientRecords;
  if(time<this.next)return;
  this.next=time+.1;
  const me=roots.get(selfKey),origin=mapPosition(me?.position);
  if(origin){
   // Center on the avatar so other players, enemies and nearby artwork remain visible.
   const viewBox=(origin.x-VIEW_SPAN/2)+' '+(origin.z-VIEW_SPAN/2)+' '+VIEW_SPAN+' '+VIEW_SPAN;
   if(this.svg.getAttribute('viewBox')!==viewBox)this.svg.setAttribute('viewBox',viewBox);
  }
  for(const id of this.playerColors.keys())if(!roots.has(id)&&!ambient?.has(id))this.playerColors.delete(id);
  const points=[];
  if(this.removedSource!==world?.removedArtworkIds){this.removedSource=world?.removedArtworkIds;this.removedIds=new Set(this.removedSource||[]);}
  if(artworks){for(const [id,root] of artworks){if(this.removedIds?.has(id)||world?.artworks&&!world.artworks[id])continue;const p=mapPosition(root.position);if(p)points.push({id:'art:'+id,x:p.x,z:p.z,type:'artwork'});}}
  else for(const p of PLATFORMS)points.push({id:'art:'+p.id,x:p.artPosition[0],z:p.artPosition[2],type:'artwork'});
  for(const [id,root] of roots){
   if(id===selfKey||!root?.visible||root.userData?.ambientNpc)continue;
   const p=mapPosition(root.position);if(!p)continue;
   if(!this.playerColors.has(id))
    this.playerColors.set(id,PLAYER_COLORS[this.nextColor++%PLAYER_COLORS.length]);
   points.push({id:'player:'+id,x:p.x,z:p.z,type:'player',team:!!teamKeys?.has(id),color:teamKeys?.has(id)&&teamColor?teamColor:this.playerColors.get(id)});
  }
  if(ambient)for(const [id,record] of ambient){const p=mapPosition(record.position);if(!p||record.player.profile.deadUntil>Date.now())continue;if(!this.playerColors.has(id))this.playerColors.set(id,PLAYER_COLORS[this.nextColor++%PLAYER_COLORS.length]);points.push({id:'player:'+id,x:p.x,z:p.z,type:'player',team:false,color:this.playerColors.get(id)});}
  // Other players' public monster records intentionally do not disclose
  // their owner. Match IDs against the current viewer's authoritative
  // equipped-guard list; the reused Set changes only with profile snapshots.
  const ownedGuards=selfKey&&world?.profile?.key===selfKey?world.profile.guards:null;
  if(this.guardSource!==ownedGuards||this.guardOwner!==selfKey){
   this.guardSource=ownedGuards;this.guardOwner=selfKey;this.equippedGuardIds.clear();
   if(Array.isArray(ownedGuards))for(const guard of ownedGuards)
    if(guard?.equipped===true&&typeof guard.id==='string')this.equippedGuardIds.add(guard.id);
  }
  const boss=monster?.active?mapPosition(monster.position):null;
  if(boss){
   const point={id:'boss',x:boss.x,z:boss.z,type:monster.boss===true?'boss':'monster'};
   if(point.type==='boss')constrainBossPoint(point,origin);points.push(point);
  }
  for(let index=0;index<(monsters?.length||0);index++){
   const mob=monsters[index],p=mob?.active?mapPosition(mob.position):null;
   if(p){
    const owned=mob.boss!==true&&mob.wild!==true&&this.equippedGuardIds.has(mob.id);
    if(owned&&Number.isFinite(mob.hp)&&mob.hp<=0)continue;
    const point={id:'monster:'+(mob.id??index),x:p.x,z:p.z,type:mob.boss===true?'boss':owned?'guardian':'monster'};
    if(point.type==='boss')constrainBossPoint(point,origin);points.push(point);
   }
  }
  const collectorPosition=collector?.active?mapPosition(collector.position):null;
  if(collectorPosition)
   points.push({id:'collector',x:collectorPosition.x,z:collectorPosition.z,type:'collector'});
  for(let i=0;i<(world?.collectorExtras?.length||0);i++){
   const c=world.collectorExtras[i],p=c?.active?mapPosition(c.position):null;
   if(p)points.push({id:'collector:'+i,x:p.x,z:p.z,type:'collector'});
  }
  if(origin)points.push({id:'self',x:origin.x,z:origin.z,
   type:'self',team:!!teamKeys?.has(selfKey),color:teamKeys?.has(selfKey)&&teamColor?teamColor:'#fffdf2',rotation:Number.isFinite(me.rotation?.y)?me.rotation.y:0});
  for(const p of [...points])if(p.team)points.unshift({id:'halo:'+p.id,x:p.x,z:p.z,type:'team-halo',color:p.color});
  const live=new Set();
  const attr=(node,key,value)=>{const v=String(value);if(node.getAttribute(key)!==v)node.setAttribute(key,v);};
  for(const p of points){
   live.add(p.id);
   let node=this.nodes.get(p.id);
   // In-place reuse across position updates; only spawn/despawn or an
   // authoritative type transition creates/removes the SVG.
   if(node&&((p.type==='boss')!==(node.tagName==='svg')||
     p.type==='guardian'&&node.tagName!=='path'||p.type==='monster'&&node.tagName==='path')){node.remove();node=null;}
   if(!node){
    if(p.type==='boss')node=bossHead();
    else if(p.type==='guardian')node=guardianDot();
    else if(p.type==='self')node=triangle('#fffdf2','#21343f');
    else if(p.type==='collector')node=triangle('#ac39e8','#fff');
    else if(p.type==='artwork')node=star();
    else if(p.type==='team-halo'){node=circle(0,0,10,'none');node.setAttribute('stroke-width','1.7');node.style.filter='drop-shadow(0 0 2px #fff)';}
    else {
     node=circle(0,0,p.type==='monster'?3.6:5.5,
      p.type==='monster'?'#ed3048':p.color);
     node.setAttribute('stroke',p.type==='monster'?'#761023':'#fff');
     node.setAttribute('stroke-width',p.type==='monster'?'1.2':'2');
    }
    node.setAttribute('data-map-kind',p.type);
    this.nodes.set(p.id,node);this.layer.append(node);
    this.stackChanged=true;
   }
   if(p.type==='boss'){
    // The nested SVG's viewport centre tracks the true or edge-clamped
    // position without a fresh SVG, image decode or texture allocation.
    attr(node,'x',p.x-BOSS_WIDTH/2);attr(node,'y',p.z-BOSS_HEIGHT/2);
    attr(node,'data-map-offscreen',p.offscreen===true);
    attr(node,'aria-label',p.offscreen?'BOSS outside minimap; marker indicates its direction':'BOSS');
   }else if(p.type==='artwork'||p.type==='guardian')attr(node,'transform','translate('+p.x+' '+p.z+')');
   else if(p.type==='self'||p.type==='collector')
    attr(node,'transform','translate('+p.x+' '+p.z+') rotate('+
     (p.type==='self'?-p.rotation*180/Math.PI:0)+')');
   else{
    attr(node,'cx',p.x);attr(node,'cy',p.z);
   }
   if(p.type==='team-halo')attr(node,'stroke',p.color);
   if(p.type==='self'||p.type==='player'){attr(node,'fill',p.color);attr(node,'stroke',p.team?'#e0f4ff':p.type==='self'?'#21343f':'#fff');}
  }
  for(const [id,node] of this.nodes)if(!live.has(id)){
   node.remove();this.nodes.delete(id);
  }
  // Only restack when new marker nodes are inserted; keep the red head
  // readable over overlapping normal dots while retaining the avatar on top.
  if(this.stackChanged){
   for(const node of this.nodes.values())if(node.getAttribute('data-map-kind')==='guardian')this.layer.append(node);
   for(const node of this.nodes.values())if(node.getAttribute('data-map-kind')==='boss')this.layer.append(node);
   this.stackChanged=false;
  }
  // The avatar must never be hidden beneath a monster or an overlapping player.
  const selfMarker=this.nodes.get('self');
  if(selfMarker&&this.layer.lastElementChild!==selfMarker)this.layer.append(selfMarker);
 }
}
