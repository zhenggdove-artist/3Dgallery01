import * as T from 'three';
// A conservative bound on the actual perspective-correct UV derivative,
// not a distance/quality heuristic. The GPU's 2x2 derivative helper lanes
// may extend outside a triangle; bound both endpoints with a 2px guard.
// For uncertain clipping, degeneracy, precision, or an unmapped face use L0.
const transform=new T.Matrix4(),clip=new T.Vector4();
const corners=new Float64Array(15);
// The perspective derivative numerator is a vector affine in the
// orthogonal screen coordinate. Bound the segment's norm instead of
// taking independent component minima at potentially different points.
function segmentNorm(x,y,dx,dy,lo,hi){
 const d=dx*dx+dy*dy,t=d>0?Math.max(lo,Math.min(hi,-(x*dx+y*dy)/d)):lo;
 return Math.hypot(x+t*dx,y+t*dy);
}
export function triangleMipLowerBound(v,guard=2,width=Infinity,height=Infinity){
 // Interleaved projected x, y, reciprocal clip w, u*width/w, v*height/w.
 const [x0,y0,q0,u0,v0,x1,y1,q1,u1,v1,x2,y2,q2,u2,v2]=v;
 const ax=x1-x0,ay=y1-y0,bx=x2-x0,by=y2-y0,det=ax*by-ay*bx;
 if(!Number.isFinite(det)||Math.abs(det)<1e-7)return 0;
 const qx=((q1-q0)*by-(q2-q0)*ay)/det,qy=(ax*(q2-q0)-bx*(q1-q0))/det;
 const ux=((u1-u0)*by-(u2-u0)*ay)/det,uy=(ax*(u2-u0)-bx*(u1-u0))/det;
 const vx=((v1-v0)*by-(v2-v0)*ay)/det,vy=(ax*(v2-v0)-bx*(v1-v0))/det;
 const qpad=guard*(Math.abs(qx)+Math.abs(qy));
 let maxQ=Math.max(q0,q1,q2)+qpad,minQ=Math.min(q0,q1,q2)-qpad;
 let loX=Math.min(0,ax,bx)-guard,hiX=Math.max(0,ax,bx)+guard,loY=Math.min(0,ay,by)-guard,hiY=Math.max(0,ay,by)+guard;
 // A derivative helper lane can extend past the edge of the viewport, but
 // not to an arbitrarily distant offscreen vertex. Intersect two conservative
 // envelopes, retaining an additional guard for rasterization precision.
 if(Number.isFinite(width)&&Number.isFinite(height)){
  loX=Math.max(loX,-2*guard-x0);hiX=Math.min(hiX,width+2*guard-x0);
  loY=Math.max(loY,-2*guard-y0);hiY=Math.min(hiY,height+2*guard-y0);
  if(loX>hiX||loY>hiY)return 0;
  maxQ=Math.min(maxQ,q0+Math.max(qx*loX,qx*hiX)+Math.max(qy*loY,qy*hiY));
  minQ=Math.max(minQ,q0+Math.min(qx*loX,qx*hiX)+Math.min(qy*loY,qy*hiY));
 }
 if(minQ<=0||!Number.isFinite(maxQ))return 0;
 const uxY=ux*qy-uy*qx,vxY=vx*qy-vy*qx;
 const dx=segmentNorm(ux*q0-u0*qx,vx*q0-v0*qx,uxY,vxY,loY,hiY);
 const dy=segmentNorm(uy*q0-u0*qy,vy*q0-v0*qy,-uxY,-vxY,loX,hiX);
 const bound=Math.max(dx,dy)/(maxQ*maxQ);
 return Number.isFinite(bound)?bound:0;
}
function outside(v,width,height){
 return (v[0]<-2&&v[5]<-2&&v[10]<-2)||(v[0]>width+2&&v[5]>width+2&&v[10]>width+2)||
 (v[1]<-2&&v[6]<-2&&v[11]<-2)||(v[1]>height+2&&v[6]>height+2&&v[11]>height+2);
}
export function nativeMipDemand(depth,view,screenWidth,screenHeight,imageWidth,imageHeight,level=2,anisotropy=1,report=null){
 const reject=(reason,part=-1,bound=0)=>{if(report)Object.assign(report,{reason,part,bound});return false;};
 if(!depth||!view?.matrix||!(screenWidth>0&&screenHeight>0&&imageWidth>0&&imageHeight>0))return reject(1);
 // Twice the minimum hardware footprint, deliberately conservative for
 // implicit-vs-explicit derivative approximation and float precision.
 const required=2**(level+1)*Math.max(1,anisotropy);let tested=false,considered=false;
 for(const [partIndex,part] of [depth.front,depth.back,depth.side].entries()){
  if(!part?.visible||part.material?.visible===false)continue;
  part.updateWorldMatrix(true,false);
  if(view.frustum&&!view.frustum.intersectsObject(part))continue;
  const g=part.geometry,p=g?.attributes?.position,uv=g?.attributes?.uv,index=g?.index;
  if(!p||!uv||p.count!==uv.count)return reject(2,partIndex);
  transform.multiplyMatrices(view.matrix,part.matrixWorld);
  const side=part.material?.side,detWorld=part.matrixWorld.determinant();
  // WebKit showed one unequal channel on a mirrored oblique 3994x2032
  // map even with integral native mip dimensions. Preserve L0 in all
  // mirrored/degenerate cases rather than weakening parity acceptance.
  if(!(detWorld>1e-12))return reject(6,partIndex);
  const count=index?index.count:p.count;considered=true;
  for(let i=0;i+2<count;i+=3){
   let bad=false;
   for(let j=0;j<3;j++){
    const n=index?index.getX(i+j):i+j,k=j*5;
    clip.set(p.getX(n),p.getY(n),p.getZ(n),1).applyMatrix4(transform);
    if(!(clip.w>0)||!Number.isFinite(clip.w)||clip.z<=-clip.w){bad=true;break;}
    const q=1/clip.w;
    corners[k]=(clip.x*q+1)*screenWidth*.5;corners[k+1]=(clip.y*q+1)*screenHeight*.5;
    corners[k+2]=q;corners[k+3]=uv.getX(n)*imageWidth*q;corners[k+4]=uv.getY(n)*imageHeight*q;
   }
   if(bad)return reject(3,partIndex);
   if(outside(corners,screenWidth,screenHeight))continue;
   const det=(corners[5]-corners[0])*(corners[11]-corners[1])-(corners[6]-corners[1])*(corners[10]-corners[0]);
   // Do not assume a negative scale or backface orientation is harmless.
   // Only exact degeneracy has no rasterized area; uncertain near-edge
   // triangles must use the full texture.
   if(det===0)continue;
   // Mirrored/degenerate world transforms already fall back. Cull only
   // well-conditioned triangles with a single, known culling material.
   if(Math.abs(det)>1e-7&&(side===T.FrontSide||side===T.BackSide)){
    const front=det>0;if(side===T.FrontSide?!front:front)continue;
   }
   tested=true;
   const bound=triangleMipLowerBound(corners,2,screenWidth,screenHeight);if(bound<required)return reject(4,partIndex,bound);
  }
 }
 // A sphere may intersect the frustum although every triangle is proven
 // outside the guarded viewport, degenerate, or culled. A ready tail can
 // satisfy such a draw without allocating L0 (no fragment samples it).
 if(report)Object.assign(report,{reason:tested?0:considered?7:5,part:-1,bound:0});return considered;
}

// Cache exact per-view certificates, including geometry, transforms and
// visibility. Never reuse a result for a different projection or artwork.
// Region planning is separate from actual pixel sampling.
export function createMipDemandSnapshot(depth,width,height,level,anisotropy=1){
 const lastMatrix=new T.Matrix4(),matrices=[new T.Matrix4(),new T.Matrix4(),new T.Matrix4()];
 let known=false,result=false,lastW=0,lastH=0,parts=[];
 return (view,w,h)=>{
  if(!view?.matrix)return false;
  const current=[depth.front,depth.back,depth.side];let same=known&&lastW===w&&lastH===h&&lastMatrix.equals(view.matrix);
  for(let i=0;i<3;i++){
   const part=current[i];if(part)part.updateWorldMatrix(true,false);
   const g=part?.geometry,p=g?.attributes?.position,uv=g?.attributes?.uv,index=g?.index;
   const previous=parts[i];
   if(!previous||previous.part!==part||previous.visible!==part?.visible||previous.material!==part?.material||previous.side!==part?.material?.side||previous.materialVisible!==part?.material?.visible||previous.g!==g||previous.p!==p||previous.pv!==p?.version||previous.uv!==uv||previous.uvv!==uv?.version||previous.index!==index||previous.iv!==index?.version||part&&!matrices[i].equals(part.matrixWorld))same=false;
  }
  if(same)return result;
  result=nativeMipDemand(depth,view,w,h,width,height,level,anisotropy);
  lastMatrix.copy(view.matrix);lastW=w;lastH=h;
  parts=current.map((part,i)=>{const g=part?.geometry,p=g?.attributes?.position,uv=g?.attributes?.uv,index=g?.index;if(part)matrices[i].copy(part.matrixWorld);return {part,visible:part?.visible,material:part?.material,side:part?.material?.side,materialVisible:part?.material?.visible,g,p,pv:p?.version,uv,uvv:uv?.version,index,iv:index?.version};});
  known=true;return result;
 };
}
// Direction-independent planning only: a conservative bound on possible
// projected pixels per original texel. This is NOT a draw certificate.
// The exact per-view derivative check remains mandatory for every tail draw.
export function regionalMipCandidate(depth,camera,w,h,iw,ih,level,anisotropy=1,anchor=null,radius=0){
 if(!camera?.isPerspectiveCamera||!(w>0&&h>0&&iw>0&&ih>0)||camera.view?.enabled||camera.filmOffset!==0)return false;
 camera.updateWorldMatrix(true,false);const eye=anchor||new T.Vector3().setFromMatrixPosition(camera.matrixWorld),projection=camera.projectionMatrix.elements;
 const fx=Math.abs(projection[0])*w/2,fy=Math.abs(projection[5])*h/2;
 if(!(fx>0&&fy>0))return false;
 const tanX=(w/2+4)/fx,tanY=(h/2+4)/fy,angular=1+tanX*tanX+tanY*tanY;
 const sphere=new T.Sphere(),a=new T.Vector3(),b=new T.Vector3();
 let tested=false;
 for(const part of [depth.front,depth.back,depth.side]){
  if(!part?.visible)continue;
  const g=part.geometry,p=g?.attributes?.position,uv=g?.attributes?.uv,index=g?.index;
  if(!p||!uv||p.count!==uv.count)return false;
  if(!g.boundingSphere)g.computeBoundingSphere();if(!g.boundingSphere)return false;
  part.updateWorldMatrix(true,false);sphere.copy(g.boundingSphere).applyMatrix4(part.matrixWorld);
  const nearest=eye.distanceTo(sphere.center)-sphere.radius-Math.max(0,radius);
  if(!(nearest>Math.max(camera.near*Math.sqrt(angular)*2,0)))return false;
  // Bound the screen derivative along at least one authored UV edge per
  // triangle. Additional safety factor covers derivative lanes; uncertain
  // triangles simply keep their full chain in the planned working set.
  const pixelsPerMetre=Math.max(fx,fy)*angular/nearest;
  for(let i=0,n=index?index.count:p.count;i+2<n;i+=3){
   let best=0;
   for(let j=0;j<3;j++){
    const u=index?index.getX(i+j):i+j,v=index?index.getX(i+(j+1)%3):i+(j+1)%3;
    a.fromBufferAttribute(p,u).applyMatrix4(part.matrixWorld);b.fromBufferAttribute(p,v).applyMatrix4(part.matrixWorld);
    const metres=a.distanceTo(b),texels=Math.max(Math.abs(uv.getX(u)-uv.getX(v))*iw,Math.abs(uv.getY(u)-uv.getY(v))*ih);
    if(metres>0)best=Math.max(best,texels/(metres*pixelsPerMetre*2));
   }
   if(best<2**(level+1)*Math.max(1,anisotropy))return false;
   tested=true;
  }
 }
 return tested;
}

// Reuse a region estimate across yaw changes with identical spatial envelope,
// projection and geometry. Only used for planning/eviction ranking.
export function createRegionalMipSnapshot(depth,iw,ih,level,anisotropy=1){
 const lastEye=new T.Vector3(),lastProjection=new T.Matrix4(),matrices=[new T.Matrix4(),new T.Matrix4(),new T.Matrix4()];
 let known=false,result=false,lastW=0,lastH=0,lastRadius=0,parts=[];
 return (camera,w,h,anchor=null,radius=0)=>{
  if(!camera)return false;camera.updateWorldMatrix(true,false);
  const eye=anchor||new T.Vector3().setFromMatrixPosition(camera.matrixWorld),current=[depth.front,depth.back,depth.side];
  let same=known&&lastEye.equals(eye)&&lastProjection.equals(camera.projectionMatrix)&&lastW===w&&lastH===h&&lastRadius===radius;
  for(let i=0;i<3;i++){const p=current[i];p?.updateWorldMatrix(true,false);const g=p?.geometry,v=g?.attributes?.position,u=g?.attributes?.uv,k=g?.index,old=parts[i];if(!old||old.p!==p||old.visible!==p?.visible||old.g!==g||old.v!==v||old.vv!==v?.version||old.u!==u||old.uv!==u?.version||old.k!==k||old.kv!==k?.version||p&&!matrices[i].equals(p.matrixWorld))same=false;}
  if(same)return result;
  result=regionalMipCandidate(depth,camera,w,h,iw,ih,level,anisotropy,eye,radius);
  lastEye.copy(eye);lastProjection.copy(camera.projectionMatrix);lastW=w;lastH=h;lastRadius=radius;known=true;
  parts=current.map((p,i)=>{const g=p?.geometry,v=g?.attributes?.position,u=g?.attributes?.uv,k=g?.index;if(p)matrices[i].copy(p.matrixWorld);return {p,visible:p?.visible,g,v,vv:v?.version,u,uv:u?.version,k,kv:k?.version};});
  return result;
 };
}

// A large, thin artwork's sphere may intersect the viewport even when its
// entire oriented box is outside. Prove separation against an actual camera
// plane, using an outward precision guard; uncertain geometry fails open.
// Only the unchanged flat artwork shader is eligible, never deformed meshes.
export function artworkPartMayDraw(part,frustum,sphereHit=undefined){
 if(!part?.visible||part.material?.visible===false)return false;
 if(part.frustumCulled===false||!frustum?.planes)return true;
 if(!(sphereHit??frustum.intersectsObject(part)))return false;
 const g=part.geometry,m=part.material;
 if(!part.isMesh||part.isSkinnedMesh||part.isInstancedMesh||!m?.isMeshBasicMaterial||!m.userData?.flatArtwork||g?.morphAttributes?.position?.length||!g?.attributes?.position)return true;
 if(!g.boundingBox)g.computeBoundingBox();
 const box=g.boundingBox,e=part.matrixWorld.elements;
 if(!box||box.isEmpty())return true;
 const x=(box.min.x+box.max.x)*.5,y=(box.min.y+box.max.y)*.5,z=(box.min.z+box.max.z)*.5;
 const a=(box.max.x-box.min.x)*.5,b=(box.max.y-box.min.y)*.5,c=(box.max.z-box.min.z)*.5;
 const wx=e[0]*x+e[4]*y+e[8]*z+e[12],wy=e[1]*x+e[5]*y+e[9]*z+e[13],wz=e[2]*x+e[6]*y+e[10]*z+e[14];
 for(const {normal:n,constant:k} of frustum.planes){
  const extent=a*Math.abs(n.x*e[0]+n.y*e[1]+n.z*e[2])+b*Math.abs(n.x*e[4]+n.y*e[5]+n.z*e[6])+c*Math.abs(n.x*e[8]+n.y*e[9]+n.z*e[10]);
  const distance=n.x*wx+n.y*wy+n.z*wz+k;
  // Float32 world/projection arithmetic can differ at the viewport edge.
  // Include transformed component magnitudes, even when they cancel.
  const magnitude=Math.abs(wx)+Math.abs(wy)+Math.abs(wz)+Math.abs(k)+
   (Math.abs(e[0])+Math.abs(e[1])+Math.abs(e[2]))*(Math.abs(x)+a)+
   (Math.abs(e[4])+Math.abs(e[5])+Math.abs(e[6]))*(Math.abs(y)+b)+
   (Math.abs(e[8])+Math.abs(e[9])+Math.abs(e[10]))*(Math.abs(z)+c)+
   Math.abs(e[12])+Math.abs(e[13])+Math.abs(e[14])+extent+1;
  if(Number.isFinite(distance)&&Number.isFinite(magnitude)&&distance+extent < -magnitude*1e-5)return false;
 }
 return true;
}
export function artworkDepthMayDraw(root,depth,frustum){
 if(!depth||!frustum)return true;
 root.updateWorldMatrix(true,false);
 for(const part of [depth.front,depth.back,depth.side]){
  if(!part?.visible)continue;
  part.updateWorldMatrix(part.parent!==root,false);
  if(artworkPartMayDraw(part,frustum))return true;
 }
 return false;
}

// One synchronous classification; no stale frame cache.
// 0 = no sphere hit; 1 = sphere-only hit (no draw); 2 = possible draw.
export function classifyArtworkDepth(root,depth,frustum){
 if(!depth||!frustum)return 0;
 root.updateWorldMatrix(true,false);
 let sphere=false,draw=false;
 for(let i=0;i<3;i++){
  const part=i===0?depth.front:i===1?depth.back:depth.side;
  if(!part?.visible)continue;
  part.updateWorldMatrix(part.parent!==root,false);
  const hit=frustum.intersectsObject(part);sphere||=hit;
  if(!draw)draw=artworkPartMayDraw(part,frustum,hit);
  if(sphere&&draw)return 2;
 }
 return sphere?1:0;
}
