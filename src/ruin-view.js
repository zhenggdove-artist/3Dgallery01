import * as THREE from 'three';
import {stuffPlan} from './shared/arena.js';
import {seededParts} from './stuff-house.js';
import {readRuin,RUIN_BYTES} from './shared/ruin-record.js';

// Append-only scenery. Three frustum-culls the static spatial batches. No
// bodies, frame callback, per-ruin Object3Ds, texture or damage registry.
const CAPACITY=192,SIDE=40;
export class RuinView{
 constructor(scene){
  this.scene=scene;this.count=0;this.target=0;this.cells=new Map();this.layers=new Map();
 }
 append(data){
  const dirty=new Map(),object=new THREE.Object3D(),base=new THREE.Matrix4(),color=new THREE.Color();
  for(let i=0;i<data.byteLength/RUIN_BYTES;i++){
   const s=readRuin(data,i,this.count++),[x,,z]=s.position;
   // Repeated layers share the footing. Keep every distinct structural
   // silhouette per site and orientation, including all four fracture types.
   const plan=stuffPlan(s.seed);
   const site=Math.round(x*2)*1024+Math.round(z*2);
   const bit=1<<(s.form+4*(Math.round(s.rotation*4/Math.PI)&3)+(plan.floors===3?16:0));
   const mask=this.layers.get(site)||0;
   if(mask&bit)continue;
   this.layers.set(site,mask|bit);
   const key=Math.floor(x/SIDE)*32+Math.floor(z/SIDE);
   let mesh=this.cells.get(key);
   base.makeRotationY(s.rotation).setPosition(x,0,z);
   const parts=seededParts(s,plan);
   for(let j=mask?1:0;j<parts.length;j++){
    if(!mesh||mesh.count===CAPACITY){
     this.geometry??=new THREE.BoxGeometry();
     this.material??=new THREE.MeshLambertMaterial();
     mesh=new THREE.InstancedMesh(this.geometry,this.material,CAPACITY);mesh.count=0;
     mesh.name='Street remains';this.cells.set(key,mesh);this.scene.add(mesh);
    }
    if(!dirty.has(mesh))dirty.set(mesh,mesh.count);
    const p=parts[j];
    object.position.set(p.x,p.y,p.z);object.rotation.set(0,p.yaw,p.tilt);
    object.scale.set(p.w,p.h,p.d);object.updateMatrix();
    mesh.setMatrixAt(mesh.count,object.matrix.premultiply(base));
    mesh.setColorAt(mesh.count++,color.set(p.c).multiplyScalar(.56));
   }
  }
  for(const [mesh,first] of dirty){
   for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
    attr.addUpdateRange(first*attr.itemSize,(mesh.count-first)*attr.itemSize);attr.needsUpdate=true;
   }
   mesh.computeBoundingSphere();
  }
 }
 sync(network,count){
  this.target=Math.max(this.target,count||0);
  if(this.busy||this.count>=this.target||Date.now()<(this.retryAt||0))return;
  this.busy=true;
  const load=async()=>{
   while(this.count<this.target){
    const bytes=await fetchPage(network,this.count);
    this.append(new DataView(bytes));
    if(this.count<this.target)await new Promise(resolve=>setTimeout(resolve,25));
   }
  };
  load().catch(e=>{this.retryAt=Date.now()+10000;console.warn('Ruin page unavailable',e);}).finally(()=>{this.busy=false;});
 }
}
async function fetchPage(network,from){
 const response=await fetch(network.base+'/api/ruins?from='+from,{headers:{Authorization:'Bearer '+network.token},signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('Archive unavailable');
 const bytes=await response.arrayBuffer();
 if(!bytes.byteLength||bytes.byteLength%RUIN_BYTES)throw Error('Invalid ruin page');
 return bytes;
}
export async function exportRuins(network,count){
 const pages=['GGR1'];
 for(let at=0;at<count;){
  const bytes=await fetchPage(network,at);
  pages.push(new Uint8Array(bytes,0,Math.min(bytes.byteLength,(count-at)*RUIN_BYTES)));
  at+=bytes.byteLength/RUIN_BYTES;
 }
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob(pages,{type:'application/octet-stream'}));
 link.download='GGTEMPLE-'+count+'.ggr';link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
