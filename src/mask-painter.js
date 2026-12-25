import {bindDrawingNameValidation} from './action-feedback.js';
import {reviewConsentMarkup,reviewThumbnail,reviewScoreLabel,reviewSourceLabel} from './ai-art-review-client.js';
import {createDrawingTrace,analyzeDrawingPixels,DRAWING_SCORE_VERSION,drawingComment} from './shared/monster-drawing-score.js';
import {uiLanguage,translateUi} from './ui-language.js';
import {MASK_SIZE,MASK_MAX_STROKES,MASK_MAX_POINTS,MASK_MAX_WIDTH} from './shared/painted-headgear.js';
import {drawMaskStroke,renderMaskCanvas} from './reletter/painted-mask-art.js';
// One on-demand drawing canvas, no renderer/RAF or network work per stroke.
export function mountMaskPainter(ui){
 ui.disposeWingPainter?.();
 const zh=uiLanguage()==='zh-Hant',t=(en,ch)=>zh?ch:en;
 ui.content.innerHTML=`<section class="wing-painter mask-painter" data-i18n-ignore lang="${zh?'zh-Hant':'en'}">
 <div class="wing-painter-tools"><div class="mask-brush-controls"><label>${t('Color','顏色')}<input data-mask-color type="color" value="#181818"></label>
 <label>${t('Brush width','筆寬')} <output data-mask-width>12 px</output><input type="range" data-mask-size min="0.5" max="${MASK_MAX_WIDTH}" step="0.5" value="12"></label></div>
 <div class="mask-name-field"><label for="mask-name">${t('Mask name','面具名稱')}</label><input id="mask-name" data-mask-name type="text" maxlength="50" required placeholder="${t('Name your mask','替你的面具命名')}" aria-describedby="mask-drawing-help"></div>
 <p id="mask-drawing-help" class="wing-outline-note">${t('Draw a face here. Your drawing wraps around the same curved face as the Trump mask. The dashed outline is only a guide.','在這裡畫出自己的臉，系統會像川普面具一樣映射到有鼻梁與臉頰弧度的立體臉部。虛線僅供定位，不會出現在成品上。')}</p>
 <div class="wing-tools-row"><button type="button" data-mask-brush aria-pressed="true">${t('Brush','畫筆')}</button><button type="button" data-mask-eraser aria-pressed="false">${t('Eraser','橡皮擦')}</button><button type="button" data-mask-undo>${t('Undo','復原')}</button><button type="button" data-mask-redo>${t('Redo','重做')}</button><button type="button" data-mask-clear>${t('Clear','清空')}</button></div>
 ${reviewConsentMarkup(!zh)}<button type="button" data-mask-save class="panel-button">${t('Save & equip','儲存並裝備')}</button><p data-mask-status role="status"></p></div>
 <div class="wing-painter-stage"><div class="mask-draw-stage" style="position:relative;width:min(100%,512px);margin:auto;aspect-ratio:1;background:repeating-conic-gradient(#ddd 0% 25%,#fff 0% 50%) 50% / 20px 20px"><canvas width="512" height="512" data-mask-canvas style="width:100%;height:100%;display:block;touch-action:none;cursor:crosshair" aria-label="${t('Draw a face','繪製頭飾')}"></canvas><svg viewBox="0 0 512 512" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"><path d="M256 2 C388 2 487 108 503 230 C515 360 393 491 256 510 C119 491 -3 360 9 230 C25 108 124 2 256 2Z M110 190 H402 M256 40 V465" fill="none" stroke="#476788" stroke-dasharray="7 7" stroke-width="1.5" opacity=".65"/></svg></div></div></section>`;
 const root=ui.content.querySelector('.mask-painter'),canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d');
 if(!ctx){root.textContent=t('Drawing canvas unavailable. Reopen to retry.','畫布無法開啟，請關閉後重試。');return;}
 const pick=s=>root.querySelector(s),report=s=>{pick('[data-mask-status]').textContent=s;};
 const nameValidation=bindDrawingNameValidation(pick('[data-mask-name]'));
 let tool='brush',strokes=[],redo=[],active=null,pointer=null,points=0,saving=false,disposed=false,saveRequest=null,trace=createDrawingTrace();
 const redraw=()=>renderMaskCanvas(canvas,strokes);redraw();
 const finish=()=>{if(active){trace.finish();strokes.push(active);active=null;redo=[];}pointer=null;};
 const coords=e=>{const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))];};
 canvas.onpointerdown=e=>{if(saving||pointer!==null||e.button!==0)return;e.preventDefault();if(strokes.length>=MASK_MAX_STROKES||points>=MASK_MAX_POINTS){report(t('Drawing limit reached; undo a stroke.','已達畫布上限，請先復原筆畫。'));return;}
  pointer=e.pointerId;canvas.setPointerCapture?.(pointer);active={tool,color:pick('[data-mask-color]').value,size:Number(pick('[data-mask-size]').value),opacity:1,points:[coords(e)]};points++;const [x,y]=active.points[0];trace.begin(Math.round(x*255),Math.round(y*255),e.timeStamp,active.color,active.size,tool==='eraser');drawMaskStroke(ctx,active);
 };
 canvas.onpointermove=e=>{if(e.pointerId!==pointer||!active)return;e.preventDefault();const events=e.getCoalescedEvents?.();for(const p of events?.length?events:[e]){
  if(points>=MASK_MAX_POINTS)break;const q=coords(p),last=active.points.at(-1);if(Math.hypot(q[0]-last[0],q[1]-last[1])<.0015)continue;
  active.points.push(q);points++;trace.move(Math.round(q[0]*255),Math.round(q[1]*255),p.timeStamp);drawMaskStroke(ctx,{...active,points:[last,q]});
 }};
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(pointer===e.pointerId)finish();};
 const changeTool=next=>{finish();tool=next;pick('[data-mask-brush]').setAttribute('aria-pressed',String(next==='brush'));pick('[data-mask-eraser]').setAttribute('aria-pressed',String(next==='eraser'));};
 pick('[data-mask-brush]').onclick=()=>changeTool('brush');pick('[data-mask-eraser]').onclick=()=>changeTool('eraser');
 pick('[data-mask-size]').oninput=e=>pick('[data-mask-width]').textContent=e.target.value+' px';
 pick('[data-mask-undo]').onclick=()=>{if(saving)return;finish();const s=strokes.pop();if(s){redo.push(s);trace.undo();points-=s.points.length;redraw();}};
 pick('[data-mask-redo]').onclick=()=>{if(saving)return;finish();const s=redo.pop();if(s){strokes.push(s);points+=s.points.length;redraw();}};
 pick('[data-mask-clear]').onclick=()=>{if(saving)return;finish();strokes=[];redo=[];points=0;trace=createDrawingTrace();redraw();};
 const save=pick('[data-mask-save]');
 save.onclick=()=>{if(saving)return;finish();const name=nameValidation.value();
  if(!name)return report(t('Name your mask first.','請先命名面具。'));
  const mask={name,strokes};
  if(!strokes.some(s=>s.tool==='brush'))return report(t('Draw your mask first.','請先繪製面具。'));
  // One small CPU readback only on submit. The live canvas is never read.
  const sample=document.createElement('canvas');sample.width=sample.height=256;
  try{const px=sample.getContext('2d',{willReadFrequently:true});if(!px)throw Error(t('Unable to evaluate drawing','無法評分，請重試'));
   for(const stroke of strokes)drawMaskStroke(px,stroke,256,256);
   mask.evaluation={version:DRAWING_SCORE_VERSION,trace:trace.summary(),pixels:analyzeDrawingPixels(px.getImageData(0,0,256,256).data)};
  }catch(e){return report(e.message);}finally{sample.width=sample.height=0;}
  const payload=JSON.stringify(mask);if(saveRequest?.payload!==payload)saveRequest={payload,id:crypto.randomUUID()};
  saving=true;save.disabled=true;report(t('Saving…','儲存中…'));
  ui.emit('mask-save-request',{mask:JSON.parse(payload),requestId:saveRequest.id,aiImage:pick('[data-ai-review-consent]').checked?reviewThumbnail(canvas):null,resolve:result=>{showMaskDrawingReview(result);if(!disposed){saving=false;save.disabled=false;report(t('Saved and equipped!','已儲存並裝備！'));}},reject:e=>{if(!disposed){saving=false;save.disabled=false;report(translateUi(String(e?.message||e)));}}});
 };
 ui.disposeWingPainter=()=>{disposed=true;nameValidation.dispose();finish();canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=null;canvas.width=canvas.height=0;};
}

export function showMaskDrawingReview(result){
 if(!Number.isInteger(result?.drawingScore))return;
 const en=uiLanguage()!=='zh-Hant',dialog=document.createElement('dialog');
 dialog.id='mask-drawing-review';dialog.style.cssText='width:min(360px,85vw);padding:16px;background:#d0d0d0;color:#111;border:3px outset #fff;box-shadow:3px 3px #242247;font:14px Tahoma,system-ui;text-align:center';
 const head=document.createElement('strong'),comment=document.createElement('p'),stats=document.createElement('small'),button=document.createElement('button');
 head.style.cssText='display:block;font-size:23px;color:#142fb8';
 head.textContent=reviewScoreLabel(result,en);
 comment.textContent=drawingComment(result.drawingComment,en,result.drawingScore);
 const b=result.savedWing?.bonuses||{},pct=n=>Math.round((Number(n)||0)*1000)/10+'%';
 stats.style.cssText='display:block;margin:10px 0';
 stats.textContent='HP +'+Math.round((b.hp||0)*100)/10+' · ATK +'+pct(b.attack)+' · DEF +'+pct(b.defense)+' · SPD +'+pct(b.speed)+' · JUMP +'+pct(b.jump);
 button.type='button';button.textContent=en?'OK':'確認';button.style.cssText='background:#eee;border:2px outset #fff;padding:5px 24px;color:#111';
 dialog.append(head,comment,stats);const source=reviewSourceLabel(result,en);if(source){const info=document.createElement('small');info.textContent=source;dialog.append(info);}dialog.append(button);document.body.append(dialog);dialog.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.addEventListener('keydown',e=>e.stopPropagation());dialog.showModal();
}
