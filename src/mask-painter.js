import {uiLanguage} from './ui-language.js';
import {MASK_SIZE,MASK_MAX_STROKES,MASK_MAX_POINTS} from './shared/painted-headgear.js';
import {drawMaskStroke,renderMaskCanvas} from './reletter/painted-mask-art.js';
// One on-demand drawing canvas, no renderer/RAF or network work per stroke.
export function mountMaskPainter(ui){
 ui.disposeWingPainter?.();
 const zh=uiLanguage()==='zh-Hant',t=(en,ch)=>zh?ch:en;
 ui.content.innerHTML=`<section class="wing-painter mask-painter" data-i18n-ignore lang="${zh?'zh-Hant':'en'}">
 <div class="wing-painter-tools"><label>${t('Mask name','頭飾名稱')}<input data-mask-name maxlength="50" placeholder="${t('Name your mask','替你的面具命名')}"></label>
 <p class="wing-outline-note">${t('Draw a face here. Your drawing wraps around the same curved face as the Trump mask. The dashed outline is only a guide.','在這裡畫出自己的臉，系統會像川普面具一樣映射到有鼻梁與臉頰弧度的立體臉部。虛線僅供定位，不會出現在成品上。')}</p>
 <div class="wing-tools-row"><button type="button" data-mask-brush aria-pressed="true">${t('Brush','畫筆')}</button><button type="button" data-mask-eraser aria-pressed="false">${t('Eraser','橡皮擦')}</button><button type="button" data-mask-undo>${t('Undo','復原')}</button><button type="button" data-mask-redo>${t('Redo','重做')}</button><button type="button" data-mask-clear>${t('Clear','清空')}</button></div>
 <label>${t('Color','顏色')}<input data-mask-color type="color" value="#181818"></label>
 <label>${t('Brush width','筆寬')}<input type="range" data-mask-size min=".5" max="90" step=".5" value="12"><output data-mask-width>12 px</output></label>
 <button type="button" data-mask-save class="panel-button">${t('Save & equip (free preview)','儲存並裝備（免費測試）')}</button><p data-mask-status role="status"></p></div>
 <div class="wing-painter-stage"><div class="mask-draw-stage" style="position:relative;width:min(100%,512px);margin:auto;aspect-ratio:1;background:repeating-conic-gradient(#ddd 0% 25%,#fff 0% 50%) 50% / 20px 20px"><canvas width="512" height="512" data-mask-canvas style="width:100%;height:100%;display:block;touch-action:none;cursor:crosshair" aria-label="${t('Draw a face','繪製頭飾')}"></canvas><svg viewBox="0 0 512 512" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"><path d="M256 2 C388 2 487 108 503 230 C515 360 393 491 256 510 C119 491 -3 360 9 230 C25 108 124 2 256 2Z M110 190 H402 M256 40 V465" fill="none" stroke="#476788" stroke-dasharray="7 7" stroke-width="1.5" opacity=".65"/></svg></div></div></section>`;
 const root=ui.content.querySelector('.mask-painter'),canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d');
 if(!ctx){root.textContent=t('Drawing canvas unavailable. Reopen to retry.','畫布無法開啟，請關閉後重試。');return;}
 const pick=s=>root.querySelector(s),report=s=>{pick('[data-mask-status]').textContent=s;};
 let tool='brush',strokes=[],redo=[],active=null,pointer=null,points=0,saving=false,disposed=false,saveRequest=null;
 const redraw=()=>renderMaskCanvas(canvas,strokes);redraw();
 const finish=()=>{if(active){strokes.push(active);active=null;redo=[];}pointer=null;};
 const coords=e=>{const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))];};
 canvas.onpointerdown=e=>{if(saving||pointer!==null||e.button!==0)return;e.preventDefault();if(strokes.length>=MASK_MAX_STROKES||points>=MASK_MAX_POINTS){report(t('Drawing limit reached; undo a stroke.','已達畫布上限，請先復原筆畫。'));return;}
  pointer=e.pointerId;canvas.setPointerCapture?.(pointer);active={tool,color:pick('[data-mask-color]').value,size:Number(pick('[data-mask-size]').value),opacity:1,points:[coords(e)]};points++;drawMaskStroke(ctx,active);
 };
 canvas.onpointermove=e=>{if(e.pointerId!==pointer||!active)return;e.preventDefault();const events=e.getCoalescedEvents?.();for(const p of events?.length?events:[e]){
  if(points>=MASK_MAX_POINTS)break;const q=coords(p),last=active.points.at(-1);if(Math.hypot(q[0]-last[0],q[1]-last[1])<.0015)continue;
  active.points.push(q);points++;drawMaskStroke(ctx,{...active,points:[last,q]});
 }};
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(pointer===e.pointerId)finish();};
 const changeTool=next=>{finish();tool=next;pick('[data-mask-brush]').setAttribute('aria-pressed',String(next==='brush'));pick('[data-mask-eraser]').setAttribute('aria-pressed',String(next==='eraser'));};
 pick('[data-mask-brush]').onclick=()=>changeTool('brush');pick('[data-mask-eraser]').onclick=()=>changeTool('eraser');
 pick('[data-mask-size]').oninput=e=>pick('[data-mask-width]').textContent=e.target.value+' px';
 pick('[data-mask-undo]').onclick=()=>{if(saving)return;finish();const s=strokes.pop();if(s){redo.push(s);points-=s.points.length;redraw();}};
 pick('[data-mask-redo]').onclick=()=>{if(saving)return;finish();const s=redo.pop();if(s){strokes.push(s);points+=s.points.length;redraw();}};
 pick('[data-mask-clear]').onclick=()=>{if(saving)return;finish();strokes=[];redo=[];points=0;redraw();};
 const save=pick('[data-mask-save]');
 save.onclick=()=>{if(saving)return;finish();const mask={name:pick('[data-mask-name]').value.trim(),strokes};
  if(!mask.name||!strokes.some(s=>s.tool==='brush'))return report(t('Name and draw your mask first.','請先命名並繪製面具。'));
  const payload=JSON.stringify(mask);if(saveRequest?.payload!==payload)saveRequest={payload,id:crypto.randomUUID()};
  saving=true;save.disabled=true;report(t('Saving…','儲存中…'));
  ui.emit('mask-save-request',{mask:JSON.parse(payload),requestId:saveRequest.id,resolve:()=>{if(!disposed){saving=false;save.disabled=false;report(t('Saved and equipped!','已儲存並裝備！'));}},reject:e=>{if(!disposed){saving=false;save.disabled=false;report(String(e?.message||e));}}});
 };
 ui.disposeWingPainter=()=>{disposed=true;finish();canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=null;canvas.width=canvas.height=0;};
}
