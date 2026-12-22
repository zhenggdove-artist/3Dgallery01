import {wingContours} from '../shared/custom-wings.js';
// Compact, replayable 2-D wing artwork shared by GM editor and 3-D texture.
// Coordinates are normalized [0..1] so browser zoom/pan never alter the art.
const DEFAULT_OUTLINE=[[.07,.58],[.11,.36],[.19,.2],[.34,.09],[.57,.04],[.75,.08],[.89,.17],[.94,.31],[.88,.43],[.78,.48],[.91,.59],[.84,.7],[.76,.73],[.85,.97],[.72,.86],[.64,.76],[.52,.84],[.42,.79],[.30,.85],[.17,.75]];
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export function presetWingOutline(shape='swallowtail'){
 if(shape==='rounded')return DEFAULT_OUTLINE.map(([x,y])=>[clamp(.5+(x-.5)*.91,0,1),clamp(.5+(y-.5)*.8,0,1)]);
 if(shape==='moth')return DEFAULT_OUTLINE.map(([x,y])=>[x,clamp(y*.84+.08,0,1)]);
 if(shape==='longtail')return DEFAULT_OUTLINE.map(([x,y])=>[x,y>.7?Math.min(1,y*1.11):y]);
 return DEFAULT_OUTLINE.map(p=>[...p]);
}
function pathFor(c,points,w,h,sx,sy,append=false,close=true){
 if(!points||points.length<(close?3:2))return false;
 if(!append)c.beginPath();
 points.forEach(([x,y],i)=>{
  const px=(.5+(x-.5)*sx)*w,py=(.5+(y-.5)*sy)*h;
  if(i===0)c.moveTo(px,py);else c.lineTo(px,py);
 });if(close)c.closePath();return true;
}
function pencilStamp(c,x,y,r,color,material,opacity){
 c.globalAlpha=opacity;
 if(material==='airbrush'||material==='watercolor'){
  const gradient=c.createRadialGradient(x,y,.1,x,y,r*2.5);
  gradient.addColorStop(0,color);
  gradient.addColorStop(material==='airbrush'?.27:.36,color+'55');
  gradient.addColorStop(1,color+'00');
  c.fillStyle=gradient;c.beginPath();c.arc(x,y,r*2.5,0,7);c.fill();
 }else if(material==='chalk'){
  c.fillStyle=color;
  for(let i=0;i<7;i++){
   const angle=i*2.3999+ x*.01+y*.03,amount=r*(i%4)/4;
   c.beginPath();c.arc(x+Math.cos(angle)*amount,y+Math.sin(angle)*amount,Math.max(.5,r*.25),0,7);c.fill();
  }
 }else if(material==='metallic'){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,7);c.fill();
  c.fillStyle='#ffffff88';c.beginPath();c.arc(x-r*.24,y-r*.27,Math.max(.5,r*.27),0,7);c.fill();
 }else{
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,7);c.fill();
 }
}
function strokeOn(c,s,w,h,start=0){
 const points=s.points||[];if(!points.length)return;
 const r=clamp(s.size||4,1,90)/2,step=Math.max(1,r*.43);
 const color=s.tool==='eraser'?'#000000':s.color||'#171717',material=s.material||'ink',opacity=clamp(s.opacity??1,.05,1);
 const reflections=[[false,false]];
 if(s.mirrorX)reflections.push([true,false]);
 if(s.mirrorY)reflections.push([false,true]);
 if(s.mirrorX&&s.mirrorY)reflections.push([true,true]);
 for(const [mx,my] of reflections){
  c.save();
  if(s.tool==='eraser')c.globalCompositeOperation='destination-out';
  // Plain ink and erasers use a constant style for every dab. Set the
  // context once, preserving exactly the original dab positions/compositing.
  const plain=material==='ink';
  if(plain){c.globalAlpha=opacity;c.fillStyle=color;}
  const stamp=plain?(x,y)=>{c.beginPath();c.arc(x,y,r,0,7);c.fill();}:(x,y)=>pencilStamp(c,x,y,r,color,material,opacity);
  let hasPrev=start>0,px=0,py=0;
  if(hasPrev){const [u,v]=points[start-1];px=(mx?1-u:u)*w;py=(my?1-v:v)*h;}
  for(let i=start;i<points.length;i++){
   const [u,v]=points[i];
   const x=(mx?1-u:u)*w,y=(my?1-v:v)*h;
   if(hasPrev){
    const dx=x-px,dy=y-py,count=Math.min(500,Math.ceil(Math.hypot(dx,dy)/step));
    for(let j=1;j<=count;j++){
     const t=j/count;stamp(px+dx*t,py+dy*t);
    }
   }else stamp(x,y);
   px=x;py=y;hasPrev=true;
  }
  c.restore();
 }
}
function wingShapes(item){
 const legacy=item.shape==='freehand'?null:presetWingOutline(item.shape);
 const contours=wingContours(item);
 return contours.length?contours:(legacy?[{points:legacy,color:'#26242a',size:8}]:[]);
}
function transformWing(ctx,item,w,h){
 const sx=clamp(Number(item.scaleX)||1,.35,2),sy=clamp(Number(item.scaleY)||1,.35,2);
 ctx.translate(w*(.5+(Number(item.offsetX)||0)),h*(.5+(Number(item.offsetY)||0)));ctx.scale(sx,sy);ctx.translate(-w/2,-h/2);
}
function bodyPath(ctx,shapes,w,h){
 // A nonzero union needs consistent winding for independent contours.
 const oriented=points=>{let area=0;for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];area+=a[0]*b[1]-b[0]*a[1];}return area<0?[...points].reverse():points;};
 ctx.beginPath();for(const contour of shapes)if(contour.closed!==false)pathFor(ctx,oriented(contour.fillStart?contour.points.slice(contour.fillStart):contour.points),w,h,1,1,true);
}
function paintBorders(ctx,shapes,w,h){
 ctx.lineJoin='round';ctx.lineCap='round';
 for(const contour of shapes){pathFor(ctx,contour.points,w,h,1,1,false,contour.closed===undefined);ctx.strokeStyle=contour.color;ctx.lineWidth=contour.size;ctx.stroke();}
}
export function renderPaintedWing(canvas,item){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 ctx.clearRect(0,0,w,h);
 const shapes=wingShapes(item);
 ctx.save();transformWing(ctx,item,w,h);
 if(!shapes.length){ctx.restore();return canvas;}
 if(shapes.some(contour=>contour.closed!==false)){
  bodyPath(ctx,shapes,w,h);ctx.fillStyle=item.color||'#e3cbb5';ctx.fill();
  ctx.save();ctx.clip();
  for(const stroke of item.strokes||[])strokeOn(ctx,stroke,w,h);
  ctx.restore();
 }
 paintBorders(ctx,shapes,w,h);ctx.restore();return canvas;
}
// Editor-only retained raster: ink/eraser affect the clipped body, never the
// topmost outline. Replay is required only after a structural edit or undo.
export function createWingEditorSurface(canvas){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 const body=document.createElement('canvas');body.width=w;body.height=h;
 const bc=body.getContext('2d');
 let clipped=false,shapes=[],art=null,borders=[];
 function reset(){
  if(clipped){bc.restore();clipped=false;}
  bc.clearRect(0,0,w,h);
 }
 return {
  rebuild(item){
   reset();art=item;shapes=wingShapes(item);
   borders=shapes.map(contour=>{
    const path=new Path2D();
    pathFor(path,contour.points,w,h,1,1,true,contour.closed===undefined);
    return {path,color:contour.color,size:contour.size};
   });
   if(!shapes.some(contour=>contour.closed!==false))return;
   bc.save();clipped=true;transformWing(bc,item,w,h);
   bodyPath(bc,shapes,w,h);bc.fillStyle=item.color||'#e3cbb5';bc.fill();bc.clip();
   for(const stroke of item.strokes||[])strokeOn(bc,stroke,w,h);
  },
  append(stroke,from){
   if(clipped&&from<stroke.points.length)strokeOn(bc,stroke,w,h,from);
  },
  present(){
   ctx.clearRect(0,0,w,h);ctx.drawImage(body,0,0);
   if(borders.length){
    ctx.save();transformWing(ctx,art,w,h);ctx.lineJoin='round';ctx.lineCap='round';
    for(const {path,color,size} of borders){ctx.strokeStyle=color;ctx.lineWidth=size;ctx.stroke(path);}
    ctx.restore();
   }
  },
  dispose(){reset();body.width=body.height=0;art=null;shapes=[];borders=[];}
 };
}
export function paintedWingCanvas(item){
 const c=document.createElement('canvas');c.width=768;c.height=640;
 return renderPaintedWing(c,item);
}
