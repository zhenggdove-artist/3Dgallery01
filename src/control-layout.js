import {CONTROL_KEYS,CONTROL_DEVICES,controlsForDevice,controlPixels,controlNormalized,resizeControl} from './shared/control-layout.js';
import {viewWidth,viewHeight,previewLocalRect,viewScale,gmPreviewDevice,setGmMobilePreview,controlDevice} from './gm-mobile-preview.js';
const SELECTORS={stick:'#mobile-stick',attack:'#attack-button',jump:'#dock [data-action=jump]',quickbar:'#comfort-hotbar'};
const LABELS={stick:'方向鍵',attack:'A',jump:'跳躍',quickbar:'補品三格'};
const edges=['nw','n','ne','e','se','s','sw','w'];
const props=['left','top','right','bottom','width','height','min-width','min-height','max-width','max-height','transform','--control-slot-w','--control-slot-h'];
const el=k=>document.querySelector(SELECTORS[k]);
export class ControlLayout{
 constructor(ui){this.ui=ui;this.config=null;this.revision=-1;this.editor=null;this.frame=0;this.applied=null;
  addEventListener('resize',()=>this.schedule());addEventListener('gm-mobile-preview-change',()=>this.schedule());
 }
 schedule(){if(!this.frame)this.frame=requestAnimationFrame(()=>{this.frame=0;this.apply();this.editor?.render();});}
 setWorld(value){const rev=value?.revision||0;if(rev===this.revision)return;this.revision=rev;this.config=value;this.schedule();}
 apply(){
  const width=viewWidth(),height=viewHeight();if(!width||!height)return;
  const device=controlDevice();document.getElementById('hud').dataset.controlDevice=device;
  const draft=this.editor&&gmPreviewDevice()?this.editor.drafts[device]:controlsForDevice(this.config,device);
  if(!draft)return;
  const signature=JSON.stringify([device,width,height,draft]);if(signature===this.applied)return;this.applied=signature;
  for(const k of CONTROL_KEYS){const node=el(k);if(!node)continue;const rect=draft[k];
   if(!rect){if(node.dataset.gmControlLayout){delete node.dataset.gmControlLayout;for(const p of props)node.style.removeProperty(p);}continue;}
   const r=controlPixels(rect,width,height);node.dataset.gmControlLayout=k;
   for(const [p,v] of Object.entries({left:r.x+'px',top:r.y+'px',right:'auto',bottom:'auto',width:r.w+'px',height:r.h+'px','min-width':'0','min-height':'0','max-width':'none','max-height':'none',transform:'none'}))if(node.style.getPropertyValue(p)!==v||node.style.getPropertyPriority(p)!=='important')node.style.setProperty(p,v,'important');
   if(k==='quickbar'){node.style.setProperty('--control-slot-w',Math.max(0,(r.w-8)/3)+'px');node.style.setProperty('--control-slot-h',r.h+'px');}
  }
  this.ui.layoutArtworkPrompt();this.ui.chatLayout?.refit();
 }
 edit(){
  if(this.editor||!this.ui.isGM())return;
  if(this.ui.self?.role!=='fighter'||this.ui.photoMode){this.ui.toast('Enter as a fighter to edit controls');return;}
  this.ui.closePanel();
  const overlay=document.createElement('section');overlay.id='gm-control-layout-editor';
  overlay.innerHTML='<div class="control-layout-tools"><strong>全服操作介面配置</strong><div><button type="button" data-layout-device="mobile">手機</button><button type="button" data-layout-device="tablet">平板</button><button type="button" data-layout-device="desktop">電腦</button></div><small>實際遊戲預覽 · 四角等比、四邊單軸縮放</small><div>'+CONTROL_KEYS.map(k=>'<button type="button" data-layout-select="'+k+'">'+LABELS[k]+'</button>').join('')+'</div><div><button type="button" data-layout-save>儲存此裝置</button><button type="button" data-layout-reset>還原此裝置</button><button type="button" data-layout-cancel>關閉</button></div><small role="status" data-layout-status></small></div>';
  const boxes=new Map();
  for(const key of CONTROL_KEYS){const box=document.createElement('div');box.className='control-layout-box';box.dataset.control=key;box.innerHTML='<span>'+LABELS[key]+'</span>'+edges.map(h=>'<i data-edge="'+h+'" aria-hidden="true"></i>').join('');overlay.append(box);boxes.set(key,box);}
  document.body.append(overlay);
  const drafts=Object.fromEntries(CONTROL_DEVICES.map(k=>[k,structuredClone(controlsForDevice(this.config,k))]));
  let device=controlDevice(),drag=null,busy=false,selected='attack';
  const status=overlay.querySelector('[data-layout-status]');
  const dimensions=()=>({w:viewWidth(),h:viewHeight()});
  const rectFor=key=>{const {w,h}=dimensions();if(drafts[device][key])return controlPixels(drafts[device][key],w,h);const r=previewLocalRect(el(key).getBoundingClientRect());return {x:r.left,y:r.top,w:r.width,h:r.height};};
  const render=()=>{if(!gmPreviewDevice())return;for(const [key,box] of boxes){const r=rectFor(key);Object.assign(box.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px',zIndex:key===selected?'2':'1'});}for(const b of overlay.querySelectorAll('[data-layout-device]'))b.setAttribute('aria-pressed',String(b.dataset.layoutDevice===device));};
  const switchTo=next=>{
   drag=null;device=next;
   setGmMobilePreview(true,device);
   if(gmPreviewDevice()!==device)throw Error('無法切換預覽');
   const exit=document.getElementById('gm-mobile-preview-exit');if(exit)exit.style.setProperty('display','none','important');
   this.apply();render();
  };
  const stop=()=>{this.editor=null;overlay.remove();setGmMobilePreview(false);this.apply();this.ui.panelName='';this.ui.emit('panel',{open:false});this.ui.openPanel('gm');};
  this.editor={drafts,render,cancel:()=>{if(!busy)stop();}};
  this.ui.panelName='control-layout';this.ui.emit('panel',{open:true,name:'control-layout'});
  for(const [key,box] of boxes){
   box.addEventListener('pointerdown',e=>{if(busy||drag||e.button!==0)return;e.preventDefault();e.stopPropagation();selected=key;drag={key,id:e.pointerId,handle:e.target.dataset.edge||'move',x:e.clientX,y:e.clientY,rect:rectFor(key)};try{box.setPointerCapture(e.pointerId);}catch{}});
   box.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId||drag.key!==key||busy)return;e.preventDefault();const {w,h}=dimensions(),scale=viewScale();drafts[device][key]=controlNormalized(resizeControl(drag.rect,drag.handle,(e.clientX-drag.x)/scale,(e.clientY-drag.y)/scale,w,h),w,h);this.apply();render();});
   for(const t of ['pointerup','pointercancel','lostpointercapture'])box.addEventListener(t,e=>{if(drag?.id===e.pointerId)drag=null;});
  }
  overlay.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b||busy)return;
   if(b.dataset.layoutDevice){try{switchTo(b.dataset.layoutDevice);status.textContent='';}catch(error){status.textContent=error.message;}return;}
   if(b.dataset.layoutSelect){selected=b.dataset.layoutSelect;render();return;}
   if(b.hasAttribute('data-layout-cancel')){stop();return;}
   if(b.hasAttribute('data-layout-reset')){drafts[device]={};this.apply();render();return;}
   if(!b.hasAttribute('data-layout-save'))return;
   busy=true;status.textContent='儲存中…';for(const button of overlay.querySelectorAll('button'))button.disabled=true;
   const savedDevice=device,controls=structuredClone(drafts[device]);
   setGmMobilePreview(false);
   if(gmPreviewDevice()||!this.ui.isGM()){busy=false;status.textContent='無法確認 GM 權限';for(const button of overlay.querySelectorAll('button'))button.disabled=false;return;}
   this.ui.emit('control-layout-save',{device:savedDevice,controls,complete:(error,saved)=>{
    if(!this.editor)return;if(!error){this.setWorld(saved);drafts[savedDevice]=structuredClone(controlsForDevice(saved,savedDevice));}
    busy=false;for(const button of overlay.querySelectorAll('button'))button.disabled=false;
    try{switchTo(savedDevice);status.textContent=error||'此裝置已儲存';}catch(e){status.textContent=e.message;}
   }});
  });
  try{switchTo(device);}catch(error){stop();this.ui.toast(error.message);}
 }
}
