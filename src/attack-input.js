// A native touch identifier and a PointerEvent ID are unrelated. Use the
// same native touch ownership policy as the joystick on touch-capable browsers.
export function bindAttackInput(button,{emit,win=window,doc=document,nativeTouch=('ontouchstart' in win||typeof win.TouchEvent==='function'&&win.navigator?.maxTouchPoints>0)}){
 let owner=null;
 const belongs=t=>!!t?.target&&button.contains(t.target);
 const find=(list,id)=>Array.from(list||[]).find(t=>t.identifier===id);
 const finish=(cancel,force=false)=>{
  const old=owner;owner=null;
  if(old?.kind==='pointer')try{if(button.hasPointerCapture(old.id))button.releasePointerCapture(old.id);}catch{}
  if(old||force)emit(cancel?'attack-cancel':'attack-release');
 };
 const start=(kind,id)=>{if(owner)return;owner={kind,id};emit('attack-start');};
 const pointerDown=e=>{
  if(e.button>0||owner)return;
  e.preventDefault();start('pointer',e.pointerId);if(owner)owner.pointerType=e.pointerType;
  if(owner?.kind==='pointer'&&owner.id===e.pointerId)try{button.setPointerCapture(e.pointerId);}catch{}
 };
 const pointerEnd=e=>{if(owner?.kind==='pointer'&&owner.id===e.pointerId)finish(e.type!=='pointerup');};
 function touchEvent(e){
  if(owner?.kind==='touch'){
   const changed=find(e.changedTouches,owner.id),current=find(e.touches,owner.id);
   if(changed&&(e.type==='touchend'||e.type==='touchcancel')){
    finish(e.type==='touchcancel');return;
   }
   // Recover a lost terminal event before a fresh gesture takes ownership.
   // A reused identifier on a new touchstart is a new gesture, not a hold.
   if(!belongs(current)||changed&&e.type==='touchstart')finish(true);
  }
  if(e.type==='touchstart'){
   const fresh=Array.from(e.changedTouches||[]).find(t=>belongs(t)&&find(e.touches,t.identifier));
   if(!fresh)return;
   if(e.cancelable)e.preventDefault();
   // Pointer-first browsers start immediately; the corresponding native
   // touch takes ownership without repeating the attack-start event.
   if(owner?.kind==='pointer'&&owner.pointerType==='touch'){const old=owner;owner={kind:'touch',id:fresh.identifier};try{if(button.hasPointerCapture(old.id))button.releasePointerCapture(old.id);}catch{}}
   else if(!owner)start('touch',fresh.identifier);
  }
 }
 button.addEventListener('pointerdown',pointerDown,{passive:false});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])win.addEventListener(type,pointerEnd,true);
 button.addEventListener('lostpointercapture',pointerEnd);
 if(nativeTouch)for(const type of ['touchstart','touchmove','touchend','touchcancel'])
  win.addEventListener(type,touchEvent,{capture:true,passive:false});
 const cancel=()=>finish(true,true);
 for(const type of ['blur','pagehide','orientationchange','gm-mobile-preview-beforechange'])win.addEventListener(type,cancel);
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)cancel();});
 return {cancel};
}
