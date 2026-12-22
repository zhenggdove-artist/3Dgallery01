import {outlineExterior,newlyClosedOutline,outlineFillMask,hideFilledOutline,bindDrawingWidthSlider,SUBPIXEL_OUTLINE_ALPHA} from './shared/drawing-outline.js';
import {mountWantedFrame,stopWantedFrame} from './wanted-list.js';
import {monsterIcon} from './bag-view.js';
import {uploadEncodedMedia} from './media-ui.js';
import {createDrawingTrace,analyzeDrawingPixels,drawingComment,DRAWING_SCORE_VERSION} from './shared/monster-drawing-score.js';
import {uiLanguage,drawingUiMessage} from './ui-language.js';

const human=[[128,88,128,155],[128,72,128,30],[109,64,145,64],[91,88,45,143],[165,88,211,143],[109,162,87,237],[147,162,169,237],[0,0,0,0]];
const animal=[[85,114,165,114],[182,89,214,58],[193,91,236,98],[153,139,148,219],[177,139,199,219],[70,139,52,219],[94,139,105,219],[62,107,20,61]];
const labels=['軀幹','頭','下顎','左臂／前腳','右臂／前腳','左腿／後腳','右腿／後腳','尾巴'];
const labelsEn=['Torso','Head','Jaw','Left arm / foreleg','Right arm / foreleg','Left leg / hind leg','Right leg / hind leg','Tail'];
const colors=['#ffd33f','#67d6ff','#fe7891','#4ae384','#ac88ff','#ff8a36','#26ddd5','#eb64e5'];
const hex=n=>Math.round(n).toString(16).padStart(2,'0');
function layer(width=256,height=256){
 const c=document.createElement('canvas');c.width=width;c.height=height;return c.getContext('2d',{willReadFrequently:true});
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
  pivots:bones.flatMap(b=>b.slice(0,2)).map(hex).join('')};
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
function showDrawingReview(result){
 if(!Number.isInteger(result.drawingScore))return;
 const english=uiLanguage()!=='zh-Hant';
 const dialog=document.createElement('dialog');
 dialog.id='paper-drawing-review';
 dialog.style.cssText='width:min(360px,85vw);padding:16px;background:#d0d0d0;color:#111;border:3px outset #fff;box-shadow:3px 3px #242247;font:14px system-ui;text-align:center';
 const score=document.createElement('strong'),comment=document.createElement('p'),level=document.createElement('p'),button=document.createElement('button');
 score.style.cssText='display:block;font-size:23px;color:#142fb8';
 score.textContent=(english?'AI artistic rating: ':'AI 藝術性評分：')+result.drawingScore+' / 100';
 comment.textContent=drawingComment(result.drawingComment,english);
 level.textContent=(english?'Initial level: ':'初始等級：')+'Lv '+result.level;
 button.type='button';button.textContent=english?'OK':'確認';
 button.style.cssText='background:#eee;border:2px outset #fff;padding:5px 24px;color:#111';
 dialog.append(score,comment,level);
 if(result.guardStored){const note=document.createElement('p');note.textContent=english?'Three guardians are already summoned. Your new monster is saved in your bag.':'已召喚三隻守護怪物。新怪物已儲存至背包。';dialog.append(note);}
 dialog.append(button);document.body.append(dialog);
 dialog.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.addEventListener('keydown',e=>e.stopPropagation());dialog.showModal();
}
export function openPaperEditor({network,sendAction,ui,redeem=false,boss=false}){
 if(document.getElementById('paper-editor'))return;
 const english=uiLanguage()!=='zh-Hant',t=(en,zh)=>english?en:zh;
 const dlg=document.createElement('dialog');dlg.id='paper-editor';dlg.className='wanted-window';dlg.lang=english?'en':'zh-Hant';
 dlg.innerHTML=`<style>
 #paper-editor{width:min(660px,94vw);max-height:90dvh;padding:18px;background:#ccc;color:#111;font:14px system-ui;overflow:hidden}
 #paper-editor [data-scroll]{max-height:calc(90dvh - 44px);overflow:auto;overscroll-behavior:contain;touch-action:pan-y}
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
 #paper-editor [aria-pressed=true],#paper-editor [data-save]{background:#122a84;color:white}
 #paper-editor [data-head-guide]{display:block;text-align:center;margin:4px 0 6px;color:#122a84;font-weight:bold}
 #paper-editor [data-viewport]{width:min(100%,44dvh);margin:auto;aspect-ratio:1;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;background:#dedede}
 #paper-editor [data-sheet]{display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;transform-origin:center;background:repeating-conic-gradient(#dedede 0 25%,#fff 0 50%) 0/24px 24px}
 #paper-editor input{width:auto;vertical-align:middle}#paper-editor label{display:inline-block;padding:3px}
 </style>
 <div data-scroll><header><b>${boss?t('BOSS scroll','BOSS 卷軸'):redeem?monsterIcon:t('GM / Paper enemy','GM ／ 紙片敵人')}</b><select data-type><option>${t('Biped','雙足')}</option><option>${t('Quadruped + tail','四足＋尾巴')}</option></select>
 <label>${t('Name ','名字 ')}<input data-name maxlength=32 required placeholder="${t('Monster name','怪物名稱')}"></label><span>${uiLanguage()==='zh-Hant'?'AI 將評分怪物的藝術性':'AI will rate the monster’s artistic quality'} · Lv 1–20</span><button data-close style="margin-left:auto">${t('Close','關閉')}</button></header>
 <nav><button data-tab=0>${t('1 Outline','1 輪廓')}</button><button data-tab=3>${t('2 Base color','2 底色')}</button><button data-tab=1>${t('3 Texture','3 紋理')}</button><button data-tab=2>${t('4 Skeleton','4 骨架')}</button><button data-tab=4>${t('5 Size','5 尺寸')}</button><button data-undo disabled>${t('Undo','復原')}</button><button data-redo disabled>${t('Redo','重做')}</button><button type="button" data-flip="x">${english?'Flip left/right':'左右翻轉'}</button><button type="button" data-flip="y">${english?'Flip up/down':'上下翻轉'}</button></nav>
 <div data-pens><label>${t('Color ','顏色 ')}<span data-chip><input data-color type=color value="#ff0000"></span></label><label>${t('Brush width ','筆寬 ')}<input type=range min=.5 max=60 step=.5 value=5 data-size></label><span data-width></span> <button data-erase>${t('Eraser','橡皮擦')}</button> <button data-pick>${t('Eyedropper','吸色')}</button><span data-outline><label><input type=checkbox data-fill-closed>${english?'Fill closed outlines':'線條閉合後填上底色'}</label><label><input type=checkbox data-no-line disabled>${english?'Hide filled outline':'填色後隱藏線條'}</label></span></div>
 <div data-frame hidden><label><input data-lock type=checkbox checked>${t('Lock aspect ratio','等比例')}</label> <span data-measure></span></div>
 <small data-head-guide aria-live="polite" hidden></small><div data-viewport><canvas data-sheet width=256 height=256></canvas></div><small data-zoom-status style="display:block;text-align:center">${t('Pinch to zoom · 100%','雙指縮放 · 100%')}</small><p data-help></p>
 <fieldset><legend>${t('Art Master behavior','藝術大師行為')}</legend>
 ${redeem&&!boss?`<label><input type="checkbox" data-wild>${t('Create a wild monster (patrols and respawns on the map, not stored in your bag)','製造野生怪物（在地圖巡邏並重生，不進背包）')}</label>`:''}
 <label>${t('Route ','路線 ')}<select data-path><option value="direct">${t('Direct pursuit','直追')}</option><option value="flank">${t('Flank','側翼包抄')}</option><option value="weave">${t('Weave','蛇行')}</option></select></label>
 <small>${uiLanguage()==='zh-Hant'?'AI 藝術性評分將決定初始等級、移速與積極度。':'The AI artistic rating determines starting level, movement speed and aggression.'}</small>
 </fieldset>
 <p data-skills>${boss?t('BOSS · 1.5× size · casts 3 skills at once · does not level up','BOSS · 1.5 倍尺寸 · 同時施放 3 種技能 · 不會升級'):t('Wild monster · 5 random weapon skills · does not level up','野生怪物 · 隨機 5 種武器技能 · 不會升級')}</p>
 <footer><button data-save>${boss?t('Register and spawn BOSS · costs 1 scroll','登記並生成 BOSS · 消耗 1 卷'):t('Spawn at current location','在目前位置生成')+(redeem?t(' · costs 1 scroll',' · 消耗 1 卷'):'')}</button><strong data-status role=status></strong></footer></div>`;
 document.body.append(dlg);
 const $=sel=>dlg.querySelector(sel),canvas=$('canvas'),viewport=$('[data-viewport]'),view=canvas.getContext('2d',{willReadFrequently:true}),layers=[layer(),layer()],flat=layer();
 let mask=layer(),base=layer(),normalInk=null,displayInk=null,visibleOutline=null,hiddenOutlineDirty=true,thinOutline=false;
 const pens={0:['#ff0000',5],3:['#ffdb52',22],1:['#a33856',7]};
 const history=[],redo=[],snapshotPool=[];
 let quad=false,bones=structuredClone(human),tab=0,erase=false,drag=null,cached=null,busy=false,sx=1,sy=1;
 const slot=boss?'boss':redeem?'scroll':'gm',owner=ui.self?.key??ui.world?.profile?.key;
 const draft=drafts.get(slot);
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
  [mask,base,...layers].forEach((ctx,i)=>ctx.putImageData(draft.images[i],0,0));
  if(draft.normalInk){normalInk=layer();normalInk.putImageData(draft.normalInk,0,0);}
  if(draft.displayInk){displayInk=layer();displayInk.putImageData(draft.displayInk,0,0);}
  thinOutline=!!draft.thinOutline;
  Object.assign(pens,draft.pens);
  ({quad,bones,tab,sx,sy}=draft);
  $('[data-type]').selectedIndex=Number(quad);
  for(const [id,value] of Object.entries(draft.controls)){
   if(id==='wild')continue; // Wild spawning is an explicit decision for each opening.
   const el=$('[data-'+id+']');if(el)el[el.type==='checkbox'?'checked':'value']=value;
  }
  dirty=true;
 }
 drafts.delete(slot);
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
 // The checkbox is a per-stroke tool, not a global layer visibility switch.
 // normalInk holds the exact ordinary ink before/among no-line strokes.
 // It is allocated only once the artist actually uses the new mode.
 function refreshVisibleOutline(){
  if(!normalInk)return layers[0];
  if(!visibleOutline){visibleOutline=layer();hiddenOutlineDirty=true;}
  if(hiddenOutlineDirty){
   const pixels=(displayInk||layers[0]).getImageData(0,0,256,256);
   hideFilledOutline(pixels.data,mask.getImageData(0,0,256,256).data,256,256);
   // A filled edge drawn in the ordinary mode stays exactly as authored,
   // even if a later no-line stroke closes the face or crosses that edge.
   const retained=normalInk.getImageData(0,0,256,256).data;
   for(let i=0;i<retained.length;i+=4)if(!pixels.data[i+3]&&retained[i+3]){
    pixels.data[i]=retained[i];pixels.data[i+1]=retained[i+1];pixels.data[i+2]=retained[i+2];pixels.data[i+3]=retained[i+3];
   }
   visibleOutline.putImageData(pixels,0,0);hiddenOutlineDirty=false;
  }
  return visibleOutline;
 }
 function invalidateOutline(){hiddenOutlineDirty=true;cached=null;}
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
 function queueBrush(job,x,y,u,v){job.segments.push(x,y,u,v);}
 function cancelPaintFrame(){
  if(paintFrame)cancelAnimationFrame(paintFrame);
  paintFrame=0;fullPaint=false;
 }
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
   if(job.cancelled){discardSnapshot(job);invalidateOutline();pending.shift();full=true;continue;}
   if(!job.saved){
    const before=save({tab:job.tab,stroke:true},job.touch&&!job.ended?job:null);job.saved=true;
    if(job.tab===0&&job.noLine){
     if(!normalInk){normalInk=snapshot(layers[0]);invalidateOutline();}
     // Keep the full authored stroke in the topology layer, but retire its
     // entire visible footprint when it actually closes a new filled face.
     // The prior display snapshot retains unrelated/overlapping strokes.
     if(!displayInk)displayInk=snapshot(layers[0]);
     job.beforeDisplay=before.display||before.data;
    }
    if(job.tab===0&&!job.erase&&job.width<1)thinOutline=true;
    job.threshold=thinOutline?SUBPIXEL_OUTLINE_ALPHA:96;
    if(job.fillClosed)job.exterior=outlineExterior(layers[0].getImageData(0,0,256,256).data,256,256,job.threshold);
   }
   if(job.segments.length){
    // Always retain actual outline ink, including hidden boundaries, for
    // subsequent cross-stroke closure, undo/redo, and toggling back on.
    if(job.tab===0&&!job.ended&&normalInk){
     const visible=refreshVisibleOutline();
     drawBuffered(visible,job,job.color);
    }
    drawBuffered(paintLayer(job.tab),job,job.color);
    if(job.tab===0&&displayInk)drawBuffered(displayInk,job,job.color);
    if(job.tab===0&&normalInk&&!job.noLine)drawBuffered(normalInk,job,job.color);
    if(job.tab===0&&job.erase)drawBuffered(mask,job,'black');
    region=mergeRegion(region,job.region);
    job.segments.length=0;job.region=null;
   }
   if(!job.ended)break;
   if(job.path&&job.complete&&job.hasTravel&&job.exterior){
    const {inside,count}=newlyClosedOutline(job.exterior,layers[0].getImageData(0,0,256,256).data,256,256,job.threshold);
    if(count){
     outlineFillMask(mask,inside,256,256);
     if(job.noLine&&job.beforeDisplay)snapshot(job.beforeDisplay,displayInk);
    }
   }
   if(job.tab===0){invalidateOutline();full=true;}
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
  const torso=bones[0],jaw=bones[2],dx=jaw[2]-(torso[0]+torso[2])/2;
  const dy=jaw[3]-(torso[1]+torso[3])/2;
  const position=Math.abs(dx)>=8?(dx<0?0:1):(dy<0?2:3);
  const side=(english?['← left','right →','↑ top','↓ bottom']:['← 左側','右側 →','↑ 上方','↓ 下方'])[position];
  const text=english?'Quadruped head: '+side+'. Draw the head here, with the tail on the opposite side.':'四足怪物的頭在畫布'+side+'，尾巴畫在另一側。';
  if(headGuide.textContent!==text)headGuide.textContent=text;
 }
 function render(region){
  const ink=refreshVisibleOutline();
  if(region){
   flat.save();flat.beginPath();flat.rect(...region);flat.clip();
  }
  // Clip and copy only the affected pixels, rather than submitting full
  // layer surfaces to the compositor for every tiny pointer movement.
  const area=region||[0,0,256,256];
  const blit=ctx=>flat.drawImage(ctx.canvas,...area,...area);
  flat.clearRect(...area);blit(mask);
  flat.globalCompositeOperation='source-in';flat.fillStyle=pens[3][0];flat.fillRect(...area);
  flat.globalCompositeOperation='source-over';blit(ink);
  flat.globalCompositeOperation='source-atop';blit(base);blit(layers[1]);
  flat.globalCompositeOperation='source-over';blit(ink);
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
  $('[data-outline]').hidden=tab!==0;
  $('[data-no-line]').disabled=!$('[data-fill-closed]').checked;
  $('[data-erase]').setAttribute('aria-pressed',erase);
  $('[data-pens]').hidden=!pens[tab];$('[data-frame]').hidden=tab!==4;
  if(pens[tab]){
   $('[data-chip]').style.backgroundColor=$('[data-color]').value=pens[tab][0];$('[data-size]').value=pens[tab][1];$('[data-width]').textContent=pens[tab][1]+' px';
  }
  $('[data-help]').innerHTML=tab===2?t('Drag circles to position joints and squares to align endpoints. Nearby strokes follow the bones.<br>','拖曳圓點定位關節，方點對準末端。鄰近筆畫會跟著骨頭動。<br>')+(english?labelsEn:labels).slice(0,quad?8:7).map((s,i)=>'<b style="background:'+colors[i]+'">'+s+'</b>').join(' '):
   tab===4?t('Drag corners or edges to resize. Unlock to adjust width and height independently.','拖曳角點或邊框調整大小。取消鎖定可分開調整寬高。'):
   tab===3?t('Changing color updates the base color. Paint locally; the eraser restores the original base color.','調色會變更整體底色。用筆局部上色，橡皮擦恢復原底色。'):
   tab===1?t('Texture appears only within the outline.','紋理只顯示在輪廓內。'):t('Enable Fill closed outlines to fill every enclosed region. Hide filled outline affects only new strokes drawn with that option enabled; earlier visible outlines stay unchanged. If a stroke closes a face, its whole line, including any open tails, becomes invisible. Open-only strokes stay unfilled.','勾選填底色後，線條形成封閉面即可填色。「填色後隱藏線條」只影響勾選後繪製的新筆畫，原有外框不變；單筆形成封閉面時，整筆線條（包含延伸至外面的部分）一起隱藏。完全未閉合的線條保持原樣。');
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
  // A full history plus one tentative touch needs at most four spare
  // buffers: authored ink, fill mask and optional ordinary/display ink.
  if(snapshotPool.length<4)snapshotPool.push(ctx);
  else ctx.canvas.width=ctx.canvas.height=0;
 }
 function release(h){recycle(h?.data);recycle(h?.mask);recycle(h?.normal);recycle(h?.display);}
 function clear(stack){for(const h of stack)release(h);stack.length=0;}
 const paintLayer=(t=tab)=>t===3?base:layers[t];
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
   h.data=snapshot(paintLayer(h.tab),old?.data?.canvas?old.data:null);
   if(h.tab===0){
    h.mask=snapshot(mask,old?.mask);
    h.normal=normalInk?snapshot(normalInk,old?.normal):null;h.display=displayInk?snapshot(displayInk,old?.display):null;h.thinOutline=thinOutline;
   }
   if(old?.mask&&!h.mask)recycle(old.mask);
   if(old?.normal&&!h.normal)recycle(old.normal);
   if(old?.display&&!h.display)recycle(old.display);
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
   const old=h.tab===3?base:layers[h.tab];
   if(h.tab===3)base=h.data;else layers[h.tab]=h.data;
   recycle(old);
   if(h.mask){const previous=mask;mask=h.mask;recycle(previous);}
   if('normal' in h){const previous=normalInk;normalInk=h.normal;recycle(previous);thinOutline=h.thinOutline;}
   if('display' in h){const previous=displayInk;displayInk=h.display;recycle(previous);}
  }
  job.undoSnapshot=null;invalidateOutline();
 }
 // Reflection is its own inverse. Reuse one existing scratch surface for
 // all layers, and transform the rig in the same source coordinates.
 function flipDrawing(axis){
  const horizontal=axis==='x';
  for(const ctx of [mask,base,...layers,normalInk,displayInk].filter(Boolean)){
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
  invalidateOutline();
 }
 // Swap the affected layer only. Both stacks share the same twelve slots.
 function swap(from,to){
  const h=from.pop();if(!h)return;
  if(h.flip){flipDrawing(h.flip);to.push(h);buttons();return;}
  if(from===history)trace.undo();
  tab=h.tab;invalidateOutline();
  if(h.color)[pens[tab][0],h.color]=[h.color,pens[tab][0]];
  else if(tab===2)[bones,h.data]=[h.data,bones];
  else if(tab===4)[sx,sy,h.sx,h.sy]=[h.sx,h.sy,sx,sy];
  else{
   if(tab===3)[base,h.data]=[h.data,base];
   else [layers[tab],h.data]=[h.data,layers[tab]];
   if(h.mask)[mask,h.mask]=[h.mask,mask];
   if('normal' in h)[normalInk,h.normal]=[h.normal,normalInk];
   if('display' in h)[displayInk,h.display]=[h.display,displayInk];
   if('thinOutline' in h)[thinOutline,h.thinOutline]=[h.thinOutline,thinOutline];
  }
  to.push(h);buttons();
 }
 let picking=false,sampling=false;
 const picker=$('[data-color]');
 picker.onclick=e=>{picking=false;const age=performance.now()-e.timeStamp;if(age>=80&&age<10000)window.templeIphoneDiag?.rare('paper-color-delay',Math.round(age));};
 picker.oninput=picker.onchange=e=>{
  if(!pens[tab]||busy||drag||gestureConsumed)return;
  if(window.templeIphoneDiag&&Number.isFinite(e.timeStamp)){const age=performance.now()-e.timeStamp;if(age>=80&&age<10000)window.templeIphoneDiag.rare('paper-color-delay',Math.round(age));}
  const color=e.target.value;
  if(color!==pens[tab][0]){
   if(tab===3&&pending.length)flushQueuedPaint();
   if(tab===3&&!picking)save({tab,color:pens[tab][0]});
   picking=true;
   $('[data-chip]').style.backgroundColor=pens[tab][0]=color;
   if(tab===3){cached=null;queueFullPaint();}
  }
  if(e.type==='change')picking=false;
 };
 bindDrawingWidthSlider($('[data-size]'));
 const updateOutlineVisibility=()=>{
  $('[data-no-line]').disabled=!$('[data-fill-closed]').checked;
  // No existing pixels change; only later strokes sample this setting.
  dirty=true;
 };
 $('[data-fill-closed]').onchange=updateOutlineVisibility;
 $('[data-no-line]').onchange=updateOutlineVisibility;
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
    if(drag.path){drag.path.lineTo(x,y);if(x!==drag.x||y!==drag.y){drag.hasTravel=true;}}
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
  picking=false;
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
  drag??={id:e.pointerId,x,y,i,j,sx,sy,rect,touch};
  if(pens[tab]){
   Object.assign(drag,{tab,erase,color:pens[tab][0],width:pens[tab][1],segments:[],region:null});
   if(touch)drag.traceBefore=trace.checkpoint();
   trace.begin(x,y,e.timeStamp,drag.color,drag.width,erase);
   if(tab===0&&!erase){drag.fillClosed=$('[data-fill-closed]').checked;drag.noLine=drag.fillClosed&&$('[data-no-line]').checked;drag.path=new Path2D();drag.path.moveTo(x,y);}
   pending.push(drag);if(!touch)dirty=true;buttons();
  }
  if(!touch)try{canvas.setPointerCapture(e.pointerId);}catch{}stroke(e);
 };
 // Layout is stable during a captured stroke. Refresh its bounds only when
 // the dialog really scrolls or the viewport changes, not per input sample.
 const layoutChanged=()=>{if(drag)drag.rect=canvas.getBoundingClientRect();if(pinch)pinch.rect=viewport.getBoundingClientRect();};
 const layoutEvents=new AbortController();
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
  if('pick'in b){flushQueuedPaint();sampling=!sampling;erase=false;tools(false);return;}
  if(b.tab){tab=+b.tab;erase=false;}
  else if('erase'in b){flushQueuedPaint();erase=!erase;sampling=picking=false;tools(false);return;}
  else if(b.flip){flipDrawing(b.flip);pushHistory({flip:b.flip});buttons();}
  else if('undo'in b)swap(history,redo);
  else if('redo'in b)swap(redo,history);
  else return;
  sampling=picking=false;
  tools();
 };
 $('[data-type]').onchange=e=>{if(drag||gestureConsumed)return;flushQueuedPaint();quad=!!e.target.selectedIndex;bones=structuredClone(quad?animal:human);clear(history);clear(redo);buttons();cached=null;tools();};
 dlg.oninput=()=>{dirty=true;};
 $('[data-close]').onclick=()=>dlg.close();
 dlg.oncancel=e=>{if(busy)e.preventDefault();};
 dlg.onkeydown=e=>e.stopPropagation();
 dlg.onclose=()=>{
  if(drag&&pens[tab]){drag.ended=true;drag.complete=false;}
  else if(drag)commitSnapshot(drag);
  trace.finish();drag=null;flushQueuedPaint();cancelPaintFrame();layoutEvents.abort();stopWantedFrame(dlg);clear(history);clear(redo);
  for(const ctx of snapshotPool)ctx.canvas.width=ctx.canvas.height=0;
  snapshotPool.length=0;
  if(!submitted&&dirty){
   const controls={};
   for(const id of ['name','lock','fill-closed','no-line','path']){
    const el=$('[data-'+id+']');if(el)controls[id]=el.type==='checkbox'?el.checked:el.value;
   }
   drafts.set(slot,{owner,images:[mask,base,...layers].map(c=>c.getImageData(0,0,256,256)),
    pens,quad,bones,tab,sx,sy,controls,trace,normalInk:normalInk?.getImageData(0,0,256,256)||null,displayInk:displayInk?.getImageData(0,0,256,256)||null,thinOutline});
  }
  for(const c of [view,flat,mask,base,...layers,visibleOutline,normalInk,displayInk])if(c)c.canvas.width=c.canvas.height=0;
  dlg.remove();ui.paperEditorActive=false;ui.emit?.('paper-editor-focus',{open:false});};
 $('[data-save]').onclick=async()=>{
  if(busy||drag||gestureConsumed)return;
  flushQueuedPaint();
  const status=$('[data-status]'),name=$('[data-name]').value.trim();
  if(!name){status.textContent=t('Name your monster first','請先為怪物取名');$('[data-name]').focus();return;}
  busy=true;dlg.inert=true;status.textContent=t('Spawning…','生成中…');
  try{
   if(!cached){
    const {canvas:atlas,pivots,bounds,sample,evaluation}=bake(flat,bones,quad,trace);
    const blob=await new Promise(resolve=>atlas.toBlob(resolve,'image/webp',.9));
    atlas.width=atlas.height=0;
    if(!blob)throw Error(t('Unable to export image','無法輸出圖像'));
    await verifyDrawing(blob,atlas,sample);
    const media=await uploadEncodedMedia(network,blob);
    cached={media,pivots,bounds,evaluation};
   }
   const {media,pivots,bounds,evaluation}=cached;
   const result=await sendAction(boss?'redeem-boss-scroll':redeem?'redeem-monster-scroll':'gm-enemy-spawn',{paper:{name,wild:boss||!redeem||$('[data-wild]').checked,quad,pivots,bounds,sx,sy,
    path:$('[data-path]').value,evaluation},media},{throwOnError:true});
   if(!result)throw Error(t('Please reconnect','請重新連線'));
   submitted=true;dlg.close();ui.closePanel();
   if(result.guardSummoned){
    ui.toast(name+' · LV '+result.level+t(' summoned. Find it in Bag → Monster; double-click to stow or summon.',' 已召喚。可在背包 → 怪物找到，雙擊收回或召喚。'));
    document.getElementById('toast')?.classList.add('guard-created');
   }
   if(boss&&result.notice)ui.toast(drawingUiMessage(result.notice));
   showDrawingReview(result);
  }catch(error){status.textContent=drawingUiMessage(error.message);}
  finally{busy=false;dlg.inert=false;}
 };
 if(redeem&&!boss){
  const wild=$('[data-wild]');
  wild.checked=false;
  wild.onchange=()=>{$('[data-skills]').textContent=wild.checked?t('Wild monster · 5 random weapon skills · does not level up','野生怪物 · 隨機 5 種武器技能 · 不會升級'):t('Guardian monster · 1 random weapon skill','守護怪物 · 隨機 1 種武器技能');$('[data-save]').textContent=wild.checked?t('Register and spawn wild monster · costs 1 scroll','登記並生成野生怪物 · 消耗 1 卷'):t('Save and summon · costs 1 scroll','儲存並召喚 · 消耗 1 卷');};
  wild.onchange();
 }
 dlg.showModal();updateZoom();ui.paperEditorActive=true;ui.emit?.('paper-editor-focus',{open:true});tools();
 mountWantedFrame(dlg,{...ui.world?.wantedSettings?.zalgo,color:'#142fb8'});
}
