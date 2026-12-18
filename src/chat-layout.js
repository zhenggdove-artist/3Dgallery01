import {setChatFrame,viewWidth,viewHeight,viewVisualViewport,gmMobilePreviewActive,gmPreviewDevice,controlDevice,previewLocalRect,viewScale} from './gm-mobile-preview.js';
// Three-step chat sizing: max -> two-line medium -> + only -> max.
// Tap +/− to cycle size. Drag the toggle 5px at any size; the panel body retains its existing long-press gesture.
// The manual-position key is stable across game releases. Default placement
// is CSS-anchored above the quickbar and never stored as a manual drag.
export function bindChatLayout(){
 const panel=document.getElementById('chat-hud');
 const handle=document.getElementById('chat-resize');
 const log=document.getElementById('chat-messages');
 const toggle=document.getElementById('chat-toggle');
 if(!panel||!handle||!toggle)return;
 const mobile=matchMedia('(pointer:coarse)').matches;
 // Suppress browser long-press selection menus only on non-interactive chat surfaces.
 panel.addEventListener('contextmenu',e=>{if(!e.target.closest('button,input,textarea,select,form'))e.preventDefault();});
 const STORAGE_KEY='temple-chat-position-v3';
 const storageKey=()=>controlDevice()==='tablet'?STORAGE_KEY+'-tablet':STORAGE_KEY;
 const DRAG_HOLD_MS=1000;
 const MINI_DRAG_HOLD_MS=180,MINI_DRAG_SLOP=5;
 const sizes=['max','medium','min'];
 let unread=0;
 const refreshUnread=()=>{if(size==='min'&&unread){toggle.dataset.unread=unread>=9?'9+':String(unread);toggle.setAttribute('aria-label','Expand chat, '+(unread>=9?'9+':unread)+' unread messages');}else delete toggle.dataset.unread;};
 let size='medium',active=null,timer=null,ignoreClickUntil=0,manualPosition=false,manualAnchor=null,globalDefault=null,globalRevision=-1,globalConfig=null,layoutScope='';
 const input=document.getElementById('chat-input');
 let keyboardSession=null,settleTimers=[],restoredFrame=null;
 const diag=globalThis.templeIphoneDiag;
 const nativeMobile=()=>mobile&&!gmMobilePreviewActive();
 if(diag)input?.addEventListener('input',()=>{
  if(!keyboardSession||keyboardSession.typed)return;
  keyboardSession.typed=true;
  diag.rare('chat-input-start',innerHeight,window.visualViewport?.height||0);
 });
 const limit=(n,min,max)=>Math.max(min,Math.min(Math.max(min,max),n));
 const mediumHeight=92;
 const maxHeight=()=>Math.min(220,Math.max(114,viewHeight()*.42));
 const obstacleSelector='#dock button,#mobile-stick,#comfort-hotbar,#map-cluster,#gm-menu,#gm-help,#gm-spectator-test-exit,#identity,#player-roster,#vitals,#shield-readout,#spectator-fly-controls,#gallery-guide,#paint-toolbar,#build-mode';
 const blocking=()=>[...document.querySelectorAll(obstacleSelector)]
  .filter(el=>el&&el.isConnected&&getComputedStyle(el).display!=='none'&&getComputedStyle(el).visibility!=='hidden')
  .map(el=>previewLocalRect(el.getBoundingClientRect())).filter(r=>r.width>0&&r.height>0);
 const collide=(a,b)=>a.left<b.right+8&&a.right>b.left-8&&a.top<b.bottom+8&&a.bottom>b.top-8;
 const clearInline=()=>{for(const property of ['left','top','right','bottom','transform'])panel.style.removeProperty(property);};
 const resetPosition=()=>{
  manualPosition=false;manualAnchor=null;clearInline();
  try{localStorage.removeItem(storageKey());}catch{}
 };
 function keyboardMetrics(){
  const v=window.visualViewport;
  return {width:v?.width||window.innerWidth,height:v?.height||window.innerHeight,
   left:v?.offsetLeft||0,top:v?.offsetTop||0,x:window.scrollX||0,y:window.scrollY||0};
 }
 function clearSettleTimers(){for(const id of settleTimers)clearTimeout(id);settleTimers=[];}
 function releaseFrame(){
  setChatFrame(null);
  document.body.classList.remove('chat-native-frame');
  document.body.style.removeProperty('--chat-frame-h');
  document.body.style.removeProperty('--chat-frame-y');
 }
 function finishTyping(){
  const session=keyboardSession;
  clearSettleTimers();keyboardSession=null;
  if(session.frame){
   const frame=session.frame;
   releaseFrame();
   if(frame.width===innerWidth&&frame.height-innerHeight>80){
    frame.recovering=true;setChatFrame(frame);
   }
   const v=keyboardMetrics();
   restoredFrame=frame.width===innerWidth&&(frame.height-v.height>80||v.top>8)?frame:null;
   if(v.x||v.y||v.top)window.scrollTo(0,0);
   diag?.rare('chat-restored',innerWidth,innerHeight,v.height,v.top,+!!restoredFrame);
   // A timed-out blur can still report keyboard height. Only native window
   // resize events should resize the camera and WebGL buffer here.
  }
  window.visualViewport?.removeEventListener('scroll',scheduleFit);
  window.removeEventListener('scroll',scheduleFit);
  document.body.classList.remove('chat-typing');
  // Keyboard fitting is temporary. Reapply the saved anchor or CSS default.
  clearInline();applyDefault(globalConfig);
 }
 function setTyping(focused,force=false){
  if(force){if(keyboardSession)finishTyping();else document.body.classList.remove('chat-typing');return;}
  if(focused){
   clearSettleTimers();
   if(!keyboardSession){
    keyboardSession={base:keyboardMetrics(),focused:true,seen:false,notBefore:0,deadline:0,resetKey:''};
    if(nativeMobile()){
     const frame=keyboardSession.frame={width:innerWidth,height:viewHeight()};
     const b=keyboardSession.base;
     b.height=Math.max(frame.height,b.height);b.x=b.y=b.top=b.left=0;
     restoredFrame=null;
     keyboardSession.anchor=panel.getBoundingClientRect();
     setChatFrame(frame);
     document.body.style.setProperty('--chat-frame-h',frame.height+'px');
     document.body.classList.add('chat-native-frame');
     diag?.rare('chat-focus',frame.width,frame.height,window.visualViewport?.height||0);
    }
    window.visualViewport?.addEventListener('scroll',scheduleFit,{passive:true});
    window.addEventListener('scroll',scheduleFit,{passive:true});
   }else keyboardSession.focused=true;
   document.body.classList.add('chat-typing');
  }else if(keyboardSession){
   diag?.rare('chat-blur',innerHeight,window.visualViewport?.height||0,window.visualViewport?.offsetTop||0);
   keyboardSession.focused=false;const now=performance.now();keyboardSession.notBefore=now+(mobile?120:0);keyboardSession.deadline=now+1500;
   clearSettleTimers();
   // Bounded recovery probes cover Safari's delayed keyboard/viewport events.
   // No interval, render-loop work or probes when the chat is idle.
   for(const ms of mobile?[150,400,900,1600]:[0])settleTimers.push(setTimeout(scheduleFit,ms));
  }
  scheduleFit();
 }
 function syncTypingViewport(){
  const session=keyboardSession;if(!session)return;
  const now=keyboardMetrics(),b=session.base,sameWidth=Math.abs(now.width-b.width)<32;
  const shortened=mobile&&sameWidth&&b.height-now.height>80;
  if(session.frame&&session.frame.width!==innerWidth){
   // Don't restore portrait coordinates into a rotated landscape viewport.
   session.frame=null;session.anchor=null;
   releaseFrame();
  }
  if(session.frame&&session.pan!==now.top){
   session.pan=now.top;document.body.style.setProperty('--chat-frame-y',now.top+'px');
  }
  if(shortened&&!session.seen){
   session.seen=true;
   diag?.rare('chat-keyboard',innerHeight,now.height,now.top,viewHeight());
  }
  if(session.focused&&session.seen&&sameWidth&&!shortened){
   // iOS can dismiss the software keyboard while leaving the input focused.
   // Only do this after observing an actual keyboard shrink and recovery.
   input?.blur();if(session.focused)setTyping(false);
  }
  if(session.focused)return;
  if(mobile&&(Math.abs(now.x-b.x)>1||Math.abs(now.y-b.y)>1||Math.abs(now.top-b.top)>8||Math.abs(now.left-b.left)>8)){
   const key=[now.x,now.y,now.top,now.left].join(':');
   if(key!==session.resetKey){session.resetKey=key;window.scrollTo(b.x,b.y);}
  }
  // A stale reduced visual viewport must not outlive the blur deadline.
  const time=performance.now();
  if(time<session.notBefore||(shortened&&time<session.deadline))return;
  // Wait for the viewport's pan to return too, not just the keyboard height.
  const after=keyboardMetrics();
  if(mobile&&sameWidth&&(Math.abs(after.top-b.top)>8||Math.abs(after.left-b.left)>8||Math.abs(after.y-b.y)>1||Math.abs(after.x-b.x)>1)){
   if(performance.now()<session.deadline)return;
   // Do not permanently suppress the controls if Safari reports a stale pan
   // after the keyboard has already returned to its full height.
   window.scrollTo(b.x,b.y);
  }
  finishTyping();
 }
 function bounds(){
  let v=viewVisualViewport();
  if(restoredFrame&&nativeMobile()){
   if(innerWidth!==restoredFrame.width||(!v?.offsetTop&&restoredFrame.height-(v?.height||innerHeight)<=80))restoredFrame=null;
   else v=restoredFrame;
  }
  if(keyboardSession?.frame&&v)v={width:v.width,height:v.height,offsetLeft:v.offsetLeft,offsetTop:0};
  if(keyboardSession&&gmMobilePreviewActive()&&window.visualViewport){
   // The virtual portrait frame can overlap the real software keyboard.
   // Intersect the physical visible viewport with the existing local frame.
   const n=keyboardMetrics(),r=previewLocalRect({left:n.left,top:n.top,right:n.left+n.width,bottom:n.top+n.height,width:n.width,height:n.height});
   const left=limit(r.left,0,viewWidth()),top=limit(r.top,0,viewHeight());
   v={offsetLeft:left,offsetTop:top,width:Math.max(1,Math.min(viewWidth(),r.right)-left),height:Math.max(1,Math.min(viewHeight(),r.bottom)-top)};
  }
  const left=(v?.offsetLeft||0)+8,top=(v?.offsetTop||0)+8;
  return {left,top,right:Math.max(left,(v?.offsetLeft||0)+(v?.width||viewWidth())-panel.offsetWidth-8),
   bottom:Math.max(top,(v?.offsetTop||0)+(v?.height||viewHeight())-panel.offsetHeight-8)};
 }
 function anchorAt(left,top){
  const b=bounds();return {x:limit((left-b.left)/Math.max(1,b.right-b.left),0,1),y:limit((top-b.top)/Math.max(1,b.bottom-b.top),0,1)};
 }
 function relocate(left,top,force=false){
  if(!panel.offsetWidth||!panel.offsetHeight)return false;
  const b=bounds(),w=panel.offsetWidth,h=panel.offsetHeight,obs=blocking();
  const x=limit(left,b.left,b.right),y=limit(top,b.top,b.bottom);
  const target={left:x,top:y,right:x+w,bottom:y+h};
  // Most pointer moves already land in a free area. Do not run the entire
  // obstacle grid search in that case. If a large window cannot fit, honor
  // the user's explicit drag instead of making the window immovable.
  if(!obs.some(o=>collide(target,o)))return place(target);
  const xs=new Set([x,b.left,b.right]),ys=new Set([y,b.top,b.bottom]);
  for(const o of obs){xs.add(limit(o.left-w-9,b.left,b.right));xs.add(limit(o.right+9,b.left,b.right));ys.add(limit(o.top-h-9,b.top,b.bottom));ys.add(limit(o.bottom+9,b.top,b.bottom));}
  let best=null,distance=Infinity;
  for(const px of xs)for(const py of ys){
   const r={left:px,top:py,right:px+w,bottom:py+h};
   if(obs.some(o=>collide(r,o)))continue;
   const d=(px-x)**2+(py-y)**2;if(d<distance){best=r;distance=d;}
  }
  // Prefer nearby obstacle-free positions, but do not snap a large window
  // back to its only legal slot. Keep it in viewport even on crowded phones.
  return place(!best||!force&&size!=='min'&&distance>24*24?target:best);
 }
 function place(r){
  const style=panel.style;
  const write=(key,value,priority='')=>{if(style.getPropertyValue?.(key)!==value||style.getPropertyPriority?.(key)!==priority)style.setProperty(key,value,priority);};
  write('left',r.left+'px','important');write('top',r.top+'px','important');
  write('right','auto');write('bottom','auto','important');write('transform','none');
  return true;
 }
 const save=()=>{if(!manualPosition||keyboardSession)return;try{const r=previewLocalRect(panel.getBoundingClientRect());
  manualAnchor=anchorAt(r.left,r.top);
  if(!gmMobilePreviewActive())localStorage.setItem(storageKey(),JSON.stringify({...manualAnchor,revision:globalRevision}));}catch{}};
 function fitSafely(){
  syncTypingViewport();
  if(!panel.offsetWidth||!panel.offsetHeight||panel.closest('[hidden]')||getComputedStyle(panel).visibility==='hidden')return;
  if(active||miniDrag)return;
  if(keyboardSession){const b=bounds(),r=keyboardSession.anchor||previewLocalRect(panel.getBoundingClientRect());place({left:limit(r.left,b.left,b.right),top:limit(r.top,b.top,b.bottom)});return;}
  const anchor=manualPosition?manualAnchor:gmPreviewDevice()==='mobile'&&size==='min'?{x:.94,y:.586}:globalDefault;
  // Fit must never change the selected size or search for a different HUD
  // position. The saved GM/user anchor (or the original CSS default) wins.
  // Obstacle avoidance remains available only during an explicit drag.
  if(!anchor){clearInline();if(controlDevice()==='tablet'){const r=previewLocalRect(panel.getBoundingClientRect());if(blocking().some(o=>collide(r,o)))relocate(r.left,r.top,true);}return;}
  const b=bounds(),left=b.left+(b.right-b.left)*anchor.x,top=b.top+(b.bottom-b.top)*anchor.y;
  if(controlDevice()==='tablet')relocate(left,top,true);else place({left,top});
 }
 function applyDefault(config){
  globalConfig=config;const device=controlDevice(),scope=(gmMobilePreviewActive()?'preview:':'native:')+device;
  const value=device==='tablet'?config?.tablet:config,revision=Number(value?.revision)||0;
  if(revision===globalRevision&&scope===layoutScope)return;
  layoutScope=scope;globalRevision=revision;
  globalDefault=value&&Number.isFinite(value.x)&&Number.isFinite(value.y)?{x:limit(value.x,0,1),y:limit(value.y,0,1)}:null;
  if(gmMobilePreviewActive()){manualPosition=false;manualAnchor=null;requestAnimationFrame(fitSafely);return;}
  try{const saved=JSON.parse(localStorage.getItem(storageKey())||'null');
   manualPosition=!!saved&&saved.revision===revision&&Number.isFinite(saved.x)&&Number.isFinite(saved.y);
   manualAnchor=manualPosition?{x:limit(saved.x,0,1),y:limit(saved.y,0,1)}:null;
   if(!manualPosition)localStorage.removeItem(storageKey());
  }catch{manualPosition=false;manualAnchor=null;}
  requestAnimationFrame(fitSafely);
 }
 function setSize(next){
  size=next;if(size!=='min')unread=0;
  panel.classList.toggle('chat-minimized',size==='min');
  panel.classList.toggle('chat-medium',size==='medium');
  panel.classList.toggle('chat-max',size==='max');
  panel.dataset.chatSize=size;
  panel.style.setProperty('--chat-height',(size==='medium'?mediumHeight:maxHeight())+'px');
  toggle.textContent=size==='min'?'＋':'－';
  toggle.setAttribute('aria-expanded',String(size!=='min'));
  toggle.setAttribute('aria-label',size==='min'?'Expand chat; hold to move':
   size==='medium'?'Minimize chat; drag to move':'Show two chat lines; hold to move');
  toggle.title=size==='min'?'Open full chat; drag to move':size==='max'?'Show two lines; hold to move':'Minimize chat; drag to move';
  refreshUnread();
  // A smaller viewport otherwise retains the old scrollTop, hiding the newest line.
  // Read/write once after the size classes change; leave normal manual scrolling alone.
  if(size==='medium'&&log)log.scrollTop=log.scrollHeight;
  requestAnimationFrame(fitSafely);
 }
 setSize('medium');
 const cycleSize=()=>setSize(sizes[(sizes.indexOf(size)+1)%sizes.length]);
 toggle.addEventListener('contextmenu',e=>e.preventDefault());
 // A captured pointer release is the only pointer activation. Suppress its
 // later synthetic click, which can otherwise advance a second time on iOS.
 // Keyboard/assistive clicks without a pointer still work.
 toggle.addEventListener('click',e=>{
  if(performance.now()<ignoreClickUntil){e.preventDefault();return;}
  cycleSize();
 });
 // The same + control works at all three sizes. The compact states retain
 // their quick drag response; all three sizes now arm on movement, while stationary holds retain their existing timers.
 let miniDrag=null,miniTimer=null;
 toggle.addEventListener('pointerdown',e=>{
  if(e.button!==0||miniDrag)return;
  e.preventDefault();e.stopPropagation();
  const r=previewLocalRect(panel.getBoundingClientRect());
  miniDrag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top,mode:'pending',expanded:size==='max',startedAt:performance.now(),moved:false};
  try{toggle.setPointerCapture(e.pointerId);}catch{}
  miniTimer=setTimeout(()=>{
   if(!miniDrag||miniDrag.id!==e.pointerId||miniDrag.mode!=='pending')return;
   miniDrag.mode='move';panel.classList.add('chat-dragging');
  },miniDrag.expanded?DRAG_HOLD_MS:MINI_DRAG_HOLD_MS);
 });
 toggle.addEventListener('pointermove',e=>{
  if(!miniDrag||miniDrag.id!==e.pointerId)return;
  const dx=(e.clientX-miniDrag.x)/viewScale(),dy=(e.clientY-miniDrag.y)/viewScale();
  if(Math.hypot(dx,dy)>=MINI_DRAG_SLOP)miniDrag.moved=true;
  if(miniDrag.mode==='pending'&&Math.hypot(dx,dy)>=MINI_DRAG_SLOP){
   clearTimeout(miniTimer);miniDrag.mode='move';panel.classList.add('chat-dragging');
  }
  if(miniDrag.mode==='move'&&miniDrag.moved){
   e.preventDefault();e.stopPropagation();
   if(relocate(miniDrag.left+dx,miniDrag.top+dy))manualPosition=true;
  }
 });
 const finishMini=e=>{
  if(!miniDrag||miniDrag.id!==e.pointerId)return;
  const drag=miniDrag;clearTimeout(miniTimer);miniDrag=null;
  ignoreClickUntil=performance.now()+800;
  // A normal tap can last longer than the 180ms drag-arm timer. Only actual
  // movement or a one-second hold should consume it without changing size.
  if(e.type==='pointerup'&&!drag.moved&&performance.now()-drag.startedAt<DRAG_HOLD_MS)cycleSize();
  if(drag.mode==='move'&&drag.moved){save();requestAnimationFrame(fitSafely);}
  panel.classList.remove('chat-dragging');
  try{if(toggle.hasPointerCapture(e.pointerId))toggle.releasePointerCapture(e.pointerId);}catch{}
 };
 for(const type of ['pointerup','pointercancel','lostpointercapture'])toggle.addEventListener(type,finishMini);
 if(mobile){
  panel.addEventListener('touchstart',e=>{
   if(e.touches.length!==1||e.target.closest('button,input,textarea,select,form')||size==='min')return;
   const p=e.touches[0],r=previewLocalRect(panel.getBoundingClientRect());
   active={id:p.identifier,x:p.clientX,y:p.clientY,left:r.left,top:r.top,mode:'pending'};
   clearTimeout(timer);
   timer=setTimeout(()=>{if(active?.id===p.identifier){
    active.mode='move';panel.classList.add('chat-dragging');
   }},DRAG_HOLD_MS);
  },{passive:true});
  panel.addEventListener('touchmove',e=>{
   if(!active)return;
   const p=[...e.changedTouches].find(v=>v.identifier===active.id);if(!p)return;
   const dx=(p.clientX-active.x)/viewScale(),dy=(p.clientY-active.y)/viewScale();
   if(active.mode==='pending'){
    if(Math.hypot(dx,dy)>11){clearTimeout(timer);active=null;}return;
   }
   e.preventDefault();e.stopPropagation();
   if(relocate(active.left+dx,active.top+dy))manualPosition=true;
  },{passive:false});
  const finish=e=>{
   if(!active)return;
   if(e.changedTouches&&![...e.changedTouches].some(t=>t.identifier===active.id))return;
   clearTimeout(timer);if(active.mode==='move')save();active=null;
   panel.classList.remove('chat-dragging');
  };
  for(const type of ['touchend','touchcancel'])panel.addEventListener(type,finish);
 }else{
  // Mouse users may hold anywhere on the CHAT window, not only the resize bar.
  // Ordinary buttons and the message input retain their native interactions.
  panel.addEventListener('pointerdown',e=>{
   if(e.button!==0||active||size==='min'||
      e.target.closest('button,input,textarea,select,form'))return;
   const r=previewLocalRect(panel.getBoundingClientRect());
   active={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top,
    mode:'pending'};
   try{panel.setPointerCapture(e.pointerId);}catch{}
   clearTimeout(timer);
   timer=setTimeout(()=>{if(active?.id===e.pointerId&&active.mode==='pending'){
    active.mode='move';panel.classList.add('chat-dragging');
   }},DRAG_HOLD_MS);
  });
  panel.addEventListener('pointermove',e=>{
   if(!active||active.id!==e.pointerId)return;
   const dx=(e.clientX-active.x)/viewScale(),dy=(e.clientY-active.y)/viewScale();
   if(active.mode==='move'){
    e.preventDefault();
    if(relocate(active.left+dx,active.top+dy))manualPosition=true;
    return;
   }
   if(active.mode==='pending'&&Math.hypot(dx,dy)>8){
    clearTimeout(timer);
    // Resizing is exclusively the three-step + button. A short header
    // drag must not change size or position before the long-press threshold.
    active=null;return;
   }
  });
  const finish=e=>{
   if(!active||e.pointerId!==active.id)return;
   clearTimeout(timer);if(active.mode==='move')save();active=null;
   panel.classList.remove('chat-dragging');
   try{if(panel.hasPointerCapture(e.pointerId))panel.releasePointerCapture(e.pointerId);}catch{}
  };
  for(const type of ['pointerup','pointercancel','lostpointercapture'])panel.addEventListener(type,finish);
 }
 let fitFrame=0;
 const scheduleFit=()=>{if(!fitFrame)fitFrame=requestAnimationFrame(()=>{fitFrame=0;fitSafely();});};
 const onViewportResize=()=>{
  if(!keyboardSession)applyDefault(globalConfig);
  if(size==='max')panel.style.setProperty('--chat-height',maxHeight()+'px');
  scheduleFit();
 };
 addEventListener('resize',onViewportResize);
 window.visualViewport?.addEventListener('resize',onViewportResize);
 // The HUD starts hidden at login. Refit only when layout dimensions change,
 // not on world snapshots or game frames.
 if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(scheduleFit);observer.observe(panel);for(const el of document.querySelectorAll(obstacleSelector))observer.observe(el);}
 if(typeof MutationObserver==='function'){const observer=new MutationObserver(records=>{if(records.some(r=>r.target.getAttribute(r.attributeName)!==r.oldValue))scheduleFit();});for(const el of [document.body,document.getElementById('hud'),...document.querySelectorAll(obstacleSelector)])if(el)observer.observe(el,{attributes:true,attributeOldValue:true,attributeFilter:el===document.body||el.id==='hud'?['hidden','class']:['hidden']});}
 return {incoming:()=>{if(size==='min'){unread=Math.min(9,unread+1);refreshUnread();}},clearUnread:()=>{unread=0;refreshUnread();},applyDefault,refit:scheduleFit,setTyping,position:()=>{const r=previewLocalRect(panel.getBoundingClientRect());return anchorAt(r.left,r.top);},prepare:()=>{setSize('medium');}};
}
