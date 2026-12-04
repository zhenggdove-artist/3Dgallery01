import * as THREE from 'three';
import {repackVisibleSpans,StableSpanStream,flushStableRanges} from './visible-spans.js';
// Build once over conservative, immutable world-space lot boxes. Every
// candidate leaf uses the original Three.js intersectsBox predicate; pruning
// a parent is safe because it encloses every child, including deformation.
export class CityVisibilityTree{
 constructor(boxes,{mutable=false}={}){
  this.boxes=boxes;this.leaves=mutable?new Array(boxes.length):null;
  const build=(ids,parent=null)=>{
   if(!ids.length)return null;
   const bounds=new THREE.Box3().makeEmpty();
   for(const i of ids)bounds.union(boxes[i]);
   if(ids.length<=8){
    const leaf={bounds,ids,parent};
    if(this.leaves)for(const i of ids)this.leaves[i]=leaf;
    return leaf;
   }
   const axis=(bounds.max.x-bounds.min.x)>=(bounds.max.z-bounds.min.z)?'x':'z';
   ids.sort((a,b)=>(boxes[a].min[axis]+boxes[a].max[axis])-(boxes[b].min[axis]+boxes[b].max[axis]));
   const mid=ids.length>>1;
   const node={bounds,parent};
   node.left=build(ids.slice(0,mid),node);node.right=build(ids.slice(mid),node);
   return node;
  };
  this.root=build(boxes.map((_,i)=>i));
 }
 updateBox(index,box){
  const leaf=this.leaves[index];this.boxes[index]=box;
  leaf.bounds.makeEmpty();
  for(const id of leaf.ids)leaf.bounds.union(this.boxes[id]);
  for(let node=leaf.parent;node;node=node.parent)node.bounds.copy(node.left.bounds).union(node.right.bounds);
 }
 mark(frustum,out,leafBoxes=this.boxes){
  out.fill(0);let tests=0;
  // Custom per-lot predicates need not be spatially monotonic; retain the
  // original linear path for them and tiny batches (no tree overhead).
  if(!(frustum instanceof THREE.Frustum)||this.boxes.length<=8){
   for(let i=0;i<this.boxes.length;i++)out[i]=+frustum.intersectsBox(leafBoxes[i]);
   return this.boxes.length;
  }
  const planes=frustum.planes;
  // Cache plane coefficients and signs for the full tree traversal. The
  // camera changes once per pass, not once per building/vegetation tile.
  const px=this.planeX??=new Float64Array(6),py=this.planeY??=new Float64Array(6),pz=this.planeZ??=new Float64Array(6),pc=this.planeC??=new Float64Array(6),pm=this.planeMargin??=new Float64Array(6),sign=this.planeSign??=new Uint8Array(6);
  for(let j=0;j<6;j++){const {normal:n,constant:c}=planes[j];px[j]=n.x;py[j]=n.y;pz[j]=n.z;pc[j]=c;pm[j]=1e-10*Math.abs(c);sign[j]=(n.x>0?1:0)|(n.y>0?2:0)|(n.z>0?4:0);}
  const classify=(box,mask,leaf=false)=>{
   const a=box.min,b=box.max,epsilon=leaf?0:1e-10*(1+Math.max(Math.abs(a.x),Math.abs(b.x),Math.abs(a.y),Math.abs(b.y),Math.abs(a.z),Math.abs(b.z)));
   for(let j=0;j<6;j++){
    const bit=1<<j;if(!(mask&bit))continue;
    const x=px[j],y=py[j],z=pz[j],constant=pc[j],bits=sign[j];
    const positive=x*(bits&1?b.x:a.x)+y*(bits&2?b.y:a.y)+z*(bits&4?b.z:a.z)+constant;
    if(positive<0)return -1;
    if(leaf)continue;
    const negative=x*(bits&1?a.x:b.x)+y*(bits&2?a.y:b.y)+z*(bits&4?a.z:b.z)+constant;
    const margin=epsilon+pm[j];
    if(negative>margin)mask&=~bit;
   }
   return mask;
  };
  const visit=(node,mask)=>{
   if(!node)return;
   if(mask){tests++;mask=classify(node.bounds,mask);if(mask<0)return;}
   if(node.ids){
    if(!mask){for(const i of node.ids)out[i]=1;}
    else for(const i of node.ids){tests++;out[i]=+(classify(leafBoxes[i],mask,true)>=0);}
   }else{visit(node.left,mask);visit(node.right,mask);}
  };
  visit(this.root,63);return tests;
 }
}
// Keep the authored vertex buffers, lot IDs, shader deformation and collision
// data intact. Only draw indices of batches that can intersect the camera.
export class CityVisibleIndices{
 constructor(geometry,mesh=null,stable=false){
  this.geometry=geometry;
  const index=geometry.index,positions=geometry.attributes.position,ids=geometry.attributes.cityLotId;
  this.source=index.array.slice();this.runs=[];const bounds=new Map();
  for(let i=0;i<positions.count;i++){
   const id=ids.getX(i);if(id<0)continue;
   let b=bounds.get(id);if(!b){b=new THREE.Box3();bounds.set(id,b);}
   const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
   b.min.x=Math.min(b.min.x,x);b.min.y=Math.min(b.min.y,y);b.min.z=Math.min(b.min.z,z);
   b.max.x=Math.max(b.max.x,x);b.max.y=Math.max(b.max.y,y);b.max.z=Math.max(b.max.z,z);
  }
  // Diagonal corner displacement <= sqrt(2)*2.65, shear <= .35,
  // plus shake. Hidden faces are moved down to -120 by the existing system.
  const intactBoxes=Array.from(bounds.values(),box=>box.clone());
  for(const box of bounds.values()){box.expandByScalar(8);box.min.y=Math.min(-128,box.min.y);}
  const boxIndices=new Map();this.boxes=[];for(const box of bounds.values()){boxIndices.set(box,this.boxes.length);this.boxes.push(box);}this.visibleBoxes=new Uint8Array(this.boxes.length);this.visibleBoxes.fill(1);this.requiredBoxes=new Uint8Array(this.boxes.length);this.weights=new Uint32Array(this.boxes.length);this.covered=0;this.stats={repacks:0,copiedBytes:0,dirtyBytes:0};this.nextSpans=[];
  this.intactBoxes=intactBoxes;this.resetLotBounds();
  this.boxIndexByLot=new Map(Array.from(bounds,([id,box])=>[id,boxIndices.get(box)]));
  for(let start=0;start<this.source.length;){
   const id=ids.getX(this.source[start]);let end=start+3;
   while(end<this.source.length&&ids.getX(this.source[end])===id)end+=3;
   const box=bounds.get(id);const boxIndex=boxIndices.get(box)??-1;this.runs.push({start,end,view:this.source.subarray(start,end),box,boxIndex,active:true});if(boxIndex>=0){this.weights[boxIndex]+=end-start;this.covered+=end-start;}start=end;
  }
  index.setUsage(THREE.DynamicDrawUsage);geometry.setDrawRange(0,this.source.length);this.packedSpans=this.runs.map(run=>run.view);if(stable){this.stream=new StableSpanStream(this.packedSpans);this.dirtyRanges=[];}
  // Rendering compaction must not change picking/raycast results. The full
  // CPU index view is restored for raycasts only; never uploaded to the GPU.
  if(mesh){const raycast=mesh.raycast,full=new THREE.BufferAttribute(this.source,1);mesh.raycast=function(raycaster,hits){const draw=geometry.drawRange,count=draw.count,start=draw.start,renderIndex=geometry.index;geometry.index=full;geometry.setDrawRange(0,full.count);try{return raycast.call(this,raycaster,hits);}finally{geometry.index=renderIndex;geometry.setDrawRange(start,count);}};}
 }
 markLotDeformed(lotId){
  const i=this.boxIndexByLot.get(lotId);
  if(i===undefined||this.currentBoxes[i]===this.boxes[i])return false;
  this.visibilityTree.updateBox(i,this.boxes[i]);
  return true;
 }
 resetLotBounds(){
  this.currentBoxes=this.intactBoxes.slice();
  this.visibilityTree=new CityVisibilityTree(this.currentBoxes,{mutable:true});
 }
 prepare(frustum,guard=null){
  let changed=false,uncovered=false,needed=0;
  const required=this.requiredBoxes;
  this.visibilityTree.mark(frustum,required);
  for(let i=0;i<this.boxes.length;i++){
   const visible=required[i];
   if(visible){needed+=this.weights[i];uncovered||=!this.visibleBoxes[i];}
   if(visible!==this.visibleBoxes[i])changed=true;
  }
  if(!changed)return;
  // Keep the current index buffer if it still covers every visible lot.
  // The guard is bounded by index count rather than number of buildings.
  if(guard&&!uncovered&&needed>=this.covered*.90)return;
  let covered=needed;
  if(guard&&needed>0){const limit=needed*1.10;for(let i=0;i<this.boxes.length&&covered<limit;i++){
   if(!required[i]&&covered+this.weights[i]<=limit&&guard.intersectsBox(this.currentBoxes[i])){required[i]=1;covered+=this.weights[i];}
  }}
  let same=true;for(let i=0;i<required.length;i++)if(required[i]!==this.visibleBoxes[i]){same=false;break;}
  if(same)return;
  this.visibleBoxes.set(required);this.covered=covered;
  const next=this.nextSpans;next.length=0;
  for(const run of this.runs){run.active=run.boxIndex<0||this.visibleBoxes[run.boxIndex]===1;if(run.active)next.push(run.view);}
  this.stats.repacks++;
  if(this.stream){const count=this.stream.pack(this.geometry.index,next,0,this.dirtyRanges,this.stats);flushStableRanges(this.geometry.index,this.dirtyRanges,this.stats);this.geometry.setDrawRange(0,count);}
  else this.geometry.setDrawRange(0,repackVisibleSpans(this.geometry.index,this.packedSpans,next,this.stats));
  this.nextSpans=this.packedSpans;this.packedSpans=next;this.nextSpans.length=0;
 }
}
