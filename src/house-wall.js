import * as THREE from 'three';

// Each existing box is aligned with the house or turned a quarter turn.
// Project its outward face into the same continuous chart as the other
// panels on this side. A recessed doorway stays recessed, even after damage.
const sides={front:[0,1],right:[1,0],back:[0,-1],left:[-1,0],roof:[0,0]};
const ray=new THREE.Ray(),box=new THREE.Box3(),at=new THREE.Vector3();
const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),d=new THREE.Vector3();
const corners=[a,b,c,d];
function panel(lot,i,nx,nz,rest=false){
 const {parts,baseMatrices}=lot.mesh.userData,p=parts[i],m=baseMatrices[i];
 if(!rest&&!m.elements[5])return false; // detached
 if(!nx&&!nz){
  // Existing deck, trim and raised rooftop panels only.
  if(p.y<lot.height-.5||p.yaw)return false;
  a.set(-.5,.5,.5).applyMatrix4(m);b.set(.5,.5,.5).applyMatrix4(m);
  c.set(.5,.5,-.5).applyMatrix4(m);d.set(-.5,.5,-.5).applyMatrix4(m);
  return true;
 }
 const turn=Math.round(Math.sin(p.yaw)),straight=turn?0:1;
 const x=nx*straight-nz*turn,z=nz*straight+nx*turn;
 const halfDepth=(x?p.w:p.d)*.5;
 if(nx*p.x+nz*p.z+halfDepth<.1)return false;
 a.set((x-z)*.5,-.5,(z+x)*.5).applyMatrix4(m);
 b.set((x+z)*.5,-.5,(z-x)*.5).applyMatrix4(m);
 c.set((x+z)*.5, .5,(z-x)*.5).applyMatrix4(m);
 d.set((x-z)*.5, .5,(z+x)*.5).applyMatrix4(m);
 return true;
}
function chart(lot,i,nx,nz,u,v,out){
 const p=lot.mesh.userData.parts[i],span=p.yaw?(nx?p.w:p.d):(nx?p.d:p.w);
 if(!nx&&!nz){
  const legacy=!Number.isInteger(lot.seed);
  out.u=.5+(p.x+(u-.5)*p.w)/(legacy?4.98:lot.width);
  out.v=.5-(p.z+(.5-v)*p.d+(legacy?.08:0))/(legacy?3.84:lot.depth);
  return out;
 }
 out.u=THREE.MathUtils.clamp(.5+(nz*p.x-nx*p.z+(u-.5)*span)/(nx?lot.depth:lot.width),0,1);
 out.v=THREE.MathUtils.clamp((p.y+(v-.5)*p.h)/lot.height,0,1);
 return out;
}

// Only queried on a paint gesture. Reuse the live batch and reject whole
// houses before touching individual panels. No picking meshes or canvases.
export function pickHomeWall(homes,origin,direction,range=18){
 if(!homes?.size)return null;
 ray.origin.fromArray(origin);ray.direction.fromArray(direction);
 let best=null;
 for(const lot of homes.values()){
  if(!(lot.hp>0))continue;
  const {x,y,z,yaw}=lot,r=lot.radius??3.3;
  box.min.set(x-r,y-.1,z-r);box.max.set(x+r,y+lot.height+.1,z+r);
  if(box.distanceToPoint(ray.origin)>range||!ray.intersectsBox(box))continue;
  const cos=Math.cos(yaw),sin=Math.sin(yaw);
  const dx=direction[0]*cos-direction[2]*sin,dz=direction[0]*sin+direction[2]*cos;
  for(const wall in sides){
   const [nx,nz]=sides[wall];
   if((wall==='roof'?direction[1]:dx*nx+dz*nz)>=0)continue;
   for(let i=lot.first;i<lot.end;i++){
    if(!panel(lot,i,nx,nz))continue;
    if(!ray.intersectTriangle(a,b,c,true,at)&&!ray.intersectTriangle(a,c,d,true,at))continue;
    const distance=at.distanceTo(ray.origin);
    if(distance<.15||distance>=range)continue;
    // The live affine transform can shear horizontal beams vertically.
    const u=wall==='roof'?((at.x-a.x)*(b.x-a.x)+(at.z-a.z)*(b.z-a.z))/((b.x-a.x)**2+(b.z-a.z)**2):Math.abs(b.x-a.x)>Math.abs(b.z-a.z)?(at.x-a.x)/(b.x-a.x):(at.z-a.z)/(b.z-a.z);
    const v=wall==='roof'?((at.x-a.x)*(d.x-a.x)+(at.z-a.z)*(d.z-a.z))/((d.x-a.x)**2+(d.z-a.z)**2):(at.y-a.y-u*(b.y-a.y))/(d.y-a.y);
    best=chart(lot,i,nx,nz,u,v,{lotId:lot.id,wall,position:at.toArray(),distance});
    best.v=THREE.MathUtils.clamp(1-best.v,0,1);best.u=THREE.MathUtils.clamp(best.u,0,1);range=distance;
   }
  }
 }
 return best;
}

// A single existing wall raster and draw per painted side. Only positions
// need refreshing when the live panels move. UVs remain in their rest pose.
export function homeWallGeometry(lot,wall){
 const [nx,nz]=sides[wall],indices=[],uv=[],faces=[],value={};
 for(let i=lot.first;i<lot.end;i++){
  if(!panel(lot,i,nx,nz,true))continue;
  const j=faces.length*4;
  faces.push(i-lot.first);
  for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
   chart(lot,i,nx,nz,u,v,value);uv.push(value.u,value.v);
  }
  indices.push(j,j+1,j+2,j,j+2,j+3);
 }
 const g=new THREE.BufferGeometry(),pos=new THREE.BufferAttribute(new Float32Array(12*faces.length),3);
 g.setAttribute('position',pos);g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);
 function pose(){
  for(let j=0;j<faces.length;j++){
   const visible=panel(lot,lot.first+faces[j],nx,nz);
   if(!visible)at.set(lot.x,lot.y,lot.z);
   for(let k=0;k<4;k++)(visible?corners[k]:at).toArray(pos.array,(j*4+k)*3);
  }
  pos.needsUpdate=true;g.computeBoundingSphere();
 }
 // Rebuilding an instance batch can change the starting index. Keep the
 // geometry, raster and UVs, and bind the relative indices to the new lot.
 g.userData.bindHome=next=>{
  lot.paintWalls?.delete(pose);
  if(!next)return;
  lot=next;
  (lot.paintWalls??=new Set()).add(pose);
  pose();
 };
 g.userData.bindHome(lot);
 return g;
}
