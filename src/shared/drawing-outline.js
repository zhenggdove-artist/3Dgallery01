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
