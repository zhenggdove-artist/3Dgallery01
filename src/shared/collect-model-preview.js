// A bounded CPU-only projection of actual model geometry. No renderer, texture
// decode, animation evaluation, canvas allocation or GPU context is needed.
export const MODEL_TRIANGLE_LIMIT=2400;
export function modelPreviewTriangles(meshes,limit=MODEL_TRIANGLE_LIMIT){
 const total=meshes.reduce((n,m)=>n+Math.floor(m.count/3),0),step=Math.max(1,Math.ceil(total/limit)),out=[];
 let cursor=0;
 for(const m of meshes){
  const n=Math.floor(m.count/3),first=(step-cursor%step)%step;
  for(let i=first;i<n&&out.length<limit;i+=step){
   const a=m.point(i*3),b=m.point(i*3+1),c=m.point(i*3+2);
   if(![...a,...b,...c].every(Number.isFinite))continue;
   out.push({a,b,c,color:m.color||[.7,.7,.7]});
  }
  cursor+=n;
 }
 return out;
}
export function modelPreviewPixels(triangles,size=96){
 if(!triangles.length)return null;
 const pixels=new Uint8ClampedArray(size*size*4);for(let i=0;i<pixels.length;i+=4){pixels[i]=222;pixels[i+1]=222;pixels[i+2]=222;pixels[i+3]=255;}
 const project=([x,y,z])=>[.866*x-.5*z,-.25*x-.866*y-.433*z,.433*x-.5*y+.75*z];
 const projected=triangles.map(t=>{const a=project(t.a),b=project(t.b),c=project(t.c),u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]),normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...normal)||1;const shade=.5+.5*Math.abs((normal[0]*.35-normal[1]*.5+normal[2]*.79)/length);return {a,b,c,z:(a[2]+b[2]+c[2])/3,color:t.color.map(x=>Math.round(255*Math.min(1,Math.max(0,x))*shade))};});
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 for(const t of projected)for(const p of [t.a,t.b,t.c]){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1]);}
 const s=(size-10)/Math.max(maxX-minX,maxY-minY,1e-8),cx=(minX+maxX)/2,cy=(minY+maxY)/2;
 const xy=p=>[(p[0]-cx)*s+size/2,(p[1]-cy)*s+size/2];
 // Sort only the sampled faces; z-buffer is bounded to the 96px thumbnail.
 const depth=new Float32Array(size*size).fill(-Infinity);
 for(const t of projected){
  const a=xy(t.a),b=xy(t.b),c=xy(t.c),area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);if(Math.abs(area)<1e-8)continue;
  const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(size-1,Math.ceil(Math.max(a[0],b[0],c[0]))),y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(size-1,Math.ceil(Math.max(a[1],b[1],c[1])));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const px=x+.5,py=y+.5,u=((b[0]-px)*(c[1]-py)-(b[1]-py)*(c[0]-px))/area,v=((c[0]-px)*(a[1]-py)-(c[1]-py)*(a[0]-px))/area,w=1-u-v;
   if(u<0||v<0||w<0)continue;const z=u*t.a[2]+v*t.b[2]+w*t.c[2],i=y*size+x;if(z<depth[i])continue;depth[i]=z;pixels.set(t.color,i*4);
  }
 }
 return {width:size,height:size,pixels};
}
