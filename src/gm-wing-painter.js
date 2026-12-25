import {bindDrawingNameValidation} from './action-feedback.js';
import {reviewConsentMarkup,reviewThumbnail} from './ai-art-review-client.js';
import {uiLanguage,drawingUiMessage} from './ui-language.js';
import {drawingOutlineJoin,bindDrawingWidthSlider} from './shared/drawing-outline.js';
import {viewScale,viewClientX,viewClientY,previewLocalRect} from './gm-mobile-preview.js';
import {createWingEditorSurface,renderPaintedWing} from './reletter/painted-wing-art.js';
import {normalizePaintedWing,wingContours,MAX_WING_CONTOURS,MAX_WING_STROKE_POINTS} from './shared/custom-wings.js';

// GM-only atelier. Each paint operation is stored in normalized image space.
// Undo snapshots are bounded, so mobile Safari does not retain huge bitmaps.
const safe=(v)=>String(v||'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','"':'&quot;'}[ch]));
const copy=x=>structuredClone(x);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
// Retain the characteristic silhouette of a freehand contour without
// sending thousands of pointer samples to the durable room.
export function simplifyFreehandOutline(points,maxPoints=96){
 if(!Array.isArray(points)||points.length<=maxPoints)return points.map(p=>[...p]);
 const keep=new Set([0,points.length-1]),segments=[[0,points.length-1]];
 const deviation=(p,a,b)=>{
  const dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy;
  const t=len?clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/len,0,1):0;
  return (p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dy)**2;
 };
 while(keep.size<maxPoints){
  let best=-1,bestScore=-1,bestSegment=-1;
  for(let j=0;j<segments.length;j++){
   const [from,to]=segments[j];if(to-from<=1)continue;
   for(let i=from+1;i<to;i++){
    const score=deviation(points[i],points[from],points[to]);
    if(score>bestScore){bestScore=score;best=i;bestSegment=j;}
   }
  }
  if(best<0)break;
  const [from,to]=segments.splice(bestSegment,1)[0];
  segments.push([from,best],[best,to]);keep.add(best);
 }
 return [...keep].sort((a,b)=>a-b).map(i=>[...points[i]]);
}
// Bounds and handles are in normalized canvas space, independent of CSS size.
export function wingBounds(art){
 const pts=wingContours(art).flatMap(c=>c.tracePoints||c.points),xs=pts.map(q=>.5+(art.offsetX||0)+(q[0]-.5)*(art.scaleX||1)),ys=pts.map(q=>.5+(art.offsetY||0)+(q[1]-.5)*(art.scaleY||1));
 return {left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
}
export function wingHandles(b){
 const mx=(b.left+b.right)/2,my=(b.top+b.bottom)/2;
 return [[-1,-1,b.left,b.top],[0,-1,mx,b.top],[1,-1,b.right,b.top],[-1,0,b.left,my],[1,0,b.right,my],[-1,1,b.left,b.bottom],[0,1,mx,b.bottom],[1,1,b.right,b.bottom]].map(([hx,hy,x,y])=>({hx,hy,x,y}));
}
export function wingScaleFromDrag(art,b,h,start,point){
 const sx=art.scaleX||1,sy=art.scaleY||1,ox=art.offsetX||0,oy=art.offsetY||0;
 const w=Math.max(.0001,b.right-b.left),height=Math.max(.0001,b.bottom-b.top);
 const ax=h.hx<0?b.right:b.left,ay=h.hy<0?b.bottom:b.top;
 const dx=point[0]-start[0],dy=point[1]-start[1];
 let fx=h.hx?1+dx*h.hx/w:1,fy=h.hy?1+dy*h.hy/height:1;
 const capX=h.hx?Math.max(1,(h.hx<0?ax:1-ax)/w):1,capY=h.hy?Math.max(1,(h.hy<0?ay:1-ay)/height):1;
 if(h.hx&&h.hy){
  const f=1+(dx*h.hx*w+dy*h.hy*height)/(w*w+height*height);
  fx=fy=clamp(f,Math.max(.35/sx,.35/sy),Math.min(2/sx,2/sy,capX,capY));
 }else{
  if(h.hx)fx=clamp(fx,.35/sx,Math.min(2/sx,capX));
  if(h.hy)fy=clamp(fy,.35/sy,Math.min(2/sy,capY));
 }
 return {scaleX:sx*fx,scaleY:sy*fy,offsetX:h.hx?ax+(.5+ox-ax)*fx-.5:ox,offsetY:h.hy?ay+(.5+oy-ay)*fy-.5:oy};
}
// Display-side reflection is reversible and includes offsets, contours and ink.
export function reflectWingArtwork(art,memo=new WeakMap()){
 // History states share immutable contours and strokes. Reflect each unique
 // object/point list only once per side switch, retaining that sharing.
 const once=(value,transform)=>{
  if(!value)return [];
  if(!memo.has(value))memo.set(value,transform(value));
  return memo.get(value);
 };
 const flip=points=>once(points,list=>list.map(([x,y])=>[1-x,y]));
 const flipList=list=>once(list,rows=>rows.map(row=>once(row,r=>({...r,points:flip(r.points),...(r.tracePoints?{tracePoints:flip(r.tracePoints)}:{})}))));
 return {...art,outline:flip(art.outline),...(Array.isArray(art.contours)?{contours:flipList(art.contours)}:{}),strokes:flipList(art.strokes),offsetX:-(art.offsetX||0)};
}
export function pinchWingView(start,mid,distance,baseCenter){
 const zoom=clamp(start.zoom*distance/Math.max(1,start.distance),.65,5);
 const ratio=zoom/start.zoom;
 return {zoom,pan:[mid[0]-baseCenter[0]-(start.mid[0]-baseCenter[0]-start.pan[0])*ratio,mid[1]-baseCenter[1]-(start.mid[1]-baseCenter[1]-start.pan[1])*ratio]};
}
// Rest-pose centerline projected onto the painted wing plane (swallowtailModel).
// This is an editor guide only; wing animation can change the apparent overlap.
export function wingOverlapBoundary(tier,side='left'){
 const left=.5+(.70+(.09-.025*Math.sin(.11))/Math.cos(.11))/(1.7+.09*tier);
 return side==='right'?1-left:left;
}
export function isDrawnWingContourClosed(points,width,height,brushSize){
 return !!drawingOutlineJoin(points.length,i=>points[i],brushSize,width,height);
}
export function finalizeWingOutline(stroke,width,height){
 const authored=stroke.points;
 const join=stroke.fillClosed&&drawingOutlineJoin(authored.length,i=>authored[i],stroke.size,width,height);
 if(!join)return {points:simplifyFreehandOutline(authored,96),closed:false};
 const contact=[join.x,join.y],prefix=authored.slice(0,join.segment+1),loop=[contact,...authored.slice(join.segment+1)];
 if(prefix.at(-1)[0]===contact[0]&&prefix.at(-1)[1]===contact[1])prefix.pop();
 const budget=Math.min(prefix.length+1,Math.max(2,Math.min(32,Math.round(97*prefix.length/authored.length))));
 const before=prefix.length?simplifyFreehandOutline([...prefix,contact],budget).slice(0,-1):[];
 const face=simplifyFreehandOutline(loop,96-before.length);
 return {points:[...before,...face],closed:true,...(before.length?{fillStart:before.length}:{})};
}
export function mountWingPainter(ui,{personal=false,preview=false}={}){
 ui.disposeWingPainter?.();ui.disposeWingPainter=null;
 const english=uiLanguage()!=='zh-Hant',t=(en,zh)=>english?en:zh;
 const admin=ui.isGM();
 if(preview&&!admin)return;
 const isGm=admin&&!personal&&!preview;
 const draftKey=preview?'wingPreviewDraft':isGm?'wingDraft':'wingPersonalDraft';
  if(!preview&&!isGm&&!(ui.world?.profile?.wingDesignCredits>0)){ui.content.textContent=t('No wing painting credit available','沒有可用的自製翅膀權限');return;}
 const design=ui[draftKey]||{
  name:'',tier:4,color:'#ffff00',ability:'glide',shape:'freehand',drawRatePct:1,
  outline:[],contours:[],strokes:[],scaleX:1,scaleY:1,
  impulse:11,gravity:.53,flapMs:300
 };
 design.contours=wingContours(design);ui[draftKey]=design;let tool=design.contours.length?'brush':'outline',pen='#1b1b22',outlinePen='#26242a',outlineSize=8,
  size=12,opacity=1,
  pan=[0,0],zoom=1,side=design.editorSide==='right'?'right':'left',active=null,pointerId=null,history=[],redo=[],touches=new Map(),pinch=null,gestureConsumed=false,strokeBefore=null;
 ui.content.innerHTML=`<section class="wing-painter" data-i18n-ignore lang="${english?'en':'zh-Hant'}" aria-label="${t('Wing painting editor','翅膀繪製介面')}">
  <div class="wing-painter-tools">
   <label>${t('Wing name','翅膀名稱')}<input data-wing-field="name" value="${safe(design.name)}" maxlength="50" required placeholder="${t('Name your wings','請命名翅膀')}"></label>
   <div class="wing-outline-note">${t('Draw only the left wing. The system mirrors it to create the right wing. The red area may overlap. Enable Fill closed outlines to fill every enclosed region formed by the strokes; otherwise open lines remain unfilled.','只需繪製左翅，系統會自動鏡像生成右翅。紅色區域為可能重疊的位置。勾選填底色後，只要線條形成封閉面即可填色；未閉合的線條保持原樣。')}</div>
   <div class="wing-side-switch"><button type="button" data-wing-side="left" aria-pressed="${side==='left'}">${t('Left wing','左翅')}</button><button type="button" data-wing-side="right" aria-pressed="${side==='right'}">${t('Right wing','右翅')}</button></div>
   <div class="wing-view-tools"><button type="button" data-wing-zoom="out">−</button><button type="button" data-wing-zoom="reset">100%</button><button type="button" data-wing-zoom="in">＋</button></div>
   ${isGm?`<details class="wing-gm-options"><summary>${t('GM attributes','GM 屬性設定')}</summary><div class="wing-gm-options-body"><label>${t('Quality','品質')}<select data-wing-field="tier">${(english?['White','Green','Blue','Purple · Epic','Gold']:['白色','綠色','藍色','紫色 · 史詩','金色']).map((s,i)=>`<option value="${i+1}" ${design.tier===i+1?'selected':''}>${s}</option>`).join('')}</select></label>
   <label>${t('Chance per draw (%)','單次中獎率（%）')}<input data-wing-field="drawRatePct" type="number" min="0" max="100" step=".001" value="${design.drawRatePct??1}"></label>
   <small>${t('Total custom wing probability must not exceed 100%.','所有自訂翅膀機率合計不得超過 100%。')}</small>
   <fieldset class="wing-ability-options"><legend>${t('Additional abilities (select multiple)','附加能力（可複選）')}</legend>${[['glide',t('Glide','滑翔')],['swift',t('Movement speed','移速')],['aerial',t('Jump','跳躍')],['guardian',t('Protection','防護')],['sparkle',t('Sparkle','粉塵')]].map(([value,label])=>`<label><input type="checkbox" data-wing-ability value="${value}" ${(design.abilities??[design.ability||'glide']).includes(value)?'checked':''}> ${label}</label>`).join('')}</fieldset>
   <label>${t('Jump impulse','跳躍推力')}<input data-wing-field="impulse" type="number" step=".1" min="5" max="18" value="${design.impulse}"></label>
   <label>${t('Gravity multiplier','重力係數')}<input data-wing-field="gravity" type="number" step=".01" min=".2" max="1" value="${design.gravity}"></label>
   <label>${t('Flap interval','拍動間隔')}<input data-wing-field="flapMs" type="number" min="180" max="900" step="10" value="${design.flapMs}"></label></div></details>`:`<small class="wing-personal-note" hidden>${t('Personal wings have balanced cosmetic stats and sparkle particles; saving costs one credit.','個人翅膀固定使用平衡的裝飾數值，並自帶粒子粉塵；儲存一件消耗一次權限。')}</small>`}
   <button type="button" class="wing-clear-outline" data-wing-clear-outline>${t('Clear outline / redraw','清除輪廓／重新繪製')}</button>
   <div class="wing-tools-row" role="toolbar" aria-label="${t('Brush tools','畫筆工具')}">
    <button type="button" data-wing-tool="outline" aria-pressed="${tool==='outline'}">${t('Draw wing outline','繪製翅膀輪廓')}</button>
    <button type="button" data-wing-tool="brush" aria-pressed="${tool==='brush'}" aria-disabled="${!design.contours.length}">${t('Wing texture brush','翅膀紋路畫筆')}</button>
    <button type="button" data-wing-tool="eraser">${t('Eraser','橡皮擦')}</button>
    <button type="button" data-wing-tool="pan">${t('Move wing outline','移動翅膀輪廓圖')}</button>
    <button type="button" data-wing-tool="scale">${t('Scale','縮放')}</button>
    <button type="button" data-wing-undo>${t('↶ Undo','↶ 復原')}</button>
    <button type="button" data-wing-redo>${t('↷ Redo','↷ 重做')}</button>
   </div>
   <label><span data-wing-color-label>${tool==='outline'?t('Outline color','外框線顏色'):t('Texture color','紋路顏色')}</span><input data-wing-pen type="color" value="${tool==='outline'?outlinePen:pen}"></label>
   <label><span data-wing-width-label>${tool==='outline'?t('Outline width','外框線粗細'):t('Brush width','畫筆尺寸')}</span><input data-wing-size type="range" min=".5" max="90" step=".5" value="${tool==='outline'?outlineSize:size}"><output data-wing-size-label>${tool==='outline'?outlineSize:size}px</output></label>
   <label>${t('Opacity','不透明度')}<input data-wing-opacity type="range" min=".1" max="1" step=".05" value="1"></label>
   <label><span>${t('Fill closed outlines','線條閉合後填上底色')}</span><input type="checkbox" data-wing-fill-closed ${ui[draftKey+'FillClosed']?'checked':''}></label>
   <label>${t('Base color','基底色')}<input data-wing-field="color" type="color" value="${design.color}"></label>
    ${!isGm?reviewConsentMarkup(english):''}<button type="button" class="panel-button" data-wing-publish>${isGm?(design.id?t('Save changes and relist','儲存修改並重新上架'):t('Save, list and equip','儲存、上架並自動裝備')):t('Save to bag','儲存至背包')}</button>

  </div>
  <div class="wing-painter-stage"><div class="wing-left-wing-label"><strong data-wing-side-label>${side==='left'?t('LEFT WING','左翅'):t('RIGHT WING','右翅')}</strong><span>${t('Pinch to zoom','雙指縮放')}</span></div><div class="wing-painter-checker">
   <canvas class="wing-painter-canvas" width="768" height="640" aria-label="${t('Wing drawing canvas','可繪畫的翅膀畫布')}"></canvas>
   <div class="wing-overlap-guide" data-wing-overlap aria-hidden="true"></div>
   <div class="wing-tool-hint" data-wing-hint role="status" hidden></div><span class="wing-attachment-note" data-wing-attachment style="right:${side==='left'?'5px':'auto'};left:${side==='right'?'5px':'auto'}">${t('Red area: possible overlap','紅色區域：可能重疊')}</span>
  </div><small data-wing-status>${t('Canvas 768 × 640 · 60 undo steps','畫布 768 × 640 · 操作記錄上限 60 步')}</small></div>
 </section>`;
 const root=ui.content.querySelector('.wing-painter'),canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d');
 const nameValidation=bindDrawingNameValidation(root.querySelector('[data-wing-field=name]'));
 bindDrawingWidthSlider(root.querySelector('[data-wing-size]'));
 const fillClosed=root.querySelector('[data-wing-fill-closed]');
 fillClosed.onchange=()=>{ui[draftKey+'FillClosed']=fillClosed.checked;};
 let publishing=false;
 const surface=createWingEditorSurface(canvas);
 // Completed contours/strokes are immutable. Share their references between
 // bounded history states; only the current gesture owns a mutable point list.
 const artState=()=>({outline:design.outline,contours:design.contours,strokes:design.strokes,scaleX:design.scaleX,scaleY:design.scaleY,offsetX:design.offsetX||0,offsetY:design.offsetY||0,shape:design.shape});
 const report=t=>{root.querySelector('[data-wing-status]').textContent=t;};
 const remember=value=>{history.push(value);if(history.length>60)history.shift();redo.length=0;};
 const snapshot=()=>remember(artState());
 const restore=value=>{Object.assign(design,value);if(!design.contours.length&&['brush','eraser','scale'].includes(tool))tool='outline';syncTools();draw();};
 const hasContour=()=>design.contours.length>0;
 let hintTimer;
 const hint=()=>{const el=root.querySelector('[data-wing-hint]');el.textContent=t('Draw a wing outline first','請先畫出翅膀輪廓');el.hidden=false;clearTimeout(hintTimer);hintTimer=setTimeout(()=>{el.hidden=true;},1800);report(t('Draw a wing outline first','請先畫出翅膀輪廓'));};
 function syncTools(){
  root.querySelectorAll('[data-wing-tool]').forEach(el=>{el.setAttribute('aria-pressed',String(el.dataset.wingTool===tool));if(['brush','eraser','scale'].includes(el.dataset.wingTool))el.setAttribute('aria-disabled',String(!hasContour()));});
  const outline=tool==='outline';root.querySelector('[data-wing-color-label]').textContent=outline?t('Outline color','外框線顏色'):t('Texture color','紋路顏色');root.querySelector('[data-wing-width-label]').textContent=outline?t('Outline width','外框線粗細'):t('Brush width','畫筆尺寸');root.querySelector('[data-wing-pen]').value=outline?outlinePen:pen;root.querySelector('[data-wing-size]').value=outline?outlineSize:size;root.querySelector('[data-wing-size-label]').textContent=(outline?outlineSize:size)+'px';
 }
 const guide=root.querySelector('[data-wing-overlap]');
 let colorFrame=0,paintFrame=0,paintedPoints=0;
 function syncOverlapGuide(){
  const tier=isGm?Number(root.querySelector('[data-wing-field=tier]').value):3;
  const boundary=wingOverlapBoundary(tier,side);
  // Relative to the stationary checker, never to the transformed artwork.
  guide.dataset.side=side;
  guide.style.width=(100*(side==='left'?1-boundary:boundary))+'%';
 }
 function updateView(){
  canvas.style.transform=`translate(${pan[0]}px,${pan[1]}px) scale(${zoom})`;
  root.querySelector('[data-wing-zoom=reset]').textContent=Math.round(zoom*100)+'%';
  canvas.style.cursor=tool==='pan'?'move':tool==='scale'?'default':'crosshair';
 }
 function scheduleColorDraw(){
  if(!colorFrame)colorFrame=requestAnimationFrame(()=>{
   colorFrame=0;
   if(root.isConnected&&!ui.panel?.hidden)draw();
  });
 }
 function cancelPaintFrame(){if(paintFrame){cancelAnimationFrame(paintFrame);paintFrame=0;}}
 function draw(rebuild=true){
  if(colorFrame){rebuild=true;}
  if(colorFrame){cancelAnimationFrame(colorFrame);colorFrame=0;}
  cancelPaintFrame();if(rebuild)surface.rebuild(design);
  paintedPoints=active?.tool==='brush'||active?.tool==='eraser'?active.points.length:0;
  presentPaint();updateView();
  if(tool==='scale'&&hasContour()){
   const b=wingBounds(design),w=canvas.width,h=canvas.height,r=canvas.getBoundingClientRect();
   const rx=6*w/Math.max(1,r.width/viewScale()),ry=6*h/Math.max(1,r.height/viewScale());
   ctx.save();ctx.strokeStyle='#087df5';ctx.fillStyle='#fff';ctx.lineWidth=2*w/Math.max(1,r.width);
   ctx.strokeRect(b.left*w,b.top*h,(b.right-b.left)*w,(b.bottom-b.top)*h);
   for(const q of wingHandles(b)){ctx.fillRect(q.x*w-rx,q.y*h-ry,2*rx,2*ry);ctx.strokeRect(q.x*w-rx,q.y*h-ry,2*rx,2*ry);}
   ctx.restore();
  }
 }
 function presentPaint(){
  if(active?.tool==='brush'||active?.tool==='eraser'){
   surface.append(active,paintedPoints);paintedPoints=active.points.length;
  }
  surface.present();
  if(active?.tool==='outline'&&active.points.length){
   ctx.save();ctx.lineWidth=active.size*Math.sqrt((design.scaleX||1)*(design.scaleY||1));ctx.strokeStyle=active.color;ctx.lineCap='round';ctx.lineJoin='round';
   ctx.beginPath();
   active.points.forEach(([x,y],i)=>{const px=(.5+(design.offsetX||0)+(x-.5)*(design.scaleX||1))*canvas.width,py=(.5+(design.offsetY||0)+(y-.5)*(design.scaleY||1))*canvas.height;if(!i)ctx.moveTo(px,py);else ctx.lineTo(px,py);});
   ctx.stroke();
   ctx.restore();
  }
 }
 function schedulePaint(){
  if(!paintFrame)paintFrame=requestAnimationFrame(()=>{
   paintFrame=0;
   if(root.isConnected&&!ui.panel?.hidden)presentPaint();
  });
 }
 const imagePoint=(event,rect=canvas.getBoundingClientRect())=>{
  return [clamp(.5+((event.clientX-rect.left)/rect.width-.5-(design.offsetX||0))/(design.scaleX||1),0,1),clamp(.5+((event.clientY-rect.top)/rect.height-.5-(design.offsetY||0))/(design.scaleY||1),0,1)];
 };
 const viewPoint=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height];};
 syncTools();syncOverlapGuide();draw();
 root.addEventListener('click',event=>{
  const b=event.target.closest('button');if(!b)return;
  if(b.dataset.wingSide){
   const next=b.dataset.wingSide;if(next===side)return;cancelGesture();
   const reflected=new WeakMap(),flip=art=>reflectWingArtwork(art,reflected);
   Object.assign(design,flip(design));history=history.map(flip);redo=redo.map(flip);
   side=design.editorSide=next;
   root.querySelectorAll('[data-wing-side]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.wingSide===side)));
   root.querySelector('[data-wing-side-label]').textContent=side==='left'?t('LEFT WING','左翅'):t('RIGHT WING','右翅');
   const note=root.querySelector('[data-wing-attachment]');note.style.right=side==='left'?'5px':'auto';note.style.left=side==='right'?'5px':'auto';syncOverlapGuide();draw();return;
  }
  if(b.dataset.wingZoom){cancelGesture();if(b.dataset.wingZoom==='reset'){zoom=1;pan=[0,0];}else zoom=clamp(zoom*(b.dataset.wingZoom==='in'?1.25:.8),.65,5);if(tool==='scale')draw();else updateView();return;}
  if(b.dataset.wingTool){cancelGesture();
   if(!hasContour()&&['brush','eraser','scale'].includes(b.dataset.wingTool)){hint();return;}
   tool=b.dataset.wingTool;syncTools();draw(false);return;
  }
  if(b.hasAttribute('data-wing-clear-outline')){cancelGesture();
   snapshot();design.outline=[];design.contours=[];design.strokes=[];design.shape='freehand';tool='outline';
   syncTools();
   report(t('Outline cleared. Press and drag to draw a new outline.','輪廓已清除，按住並拖曳畫出新輪廓'));draw();return;
  }
  if(b.hasAttribute('data-wing-undo')){cancelGesture();if(!history.length)return;redo.push(artState());restore(history.pop());return;}
  if(b.hasAttribute('data-wing-redo')){cancelGesture();if(!redo.length)return;history.push(artState());restore(redo.pop());return;}
  if(b.hasAttribute('data-wing-publish')){
   if(publishing)return;
   if(active)finishStroke(false);
   const name=nameValidation.value();if(!name)return report(t('Name your wings first','請先命名翅膀'));
   const input=side==='right'?reflectWingArtwork(copy(design)):copy(design);delete input.editorSide;
   input.name=name;
   input.tier=isGm?Number(root.querySelector('[data-wing-field=tier]').value):3;
   input.color=root.querySelector('[data-wing-field=color]').value;
   // Match the server's existing 4-decimal normalization before measuring
   // payload size; the in-editor artwork retains its original precision.
   input.contours=input.contours.map(c=>({...c,...(c.tracePoints?{tracePoints:c.tracePoints.map(p=>p.map(n=>Math.round(n*10000)/10000))}:{})}));
   input.strokes=input.strokes.map(stroke=>({...stroke,points:stroke.points.map(p=>p.map(n=>Math.round(n*10000)/10000))}));
   input.abilities=isGm?[...root.querySelectorAll('[data-wing-ability]:checked')].map(el=>el.value):['glide','sparkle'];
   input.ability=input.abilities[0]||'glide';
   input.drawRatePct=isGm?Number(root.querySelector('[data-wing-field=drawRatePct]').value):0;
   if(isGm)for(const field of ['impulse','gravity','flapMs'])input[field]=Number(root.querySelector(`[data-wing-field="${field}"]`).value);
    else Object.assign(input,{impulse:10.15,gravity:.585,flapMs:300});
   if(!wingContours(input).length)return hint();
   if(!Number.isFinite(input.drawRatePct)||input.drawRatePct<0||input.drawRatePct>100)
    return report(t('Draw chance must be 0–100%','中獎率必須為 0–100%'));
   if(input.strokes.length>90)return report(t('More than 90 strokes. Undo some strokes.','筆畫超出 90 筆，請使用復原減少筆畫'));
   if(JSON.stringify({action:isGm?(design.id?'gm-wing-update':'gm-wing-publish'):'redeem-wing-design',wing:input}).length>280000)
    return report(t('Drawing exceeds listing capacity. Reduce the number of strokes.','繪圖資料超過上架容量，請減少筆畫'));
   if(preview){try{normalizePaintedWing(input,'preview-wing');report(t('GM test: drawing validated. Normal players save to their bag, equip automatically and spend one credit. This test does not list, deduct or create records.','GM 測試：繪圖驗證通過；正式玩家將存入背包、自動裝備並消耗一次權限。測試不會上架、扣除或新增任何資料。'));}catch(error){report(t('GM test: ','GM 測試：')+drawingUiMessage(error.message));}return;}
   publishing=true;b.disabled=true;
   report(t('Saving wings to the server…','正在儲存翅膀至伺服器…'));
   // A one-way server-action left this text on screen forever on errors.
   // Receive an explicit success/error callback and always unlock the button.
   const timeout=setTimeout(()=>{
    if(!publishing)return;
    publishing=false;b.disabled=false;
    report(t('Save response timed out. Check your bag before retrying.','儲存回覆逾時；請先檢查背包，再決定是否重新送出'));
   },root.querySelector('[data-ai-review-consent]')?.checked?45000:35000);
   const payload=JSON.stringify(input);if(ui.wingSaveAttempt?.payload!==payload)ui.wingSaveAttempt={payload,requestId:crypto.randomUUID()};
   ui.emit('wing-publish-request',{
    requestId:ui.wingSaveAttempt.requestId,aiImage:!isGm&&root.querySelector('[data-ai-review-consent]')?.checked?reviewThumbnail(null,c=>renderPaintedWing(c,input)):null,wing:input,wingId:isGm?design.id||null:null,personal:!isGm,
    resolve:result=>{
     clearTimeout(timeout);
     if(!publishing)return;
     publishing=false;b.disabled=false;
     report((isGm?(design.id?t('Updated and listed: ','已更新並上架：'):t('Listed and equipped: ','已上架並自動裝備：')):t('Saved to bag and equipped: ','已存入背包並裝備：'))+(result?.wingName||input.name));
     ui[draftKey]=null;ui.wingSaveAttempt=null;
    },
    reject:error=>{
     clearTimeout(timeout);
     publishing=false;b.disabled=false;
     report(t('Save failed: ','儲存失敗：')+drawingUiMessage(error?.message||error));
    }
   });
  }
 });
 const isColorControl=el=>el?.matches?.('input[type=color]');
 // Native pickers can interrupt a captured touch. Release it before the
 // picker opens, and do not route picker input through drawing gestures.
 function colorInput(el){
  if(!isColorControl(el))return;
  cancelGesture();
  if(el.hasAttribute('data-wing-pen')){
   if(tool==='outline')outlinePen=el.value;else pen=el.value;
  }else if(el.dataset.wingField==='color'&&design.color!==el.value){
   design.color=el.value;scheduleColorDraw();
  }
 }
 root.addEventListener('pointerdown',event=>{
  if(isColorControl(event.target))cancelGesture();
 },true);
 root.addEventListener('focusin',event=>{
  if(isColorControl(event.target))cancelGesture();
 });
 root.addEventListener('change',event=>colorInput(event.target));
 root.addEventListener('input',event=>{
  const el=event.target;
  if(isColorControl(el)){colorInput(el);return;}
  if(el.hasAttribute('data-wing-size')){if(tool==='outline')outlineSize=+el.value;else size=+el.value;root.querySelector('[data-wing-size-label]').textContent=el.value+'px';}
  if(el.hasAttribute('data-wing-opacity'))opacity=+el.value;
  if(el.dataset.wingField==='name')design.name=el.value;
  if(el.hasAttribute('data-wing-ability')){design.abilities=[...root.querySelectorAll('[data-wing-ability]:checked')].map(e=>e.value);design.ability=design.abilities[0]||'glide';}
  if(el.dataset.wingField==='tier')syncOverlapGuide();
 });
 // No predefined shapes: freehand vertices are the authoritative silhouette.
 let strokePointBudget=0,capacityReported=false;
 const start=e=>{
  if(pointerId!==null)return;
  if(tool==='pan')active={tool:'pan',start:[viewClientX(e.clientX),viewClientY(e.clientY)],pan:[...pan]};
  else if(tool==='scale'){
   const r=canvas.getBoundingClientRect(),point=viewPoint(e),b=wingBounds(design);
   const q=wingHandles(b).map(h=>({...h,dist:Math.hypot((h.x-point[0])*r.width,(h.y-point[1])*r.height)})).sort((a,b)=>a.dist-b.dist)[0];
   if(!q||q.dist>22)return;
   strokeBefore=artState();active={tool,handle:q,bounds:b,original:strokeBefore,start:point};
  }else{
   if(!hasContour()&&tool!=='outline'){hint();return;}
   if(tool==='outline'&&design.contours.length>=MAX_WING_CONTOURS){report(t('Maximum 24 outlines','輪廓上限 24 個'));return;}
   strokePointBudget=MAX_WING_STROKE_POINTS-design.strokes.reduce((n,s)=>n+s.points.length,0);
   if(tool!=='outline'&&strokePointBudget<=0){report(t('Drawing capacity reached. Undo some strokes.','已達繪圖資料容量，請使用復原減少筆畫'));return;}
   strokeBefore=artState();capacityReported=false;
   const point=imagePoint(e);paintedPoints=0;
   if(tool==='outline')active={tool,points:[point],color:outlinePen,size:outlineSize,fillClosed:fillClosed.checked};
   else {active={tool,color:pen,size,opacity,afterContours:design.contours.length,material:'ink',points:[point]};design.strokes=[...design.strokes,active];}
  }
  pointerId=e.pointerId;try{checker.setPointerCapture(e.pointerId);}catch{}
  if(active.tool==='brush'||active.tool==='eraser'||active.tool==='outline')presentPaint();
 };
 const checker=root.querySelector('.wing-painter-checker');
 const pair=()=>{const [a,b]=[...touches.values()];return {mid:[(a[0]+b[0])/2,(a[1]+b[1])/2],distance:Math.hypot(a[0]-b[0],a[1]-b[1])};};
 const cancelStroke=()=>{cancelPaintFrame();if(active&&strokeBefore&&active.tool!=='pan')Object.assign(design,strokeBefore);active=null;pointerId=null;strokeBefore=null;paintedPoints=0;};
 function cancelGesture(){
  if(pointerId===null&&!touches.size&&!active)return;
  const captured=new Set(touches.keys());if(pointerId!==null)captured.add(pointerId);
  const repaint=!!active&&active.tool!=='pan';
  cancelStroke();touches.clear();pinch=null;gestureConsumed=false;
  for(const id of captured)try{if(checker.hasPointerCapture(id))checker.releasePointerCapture(id);}catch{}
  if(repaint)draw();
 }
 const nativeTouch='ontouchstart' in window||navigator.maxTouchPoints>0;
 const pointerDown=e=>{
  // Only a new primary gesture physically beginning inside the drawing area
  // can create ink. A stale captured event over a control is not a stroke.
  if(e.button!==0)return;
  const hit=document.elementFromPoint(e.clientX,e.clientY);
  if(hit!==canvas&&hit!==checker)return;
  e.preventDefault();if(e.pointerType==='touch'){
   touches.set(e.pointerId,[viewClientX(e.clientX),viewClientY(e.clientY)]);try{checker.setPointerCapture(e.pointerId);}catch{}
   if(touches.size>=2){if(!gestureConsumed){cancelStroke();pinch={...pair(),zoom,pan:[...pan]};gestureConsumed=true;draw();}return;}
   if(gestureConsumed)return;
  }
  if(tool!=='pan'&&hit!==canvas)return;
  start(e);
 };
 const pointerMove=e=>{
  if(touches.has(e.pointerId)){touches.set(e.pointerId,[viewClientX(e.clientX),viewClientY(e.clientY)]);
   if(pinch&&touches.size>=2){const r=previewLocalRect(checker.getBoundingClientRect()),v=pair(),next=pinchWingView(pinch,v.mid,v.distance,[r.left+r.width/2,r.top+r.height/2]);zoom=next.zoom;pan=next.pan;if(tool==='scale')draw();else updateView();return;}
   if(gestureConsumed)return;
  }
  if(e.pointerId!==pointerId||!active)return;
  if(active.tool==='pan'){pan=[active.pan[0]+viewClientX(e.clientX)-active.start[0],active.pan[1]+viewClientY(e.clientY)-active.start[1]];updateView();return;}
  if(active.tool==='scale'){Object.assign(design,wingScaleFromDrag(active.original,active.bounds,active.handle,active.start,viewPoint(e)));draw();return;}
  if(collectPoints(e))schedulePaint();
 };
 function collectPoints(e,final=false){
  const rect=canvas.getBoundingClientRect();
  const samples=e.getCoalescedEvents?.()||[];
  let changed=false;
  function collect(sample){
   const point=imagePoint(sample,rect),last=active.points.at(-1);
   const distance=Math.hypot(point[0]-last[0],point[1]-last[1]);
   if(distance===0||(!final&&distance<=.002))return;
   if(active.tool==='outline'&&active.points.length>=2048)active.points=simplifyFreehandOutline(active.points,96);
   if(active.tool!=='outline'&&active.points.length>=strokePointBudget){
    if(!capacityReported){capacityReported=true;report(t('Drawing capacity reached. Undo some strokes.','已達繪圖資料容量，請使用復原減少筆畫'));}
    return;
   }
   active.points.push(point);changed=true;
  }
  for(const sample of samples)collect(sample);
  collect(e);
  return changed;
 }
 function finishStroke(interrupted){
  cancelPaintFrame();
  const finished=active,before=strokeBefore;
  if(!finished){pointerId=null;strokeBefore=null;return;}
  if(finished.tool==='brush'||finished.tool==='eraser'){
   // Preserve genuine ink even on browser cancellation/capture loss.
   if(paintedPoints<finished.points.length)presentPaint();remember(before);
  }else if(finished.tool==='outline'){
   if(!interrupted&&finished.points.length>=2){
    const contour=finalizeWingOutline(finished,canvas.width,canvas.height);
    design.contours=[...design.contours,{...contour,color:finished.color,size:finished.size,autoFill:finished.fillClosed,tracePoints:finished.points}];
    design.outline=design.contours[0].points;design.shape='freehand';remember(before);
    surface.appendContour(design);syncTools();report(english?design.contours.length+' outlines completed; draw more or switch to the texture brush.':'已完成 '+design.contours.length+' 個輪廓；可繼續新增輪廓或切換紋路畫筆');
   }else if(!interrupted)report(t('Outline too short. Press and drag to draw a complete shape.','輪廓過短，請按住並拖曳畫出完整外形'));
  }else if(finished.tool==='scale'){
   if(interrupted)Object.assign(design,before);else remember(before);
  }
  active=null;pointerId=null;strokeBefore=null;paintedPoints=0;
  if(finished.tool==='outline')draw(false);else if(finished.tool==='scale')draw();
 }
 const stop=e=>{
  if(touches.has(e.pointerId)){touches.delete(e.pointerId);if(gestureConsumed){pinch=null;if(!touches.size)gestureConsumed=false;return;}}
  if(e.pointerId!==pointerId)return;
  if(e.type==='pointerup'&&active&&['brush','eraser','outline'].includes(active.tool))collectPoints(e,active.tool==='outline');
  finishStroke(e.type!=='pointerup');
 };
 // Native TouchList is the authoritative stream on touch hardware, exactly
 // as for the mobile joystick. An independent PointerEvent cancellation
 // must not truncate an actual finger that is still held on the canvas.
 const nativePointer=e=>nativeTouch&&e.isTrusted&&e.pointerType==='touch';
 checker.addEventListener('pointerdown',e=>{if(!nativePointer(e))pointerDown(e);});
 checker.addEventListener('pointermove',e=>{if(!nativePointer(e))pointerMove(e);});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])checker.addEventListener(type,e=>{if(!nativePointer(e))stop(e);});
 if(nativeTouch){
  const nativeId=t=>'touch:'+t.identifier;
  const sample=(t,type,e)=>({pointerId:nativeId(t),pointerType:'touch',button:0,clientX:t.clientX,clientY:t.clientY,type,preventDefault:()=>{if(e.cancelable)e.preventDefault();}});
  const nativeEvent=e=>{
   // Reconcile missing end events; do not let a stale owner block the next stroke.
   for(const id of touches.keys())if(typeof id==='string'&&![...e.touches].some(t=>nativeId(t)===id)&&![...e.changedTouches].some(t=>nativeId(t)===id))stop({pointerId:id,type:'pointercancel'});
   for(const t of e.changedTouches){
    const id=nativeId(t);
    if(e.type==='touchstart'){
     if(!checker.contains(t.target))continue;
     pointerDown(sample(t,'pointerdown',e));
    }else if(touches.has(id)||pointerId===id){
     if(e.cancelable)e.preventDefault();
     if(e.type==='touchmove')pointerMove(sample(t,'pointermove',e));
     else stop(sample(t,e.type==='touchend'?'pointerup':'pointercancel',e));
    }
   }
  };
  for(const type of ['touchstart','touchmove','touchend','touchcancel'])checker.addEventListener(type,nativeEvent,{passive:false});
 }
 ui.disposeWingPainter=()=>{
  if(active)finishStroke(true);
  cancelGesture();cancelPaintFrame();if(colorFrame)cancelAnimationFrame(colorFrame);clearTimeout(hintTimer);
  nameValidation.dispose();surface.dispose();root.remove();
 };

}
