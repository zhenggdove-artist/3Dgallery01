import {MASK_SIZE,MASK_MAX_LAYERS} from '../shared/painted-headgear.js';
import {staticPaintTexture} from '../paint-texture-source.js';
import {acquireRootTexture} from '../shared-render-resources.js';
// Same projected frontal convention as the existing Trump mask: +Z forward,
// narrow chin/forehead, rounded cheeks, sculpted nose and recessed eyes.
export function paintedMaskGeometry(T){
 const rows=[[-.60,.02,.53],[-.52,.26,.63],[-.36,.46,.67],[-.15,.54,.66],[.04,.55,.62],[.24,.49,.58],[.46,.48,.53],[.65,.38,.45],[.76,.02,.41]];
 const N=40,M=40,p=[],uv=[],indices=[];
 for(let j=0;j<=M;j++){
  const v=j/M*(rows.length-1),i=Math.min(rows.length-2,Math.floor(v)),f=v-i;
  const a=rows[i],b=rows[i+1],y=a[0]+(b[0]-a[0])*f,w=a[1]+(b[1]-a[1])*f,z=a[2]+(b[2]-a[2])*f;
  for(let k=0;k<=N;k++){
   const angle=-Math.PI/2+Math.PI*k/N,x=w*Math.sin(angle);
   const g=(cx,cy,sx,sy)=>Math.exp(-(((x-cx)/sx)**2+((y-cy)/sy)**2));
   const depth=.22+(z-.22)*Math.cos(angle)+.055*g(Math.sign(x)*.32,.03,.16,.18)-.045*g(Math.sign(x)*.20,.25,.13,.12)+.075*g(0,.11,.095,.24)+.105*g(0,-.035,.12,.095)+.035*g(0,-.19,.23,.12)+.06*g(0,-.43,.25,.13);
   p.push(x,y,depth);uv.push(.5+x/1.12,(y+.60)/1.36);
   if(j&&k){const n=j*(N+1)+k;indices.push(n-N-2,n-N-1,n,n-N-2,n,n-1);}
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
}
export function drawMaskStroke(ctx,s,w=MASK_SIZE,h=MASK_SIZE){
 const points=s.points;if(!points?.length)return;
 ctx.save();ctx.globalCompositeOperation=s.tool==='eraser'?'destination-out':'source-over';ctx.globalAlpha=s.opacity;ctx.strokeStyle=ctx.fillStyle=s.color;ctx.lineWidth=s.size*w/MASK_SIZE;ctx.lineCap=ctx.lineJoin='round';ctx.beginPath();
 ctx.moveTo(points[0][0]*w,points[0][1]*h);
 if(points.length===1){ctx.arc(points[0][0]*w,points[0][1]*h,ctx.lineWidth/2,0,Math.PI*2);ctx.fill();}
 else {for(const [x,y] of points.slice(1))ctx.lineTo(x*w,y*h);ctx.stroke();}
 ctx.restore();
}
export function renderMaskCanvas(canvas,strokes,white=true){
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Mask drawing unavailable');
 const w=canvas.width,h=canvas.height;
 ctx.clearRect(0,0,w,h);if(white){ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);}
 // Legacy masks follow exactly the original single-canvas path. Layered
 // masks require one temporary 2D surface at texture creation/explicit save only.
 if(!strokes.some(s=>s.layer>0)){for(const stroke of strokes)drawMaskStroke(ctx,stroke,w,h);return;}
 const top=Math.min(MASK_MAX_LAYERS-1,Math.max(...strokes.map(s=>s.layer||0)));
 for(const s of strokes)if(!s.layer)drawMaskStroke(ctx,s,w,h);
 const plane=document.createElement('canvas');plane.width=w;plane.height=h;
 try{
  const pc=plane.getContext('2d');if(!pc)throw Error('Mask layer unavailable');
  for(let i=1;i<=top;i++){
   pc.clearRect(0,0,w,h);
   for(const s of strokes)if(s.layer===i)drawMaskStroke(pc,s,w,h);
   ctx.drawImage(plane,0,0);
  }
 }finally{plane.width=plane.height=0;}
}
export function attachPaintedMaskSurface(T,root,item,mats){
 const material=new T.MeshStandardMaterial({color:0xffffff,roughness:.83,metalness:0,side:T.DoubleSide,transparent:true,alphaTest:.03});mats.push(material);
 if(typeof document!=='undefined'){
  material.map=acquireRootTexture(root,'painted-mask:'+JSON.stringify([item.id,item.createdAt,item.strokes]),()=>{
   const canvas=document.createElement('canvas');canvas.width=canvas.height=MASK_SIZE;renderMaskCanvas(canvas,item.strokes||[]);const tex=staticPaintTexture(T,canvas);tex.colorSpace=T.SRGBColorSpace;return tex;
  });
 }
 root.add(new T.Mesh(paintedMaskGeometry(T),material));
}
