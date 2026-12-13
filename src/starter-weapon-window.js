import {STARTER_WEAPON_CHOICES,itemById} from './shared/catalog.js';
import {isDelisted} from './shared/shop-retirement.js';
import {tunedEquipment,weaponManaQuote,weaponManaLabel} from './shared/equipment-tuning.js';
import {explainWeapon} from './shared/weapon-info.js';
import {itemPreviewUrl,itemPreview} from './item-preview.js';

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
   mana.textContent=choice.id==='black-cat'?'No ultimate · scope aim required':weaponManaLabel(weaponManaQuote(state,effective));
   details.append(name,description,mana);card.append(img,details);options.append(card);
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
