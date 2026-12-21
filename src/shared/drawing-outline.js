// Endpoints close the face when their round brush caps really touch.
// Thin lines still require an accurate return; no visible bridge is drawn.
export function drawingOutlineEndsMeet(dx,dy,brushWidth){
 const tolerance=Math.max(1,brushWidth);
 return dx*dx+dy*dy<=tolerance*tolerance;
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
