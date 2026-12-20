import {STARTER_WEAPON_CHOICES,itemById} from './shared/catalog.js';
import {isDelisted} from './shared/shop-retirement.js';
import {tunedEquipment,weaponManaQuote,weaponManaLabel} from './shared/equipment-tuning.js';
import {explainWeapon} from './shared/weapon-info.js';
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
  if(state.profile.starterWeaponId||state.profile.inventory?.length){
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

// This welcome note never intercepts a click intended for an existing control.
// Clicking either gift closes both pointers and records the chosen gift.
export function bindEntryDrawingGuide({profile,active,send,settings=()=>undefined}){
 const note=document.createElement('aside');
 note.id='entry-drawing-guide';note.className='entry-drawing-guide-window';note.hidden=true;note.tabIndex=-1;
 note.setAttribute('role','dialog');note.setAttribute('aria-label','首次登入教學');
 note.setAttribute('aria-describedby','entry-drawing-guide-copy');
 note.innerHTML='<p id="entry-drawing-guide-copy" data-i18n-ignore></p>';
 document.body.append(note);
 const gifts={wing:document.getElementById('wing-gift-button'),monster:document.getElementById('monster-gift-button')};
 const fields={dismiss:'dismissed',wing:'wingClicked',monster:'monsterClicked'};
 let owner=null,local=new Set(),lastSettings,lastLanguage;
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
   note.hidden=!visible;
   if(visible){mountEntryDrawingGuideFrame(note);note.focus({preventScroll:true});}
   else stopWantedFrame(note);
  }
  const showArrows=enabled&&!visible&&!done('wing',state)&&!done('monster',state);
  for(const button of Object.values(gifts))
   button?.classList.toggle('entry-drawing-gift-arrow',showArrows&&!button.hidden);
 }
 function ack(kind){
  const state=profile()?.entryDrawingGuide;
  if(!active()||!state||done(kind,state))return;
  local.add(kind);sync();
  const key=owner;
  // Don't steal focus or show the note again on a transient network error.
  // Returning to this profile in a new session will use the server's saved state.
  Promise.resolve(send(kind)).then(result=>{
   if(key===owner&&result?.drawingGuideAcknowledged!==kind&&!profile()?.entryDrawingGuide?.[fields[kind]])
    return send(kind);
  }).catch(()=>{});
 }
 document.addEventListener('click',event=>{
  if(!note.hidden)ack('dismiss');
  for(const [kind,button] of Object.entries(gifts)){
   if(button&&!button.hidden&&button.contains(event.target))ack(kind);
  }
 },true);
 document.addEventListener('temple-language-change',sync);
 note.addEventListener('keydown',event=>{
  if(!['Enter',' ','Escape'].includes(event.key))return;
  event.preventDefault();event.stopPropagation();ack('dismiss');
 });
 return {sync};
}
