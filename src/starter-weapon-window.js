import {STARTER_WEAPON_CHOICES,itemById} from './shared/catalog.js';
import {isDelisted} from './shared/shop-retirement.js';
import {tunedEquipment,weaponManaQuote,weaponManaLabel} from './shared/equipment-tuning.js';
import {explainWeapon,guardSkillSummary} from './shared/weapon-info.js';
import {itemPreviewUrl,itemPreview} from './item-preview.js';
import {uiLanguage} from './ui-language.js';
import {stopWantedFrame} from './wanted-list.js';
import {mountEntryDrawingGuideFrame,renderEntryDrawingGuideText} from './entry-presentation.js';

// Use only the same already-baked PNGs as BAG and SHOP. No render loop,
// duplicate asset cache, auxiliary WebGL context or scene is created here.
export function bindStarterWeaponWindow({world,choose,lock}){
 const dialog=document.getElementById('starter-weapon-dialog'),
  options=document.getElementById('starter-weapon-options'),
  error=document.getElementById('starter-weapon-error'),
  confirm=document.getElementById('starter-weapon-confirm');
 let selected=null,busy=false;
 dialog.addEventListener('cancel',event=>event.preventDefault());
 const sync=()=>{
  const state=world();
  if(!state?.profile?.starterChoicePending){
   if(dialog.open){dialog.close();options.replaceChildren();selected=null;error.textContent='';lock(false);}
   return;
  }
  if(dialog.open)return;
  lock(true);
  selected=null;error.textContent='';confirm.disabled=true;options.replaceChildren();
  for(const choice of STARTER_WEAPON_CHOICES){
   const item=itemById(choice.id),effective=tunedEquipment(state,item);
   const card=document.createElement('button');card.type='button';card.className='starter-option';card.dataset.starterWeapon=choice.id;
   card.setAttribute('aria-pressed','false');card.disabled=isDelisted(state,choice.id)||(!state.profile.inventory?.includes(choice.id)&&state.profile.inventoryCount>=state.profile.inventoryCapacity);
   const img=document.createElement('img');img.alt=choice.label;img.decoding='async';const url=itemPreviewUrl(item);if(url)img.src=url;else void itemPreview(item).then(src=>{if(src&&img.isConnected)img.src=src;});
   const details=document.createElement('span'),name=document.createElement('strong'),description=document.createElement('span'),mana=document.createElement('small');
   name.textContent=choice.label+' · '+item.rarity.toUpperCase();
   description.textContent=explainWeapon(effective);
   description.className='starter-full-description';
   const brief=document.createElement('span');brief.className='starter-brief';brief.textContent=choice.description;

   mana.textContent=choice.id==='black-cat'?'No ultimate · scope aim required':weaponManaLabel(weaponManaQuote(state,effective));
   details.append(name,description,brief,mana);card.append(img,details);options.append(card);
  }
  // Returning characters may retain their saved equipment rather than being
  // forced to replace it; new characters must select one of the three.
  if(state.profile.starterWeaponId||state.profile.inventory?.some(id=>itemById(id)?.slot==='weapon')){
   const keep=document.createElement('button');keep.type='button';keep.className='starter-option starter-keep';keep.dataset.starterWeapon='keep-current';keep.setAttribute('aria-pressed','false');keep.textContent='Keep current equipment';options.append(keep);
  }
  dialog.showModal();
 };
 options.addEventListener('click',event=>{
  const card=event.target.closest('button[data-starter-weapon]');if(!card||card.disabled||busy)return;
  selected=card.dataset.starterWeapon;error.textContent='';confirm.disabled=false;
  for(const node of options.children)node.setAttribute('aria-pressed',String(node===card));
 });
 confirm.addEventListener('click',async()=>{
  if(!selected||busy)return;
  const id=selected;busy=true;confirm.disabled=true;error.textContent='';
  try{
   const result=await choose(id);
   if(result?.starterSelected!==id)throw Error('Weapon selection not confirmed');
   sync();
  }catch(e){if(dialog.open)error.textContent=e.message||'Please retry';}
  finally{busy=false;confirm.disabled=!selected;}
 });
 return {sync};
}

// The first tap dismisses this welcome note without activating the covered
// game controls. Once dismissed, either real gift click closes both arrows.
export function bindEntryDrawingGuide({profile,active,send,settings=()=>undefined,onDismiss=()=>{}}){
 const note=document.createElement('aside');
 note.id='entry-drawing-guide';note.className='entry-drawing-guide-window';note.hidden=true;note.tabIndex=-1;
 note.setAttribute('role','dialog');note.setAttribute('aria-modal','true');note.setAttribute('aria-label','首次登入教學');
 note.setAttribute('aria-describedby','entry-drawing-guide-copy');
 note.innerHTML='<p id="entry-drawing-guide-copy" data-i18n-ignore></p>';
 // A native button provides a real tap target even on iOS Safari, where
 // underlying movement/attack controls cancel touchstart and omit click.
 const dismissSurface=document.createElement('button');dismissSurface.type='button';
 dismissSurface.id='entry-drawing-guide-dismiss';dismissSurface.hidden=true;dismissSurface.tabIndex=-1;
 dismissSurface.setAttribute('aria-hidden','true');
 document.body.append(dismissSurface,note);
 const gifts={wing:document.getElementById('wing-gift-button'),monster:document.getElementById('monster-gift-button'),mask:document.getElementById('mask-gift-button')},cluster=document.getElementById('map-cluster');
 const fields={dismiss:'dismissed',wing:'wingClicked',monster:'monsterClicked',mask:'maskClicked'};
 let owner=null,local=new Set(),lastSettings,lastLanguage,arrowLayout='';
 const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
 // Only on visibility/position or viewport changes: do not read layouts
 // every world update. Work from the actual compacted HUD coordinates.
 function layoutArrows(show){
  if(!show&&arrowLayout==='off')return;
  const buttons=Object.values(gifts).filter(Boolean),controls=[...cluster?.children||[]].filter(el=>el.matches('button,svg'));
  const stamp=show?JSON.stringify([innerWidth,innerHeight,cluster?.getAttribute('style'),cluster?.hasAttribute('data-notice-layout-editing'),controls.map(el=>[el.hidden,(el.getAttribute('style')||'').replace(/--guide-arrow-[^:]+:[^;]+;?/g,'').trim()])]):'off';
  if(stamp===arrowLayout)return;arrowLayout=stamp;
  for(const button of buttons)button.classList.remove('entry-drawing-gift-arrow');
  if(!show)return;
  const obstacles=controls.filter(el=>!el.hidden).map(el=>({el,rect:el.getBoundingClientRect()})).filter(({rect:r})=>r.width&&r.height);
  const placed=[];
  // From below, the lowest visible gift intercepts the arrow first.
  // If that direction is blocked, try an unobstructed side; never cross a box.
  const targets=obstacles.filter(({el})=>buttons.includes(el)).sort((a,b)=>b.rect.bottom-a.rect.bottom||a.rect.left-b.rect.left);
  for(const {el,rect:r} of targets){
   const cx=(r.left+r.right)/2,cy=(r.top+r.bottom)/2;
   const options=[
    {x:0,y:r.height/2+20,rotation:0,box:{left:cx-12,right:cx+12,top:r.bottom+1,bottom:r.bottom+42}},
    {x:-r.width/2-20,y:0,rotation:90,box:{left:r.left-42,right:r.left-1,top:cy-12,bottom:cy+12}},
    {x:0,y:-r.height/2-20,rotation:180,box:{left:cx-12,right:cx+12,top:r.top-42,bottom:r.top-1}},
    {x:r.width/2+20,y:0,rotation:270,box:{left:r.right+1,right:r.right+42,top:cy-12,bottom:cy+12}}
   ];
   const pos=options.find(({box:b})=>b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight&&!obstacles.some(o=>o.el!==el&&intersects(b,o.rect))&&!placed.some(p=>intersects(b,p)));
   if(!pos)continue;placed.push(pos.box);
   el.style.setProperty('--guide-arrow-x',pos.x+'px');el.style.setProperty('--guide-arrow-y',pos.y+'px');el.style.setProperty('--guide-arrow-rotate',pos.rotation+'deg');
   el.classList.add('entry-drawing-gift-arrow');
  }
  // Our own CSS variables are excluded from the next layout fingerprint.
 }

 const done=(kind,state)=>state?.[fields[kind]]===true||local.has(kind);
 function sync(){
  const p=profile(),state=p?.entryDrawingGuide,key=p?.key||null;
  if(key!==owner){owner=key;local=new Set();}
  const enabled=!!state&&active();
  const visible=enabled&&!done('dismiss',state);
  if(visible){
   const value=settings(),language=uiLanguage();
   if(value!==lastSettings||language!==lastLanguage){
    lastSettings=value;lastLanguage=language;
    renderEntryDrawingGuideText(note,value,language);
    note.setAttribute('aria-label',language==='en'?'New player guide':'首次登入教學');
   }
  }
  if(note.hidden===visible){
   note.hidden=dismissSurface.hidden=!visible;
   if(visible){mountEntryDrawingGuideFrame(note);note.focus({preventScroll:true});}
   else stopWantedFrame(note);
  }
  const showArrows=enabled&&!visible&&!done('wing',state)&&!done('monster',state)&&!done('mask',state);
  layoutArrows(showArrows);
 }
 function ack(kind){
  const state=profile()?.entryDrawingGuide;
  if(!active()||!state||done(kind,state))return;
  local.add(kind);sync();if(kind==='dismiss')onDismiss();
  const key=owner;
  // Don't steal focus or show the note again on a transient network error.
  // Returning to this profile in a new session will use the server's saved state.
  Promise.resolve(send(kind)).then(result=>{
   if(key===owner&&result?.drawingGuideAcknowledged!==kind&&!profile()?.entryDrawingGuide?.[fields[kind]])
    return send(kind);
  }).catch(()=>{});
 }
 document.addEventListener('click',event=>{
  if(!note.hidden){
   event.preventDefault();event.stopImmediatePropagation();ack('dismiss');return;
  }
  for(const [kind,button] of Object.entries(gifts)){
   if(button&&!button.hidden&&button.contains(event.target))ack(kind);
  }
 },true);
 // Let the native button synthesize click, but don't send the preceding
 // pointer or touch gesture to the game. Keep the shield up until click.
 for(const type of ['pointerdown','pointerup','touchstart','touchend','mousedown','mouseup'])
  dismissSurface.addEventListener(type,event=>event.stopPropagation());
 document.addEventListener('temple-language-change',sync);
 window.addEventListener('resize',()=>{arrowLayout='';sync();},{passive:true});
 note.addEventListener('keydown',event=>{
  if(!['Enter',' ','Escape'].includes(event.key))return;
  event.preventDefault();event.stopPropagation();ack('dismiss');
 });
 return {sync};
}

export function bindGuardSkillNotice({profile,active}){
 const storageKey='temple-guard-skill-notices-v1';
 let stored=[];
 try{stored=JSON.parse(localStorage.getItem(storageKey)||'[]');}catch{}
 const seen=new Set(Array.isArray(stored)?stored.filter(id=>typeof id==='string').slice(-96):[]);
 let modal,copy,shown='',showing=[];
 function hide(){
  if(!modal||modal.hidden)return;
  modal.hidden=true;stopWantedFrame(modal);shown='';showing=[];
  document.removeEventListener('click',dismiss,true);
  document.removeEventListener('keydown',keyDismiss,true);
 }
 function dismiss(){
  if(!modal||modal.hidden)return;
  for(const n of showing)seen.add(n.id);
  while(seen.size>96)seen.delete(seen.values().next().value);
  try{localStorage.setItem(storageKey,JSON.stringify([...seen]));}catch{}
  hide();
 }
 function keyDismiss(event){if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dismiss();}}
 function sync(){
  const entries=active()&&profile()?.guardSkillNotices;
  if(!entries?.length){hide();return;}
  const pending=entries.filter(n=>!seen.has(n.id)&&itemById(n.skill)).slice(-32);
  if(!pending.length){hide();return;}
  const language=uiLanguage(),key=language+'/'+pending.map(n=>n.id).join('/');
  if(key===shown)return;
  if(!modal){
   modal=document.createElement('aside');modal.id='guard-learning-notice';
   modal.className='entry-drawing-guide-window';modal.hidden=true;
   modal.setAttribute('role','status');modal.setAttribute('aria-live','polite');modal.setAttribute('data-i18n-ignore','');
   copy=document.createElement('p');modal.append(copy);document.body.append(modal);
  }
  copy.textContent=pending.map(n=>{
   const item=itemById(n.skill),name=n.guardName||(language==='en'?'Guardian':'守護怪物');
   const title=language==='en'?name+' learned '+item.name+' at Lv. '+n.level+'.':name+' 在 '+n.level+' 級學會了「'+item.name+'」。';
   return title+'\n'+guardSkillSummary(item,language);
  }).join('\n\n');
  shown=key;showing=pending;
  if(modal.hidden){
   modal.hidden=false;mountEntryDrawingGuideFrame(modal);
   document.addEventListener('click',dismiss,true);
   document.addEventListener('keydown',keyDismiss,true);
  }
 }
 document.addEventListener('temple-language-change',sync);
 return {sync,hide};
}
