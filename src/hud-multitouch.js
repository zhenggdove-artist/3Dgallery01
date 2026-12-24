// Only ordinary click-based HUD actions participate. Movement, jump, combat,
// quick-use, chat and paint retain their own pointer/touch ownership.
const ACTIONS='#monster-hud [data-guardian-command],#map-cluster button,#dock button:not(#attack-button):not([data-action=jump]),#gm-help,#gm-title[role=button],#gm-spectator-test-exit';
const MOVEMENT='#mobile-stick,#dock [data-action=jump]';
export function bindHudMultitouch(hud,{blocked=()=>false}={}){
 const active=new Map(),handled=new WeakMap();
 const buttonFor=target=>{const b=target?.closest?.(ACTIONS);return b&&hud.contains(b)&&!b.disabled&&!b.closest('[hidden],[inert]')?b:null;};
 const near=(t,p)=>Math.hypot(t.clientX-p.x,t.clientY-p.y)<=12;
 // Use the native Touch identifier, not PointerEvent.isPrimary or global
 // touch count. Safari can omit the compatibility click for a second finger.
 hud.addEventListener('touchstart',e=>{
  if(active.size)for(const id of active.keys())if(!Array.from(e.touches).some(t=>t.identifier===id))active.delete(id);
  if(blocked()||!Array.from(e.touches).some(t=>t.target?.closest?.(MOVEMENT)))return;
  let claimed=false;
  for(const t of e.changedTouches){
   const button=buttonFor(t.target);if(!button)continue;
   active.set(t.identifier,{button,x:t.clientX,y:t.clientY,canceled:false});claimed=true;
  }
  if(claimed&&e.cancelable)e.preventDefault();
 },{capture:true,passive:false});
 hud.addEventListener('touchmove',e=>{
  if(!active.size)return;
  for(const t of e.changedTouches){const p=active.get(t.identifier);if(p&&!near(t,p))p.canceled=true;}
 },{capture:true,passive:true});
 function finish(e){
  if(!active.size)return;
  for(const t of e.changedTouches){
   const p=active.get(t.identifier);if(!p)continue;
   active.delete(t.identifier);
   if(e.cancelable)e.preventDefault();
   if(e.type!=='touchend'||p.canceled||!near(t,p)||blocked()||buttonFor(document.elementFromPoint(t.clientX,t.clientY))!==p.button)continue;
   handled.set(p.button,performance.now());
   p.button.click(); // existing click handler, permission checks and panel lifecycle
  }
 }
 for(const type of ['touchend','touchcancel'])hud.addEventListener(type,finish,{capture:true,passive:false});
 // Native touchstart/end cancellation normally prevents compatibility clicks.
 // Some WebKit versions still deliver one; never activate the same tap twice.
 hud.addEventListener('click',e=>{
  if(!e.isTrusted||e.detail===0||e.pointerType==='mouse'&&!e.sourceCapabilities?.firesTouchEvents)return;
  const b=buttonFor(e.target);
  if(b&&performance.now()-(handled.get(b)??-Infinity)<750){e.preventDefault();e.stopImmediatePropagation();}
 },true);
 const reset=()=>active.clear();
 window.addEventListener('blur',reset);window.addEventListener('pagehide',reset);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();});
}
