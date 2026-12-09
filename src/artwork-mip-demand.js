import * as T from 'three';
// A conservative bound on the actual perspective-correct UV derivative,
// not a distance/quality heuristic. The GPU's 2x2 derivative helper lanes
// may extend outside a triangle; bound both endpoints with a 2px guard.
// For uncertain clipping, degeneracy, precision, or an unmapped face use L0.
const transform=new T.Matrix4(),clip=new T.Vector4();
const corners=new Float64Array(15);
function componentMin(a,b,c,pad){
 const lo=Math.min(a,b,c)-pad,hi=Math.max(a,b,c)+pad;
 return lo>0?lo:hi<0?-hi:0;
}
export function triangleMipLowerBound(v,guard=2){
 // Interleaved projected x, y, reciprocal clip w, u*width/w, v*height/w.
 const [x0,y0,q0,u0,v0,x1,y1,q1,u1,v1,x2,y2,q2,u2,v2]=v;
 const ax=x1-x0,ay=y1-y0,bx=x2-x0,by=y2-y0,det=ax*by-ay*bx;
 if(!Number.isFinite(det)||Math.abs(det)<1e-7)return 0;
 const qx=((q1-q0)*by-(q2-q0)*ay)/det,qy=(ax*(q2-q0)-bx*(q1-q0))/det;
 const ux=((u1-u0)*by-(u2-u0)*ay)/det,uy=(ax*(u2-u0)-bx*(u1-u0))/det;
 const vx=((v1-v0)*by-(v2-v0)*ay)/det,vy=(ax*(v2-v0)-bx*(v1-v0))/det;
 const qpad=guard*(Math.abs(qx)+Math.abs(qy)),maxQ=Math.max(q0,q1,q2)+qpad;
 if(Math.min(q0,q1,q2)-qpad<=0||!Number.isFinite(maxQ))return 0;
 const uxPad=guard*Math.abs(ux*qy-uy*qx),vxPad=guard*Math.abs(vx*qy-vy*qx);
 const uX=componentMin(ux*q0-u0*qx,ux*q1-u1*qx,ux*q2-u2*qx,uxPad);
 const vX=componentMin(vx*q0-v0*qx,vx*q1-v1*qx,vx*q2-v2*qx,vxPad);
 const uY=componentMin(uy*q0-u0*qy,uy*q1-u1*qy,uy*q2-u2*qy,uxPad);
 const vY=componentMin(vy*q0-v0*qy,vy*q1-v1*qy,vy*q2-v2*qy,vxPad);
 const bound=Math.max(uX,vX,uY,vY)/(maxQ*maxQ);
 return Number.isFinite(bound)?bound:0;
}
function outside(v,width,height){
 return (v[0]<-2&&v[5]<-2&&v[10]<-2)||(v[0]>width+2&&v[5]>width+2&&v[10]>width+2)||
 (v[1]<-2&&v[6]<-2&&v[11]<-2)||(v[1]>height+2&&v[6]>height+2&&v[11]>height+2);
}
export function nativeMipDemand(depth,view,screenWidth,screenHeight,imageWidth,imageHeight,level=2){
 if(!depth||!view?.matrix||!(screenWidth>0&&screenHeight>0&&imageWidth>0&&imageHeight>0))return false;
 // Twice the minimum hardware footprint, deliberately conservative for
 // implicit-vs-explicit derivative approximation and float precision.
 const required=2**(level+1);let tested=false;
 for(const part of [depth.front,depth.back,depth.side]){
  if(!part?.visible)continue;
  part.updateWorldMatrix(true,false);
  if(view.frustum&&!view.frustum.intersectsObject(part))continue;
  const g=part.geometry,p=g?.attributes?.position,uv=g?.attributes?.uv,index=g?.index;
  if(!p||!uv||p.count!==uv.count)return false;
  transform.multiplyMatrices(view.matrix,part.matrixWorld);
  const count=index?index.count:p.count;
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
   if(bad)return false;
   if(outside(corners,screenWidth,screenHeight))continue;
   const det=(corners[5]-corners[0])*(corners[11]-corners[1])-(corners[6]-corners[1])*(corners[10]-corners[0]);
   // Do not assume a negative scale or backface orientation is harmless.
   // Only exact degeneracy has no rasterized area; uncertain near-edge
   // triangles must use the full texture.
   if(det===0)continue;
   tested=true;
   if(triangleMipLowerBound(corners)<required)return false;
  }
 }
 return tested;
}
