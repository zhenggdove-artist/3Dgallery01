import {CONTROL_DEVICES,classifyControlDevice} from './shared/control-layout.js';
// Local viewport for GM preview or a desktop player’s portrait setting. Keep one live world, renderer and input session.
let active=false,portrait=false,device='mobile',view=null,mediaRules=[],unitRules=[],chrome=null,style=null;
export const portraitViewActive=()=>active&&portrait;
export const gmMobilePreviewActive=()=>active;
export const gmPreviewDevice=()=>active?device:null;
export function controlDevice(){
 if(active)return device;
 const n=globalThis.navigator,s=globalThis.screen;
 return classifyControlDevice({width:globalThis.innerWidth,height:globalThis.innerHeight,screenWidth:s?.width,screenHeight:s?.height,coarse:matchMedia('(pointer:coarse)').matches,ipad:/iPad/i.test(n?.userAgent||'')||(/Mac/i.test(n?.platform||'')&&(n?.maxTouchPoints||0)>1)});
}
// A viewport preview must never grant privileged interaction merely because
// the account is an administrator. Account identity remains authoritative.
export const gmEditingEnabled=(profile,preview=active)=>profile?.admin===true&&!preview;
export const gmPreviewBlocksAction=(action,preview=active)=>preview&&(String(action).startsWith('gm-')||['add-artwork','repair-artwork','recover-artworks','recover-misplaced-artwork','reset-player-artworks','reset-buildings','clean-graffiti','reset-messages'].includes(action));
export const viewWidth=()=>active?view.width:globalThis.innerWidth;
// Keyboard resizes are visual only. The HUD, camera and drawing buffers
// keep the same layout height. A width change (rotation) always wins.
let chatFrame=null;
export function setChatFrame(frame){chatFrame=frame;}
export function viewHeight(){
 if(active)return view.height;
 const h=globalThis.innerHeight;
 if(!chatFrame)return h;
 // Late native resize events may still carry the keyboard height after blur.
 if(chatFrame.width!==globalThis.innerWidth||chatFrame.recovering&&chatFrame.height-h<=80){
  chatFrame=null;return h;
 }
 return chatFrame.height;
}
export const viewVisualViewport=(host=window)=>active&&host===window?view:host.visualViewport;
// The simulated viewport's layout coordinates remain local to the body.
// Only browser-client coordinates include the centered frame's translation.
export const viewClientLeft=()=>active?view.clientLeft:0;
export const viewClientTop=()=>active?view.clientTop:0;
export const viewScale=()=>active?view.scale:1;
export const viewClientX=x=>(x-viewClientLeft())/viewScale();
export const viewClientY=y=>(y-viewClientTop())/viewScale();
export function previewLocalRect(rect,left=viewClientLeft(),top=viewClientTop(),scale=viewScale()){
 if(!rect||(!left&&!top&&scale===1))return rect;
 return {left:(rect.left-left)/scale,right:(rect.right-left)/scale,top:(rect.top-top)/scale,bottom:(rect.bottom-top)/scale,
  width:rect.width/scale,height:rect.height/scale};
}

// Reference iPhone Safari screenshot: 832px wide, 1392px game area.
// The 105 CSS px joystick measures about 233 image pixels, so the
// logical width is 375 and the actual visible game height is about 628.
// Keep the requested 9:16 outer frame; the game itself is letterboxed.
function widePreviewDimensions(width,height,w,h){
 const scale=Math.max(.001,Math.min(1,width/w,(height-48)/h)),displayWidth=w*scale,displayHeight=h*scale;
 const left=Math.max(0,(width-displayWidth)/2),top=Math.max(0,(height-48-displayHeight)/2);
 return {width:w,height:h,offsetLeft:0,offsetTop:0,scale,displayWidth,displayHeight,frameLeft:left,frameTop:top,frameHeight:displayHeight,clientLeft:left,clientTop:top};
}
export function portraitDimensions(width,height){
 const unit=Math.max(40,Math.floor(Math.min(width/9,(height-48)/16)));
 return widePreviewDimensions(width,height,9*unit,16*unit);
}
export const desktopPreviewDimensions=(width,height)=>widePreviewDimensions(width,height,1280,720);
// Reference iPad landscape game area (browser chrome excluded).
export const tabletPreviewDimensions=(width,height)=>widePreviewDimensions(width,height,1024,704);
export const GM_PHONE_REFERENCE=Object.freeze({width:375,height:628,frameHeight:375*16/9});
export function gmPreviewDimensions(width,height){
 const {width:w,height:h,frameHeight}=GM_PHONE_REFERENCE;
 const scale=Math.max(.001,Math.min(1.2,width/w,(height-48)/frameHeight));
 const displayWidth=w*scale,displayHeight=h*scale,outerHeight=frameHeight*scale;
 const frameLeft=Math.max(0,(width-displayWidth)/2),frameTop=Math.max(0,(height-48-outerHeight)/2);
 return {width:w,height:h,offsetLeft:0,offsetTop:0,scale,displayWidth,displayHeight,
  frameLeft,frameTop,frameHeight:outerHeight,clientLeft:frameLeft,clientTop:frameTop+(outerHeight-displayHeight)/2};
}
const viewportFeature=/\(\s*(?:(?:min-|max-)?(?:width|height)|(?:any-)?pointer|orientation)\s*:/i;
export function gmPreviewMediaMatches(query,width,height,nativeMatch=q=>matchMedia(q).matches,pointerMode='coarse'){
 return query.split(',').some(branch=>branch.trim().split(/\s+and\s+/i).every(part=>{
  const p=part.trim(),size=p.match(/^\(\s*(min-|max-)?(width|height)\s*:\s*([\d.]+)px\s*\)$/i);
  if(size){const actual=size[2].toLowerCase()==='width'?width:height,threshold=Number(size[3]);return size[1]?.toLowerCase()==='min-'?actual>=threshold:size[1]?.toLowerCase()==='max-'?actual<=threshold:actual===threshold;}
  const pointer=p.match(/^\(\s*(?:any-)?pointer\s*:\s*(coarse|fine|none)\s*\)$/i);
  if(pointer)return pointer[1].toLowerCase()===pointerMode;
  const orientation=p.match(/^\(\s*orientation\s*:\s*(landscape|portrait)\s*\)$/i);
  if(orientation)return orientation[1].toLowerCase()===(width>height?'landscape':'portrait');
  return nativeMatch(p);
 }));
}
const viewportUnit=/(-?(?:\d+(?:\.\d*)?|\.\d+))((?:[dls]?v[wh])|vmin|vmax)\b/gi;
export function gmPreviewUnits(value,width,height){
 return value.replace(viewportUnit,(_,number,unit)=>{
  const u=unit.toLowerCase(),axis=u==='vmin'?Math.min(width,height):u==='vmax'?Math.max(width,height):u.endsWith('w')?width:height;
  return (Number(number)*axis/100)+'px';
 });
}
function collectRules(){
 const seen=new Set();
 function walk(rules){
  for(const rule of rules){
   if(rule.media&&viewportFeature.test(rule.media.mediaText))mediaRules.push({media:rule.media,original:rule.media.mediaText});
   if(rule.style){for(const name of Array.from(rule.style)){
    const original=rule.style.getPropertyValue(name);
    if(gmPreviewUnits(original,100,100)!==original)unitRules.push({decl:rule.style,name,original,priority:rule.style.getPropertyPriority(name)});
   }}
   if(rule.cssRules)walk(rule.cssRules);
   if(rule.styleSheet)sheet(rule.styleSheet);
  }
 }
 function sheet(s){if(seen.has(s))return;seen.add(s);let rules;try{rules=s.cssRules;}catch{return;}if(rules)walk(rules);}
 for(const s of document.styleSheets)sheet(s);
}
function resizePreview(){
 if(!active)return;
 if(window.innerWidth<9||window.innerHeight<64)return;
 const dimensions=portrait?portraitDimensions:device==='mobile'?gmPreviewDimensions:device==='tablet'?tabletPreviewDimensions:desktopPreviewDimensions;
 const next=dimensions(window.innerWidth,window.innerHeight);
 if(view&&view.width===next.width&&view.height===next.height&&view.scale===next.scale&&view.clientLeft===next.clientLeft&&view.clientTop===next.clientTop)return;
 view=next;
 const {width,height,clientLeft,clientTop,scale,displayWidth,frameTop,frameHeight}=view;
 // Use existing mobile CSS, in its original cascade order, rather than copy HUD styles.
 for(const entry of mediaRules)entry.media.mediaText=gmPreviewMediaMatches(entry.original,width,height,undefined,device==='desktop'?'fine':'coarse')?'all':'not all';
 for(const {decl,name,original,priority} of unitRules)decl.setProperty(name,gmPreviewUnits(original,width,height),priority);
 style.textContent='html.gm-mobile-preview-root{background:#101010!important}html.gm-mobile-preview-root body{position:relative!important;margin:0!important;left:'+clientLeft+'px!important;top:'+clientTop+'px!important;width:'+width+'px!important;height:'+height+'px!important;transform-origin:0 0!important;transform:scale('+scale+')!important;clip-path:inset(0)!important;overflow:hidden!important}#gm-mobile-preview-exit{position:fixed!important;left:'+(clientLeft+displayWidth/2)+'px!important;top:'+(frameTop+frameHeight+8)+'px!important;transform:translateX(-50%)!important;white-space:nowrap!important;z-index:2147483647!important;padding:6px 12px!important;min-height:32px!important;color:#111!important;background:#ece9e1!important;border:1px solid #777!important;font:13px/1.3 system-ui!important;cursor:pointer!important;touch-action:manipulation!important}';
 chrome.textContent=portrait?'16:9 · Exit portrait / 退出直式':(device==='mobile'?'9:16 · Safari ':device==='tablet'?'iPad · Landscape ':'16:9 · Desktop ')+width+' × '+height+' · 結束預覽';
}
function restore(){
 window.removeEventListener('resize',resizePreview,true);
 for(const {media,original} of mediaRules)media.mediaText=original;
 for(const {decl,name,original,priority} of unitRules)decl.setProperty(name,original,priority);
 mediaRules=[];unitRules=[];view=null;active=false;portrait=false;
 document.documentElement.classList.remove('gm-mobile-preview-root');
 chrome?.remove();style?.remove();chrome=null;style=null;
}
export function setGmMobilePreview(enabled,nextDevice='mobile',asPortrait=false){
 if(!CONTROL_DEVICES.includes(nextDevice))throw Error('Invalid preview device');
 if(!!enabled===active&&(!enabled||(nextDevice===device&&portrait===asPortrait)))return;
 if(!window.dispatchEvent(new CustomEvent('gm-mobile-preview-beforechange',{cancelable:true,detail:{active:!!enabled}})))return;
 if(!enabled){restore();window.dispatchEvent(new CustomEvent('gm-mobile-preview-change',{detail:{active:false}}));window.dispatchEvent(new Event('resize'));return;}
 if(window.innerWidth<9||window.innerHeight<64)throw Error('Viewport too small for mobile preview');
 try{
  if(active)restore();device=nextDevice;portrait=asPortrait;
  collectRules();
  style=document.createElement('style');document.head.append(style);
  chrome=document.createElement('button');chrome.id='gm-mobile-preview-exit';chrome.type='button';
  chrome.addEventListener('click',()=>setGmMobilePreview(false));
  // Outside the clipped body: exit remains reachable even when a panel is open.
  document.documentElement.append(chrome);
  active=true;resizePreview();document.documentElement.classList.add('gm-mobile-preview-root');
  window.addEventListener('resize',resizePreview,true);
 }catch(error){restore();throw error;}
 window.dispatchEvent(new CustomEvent('gm-mobile-preview-change',{detail:{active:true,device}}));
 window.dispatchEvent(new Event('resize'));
}

 // Local cursor visibility only; never acquire pointer lock or change input.
export function bindGmCursorToggle({host=globalThis,root=document.documentElement,allowed,blocked}){
 const reset=()=>root.classList.remove('gm-cursor-hidden');
 const sync=()=>{if(!allowed())reset();};
 host.addEventListener('keydown',event=>{
  if(!allowed()){reset();return;}
  if(event.code!=='Escape'||event.defaultPrevented||event.repeat||event.isComposing||
    event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||
    event.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])')||blocked())return;
  event.preventDefault();event.stopImmediatePropagation();root.classList.toggle('gm-cursor-hidden');
 },true);
 host.addEventListener('gm-mobile-preview-change',sync);
 return {sync,reset};
}
