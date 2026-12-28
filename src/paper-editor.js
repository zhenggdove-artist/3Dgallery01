import {bindDrawingNameValidation,confirmWildMonsterRelease} from './action-feedback.js';
import {reviewPrivacyMarkup,submittedReviewThumbnail,requestDrawingReview,reviewScoreLabel,openDrawingReviewDialog} from './ai-art-review-client.js';
import {outlineExterior,newlyClosedOutline,outlineFillMask,bindDrawingWidthSlider,SUBPIXEL_OUTLINE_ALPHA} from './shared/drawing-outline.js';
import {drawingLayersMarkup,bindDrawingLayers,MAX_DRAW_LAYERS} from './drawing-layer-controls.js';
import {mountWantedFrame,stopWantedFrame} from './wanted-list.js';
import {monsterIcon} from './bag-view.js';
import {uploadEncodedMedia} from './media-ui.js';
import {createDrawingTrace,analyzeDrawingPixels,drawingComment,DRAWING_SCORE_VERSION} from './shared/monster-drawing-score.js';
import {uiLanguage,drawingUiMessage} from './ui-language.js';

// randomUUID is secure-context-only; legacy HTTP fixture/local play must still
// save drawings. getRandomValues remains available without a secure context.
function drawingRequestId(){
 if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
 const bytes=crypto.getRandomValues(new Uint8Array(16));
 bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const s=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
 return [s.slice(0,8),s.slice(8,12),s.slice(12,16),s.slice(16,20),s.slice(20)].join('-');
}

const human=[[128,88,128,155],[128,72,128,30],[109,64,145,64],[91,88,45,143],[165,88,211,143],[109,162,87,237],[147,162,169,237],[0,0,0,0]];
const animal=[[85,114,165,114],[182,89,214,58],[193,91,236,98],[153,139,148,219],[177,139,199,219],[70,139,52,219],[94,139,105,219],[62,107,20,61]];
const wormBones=[[188,130,168,130],[214,130,235,130],[164,130,144,130],[140,130,120,130],[116,130,96,130],[92,130,72,130],[68,130,48,130],[44,130,23,130]];
const wormLabels=['身體 1','頭','身體 2','身體 3','身體 4','身體 5','身體 6','尾巴'];
const wormLabelsEn=['Body 1','Head','Body 2','Body 3','Body 4','Body 5','Body 6','Tail'];
const labels=['軀幹','頭','下顎','左臂／前腳','右臂／前腳','左腿／後腳','右腿／後腳','尾巴'];
const labelsEn=['Torso','Head','Jaw','Left arm / foreleg','Right arm / foreleg','Left leg / hind leg','Right leg / hind leg','Tail'];
const colors=['#ffd33f','#67d6ff','#fe7891','#4ae384','#ac88ff','#ff8a36','#26ddd5','#eb64e5'];
const hex=n=>Math.round(n).toString(16).padStart(2,'0');
// Atlases retain the original artwork at its original 256px canvas
// coordinates. Merge duplicate seam texels by strongest alpha, not blending,
// so an administrative rig edit never accumulates the overlap or repaints art.
export function restorePaperAtlas(atlas){
 if(atlas.length!==1024*512*4)throw Error('Invalid source atlas dimensions');
 const flat=new Uint8ClampedArray(256*256*4);
 for(let tile=0;tile<8;tile++){
  const ox=(tile%4)*256,oy=(tile>>2)*256;
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
   const source=4*((oy+y)*1024+ox+x),target=4*(y*256+x);
   if(atlas[source+3]>flat[target+3])for(let k=0;k<4;k++)flat[target+k]=atlas[source+k];
  }
 }
 return flat;
}
export function restorePaperBones(paper){
 if(typeof paper.bones==='string'&&/^[0-9a-f]{64}$/.test(paper.bones)){
  return Array.from({length:8},(_,i)=>Array.from({length:4},(_,j)=>parseInt(paper.bones.slice(i*8+j*2,i*8+j*2+2),16)));
 }
 const defaults=paper.worm?wormBones:paper.quad?animal:human,points=paper.pivots.match(/../g).map(x=>parseInt(x,16)),clip=x=>Math.max(0,Math.min(255,x));
 // Legacy atlases contain pivots but no endpoint metadata. Preserve the
 // pivots exactly and start with the original rig template's endpoint vector.
 return defaults.map(([a,b,c,d],i)=>[points[i*2],points[i*2+1],clip(points[i*2]+c-a),clip(points[i*2+1]+d-b)]);
}

function drawingContext(canvas){
 let ctx;try{ctx=canvas.getContext('2d',{willReadFrequently:true});}catch{}
 if(ctx)return ctx;
 canvas.width=canvas.height=0;
 const error=Error('Canvas2D drawing resources unavailable');error.code='PAPER_CANVAS_UNAVAILABLE';throw error;
}
function layer(width=256,height=256){
 const c=document.createElement('canvas');c.width=width;c.height=height;return drawingContext(c);
}
// Bind once, never in the frame loop. Overlap the cut by two pixels to
// keep neighbouring pieces joined, and crop empty space from each quad.
export function bake(ctx,bones,quad,trace){
 const source=ctx.getImageData(0,0,256,256).data;
 const evaluation=trace?{version:DRAWING_SCORE_VERSION,trace:trace.summary(),pixels:analyzeDrawingPixels(source)}:null;
 const atlas=layer(1024,512),image=atlas.createImageData(1024,512);
 const limits=bones.map(()=>[255,255,0,0]),dist=new Float64Array(8);
 let sample=-1,alpha=0;
 for(let i=0;i<65536;i++){
  if(!source[i*4+3])continue;

  const x=i%256,y=i>>8;
  let best=Infinity;
  for(let j=0;j<(quad?8:7);j++){
   const [a,b,c,d]=bones[j],dx=c-a,dy=d-b;
   const u=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
   dist[j]=(a+dx*u-x)**2+(b+dy*u-y)**2;best=Math.min(best,dist[j]);
  }
  const threshold=(Math.sqrt(best)+2)**2;
  for(let j=0;j<(quad?8:7);j++)if(dist[j]<=threshold){
   const out=4*((y+(j>>2)*256)*1024+x+(j%4)*256);
   for(let k=0;k<4;k++)image.data[out+k]=source[i*4+k];
   if(source[i*4+3]>alpha){alpha=source[i*4+3];sample=out/4;}
   const r=limits[j];r[0]=Math.min(r[0],x);r[1]=Math.min(r[1],y);r[2]=Math.max(r[2],x);r[3]=Math.max(r[3],y);
  }
 }
 if(alpha<7){atlas.canvas.width=atlas.canvas.height=0;throw Error('請先畫出底面');}
 atlas.putImageData(image,0,0);
 return {canvas:atlas.canvas,sample,evaluation,bounds:limits.flatMap(r=>r[0]>r[2]?[0,0,0,0]:r).map(hex).join(''),
  pivots:bones.flatMap(b=>b.slice(0,2)).map(hex).join(''),bonePoints:bones.flat().map(hex).join('')};
}

// Validate the encoded file before uploading or spending a scroll. Reuse the
// retired atlas as a single-pixel probe; never read back another full image.
async function verifyDrawing(blob,canvas,sample){
 const image=new Image(),url=URL.createObjectURL(blob);
 try{
  image.src=url;await image.decode();
  canvas.width=canvas.height=1;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(image,sample%1024,sample>>10,1,1,0,0,1,1);
  if(!ctx.getImageData(0,0,1,1).data[3])throw Error('圖像輸出空白，請重新儲存');
 }finally{
  canvas.width=canvas.height=0;image.removeAttribute('src');URL.revokeObjectURL(url);
 }
}
// One temporary drawing per mode, scoped to the current player and page.
const drafts=new Map();
export function showDrawingReview(result,settings){
 if(!Number.isInteger(result.drawingScore))return;
 const english=uiLanguage()!=='zh-Hant';
 const dialog=document.createElement('dialog');
 dialog.id='paper-drawing-review';
 const score=document.createElement('strong'),comment=document.createElement('p'),level=document.createElement('p'),button=document.createElement('button');
 score.style.cssText='display:block;font-size:23px;color:#142fb8';
 score.textContent=reviewScoreLabel(result,english);
 comment.setAttribute('data-i18n-ignore','');comment.textContent=drawingComment(result.drawingComment,english,result.drawingScore);
 level.textContent=(english?'Initial level: ':'初始等級：')+'Lv '+result.level;
 button.type='button';button.textContent=english?'OK':'確認';
 button.style.cssText='background:#eee;border:2px outset #fff;padding:5px 24px;color:#111';
 dialog.append(score,comment,level);
 if(result.guardStored){const note=document.createElement('p');note.textContent=english?'Three guardians are already summoned. Your new monster is saved in your bag.':'已召喚三隻守護怪物。新怪物已儲存至背包。';dialog.append(note);}
 dialog.append(button);dialog.addEventListener('keydown',e=>e.stopPropagation());openDrawingReviewDialog(dialog,settings);
}
export function openPaperEditor({network,sendAction,ui,redeem=false,boss=false,rig=null}){
 if(document.getElementById('paper-editor'))return;
 const english=uiLanguage()!=='zh-Hant',t=(en,zh)=>english?en:zh;
 const dlg=document.createElement('dialog');dlg.id='paper-editor';dlg.className='wanted-window';dlg.lang=english?'en':'zh-Hant';
 dlg.innerHTML=`<style>
 #paper-editor{width:min(660px,94vw);max-height:90dvh;padding:18px;background:#ccc;color:#111;font:14px system-ui;overflow:hidden}
 #paper-editor [data-scroll]{max-height:calc(90dvh - 74px);overflow:auto;overscroll-behavior:contain;touch-action:pan-y}
 #paper-editor .wanted-perimeter{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
 #paper-editor [data-chip]{display:inline-block;position:relative;vertical-align:middle;width:36px;height:36px;background:#f00;border:2px inset white;border-radius:0}
 #paper-editor input[data-color]{position:absolute;inset:0;width:100%;height:100%;opacity:0;padding:0;border:0;cursor:pointer}
 #paper-editor [data-chip]:focus-within{outline:2px solid #122a84}
 #paper-editor button:disabled{color:#888}
 #paper-editor input[data-name]{width:9em;color:#111;background:white;border:2px inset #ddd;font-size:16px;padding:5px}
 #paper-editor [hidden]{display:none}
 #paper-editor input[data-size]{width:min(150px,44vw);height:30px;direction:ltr}
 #paper-editor::backdrop{background:#15172d99}
 #paper-editor header,#paper-editor footer,#paper-editor nav{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0}
 #paper-editor button,#paper-editor select{color:#111;background:#eee;padding:5px;border:2px outset #ddd;font:inherit}
 #paper-editor [data-titlebar]{flex-wrap:nowrap;justify-content:space-between;margin:0 0 6px;min-height:28px}
 #paper-editor [data-titlebar] b{min-width:0;overflow-wrap:anywhere}
 #paper-editor [data-close]{display:grid;place-items:center;flex:none;width:28px;height:28px;min-width:28px;box-sizing:border-box;padding:0;font:bold 22px/1 Tahoma,Arial,sans-serif;background:#c0c0c0;border:2px outset #eee}
 #paper-editor [data-close]:active{border-style:inset}
 #paper-editor [aria-pressed=true],#paper-editor [data-save]{background:#122a84;color:white}
 #paper-editor [data-head-guide]{display:block;text-align:center;margin:4px 0 6px;color:#122a84;font-weight:bold}
 #paper-editor [data-viewport]{width:min(100%,44dvh);margin:auto;aspect-ratio:1;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;background:#dedede}
 #paper-editor [data-draw-stage]{position:relative}
 #paper-editor .drawing-layer-controls{position:absolute;top:4px;right:4px;z-index:3}
 #paper-editor .drawing-layer-panel{position:absolute;right:0;top:0;width:min(194px,calc(100vw - 64px));max-height:40dvh;overflow:auto;padding:4px;background:#c5c5c5;border:2px outset #fff;touch-action:pan-y}
 #paper-editor .drawing-layer-title{display:flex;justify-content:space-between;align-items:center;background:#000080;color:#fff;padding:2px}
 #paper-editor .drawing-layer-list{display:grid;gap:2px}
 #paper-editor .drawing-layer-row{display:grid;grid-template-columns:28px minmax(0,1fr) 28px 28px;gap:2px}
 #paper-editor .drawing-layer-row button{min-height:28px;padding:3px;font:12px Tahoma,sans-serif}
 #paper-editor .drawing-layer-handle{touch-action:none;cursor:grab}
 #paper-editor .drawing-layer-dragging,#paper-editor .drawing-layer-drop{outline:2px solid #087df5}
 #paper-editor [data-sheet]{display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;transform-origin:center;background:repeating-conic-gradient(#dedede 0 25%,#fff 0 50%) 0/24px 24px}
 #paper-editor input{width:auto;vertical-align:middle}#paper-editor label{display:inline-block;padding:3px}
 </style>
 <header data-titlebar><b>${rig?t('GM / Edit skeleton','GM ／ 編輯骨架'):boss?t('BOSS drawing scroll','BOSS繪卷'):redeem?monsterIcon+' '+t('Monster drawing scroll','怪物繪卷'):t('GM / Paper enemy','GM ／ 紙片敵人')}</b><button type="button" data-close aria-label="${t('Close','關閉')}">×</button></header>
 <div data-scroll><header><select data-type><option>${t('Biped','雙足')}</option><option>${t('Quadruped + tail','四足＋尾巴')}</option><option>${t('Wriggling / worm','蠕動／蟲型')}</option></select>
 <label>${t('Name ','名字 ')}<input data-name maxlength=32 required placeholder="${t('Monster name','怪物名稱')}"></label><span>${uiLanguage()==='zh-Hant'?'系統將評分怪物的藝術性':'The system will rate the monster’s artistic quality'} · Lv 1–20</span></header>
 <nav><button data-tab=0>${t('Draw','繪畫')}</button><button data-tab=2>${t('Skeleton','骨架')}</button><button data-tab=4>${t('Size','尺寸')}</button><button data-undo disabled>${t('Undo','復原')}</button><button data-redo disabled>${t('Redo','重做')}</button><button type="button" data-flip="x">${english?'Flip left/right':'左右翻轉'}</button><button type="button" data-flip="y">${english?'Flip up/down':'上下翻轉'}</button></nav>
 <div data-pens><label>${t('Color ','顏色 ')}<span data-chip><input data-color type=color value="#ff0000"></span></label><label>${t('Brush width ','筆寬 ')}<input type=range min=.5 max=60 step=.5 value=5 data-size></label><span data-width></span> <button data-erase>${t('Eraser','橡皮擦')}</button> <button data-pick>${t('Eyedropper','吸色')}</button><span data-outline><label><input type=checkbox data-fill-closed>${english?'Fill closed outlines':'線條閉合後填上底色'}</label><label>${t('Fill color','填色顏色')} <input type=color data-fill-color value="#ffdb52"></label></span><label><input type=checkbox data-clip>${t('Clip to painted areas','限制筆觸於已繪區域')}</label><button type=button data-clear-layer>${t('Clear layer','清空圖層')}</button></div>
 <div data-frame hidden><label><input data-lock type=checkbox checked>${t('Lock aspect ratio','等比例')}</label> <span data-measure></span></div>
 <small data-head-guide aria-live="polite" hidden></small><div data-draw-stage><div data-viewport><canvas data-sheet width=256 height=256></canvas></div>${drawingLayersMarkup(t)}</div><small data-zoom-status style="display:block;text-align:center">${t('Pinch to zoom · 100%','雙指縮放 · 100%')}</small><p data-help></p>
 <fieldset><legend>${t('Art Master behavior','藝術大師行為')}</legend>
 ${redeem&&!boss?`<label><input type="checkbox" data-wild>${t('Create a wild monster (patrols and respawns on the map, not stored in your bag)','製造野生怪物（在地圖巡邏並重生，不進背包）')}</label>`:''}
 <label>${t('Route ','路線 ')}<select data-path><option value="direct">${t('Direct pursuit','直追')}</option><option value="flank">${t('Flank','側翼包抄')}</option><option value="weave">${t('Weave','蛇行')}</option></select></label>
 <small>${uiLanguage()==='zh-Hant'?'系統評分將決定初始等級、移速與積極度。':'The system rating determines starting level, movement speed and aggression.'}</small>
 </fieldset>
 <p data-skills>${boss?t('BOSS · 1.5× size · casts 3 skills at once · does not level up','BOSS · 1.5 倍尺寸 · 同時施放 3 種技能 · 不會升級'):t('Wild monster · 5 random weapon skills · does not level up','野生怪物 · 隨機 5 種武器技能 · 不會升級')}</p>
 <footer>${rig?'':reviewPrivacyMarkup(english,ui)}<button data-save>${boss?t('Register and spawn BOSS · costs 1 scroll','登記並生成 BOSS · 消耗 1 張BOSS繪卷'):t('Spawn at current location','在目前位置生成')+(redeem?t(' · costs 1 scroll',' · 消耗 1 張怪物繪卷'):'')}</button><strong data-status role=status></strong></footer></div>`;
 // Suspend competing world/auxiliary submissions before allocating the
 // drawing canvases. Any failed initialization must leave the next tap free
 // to retry, and must return all allocated backing stores and listeners.
 const initialCanvases=[],layoutEvents=new AbortController();
 let focused=false,disposed=false,nameValidation=null,cancelEditorFrame=()=>{};
 function allocate(canvas){
  const ctx=canvas?drawingContext(canvas):layer();
  initialCanvases.push(ctx.canvas);return ctx;
 }
 function dispose(){
  if(disposed)return;disposed=true;
  try{cancelEditorFrame();}catch{}
  layoutEvents.abort();nameValidation?.dispose();
  try{stopWantedFrame(dlg);}catch{}
  for(const c of initialCanvases){try{c.width=c.height=0;}catch{}}
  initialCanvases.length=0;
  dlg.onclose=null;
  if(dlg.open)dlg.close();
  dlg.remove();
  if(focused){ui.paperEditorActive=false;ui.emit?.('paper-editor-focus',{open:false});}
 }
 try{
  document.body.append(dlg);
  ui.paperEditorActive=true;focused=true;ui.emit?.('paper-editor-focus',{open:true});
 const $=sel=>dlg.querySelector(sel),canvas=$('canvas'),viewport=$('[data-viewport]'),view=allocate(canvas),layers=[allocate()],flat=allocate();
 nameValidation=bindDrawingNameValidation($('[data-name]'));
 let order=[0],selected=0,clipSurface=null,clipScratch=null;const thinLayers=new Set();
 const pens={0:['#ff0000',5]};
 const history=[],redo=[],snapshotPool=[];
 let quad=false,worm=false,bones=structuredClone(human),tab=0,erase=false,drag=null,cached=null,busy=false,sx=1,sy=1;
 const slot=boss?'boss':redeem?'scroll':'gm',owner=ui.self?.key??ui.world?.profile?.key;
 const draft=rig?null:drafts.get(slot);
 const trace=draft&&owner===draft.owner&&draft.trace?draft.trace:createDrawingTrace();
 let submitted=false,dirty=false;
 let zoom=1,panX=0,panY=0,pinch=null,gestureConsumed=false,firstTouch=null;
 const touches=new Map();
 function updateZoom(){
  canvas.style.transform=`translate(${panX}px,${panY}px) scale(${zoom})`;
  $('[data-zoom-status]').textContent=(uiLanguage()==='zh-Hant'?'雙指縮放 · ':'Pinch to zoom · ')+Math.round(zoom*100)+'%';
 }
 function touchPair(){
  const [a,b]=touches.values();return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)};
 }
 function zoomGesture(){
  const next=touchPair(),ratio=Math.min(5,Math.max(.65,pinch.zoom*next.d/Math.max(1,pinch.d)))/pinch.zoom;
  zoom=pinch.zoom*ratio;
  const r=pinch.rect,cx=r.left+r.width/2,cy=r.top+r.height/2;
  const cap=(v,n)=>Math.max(-n,Math.min(n,v));
  panX=cap(next.x-cx-(pinch.x-cx-pinch.panX)*ratio,Math.max(0,(zoom-1)*r.width/2));
  panY=cap(next.y-cy-(pinch.y-cy-pinch.panY)*ratio,Math.max(0,(zoom-1)*r.height/2));
  updateZoom();
 }
 if(draft&&owner===draft.owner){
  order=draft.order||[0];selected=order.includes(draft.selected)?draft.selected:order.at(-1);
  for(const [i,id] of order.entries()){layers[id]??=allocate();layers[id].putImageData(draft.images[i],0,0);}
  for(const id of draft.thinLayers||[])thinLayers.add(id);
  Object.assign(pens,draft.pens);
  ({quad,bones,tab,sx,sy}=draft);if(![0,2,4].includes(tab))tab=0;worm=draft.worm===true;
  $('[data-type]').selectedIndex=worm?2:Number(quad);
  for(const [id,value] of Object.entries(draft.controls)){
   if(id==='wild')continue; // Wild spawning is an explicit decision for each opening.
   const el=$('[data-'+id+']');if(el)el[el.type==='checkbox'?'checked':'value']=value;
  }
  dirty=true;
 }
 if(rig){
  if(rig.image.naturalWidth!==1024||rig.image.naturalHeight!==512)throw Error(t('Invalid original atlas','原始圖檔尺寸不符'));
  const atlas=layer(1024,512);
  try{
   atlas.drawImage(rig.image,0,0);
   const pixels=restorePaperAtlas(atlas.getImageData(0,0,1024,512).data);
   if(!pixels.some((value,i)=>i%4===3&&value>=7))throw Error(t('Original artwork is empty','原始圖檔為空'));
   layers[0].putImageData(new ImageData(pixels,256,256),0,0);
  }finally{atlas.canvas.width=atlas.canvas.height=0;}
  ({quad}=rig.paper);worm=rig.paper.worm===true;bones=restorePaperBones(rig.paper);tab=2;
  $('[data-type]').selectedIndex=worm?2:Number(quad);
  $('[data-name]').value=rig.name||'';$('[data-name]').readOnly=true;
  for(const b of dlg.querySelectorAll('[data-tab]:not([data-tab="2"]),[data-flip],fieldset,[data-skills],header>span'))b.hidden=true;
  $('[data-save]').textContent=t('Save skeleton only','僅儲存骨架');
  const note=document.createElement('small');note.textContent=rig.paper.bones?t('Artwork, level, stats and owner will remain unchanged.','原始畫作、等級、素質及擁有者皆不變。'):t('Older data stores joint positions only. Endpoint defaults are estimated; adjust them manually.','舊版資料僅保存關節位置；末端依預設推估，可手動調整。');
  $('[data-save]').before(note);
 }
 // Retain a prior draft until initialization has actually completed.
 const point=(e,r=canvas.getBoundingClientRect())=>{
  const clip=v=>Math.min(255,Math.max(0,Math.round(v)));
  return [clip((e.clientX-r.left)*256/r.width),clip((e.clientY-r.top)*256/r.height)];
 };
 const handles=[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]];
 // Pointer events collect geometry only. Completed strokes are queued,
 // not synchronously finalized on pointerup. A new pointer can immediately
 // start even while an earlier outline is waiting for its display frame.
 // FIFO jobs preserve style, geometry and independent undo snapshots.
 let paintFrame=0,fullPaint=false;
 const pending=[];
 function configureBrush(ctx,job,color){
  ctx.globalCompositeOperation=job.erase?'destination-out':'source-over';
  ctx.strokeStyle=color;ctx.lineWidth=job.width;ctx.lineCap='round';ctx.lineJoin='round';
 }
 function drawBuffered(ctx,job,color){
  configureBrush(ctx,job,color);
  const points=job.segments;
  for(let i=0;i<points.length;i+=4){
   const x=points[i],y=points[i+1],u=points[i+2],v=points[i+3];
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u===x&&v===y?u+.01:u,v);ctx.stroke();
  }
 }
 function ensureClip(){clipSurface??=allocate();clipScratch??=allocate();}
 function makeClip(job){
  clipSurface.clearRect(0,0,256,256);
  for(const id of job.clipLayers)clipSurface.drawImage(layers[id].canvas,0,0);
 }
 function clippedDraw(target,area,draw){
  clipScratch.clearRect(...area);
  clipScratch.save();clipScratch.beginPath();clipScratch.rect(...area);clipScratch.clip();
  draw(clipScratch);clipScratch.globalCompositeOperation='destination-in';clipScratch.drawImage(clipSurface.canvas,...area,...area);clipScratch.restore();
  target.save();target.globalCompositeOperation='source-over';target.drawImage(clipScratch.canvas,...area,...area);target.restore();
 }
 function queueBrush(job,x,y,u,v){job.segments.push(x,y,u,v);}
 function cancelPaintFrame(){
  if(paintFrame)cancelAnimationFrame(paintFrame);
  paintFrame=0;fullPaint=false;
 }
 cancelEditorFrame=cancelPaintFrame;
 function mergeRegion(a,b){
  if(!a)return b;if(!b)return a;
  a[0]=Math.min(a[0],b[0]);a[1]=Math.min(a[1],b[1]);
  a[2]=Math.max(a[2],b[2]);a[3]=Math.max(a[3],b[3]);return a;
 }
 function flushQueuedPaint(){
  const start=performance.now();let region=null,full=fullPaint;
  cancelPaintFrame();
  const present=()=>{
   if(full)render();else if(region)render([region[0],region[1],region[2]-region[0],region[3]-region[1]]);
   region=null;full=false;
  };
  while(pending.length){
   const job=pending[0];
   if(job.cancelled){discardSnapshot(job);cached=null;pending.shift();full=true;continue;}
   if(!job.saved){
    save({tab:job.tab,layer:job.layer,stroke:true},job.touch&&!job.ended?job:null);job.saved=true;
    if(!job.erase&&job.width<1)thinLayers.add(job.layer);
    job.threshold=thinLayers.has(job.layer)?SUBPIXEL_OUTLINE_ALPHA:96;
    if(job.fillClosed)job.exterior=outlineExterior(layers[job.layer].getImageData(0,0,256,256).data,256,256,job.threshold);
    if(job.clipLayers)makeClip(job);
   }
   if(job.segments.length){
    const target=layers[job.layer],r=job.region,area=r?[r[0],r[1],r[2]-r[0],r[3]-r[1]]:[0,0,256,256];
    if(job.clipLayers)clippedDraw(target,area,c=>drawBuffered(c,job,job.color));else drawBuffered(target,job,job.color);
    region=mergeRegion(region,job.region);
    job.segments.length=0;job.region=null;
   }
   if(!job.ended)break;
   if(job.complete&&job.hasTravel&&job.exterior){
    const target=layers[job.layer],{inside,count}=newlyClosedOutline(job.exterior,target.getImageData(0,0,256,256).data,256,256,job.threshold);
    if(count){if(job.clipLayers)clippedDraw(target,[0,0,256,256],c=>outlineFillMask(c,inside,256,256,job.fillColor));else outlineFillMask(target,inside,256,256,job.fillColor);full=true;}
   }
   cached=null;
   commitSnapshot(job);pending.shift();
  }
  present();buttons();
  const elapsed=performance.now()-start;
  if(elapsed>=50)window.templeIphoneDiag?.rare('paper-raster-delay',Math.round(elapsed));
 }
 function schedulePaint(){if(!paintFrame)paintFrame=requestAnimationFrame(()=>{paintFrame=0;flushQueuedPaint();});}
 function queueFullPaint(){fullPaint=true;schedulePaint();}
 function queuePaint(job,left,top,right,bottom){
  job.region=mergeRegion(job.region,[left,top,right,bottom]);schedulePaint();
 }
 const headGuide=$('[data-head-guide]');
 function updateHeadGuide(){
  headGuide.hidden=!quad;
  if(!quad)return;
  const torso=bones[0],jaw=worm?bones[1]:bones[2],reference=worm?bones[7]:torso,dx=jaw[2]-(reference[0]+reference[2])/2;
  const dy=jaw[3]-(reference[1]+reference[3])/2;
  const position=Math.abs(dx)>=8?(dx<0?0:1):(dy<0?2:3);
  const side=(english?['← left','right →','↑ top','↓ bottom']:['← 左側','右側 →','↑ 上方','↓ 下方'])[position];
  const text=english?(worm?'Worm head: ':'Quadruped head: ')+side+'. Draw the head here, with the tail on the opposite side.':(worm?'蠕動怪物的頭在畫布':'四足怪物的頭在畫布')+side+'，尾巴畫在另一側。';
  if(headGuide.textContent!==text)headGuide.textContent=text;
 }
 function render(region){
  if(region){
   flat.save();flat.beginPath();flat.rect(...region);flat.clip();
  }
  // Clip and copy only the affected pixels, rather than submitting full
  // layer surfaces to the compositor for every tiny pointer movement.
  const area=region||[0,0,256,256];
  const blit=ctx=>flat.drawImage(ctx.canvas,...area,...area);
  flat.clearRect(...area);
  flat.globalCompositeOperation='source-over';
  for(const id of order)blit(layers[id]);
  if(region){
   flat.restore();
   view.clearRect(...region);view.drawImage(flat.canvas,...region,...region);return;
  }
  view.clearRect(0,0,256,256);
  if(tab===4){
   const w=56*sx,h=56*sy;
   view.drawImage(flat.canvas,128-w,128-h,w*2,h*2);
   view.strokeStyle='#153fbf';view.lineWidth=1;view.strokeRect(128-w,128-h,w*2,h*2);
   view.fillStyle='#153fbf';
   for(const [i,j] of handles)view.fillRect(123+i*w,123+j*h,10,10);
   $('[data-measure]').textContent=Math.round(sx*100)+'% × '+Math.round(sy*100)+'%';
   return;
  }
  view.drawImage(flat.canvas,0,0);
  if(tab===2)bones.slice(0,quad?8:7).forEach(([x,y,u,v],i)=>{
   view.strokeStyle='#222';view.lineWidth=4;view.beginPath();view.moveTo(x,y);view.lineTo(u,v);view.stroke();
   view.strokeStyle=view.fillStyle=colors[i];view.lineWidth=2;view.stroke();
   view.beginPath();view.arc(x,y,6,0,Math.PI*2);view.fill();view.strokeStyle='#111';view.stroke();
   view.fillRect(u-4,v-4,8,8);view.strokeRect(u-4,v-4,8,8);
  });
 }
 function tools(redraw=true){
  updateHeadGuide();
  for(const b of dlg.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',+b.dataset.tab===tab);
  $('[data-pick]').setAttribute('aria-pressed',sampling);
  $('[data-outline]').hidden=tab!==0;dlg.querySelector('.drawing-layer-controls').hidden=tab!==0;if(tab!==0)layerControls.close();
  $('[data-erase]').setAttribute('aria-pressed',erase);
  $('[data-pens]').hidden=!pens[tab];$('[data-frame]').hidden=tab!==4;
  if(pens[tab]){
   $('[data-chip]').style.backgroundColor=$('[data-color]').value=pens[tab][0];$('[data-size]').value=pens[tab][1];$('[data-width]').textContent=pens[tab][1]+' px';
  }
  $('[data-help]').innerHTML=tab===2?t('Drag circles to position joints and squares to align endpoints. Nearby strokes follow the bones.<br>','拖曳圓點定位關節，方點對準末端。鄰近筆畫會跟著骨頭動。<br>')+(worm?(english?wormLabelsEn:wormLabels):(english?labelsEn:labels)).slice(0,quad?8:7).map((s,i)=>'<b style="background:'+colors[i]+'">'+s+'</b>').join(' '):
   tab===4?t('Drag corners or edges to resize. Unlock to adjust width and height independently.','拖曳角點或邊框調整大小。取消鎖定可分開調整寬高。'):
   t('Paint freely on the selected layer. Clip to painted areas confines new ink to the current and lower layers. Enable Fill closed outlines to fill newly enclosed regions.','在選取的圖層自由繪畫。限制筆觸時只能畫在當前及下方圖層已有筆跡的區域；勾選填底色可填入新形成的封閉面。');
  if(redraw){cancelPaintFrame();render();}
 }
 // Copy on-device, never synchronously read pixels while drawing.
 function snapshot(c,reuse){
  const copy=reuse||snapshotPool.pop()||layer();
  copy.globalCompositeOperation='copy';copy.drawImage(c.canvas,0,0);
  copy.globalCompositeOperation='source-over';return copy;
 }
 function recycle(ctx){
  if(!ctx?.canvas)return;
  // Reuse backing stores for both paint layers and automatic fills.
  if(snapshotPool.length<4)snapshotPool.push(ctx);
  else ctx.canvas.width=ctx.canvas.height=0;
 }
 function release(h){recycle(h?.data);}
 function clear(stack){for(const h of stack)release(h);stack.length=0;}
 const paintLayer=(id=selected)=>layers[id];
 function buttons(){
  const undo=$('[data-undo]'),again=$('[data-redo]');
  const canUndo=!!(history.length||pending.length||drag?.undoSnapshot),canRedo=!!redo.length&&(!pending.length||pending.at(-1).saved);
  if(undo.disabled===canUndo)undo.disabled=!canUndo;if(again.disabled===canRedo)again.disabled=!canRedo;
 }
 function pushHistory(h){clear(redo);if(history.length===12)release(history.shift());history.push(h);dirty=true;}
 function save(h,tentative=null){
  if(!tentative){dirty=true;clear(redo);}
  const old=!tentative&&history.length===12?history.shift():null;
  if(h.stroke){
   h.data=snapshot(paintLayer(h.layer),old?.data?.canvas?old.data:null);
   h.thin=thinLayers.has(h.layer);
  }else release(old);
  if(tentative)tentative.undoSnapshot=h;else history.push(h);
  buttons();return h;
 }
 function commitSnapshot(job){
  if(job.undoSnapshot){pushHistory(job.undoSnapshot);job.undoSnapshot=null;}
 }
 function discardSnapshot(job){
  const h=job.undoSnapshot;if(!h)return;
  if(h.tab===4){sx=h.sx;sy=h.sy;}
  else if(h.tab===2){bones=h.data;}
  else{
   const old=layers[h.layer];layers[h.layer]=h.data;recycle(old);
   if(h.thin)thinLayers.add(h.layer);else thinLayers.delete(h.layer);
  }
  job.undoSnapshot=null;cached=null;
 }
 // Reflection is its own inverse. Reuse one existing scratch surface for
 // all layers, and transform the rig in the same source coordinates.
 function flipDrawing(axis){
  const horizontal=axis==='x';
  for(const ctx of order.map(id=>layers[id])){
   const source=snapshot(ctx);
   ctx.save();
   ctx.setTransform(horizontal?-1:1,0,0,horizontal?1:-1,horizontal?256:0,horizontal?0:256);
   ctx.globalCompositeOperation='copy';
   ctx.imageSmoothingEnabled=false;
   ctx.drawImage(source.canvas,0,0);
   ctx.restore();
   recycle(source);
  }
  bones=bones.map((bone,i)=>quad||i<7?bone.map((v,k)=>(k%2===0)===horizontal?255-v:v):bone);
  cached=null;
 }
 // Swap the affected layer only. Both stacks share the same twelve slots.
 function swap(from,to){
  const h=from.pop();if(!h)return;
  if(h.flip){flipDrawing(h.flip);to.push(h);buttons();return;}
  if(h.order){tab=0;[order,h.order]=[h.order,order];[selected,h.selected]=[h.selected,selected];cached=null;layerControls.render();to.push(h);buttons();return;}
  if(from===history)trace.undo();
  tab=h.tab;cached=null;
  if(tab===2)[bones,h.data]=[h.data,bones];
  else if(tab===4)[sx,sy,h.sx,h.sy]=[h.sx,h.sy,sx,sy];
  else{
   selected=h.layer;[layers[selected],h.data]=[h.data,layers[selected]];
   const thin=thinLayers.has(selected);if(h.thin)thinLayers.add(selected);else thinLayers.delete(selected);h.thin=thin;layerControls.render();
  }
  to.push(h);buttons();
 }
 const layerControls=bindDrawingLayers(dlg,t,{order:()=>order,selected:()=>selected,locked:()=>busy||!!drag||gestureConsumed||tab!==0||!!rig,
  select:id=>{flushQueuedPaint();selected=id;},
  add:()=>{flushQueuedPaint();const id=Array.from({length:MAX_DRAW_LAYERS},(_,i)=>i).find(i=>!order.includes(i));if(id===undefined)return;try{layers[id]??=allocate();}catch(error){$('[data-status]').textContent=t('Drawing resources unavailable. Try another layer later.','繪圖資源暫時不足，請稍後再新增圖層。');return;}pushHistory({order:[...order],selected});layers[id].clearRect(0,0,256,256);thinLayers.delete(id);order=[...order,id];selected=id;cached=null;buttons();render();},
  reorder:(id,target)=>{flushQueuedPaint();const from=order.indexOf(id),to=order.indexOf(target);if(from===to||to<0)return;pushHistory({order:[...order],selected});const next=[...order];next.splice(from,1);next.splice(to,0,id);order=next;cached=null;buttons();render();}
 });
 let sampling=false;
 const picker=$('[data-color]');
 picker.onclick=e=>{const age=performance.now()-e.timeStamp;if(age>=80&&age<10000)window.templeIphoneDiag?.rare('paper-color-delay',Math.round(age));};
 picker.oninput=picker.onchange=e=>{
  if(!pens[tab]||busy||drag||gestureConsumed)return;
  if(window.templeIphoneDiag&&Number.isFinite(e.timeStamp)){const age=performance.now()-e.timeStamp;if(age>=80&&age<10000)window.templeIphoneDiag.rare('paper-color-delay',Math.round(age));}
  const color=e.target.value;
  if(color!==pens[tab][0]){
   $('[data-chip]').style.backgroundColor=pens[tab][0]=color;
  }
 };
 bindDrawingWidthSlider($('[data-size]'));
 $('[data-fill-closed]').onchange=()=>{dirty=true;};
 $('[data-size]').oninput=e=>{
  if(pens[tab])pens[tab][1]=+e.target.value;
  $('[data-width]').textContent=e.target.value+' px';
 };
 function stroke(e){
  if(!drag||drag.id!==e.pointerId)return;
  if(pens[tab]){
   const samples=e.getCoalescedEvents?.(),r=drag.rect;
   let left=drag.x,right=left,top=drag.y,bottom=top,changed=false;
   const n=samples?.length||0;
   for(let i=0;i<=n;i++){
    const sample=i<n?samples[i]:e,[x,y]=point(sample,r);
    if(x===drag.x&&y===drag.y&&drag.drawn)continue;
    changed=drag.drawn=true;cached=null;
    trace.move(x,y,sample.timeStamp??e.timeStamp);
    queueBrush(drag,drag.x,drag.y,x,y);
    if(x!==drag.x||y!==drag.y)drag.hasTravel=true;
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    drag.x=x;drag.y=y;
   }
   if(!changed)return;
   const pad=Math.ceil(drag.width/2)+2;
   left=Math.max(0,left-pad);top=Math.max(0,top-pad);
   queuePaint(drag,left,top,Math.min(256,right+pad),Math.min(256,bottom+pad));
   return;
  }
  const [x,y]=point(e,drag.rect);
  if(tab===4){
   let a=drag.i?1+(x-drag.x)*drag.i/(56*drag.sx):1;
   let b=drag.j?1+(y-drag.y)*drag.j/(56*drag.sy):1;
   if($('[data-lock]').checked){
    const scale=Math.min(2/Math.max(drag.sx,drag.sy),Math.max(.4/Math.min(drag.sx,drag.sy),Math.abs(a-1)>Math.abs(b-1)?a:b));
    a=b=scale;
   }
   sx=Math.min(2,Math.max(.4,drag.sx*a));sy=Math.min(2,Math.max(.4,drag.sy*b));
  }else if(tab===2){cached=null;bones[drag.i][drag.j]=x;bones[drag.i][drag.j+1]=y;updateHeadGuide();}
  render();
 }
 function startPointer(e){
  if(drag||busy)return;
  e.preventDefault();
  if(sampling||!pens[tab])flushQueuedPaint();
  const age=performance.now()-e.timeStamp;if(age>=80&&age<10000)window.templeIphoneDiag?.rare('paper-pointer-delay',Math.round(age));
  const rect=canvas.getBoundingClientRect(),[x,y]=point(e,rect);let i=0,j=0,best=20;
  if(sampling){
   const pixel=flat.getImageData(x,y,1,1).data;
   if(!pixel[3])return;
   picker.value='#'+hex(pixel[0])+hex(pixel[1])+hex(pixel[2]);
   picker.onchange({type:'change',target:picker});
   sampling=false;tools();return;
  }
  const touch=e.pointerType==='touch';
  if(tab===4){
   for(const [a,b] of handles){
    const d=Math.hypot(x-128-a*sx*56,y-128-b*sy*56);
    if(d<best){best=d;i=a;j=b;}
   }
   if(best===20)return;
   drag={id:e.pointerId,x,y,i,j,sx,sy,rect,touch};
   save({tab,sx,sy},touch?drag:null);
  }else if(tab===2){
   bones.slice(0,quad?8:7).forEach((b,k)=>{for(const t of [0,2]){
    const d=Math.hypot(x-b[t],y-b[t+1]);if(d<best){best=d;i=k;j=t;}
   }});
   if(best===20)return;
   drag={id:e.pointerId,x,y,i,j,sx,sy,rect,touch};
   save({tab,data:structuredClone(bones)},touch?drag:null);
  }
  if(pens[tab]&&!erase&&$('[data-clip]').checked){try{ensureClip();}catch(error){$('[data-status]').textContent=t('Clipping resources unavailable. Try again.','剪裁資源暫時不足，請重試。');return;}}
  drag??={id:e.pointerId,x,y,i,j,sx,sy,rect,touch};
  if(pens[tab]){
   Object.assign(drag,{tab,layer:selected,erase,color:pens[tab][0],width:pens[tab][1],segments:[],region:null});
   if(!erase&&$('[data-clip]').checked)drag.clipLayers=order.slice(0,order.indexOf(selected)+1);
   if(touch)drag.traceBefore=trace.checkpoint();
   trace.begin(x,y,e.timeStamp,drag.color,drag.width,erase);
   if(tab===0&&!erase){drag.fillClosed=$('[data-fill-closed]').checked;drag.fillColor=$('[data-fill-color]').value;}
   pending.push(drag);if(!touch)dirty=true;buttons();
  }
  if(!touch)try{canvas.setPointerCapture(e.pointerId);}catch{}stroke(e);
 };
 // Layout is stable during a captured stroke. Refresh its bounds only when
 // the dialog really scrolls or the viewport changes, not per input sample.
 const layoutChanged=()=>{if(drag)drag.rect=canvas.getBoundingClientRect();if(pinch)pinch.rect=viewport.getBoundingClientRect();};
 $('[data-scroll]').addEventListener('scroll',layoutChanged,{passive:true,signal:layoutEvents.signal});
 window.addEventListener('resize',layoutChanged,{passive:true,signal:layoutEvents.signal});
 window.visualViewport?.addEventListener('resize',layoutChanged,{passive:true,signal:layoutEvents.signal});
 function cancelForPinch(){
  if(!drag)return;
  if(drag.touch){
   const job=drag;drag=null;
   if(pens[tab]){
    trace.restore(job.traceBefore);job.cancelled=job.ended=true;queueFullPaint();
   }else{discardSnapshot(job);updateHeadGuide();render();buttons();}
   return;
  }
 }
 const finishPointer=e=>{
  if(drag?.id!==e.pointerId)return;
  if(e.type==='pointerup')stroke(e);
  if(pens[tab]){
   drag.ended=true;drag.complete=e.type==='pointerup';
   trace.finish();schedulePaint();
  }else commitSnapshot(drag);
  drag=null;
 };
 const nativeTouch='ontouchstart' in window||navigator.maxTouchPoints>0;
 const nativePointer=e=>nativeTouch&&e.isTrusted&&e.pointerType==='touch';
 const pointerDown=e=>{
  if(busy||e.button>0)return;
  if(e.pointerType!=='touch'){if(e.target===canvas)startPointer(e);return;}
  if(!viewport.contains(e.target))return;
  e.preventDefault();touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  // Pointer captures belong to the stationary viewport, not the moving sheet.
  try{viewport.setPointerCapture(e.pointerId);}catch{}
  if(touches.size>=2){
   if(!gestureConsumed&&!drag?.touch&&drag)return; // Do not interrupt a stylus.
   if(!gestureConsumed){firstTouch=null;cancelForPinch();pinch={...touchPair(),zoom,panX,panY,rect:viewport.getBoundingClientRect()};gestureConsumed=true;}
   return;
  }
  if(!gestureConsumed&&!drag&&e.target===canvas)firstTouch=e;
 };
 const pointerMove=e=>{
  if(touches.has(e.pointerId)){
   touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(gestureConsumed){if(pinch&&touches.size>=2)zoomGesture();return;}
   if(firstTouch?.pointerId===e.pointerId&&!sampling){
    const start=firstTouch;firstTouch=null;startPointer(start);
   }
  }
  stroke(e);
 };
 const pointerStop=e=>{
  if(touches.has(e.pointerId)){
   touches.delete(e.pointerId);
   if(gestureConsumed){pinch=null;if(!touches.size)gestureConsumed=false;return;}
   if(firstTouch?.pointerId===e.pointerId){
    const start=firstTouch;firstTouch=null;
    if(e.type==='pointerup')startPointer(sampling?e:start);
   }
  }
  finishPointer(e);
 };
 viewport.addEventListener('pointerdown',e=>{if(!nativePointer(e))pointerDown(e);});
 viewport.addEventListener('pointermove',e=>{if(!nativePointer(e))pointerMove(e);});
 // Document capture handles releases outside the viewport. Native iOS touch
 // cancellations are independent of pointer capture and must use TouchList.
 for(const type of ['pointerup','pointercancel'])document.addEventListener(type,e=>{if(!nativePointer(e))pointerStop(e);},{capture:true,signal:layoutEvents.signal});
 viewport.addEventListener('lostpointercapture',e=>{if(!nativePointer(e)&&!touches.has(e.pointerId))finishPointer(e);});
 if(nativeTouch){
  const nativeId=t=>'touch:'+t.identifier;
  const sample=(t,type,e)=>({pointerId:nativeId(t),pointerType:'touch',button:0,clientX:t.clientX,clientY:t.clientY,timeStamp:e.timeStamp,target:t.target,type,preventDefault:()=>{if(e.cancelable)e.preventDefault();}});
  const nativeEvent=e=>{
   for(const id of touches.keys())if(typeof id==='string'&&![...e.touches].some(t=>nativeId(t)===id)&&![...e.changedTouches].some(t=>nativeId(t)===id))pointerStop({pointerId:id,type:'pointercancel'});
   for(const t of e.changedTouches){
    const id=nativeId(t);
    if(e.type==='touchstart'){if(viewport.contains(t.target))pointerDown(sample(t,'pointerdown',e));}
    else if(touches.has(id)||drag?.id===id){
     if(e.cancelable)e.preventDefault();
     if(e.type==='touchmove')pointerMove(sample(t,'pointermove',e));
     else pointerStop(sample(t,e.type==='touchend'?'pointerup':'pointercancel',e));
    }
   }
  };
  for(const type of ['touchstart','touchmove','touchend','touchcancel'])viewport.addEventListener(type,nativeEvent,{passive:false});
 }
 dlg.onclick=e=>{
  if(busy||drag||gestureConsumed)return;
  const b=e.target.dataset;
  if(b.tab||b.flip||'undo'in b||'redo'in b)flushQueuedPaint();
  if('clearLayer'in b){flushQueuedPaint();save({tab:0,layer:selected,stroke:true});layers[selected].clearRect(0,0,256,256);thinLayers.delete(selected);cached=null;render();return;}
  if('pick'in b){flushQueuedPaint();sampling=!sampling;erase=false;tools(false);return;}
  if(b.tab){tab=+b.tab;erase=false;}
  else if('erase'in b){flushQueuedPaint();erase=!erase;sampling=false;tools(false);return;}
  else if(b.flip){flipDrawing(b.flip);pushHistory({flip:b.flip});buttons();}
  else if('undo'in b)swap(history,redo);
  else if('redo'in b)swap(redo,history);
  else return;
  sampling=false;
  tools();
 };
 $('[data-type]').onchange=e=>{if(drag||gestureConsumed)return;flushQueuedPaint();worm=e.target.selectedIndex===2;quad=e.target.selectedIndex!==0;bones=structuredClone(worm?wormBones:quad?animal:human);clear(history);clear(redo);buttons();cached=null;tools();};
 dlg.oninput=()=>{dirty=true;};
 $('[data-close]').onclick=()=>dlg.close();
 dlg.oncancel=e=>{if(busy)e.preventDefault();};
 dlg.onkeydown=e=>e.stopPropagation();
 dlg.onclose=()=>{
  try{
   if(drag&&pens[tab]){drag.ended=true;drag.complete=false;}
   else if(drag)commitSnapshot(drag);
   trace.finish();drag=null;flushQueuedPaint();
   if(!rig&&submitted)drafts.delete(slot);
   else if(!rig&&dirty){
    const controls={};
    for(const id of ['name','lock','fill-closed','fill-color','clip','path']){
     const el=$('[data-'+id+']');if(el)controls[id]=el.type==='checkbox'?el.checked:el.value;
    }
    drafts.set(slot,{owner,images:order.map(id=>layers[id].getImageData(0,0,256,256)),
     order:[...order],selected,thinLayers:[...thinLayers],pens,quad,worm,bones,tab,sx,sy,controls,trace});
   }
  }catch(error){
   console.warn('Drawing editor close recovery',error);
   if(!submitted)ui.toast(t('The latest drawing could not be saved as a local draft. No scroll was spent.','最新的繪圖暫存失敗，未扣除繪卷。'));
   window.templeIphoneDiag?.mark('paper-close-failed');
  }finally{
   // A lost Canvas2D context may make a flush/snapshot fail. Its error must
   // not strand a modal or prevent controller/renderer recovery.
   try{
    cancelPaintFrame();
    for(const job of pending)if(job.undoSnapshot)release(job.undoSnapshot);
    pending.length=0;
    clear(history);clear(redo);
    for(const ctx of snapshotPool)ctx.canvas.width=ctx.canvas.height=0;
    snapshotPool.length=0;
    for(const c of [view,flat,...layers])if(c)c.canvas.width=c.canvas.height=0;
   }finally{dispose();}
  }
 };
 $('[data-save]').onclick=async()=>{
  if(busy||drag||gestureConsumed)return;
  const status=$('[data-status]'),name=rig?$('[data-name]').value.trim():nameValidation.value();
  if(!rig&&!name){status.textContent=t('Name your monster first','請先為怪物取名');return;}
  flushQueuedPaint();
  const wildRequested=!rig&&redeem&&!boss&&$('[data-wild]')?.checked===true;
  busy=true;
  try{
   if(wildRequested&&!await confirmWildMonsterRelease(english,layoutEvents.signal))return;
   if(disposed||!dlg.open)return;
   dlg.inert=true;status.textContent=rig?t('Saving skeleton…','儲存骨架中…'):t('Spawning…','生成中…');
   if(!cached){
    const {canvas:atlas,pivots,bounds,bonePoints,sample,evaluation}=bake(rig?layers[0]:flat,bones,quad,rig?null:trace);
    const blob=await new Promise(resolve=>atlas.toBlob(resolve,rig?'image/png':'image/webp',.9));
    atlas.width=atlas.height=0;
    if(!blob)throw Error(t('Unable to export image','無法輸出圖像'));
    await verifyDrawing(blob,atlas,sample);
    const media=await uploadEncodedMedia(network,blob);
    cached={media,pivots,bounds,bonePoints,evaluation,...(rig?{}:{requestId:drawingRequestId()})};
   }
   const {media,pivots,bounds,bonePoints,evaluation}=cached;
   if(rig){
    const result=await sendAction('gm-drawn-monster-rig',{id:rig.id,kind:rig.kind,expectedMedia:rig.paper.media,expectedName:rig.name,media,paper:{quad,worm,pivots,bounds,bones:bonePoints},gmWildControlsV451:true},{throwOnError:true});
    if(!result?.ok||result.monsterAdminId!==rig.id)throw Error(t('Skeleton save was not confirmed','伺服器未確認骨架儲存'));
    submitted=true;dlg.close();ui.emit?.('gm-monster-admin-updated',{id:rig.id});return;
   }
   if(!cached.reviewAttempted){
    cached.reviewAttempted=true;
    status.textContent=t('System rating…','系統評分中…');
    await requestDrawingReview(network,{kind:boss?'boss':'monster',value:media.id,requestId:cached.requestId,image:submittedReviewThumbnail(ui,flat.canvas),consent:true});
   }
   const result=await sendAction(boss?'redeem-boss-scroll':redeem?'redeem-monster-scroll':'gm-enemy-spawn',{requestId:cached.requestId,paper:{name,wild:boss||!redeem||wildRequested,quad,...(worm?{worm:true}:{}),pivots,bounds,bones:bonePoints,sx,sy,
    path:$('[data-path]').value,evaluation},media},{throwOnError:true});
   if(!result)throw Error(t('Please reconnect','請重新連線'));
   submitted=true;drafts.delete(slot);dlg.close();ui.closePanel();
   if(result.guardSummoned){
    ui.toast(name+' · LV '+result.level+t(' summoned. Find it in Bag → Monster; double-click to stow or summon.',' 已召喚。可在背包 → 怪物找到，雙擊收回或召喚。'));
    document.getElementById('toast')?.classList.add('guard-created');
   }
   if(boss&&result.notice)ui.toast(drawingUiMessage(result.notice));
   showDrawingReview(result,ui.world?.wantedSettings?.zalgo);
  }catch(error){status.textContent=drawingUiMessage(error.message);}
  finally{busy=false;dlg.inert=false;}
 };
 if(redeem&&!boss){
  const wild=$('[data-wild]');
  wild.checked=false;
  wild.onchange=()=>{$('[data-skills]').textContent=wild.checked?t('Wild monster · 5 random weapon skills · does not level up','野生怪物 · 隨機 5 種武器技能 · 不會升級'):t('Guardian monster · 1 random weapon skill','守護怪物 · 隨機 1 種武器技能');$('[data-save]').textContent=wild.checked?t('Register and spawn wild monster · costs 1 scroll','登記並生成野生怪物 · 消耗 1 張怪物繪卷'):t('Save and summon · costs 1 scroll','儲存並召喚 · 消耗 1 張怪物繪卷');};
  wild.onchange();
 }
 dlg.showModal();updateZoom();tools();
 mountWantedFrame(dlg,{...ui.world?.wantedSettings?.zalgo,color:'#142fb8'});
 if(draft&&owner!==draft.owner)drafts.delete(slot);
 }catch(error){dispose();throw error;}
}
