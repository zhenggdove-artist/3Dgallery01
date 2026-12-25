import {viewWidth,viewHeight,gmMobilePreviewActive,gmPreviewDevice,controlDevice,previewLocalRect,viewScale} from './gm-mobile-preview.js';
import {translateUi} from './ui-language.js';
import {operationPromptLayout,promptPlacement,PROMPT_LIMITS} from './shared/operation-prompt.js';

const $=id=>document.getElementById(id);
const device=()=>controlDevice()==='desktop'?'desktop':'mobile';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
function anchor(){
 const r=previewLocalRect($('attack-button')?.getBoundingClientRect());
 return r?.width&&r?.height?r:{left:viewWidth()-116,top:Math.max(16,viewHeight()-96),width:64,height:64};
}
const viewport=()=>({width:viewWidth(),height:viewHeight()});
function setPosition(node,p){
 node.style.setProperty('--operation-x',p.x+'px');
 node.style.setProperty('--operation-y',p.y+'px');
 node.style.setProperty('--operation-scale',String(p.scale));
 node.style.setProperty('--operation-opacity',String(p.opacity));
}
function prepare(node){
 node.style.maxWidth=Math.max(40,viewWidth()-12)+'px';
 return {width:node.offsetWidth,height:node.offsetHeight};
}
// Placement toolbar is the only element repositioned. Reuse the existing
// event-scheduled HUD layout, not the frame/render loop.
export function buildToolbarPosition(view,box,obstacles){
 const gap=8,maxX=Math.max(gap,view.width-box.width-gap),maxY=Math.max(gap,view.height-box.height-gap);
 const preferredX=(view.width-box.width)/2,preferredY=view.height-92-box.height;
 const xs=[preferredX,gap,maxX],ys=[preferredY,gap,maxY];
 for(const r of obstacles){xs.push(r.left-box.width-gap,r.right+gap);ys.push(r.top-box.height-gap,r.bottom+gap);}
 let best=null;
 for(const rawX of xs)for(const rawY of ys){
  const x=clamp(rawX,gap,maxX),y=clamp(rawY,gap,maxY);
  const overlap=r=>x<r.right+gap&&x+box.width>r.left-gap&&y<r.bottom+gap&&y+box.height>r.top-gap;
  const score=(obstacles[0]&&overlap(obstacles[0])?1e9:0)+obstacles.slice(1).filter(overlap).length*1e6+Math.abs(x-preferredX)+Math.abs(y-preferredY);
  if(!best||score<best.score)best={x,y,score};
 }
 return {x:best.x,y:best.y};
}
function layoutBuildToolbar(manual=null){
 const bar=$('build-mode');if(!bar||bar.hidden||!bar.offsetHeight)return;
 if(manual){const p=clampBuildToolbar(viewport(),{width:bar.offsetWidth,height:bar.offsetHeight},manual);bar.style.left=p.x+'px';bar.style.top=p.y+'px';bar.style.bottom='auto';bar.style.transform='none';return;}
 const quickbar=$('comfort-hotbar'),nodes=[quickbar,$('chat-hud'),$('attack-button'),$('mobile-stick'),document.querySelector('#dock [data-action=jump]')];
 const obstacles=nodes.map(node=>node&&!node.hidden&&node.offsetWidth&&node.offsetHeight?previewLocalRect(node.getBoundingClientRect()):null);
 // Retain priority slot even if the hotbar is hidden.
 const visible=[obstacles[0]||{left:-100,right:-100,top:-100,bottom:-100},...obstacles.slice(1).filter(Boolean)];
 const p=buildToolbarPosition(viewport(),{width:bar.offsetWidth,height:bar.offsetHeight},visible);
 bar.style.left=p.x+'px';bar.style.top=p.y+'px';bar.style.bottom='auto';bar.style.transform='none';
}
export function clampBuildToolbar(view,box,p){
 const gap=8;
 return {x:clamp(p.x,gap,Math.max(gap,view.width-box.width-gap)),y:clamp(p.y,gap,Math.max(gap,view.height-box.height-gap))};
}
// One event-driven drag handle; no extra frame loop or world/network work.
export function bindBuildToolbar(schedule){
 const bar=$('build-mode'),toggle=$('build-toggle'),handle=$('build-drag');
 let manual=null,drag=null,suppressClick=false;
 const size=()=>({width:bar.offsetWidth,height:bar.offsetHeight});
 const apply=(collapsed)=>{
  bar.classList.toggle('build-minimized',collapsed);
  toggle.textContent=collapsed?'＋':'−';
  toggle.setAttribute('aria-expanded',String(!collapsed));
  toggle.setAttribute('aria-label',translateUi(collapsed?'Expand build preview':'Minimize build preview'));
 };
 const place=()=>{if(bar.hidden)return;if(manual)manual=clampBuildToolbar(viewport(),size(),manual);layoutBuildToolbar(manual);};
 for(const node of [toggle,handle]){
  node.addEventListener('pointerdown',e=>{
   if(e.button!==0||drag)return;
   const r=previewLocalRect(bar.getBoundingClientRect());
   suppressClick=false;drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top,moved:false};
   node.setPointerCapture(e.pointerId);e.stopPropagation();
  });
  node.addEventListener('pointermove',e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const scale=viewScale(),dx=(e.clientX-drag.x)/scale,dy=(e.clientY-drag.y)/scale;
   if(!drag.moved&&Math.hypot(dx,dy)<5)return;
   drag.moved=true;suppressClick=true;e.preventDefault();e.stopPropagation();
   manual=clampBuildToolbar(viewport(),size(),{x:drag.left+dx,y:drag.top+dy});
   // No obstacle scan during drag; the player's manual position wins.
   bar.style.left=manual.x+'px';bar.style.top=manual.y+'px';bar.style.bottom='auto';bar.style.transform='none';
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])node.addEventListener(type,e=>{
   if(drag?.id!==e.pointerId)return;drag=null;e.stopPropagation();
  });
 }
 toggle.addEventListener('click',e=>{
  e.preventDefault();e.stopPropagation();
  if(suppressClick){suppressClick=false;return;}
  const r=previewLocalRect(bar.getBoundingClientRect());
  const collapsed=!bar.classList.contains('build-minimized');
  apply(collapsed);manual=clampBuildToolbar(viewport(),size(),{x:r.left,y:r.top});
  place();schedule();toggle.blur();
 });
 return {layout:place,reset(){drag=null;manual=null;suppressClick=false;apply(false);}};
}
export class OperationPromptLayout{
 constructor(ui){this.ui=ui;this.frame=0;this.editor=null;this.buildToolbar=bindBuildToolbar(()=>this.schedule());}
 resetBuildToolbar(){this.buildToolbar.reset();}
 schedule(){
  if(this.frame)return;
  this.frame=requestAnimationFrame(()=>{this.frame=0;this.layout();});
 }
 layout(){
  if(!this.ui.self||this.ui.hud.hidden)return;
  this.buildToolbar.layout();
  const p=operationPromptLayout(this.ui.world?.artworkPromptPositions?.[device()]);
  const prompt=$('prompt'),toast=$('toast'),purchase=$('purchase-notice');
  const nodes=[prompt,toast,purchase].filter(n=>n&&!n.hidden&&n.classList.contains('visible')&&n.offsetHeight>0&&!(n===prompt&&this.ui.panelName&&this.ui.panelName!=='operation-prompt-layout'&&!this.ui.panel.classList.contains('build-floating')));
  const boxes=nodes.map(prepare),placements=promptPlacement(anchor(),viewport(),p,boxes);
  nodes.forEach((n,i)=>setPosition(n,placements[i]));
  if(this.editor)this.editor.render();
 }
 edit(){
  if(!this.ui.isGM()||this.editor)return;
  this.ui.closePanel();
  const overlay=document.createElement('section');overlay.id='operation-prompt-editor';overlay.setAttribute('aria-label','GM 操作提示編輯');
  overlay.innerHTML='<div class="operation-editor-tools"><strong>全服操作提示</strong><small>拖曳提示框移動；拖曳右下角縮放。</small><label>透明度 <input aria-label="透明度" type="range" min=".1" max="1" step=".01" data-prompt-opacity></label><div><button type="button" data-device="mobile">手機／平板</button><button type="button" data-device="desktop">電腦</button></div><div><button type="button" data-save="all">儲存至所有裝置</button><button type="button" data-save="current">僅儲存所選裝置</button><button type="button" data-cancel>取消</button></div><small data-status role="status"></small></div><div class="operation-editor-sample"><div class="operation-sample-content">A · TAKE ARTWORK<br>Equipped · Light Saber</div><button type="button" class="operation-resize" aria-label="拖曳調整提示尺寸"></button></div>';
  document.body.append(overlay);
  const sample=overlay.querySelector('.operation-editor-sample'),content=sample.firstElementChild,handle=overlay.querySelector('.operation-resize'),slider=overlay.querySelector('[data-prompt-opacity]'),status=overlay.querySelector('[data-status]');
  let selected=device(),drafts={},drag=null,busy=false;
  const load=key=>drafts[key]??=(operationPromptLayout(this.ui.world?.artworkPromptPositions?.[key]));
  const render=()=>{
   const p=load(selected);slider.value=String(p.opacity);content.style.opacity=String(p.opacity);
   for(const b of overlay.querySelectorAll('[data-device]'))b.setAttribute('aria-pressed',String(b.dataset.device===selected));
   const box=prepare(sample),[place]=promptPlacement(anchor(),viewport(),p,[box]);setPosition(sample,place);
  };
  const stop=()=>{if(!this.editor)return;overlay.remove();this.editor=null;this.ui.panelName='';this.ui.emit('panel',{open:false});this.ui.openPanel('gm');};
  this.editor={render,cancel:()=>{if(!busy)stop();}};this.ui.panelName='operation-prompt-layout';this.ui.emit('panel',{open:true,name:'operation-prompt-layout'});
  slider.addEventListener('input',()=>{load(selected).opacity=Number(slider.value);render();});
  sample.addEventListener('pointerdown',e=>{
   if(busy||drag||e.button!==0)return;
   e.preventDefault();e.stopPropagation();sample.setPointerCapture(e.pointerId);
   const p=load(selected);drag={id:e.pointerId,x:e.clientX,y:e.clientY,layout:{...p},resize:e.target===handle,width:Math.max(1,sample.offsetWidth)};
  });
  sample.addEventListener('pointermove',e=>{
   if(!drag||drag.id!==e.pointerId||busy)return;
   e.preventDefault();e.stopPropagation();const p=load(selected),dx=(e.clientX-drag.x)/viewScale(),dy=(e.clientY-drag.y)/viewScale();
   if(drag.resize)p.scale=clamp(drag.layout.scale+(dx+dy*.5)/drag.width,...PROMPT_LIMITS.scale);
   else{p.x=clamp(drag.layout.x+dx/viewWidth(),...PROMPT_LIMITS.x);p.gap=clamp(drag.layout.gap-dy/viewHeight(),...PROMPT_LIMITS.gap);}
   render();
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])sample.addEventListener(type,e=>{if(drag?.id===e.pointerId)drag=null;});
  overlay.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b||busy)return;
   if(b.hasAttribute('data-cancel')){stop();return;}
   if(b.dataset.device){selected=b.dataset.device;render();return;}
   if(!b.dataset.save)return;
   busy=true;status.textContent='儲存中…';for(const button of overlay.querySelectorAll('button'))button.disabled=true;slider.disabled=true;
   this.ui.emit('operation-prompt-save',{device:b.dataset.save==='all'?'all':selected,layout:{...load(selected)},complete:error=>{
    if(error){busy=false;status.textContent=error;for(const button of overlay.querySelectorAll('button'))button.disabled=false;slider.disabled=false;return;}
    stop();
   }});
  });
  render();
 }
}
