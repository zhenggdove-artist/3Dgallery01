// Legacy callers can still test overlap between two brush endpoints.
export function drawingOutlineEndsMeet(dx,dy,brushWidth){
 const tolerance=Math.max(1,brushWidth);
 return dx*dx+dy*dy<=tolerance*tolerance;
}
// At release, find the closest contact with an earlier part of this stroke.
// The authored border stays open; only the enclosed suffix becomes a face.
export function drawingOutlineJoin(count,pointAt,brushWidth,scaleX=1,scaleY=1){
 if(count<3)return null;
 const last=pointAt(count-1),x=last[0]*scaleX,y=last[1]*scaleY;
 const width=Math.max(1,brushWidth);
 let [bx,by]=pointAt(count-2);bx=bx*scaleX-x;by=by*scaleY-y;
 let length=Math.hypot(bx,by),area=0,best=null,bestDistance=width*width;
 for(let i=count-3;i>=0;i--){
  let [ax,ay]=pointAt(i);ax=ax*scaleX-x;ay=ay*scaleY-y;
  const dx=bx-ax,dy=by-ay,sq=dx*dx+dy*dy,cross=ax*by-ay*bx;
  if(sq){
   const t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/sq));
   const jx=ax+t*dx,jy=ay+t*dy,dist=jx*jx+jy*jy;
   // Ignore the immediate trailing ink and straight retraces: they enclose no face.
   if(dist<=bestDistance&&Math.abs(area+(1-t)*cross)>.5&&length+(1-t)*Math.sqrt(sq)>Math.max(2,width*2)){
    bestDistance=dist;best={segment:i,x:(jx+x)/scaleX,y:(jy+y)/scaleY};
   }
  }
  length+=Math.sqrt(sq);area+=cross;bx=ax;by=ay;
 }
 return best;
}
// Keep native keyboard/a11y behavior, but let touch and pen drag the whole
// track even inside an editor with horizontal gesture handling.
export function bindDrawingWidthSlider(input){
 input.style.touchAction='none';
 let active=null;
 const update=e=>{
  if(e.pointerId!==active?.id)return;
  const {left,width}=active.rect,edge=Math.min(8,width*.12);
  const f=Math.min(1,Math.max(0,(e.clientX-left-edge)/Math.max(1,width-2*edge)));
  const min=Number(input.min),max=Number(input.max),value=Math.round(min+(max-min)*f);
  if(value===input.valueAsNumber)return;
  input.value=String(value);
  input.dispatchEvent(new Event('input',{bubbles:true}));
 };
 input.addEventListener('pointerdown',e=>{
  if(active||e.button!==0)return;
  e.preventDefault();
  input.focus({preventScroll:true});
  active={id:e.pointerId,rect:input.getBoundingClientRect()};
  try{input.setPointerCapture(e.pointerId);}catch{}
  update(e);
 });
 input.addEventListener('pointermove',update);
 input.addEventListener('pointerup',e=>{if(e.pointerId===active?.id){update(e);active=null;}});
 const reset=e=>{if(e.pointerId===active?.id)active=null;};
 input.addEventListener('pointercancel',reset);
 input.addEventListener('lostpointercapture',reset);
}

// A filled face is a connected region of transparent pixels which can no
// longer reach the outside. Ink is four-connected for this purpose (diagonal
// strokes must not leak through a single corner). No chord is ever added.
export function outlineExterior(rgba,w,h){
 const n=w*h,seen=new Uint8Array(n),queue=new Int32Array(n);
 let head=0,end=0;
 const push=i=>{if(!seen[i]&&rgba[i*4+3]<96){seen[i]=1;queue[end++]=i;}};
 for(let x=0;x<w;x++){push(x);push((h-1)*w+x);}
 for(let y=1;y<h-1;y++){push(y*w);push(y*w+w-1);}
 while(head<end){
  const i=queue[head++],x=i%w;
  if(x)push(i-1);if(x<w-1)push(i+1);
  if(i>=w)push(i-w);if(i<n-w)push(i+w);
 }
 return seen;
}
// Only faces closed by this stroke are filled. Old unfilled closed shapes
// don't suddenly acquire a fill when an unrelated stroke is drawn.
export function newlyClosedOutline(before,after,w,h){
 const outside=outlineExterior(after,w,h),inside=new Uint8Array(w*h);
 let count=0;
 for(let i=0;i<inside.length;i++)if(before[i]&&!outside[i]&&after[4*i+3]<96){inside[i]=1;count++;}
 return {inside,count};
}
export function outlineFillMask(ctx,inside,w,h,color='#000000'){
 const c=ctx.createImageData(w,h),rgb=color.match(/\w\w/g)?.map(x=>parseInt(x,16))||[0,0,0];
 for(let i=0;i<inside.length;i++)if(inside[i]){
  const k=i*4;c.data[k]=rgb[0];c.data[k+1]=rgb[1];c.data[k+2]=rgb[2];c.data[k+3]=255;
 }
 const scratch=document.createElement('canvas');scratch.width=w;scratch.height=h;
 scratch.getContext('2d').putImageData(c,0,0);
 ctx.save();ctx.globalCompositeOperation='source-over';ctx.drawImage(scratch,0,0);ctx.restore();
 scratch.width=scratch.height=0;
}
// Square dilation in linear time. Used only for the optional hidden-line
// mode to preserve unrelated open tails, regardless of brush width.
export function outlineNearMask(mask,w,h,radius){
 const tmp=new Uint8Array(w*h),out=new Uint8Array(w*h);
 for(let y=0;y<h;y++){
  const row=y*w;let n=0;
  for(let x=0;x<=Math.min(radius,w-1);x++)n+=mask[row+x];
  for(let x=0;x<w;x++){tmp[row+x]=n>0;if(x-radius>=0)n-=mask[row+x-radius];if(x+radius+1<w)n+=mask[row+x+radius+1];}
 }
 for(let x=0;x<w;x++){
  let n=0;for(let y=0;y<=Math.min(radius,h-1);y++)n+=tmp[y*w+x];
  for(let y=0;y<h;y++){out[y*w+x]=n>0;if(y-radius>=0)n-=tmp[(y-radius)*w+x];if(y+radius+1<h)n+=tmp[(y+radius+1)*w+x];}
 }
 return out;
}
