import {drawingComment} from './shared/monster-drawing-score.js';
import {uiLanguage} from './ui-language.js';
import {guardFace} from './monster-scroll-icon.js';
import {equipmentStatRows,levelXpRequired} from './shared/player-stats.js';
import {weaponManaQuote,weaponManaLabel,tunedEquipment} from './shared/equipment-tuning.js';
import {equippedItem} from './shared/fusion-adapter.js';
import {CONSUMABLE_QUICK_SLOTS,itemById,EQUIPPABLE_SLOTS,RARITIES,shopWeaponVariant,shopResalePrice,inventoryCapacity} from './shared/catalog.js';
import {guardThumbnail,previewMarkup,hydrateItemPreviews} from './item-preview.js';
import {weaponClass,explainEquipment} from './shared/weapon-info.js';
import {weaponPresentation} from './shared/weapon-presentation.js';
import {fusionChance} from './shared/temple-fusion.js';
import {fusionRecordAt,createFusionRecordReader} from './shared/fusion-instances.js';
import {groupInventoryStacks} from './shared/inventory-stacks.js';
import {patchBagNode,reconcileBagGrid} from './bag-dom.js';
import {renderArtistListingDetail,showGuardStats,artistCredit,artistCreditMarkup} from './artist-market-ui.js';
import {canListArtistWing} from './shared/artist-market.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const paintedMaskScrollIcon=new URL('../assets/mask-scroll-icon.svg?v=483',import.meta.url).href;
const guildBookIcon=new URL('../assets/monster-guild-book.svg',import.meta.url).href;
const guildBookLabel=()=>uiLanguage()==='zh-Hant'?'怪物 Guild Book':'Monster Guild Book';
function guildBookCell(){const label=guildBookLabel();return `<button type="button" class="bag-cell monster-guild-book-cell" data-bag-key="monster-guild-book" data-monster-guild-book aria-label="${esc(label)}" title="${esc(label)}"><img src="${esc(guildBookIcon)}" alt="" draggable="false"></button>`;}
const tabs=[[['all','Items'],['equipment','Equip'],['weapons','Weapons'],['fusion','FUSION'],['artist-list','LIST ITEM']],[['head','Headwear'],['outfit','Outfits'],['wings','Wings'],['shields','Shields'],['comfort','Comfort'],['monsters','Monster']]];
export function bagTabRows(){return tabs;}
export function selectBagCategory(ui,id){return ['near','mid','far'].includes(id)?'weapons':id;}
// An explicit three-way choice replaces automatic placement.
function showConsumableSlotPicker(ui,item,profile){
 document.getElementById('comfort-slot-dialog')?.close();
 const dialog=document.createElement('dialog');
 dialog.id='comfort-slot-dialog';
 dialog.className='comfort-slot-dialog';
 dialog.setAttribute('aria-label','Choose a consumable shortcut');
 const assigned=Array.isArray(profile.quickSlots)?profile.quickSlots:Array(CONSUMABLE_QUICK_SLOTS).fill(null);
 dialog.innerHTML=`<div class="comfort-slot-dialog-inner">
  <h3>ASSIGN CONSUMABLE</h3>
  <p>${esc(item.name)} · Select a quick slot (1 / 2 / 3).</p>
  <div class="comfort-slot-choices">${Array.from({length:CONSUMABLE_QUICK_SLOTS},(_,slot)=>{
   const previous=itemById(assigned[slot]);
   return `<button type="button" data-assign-comfort-slot="${slot}" aria-label="Assign ${esc(item.name)} to slot ${slot+1}">
    <strong>${slot+1}</strong><span>${esc(previous?.name||'EMPTY')}</span>
    <small>${assigned[slot]===item.id?'CURRENT':'REPLACE SLOT'}</small>
   </button>`;
  }).join('')}</div>
  <button type="button" class="comfort-slot-cancel" data-cancel-comfort-slot>CANCEL</button>
 </div>`;
 dialog.addEventListener('click',event=>{
  const chosen=event.target.closest('[data-assign-comfort-slot]');
  if(chosen){
   const slot=Number(chosen.dataset.assignComfortSlot);
   ui.selectedQuickSlot=null;
   ui.emit('server-action',{action:'assign-consumable',slot,itemId:item.id});
   dialog.close();
  }else if(event.target===dialog||event.target.closest('[data-cancel-comfort-slot]'))dialog.close();
 });
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);
 dialog.showModal();
}
// RELETTER refreshBag/bagCell/inspectBag; Temple's authoritative inventory adapter.
const scrollFrame='<svg viewBox="0 0 100 64" width="100%" height="100%" aria-hidden="true"><rect x="3" y="4" width="94" height="56" rx="4" fill="#fff8dc" fill-opacity=".8" stroke="#927b55" stroke-width="1.4"/><rect x="7" y="8" width="86" height="48" rx="2" fill="none" stroke="#b8a66d" stroke-width=".7"/><path d="M8 8Q32 2 54 8T92 8Q98 30 92 56Q64 62 42 56T8 56Q1 30 8 8Z" fill="none" stroke="#507b55" stroke-width="1.1"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(10 8) rotate(-15)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(90 56) rotate(165)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(20 9.97089945997692) rotate(15)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(80 57.97089945997692) rotate(195)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(30 8.66997630031181) rotate(-15)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(70 56.66997630031181) rotate(165)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(40 6.2568484551728245) rotate(15)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(60 54.25684845517282) rotate(195)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(50 6.7374667242553565) rotate(-15)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(50 54.737466724255356) rotate(165)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(60 9.313973197437578) rotate(15)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(40 57.313973197437576) rotate(195)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(70 9.709197816176562) rotate(-15)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(30 57.70919781617656) rotate(165)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(80 7.267041741496146) rotate(15)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(20 55.26704174149614) rotate(195)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(90 6.041644541697365) rotate(-15)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(10 54.041644541697366) rotate(165)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(7 16) rotate(90)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(93 16) rotate(-90)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(7 26) rotate(90)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(93 26) rotate(-90)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(7 36) rotate(90)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(93 36) rotate(-90)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(7 46) rotate(90)" fill="#739967" stroke="#416e51" stroke-width=".5"/><path d="M0 0 Q-4 -6 -8 -3 Q-6 3 0 0 M0 0 Q5 1 6 -4 Q1 -5 0 0" transform="translate(93 46) rotate(-90)" fill="#739967" stroke="#416e51" stroke-width=".5"/>';
const wingCanvasArtwork=`${scrollFrame}<g transform="translate(8 7) scale(.9 .78)"><path d="M25 38 C14 31 19 20 29 16 C43 9 63 15 76 5 C85 -1 91 8 83 17 L78 23 C88 30 79 35 72 36 C75 43 65 47 59 46 C53 52 38 54 29 47 C17 41 19 28 29 26 C38 23 46 31 43 39 C41 45 31 46 29 39 C27 35 31 32 34 35" fill="#fffdf4" stroke="#8fc9de" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"/></g></svg>`;
export const wingCanvasIcon=`<span class="wing-canvas-note" style="display:inline-block;width:54px;height:38px;vertical-align:middle;pointer-events:none">${wingCanvasArtwork}</span>`;
const bossScrollArtwork=`${scrollFrame}<text x="50" y="39" text-anchor="middle" font-family="Arial,sans-serif" font-size="26" font-weight="900" fill="#ef242e" fill-opacity=".36" textLength="80" lengthAdjust="spacingAndGlyphs" aria-hidden="true">BOSS</text>${guardFace}</svg>`;
export const monsterIcon=`<span class="wing-canvas-note monster-note" style="display:inline-block;width:54px;height:38px;vertical-align:middle;pointer-events:none">${scrollFrame}${guardFace}</svg></span>`;
function guardCell(g,listing=false,pending=false){
 const attr=listing?'data-artist-list-select':'data-guard-item';
 return `<button type="button" data-bag-key="guard-${esc(g.id)}" ${attr}="${esc(g.id)}" aria-label="${esc([g.name,artistCredit(g)].filter(Boolean).join(' · '))}" title="${esc([g.name,artistCredit(g)].filter(Boolean).join(' · '))}" aria-pressed="${!listing&&g.equipped}" ${pending&&!listing?'aria-busy="true"':''} class="bag-cell guard-item ${!listing&&g.equipped?'equipped':''}">${guardThumbnail(g.media)}</button>`;
}
function guardSlot(ui,guards){
 const active=guards?.filter(g=>g.equipped);
 return `<div class="equip-position equipped-guards"><b>Monster</b><div>${active?.length?active.map(g=>`<div>${guardCell(g,false,ui.guardTogglePending?.has(g.id))}<span>${esc(g.name)}</span>${artistCreditMarkup(g)}</div>`).join(''):`<button type="button" class="bag-cell" data-open-monsters aria-label="Choose monster">＋</button>`}</div></div>`;
}
function inspectGuard(ui,item,tab,retry=false){
 const detail=ui.content.querySelector('#bag-detail');if(!detail)return;
 const pending=ui.guardTogglePending?.get(item.id);
 const status=(item.price?'上架中 · '+item.price+' COINS · ':'')+(pending?(uiLanguage()==='zh-Hant'?(pending.on?'正在收回…':'正在召喚…'):(pending.on?'Stowing…':'Summoning…')):item.equipped?'雙擊收回':item.readyAt>Date.now()?'冷卻至 '+new Date(item.readyAt).toLocaleTimeString():'雙擊召喚');
 if(detail.dataset.guardInspection!==item.id||!detail.querySelector('[data-guard-stats]')){
  detail.dataset.guardInspection=item.id;
  detail.innerHTML='<strong data-guard-name></strong> · <span data-guard-status></span><div data-guard-stats></div><button type="button" data-guard-list></button><button type="button" data-guard-name-fix hidden>補取名字</button>';
  detail.querySelector('[data-guard-list]').onclick=()=>{
   delete detail.dataset.guardInspection;ui.artistListReturnCategory=ui.bagCategory||tab;ui.artistListSelected=item.id;ui.bagCategory='artist-list';
   renderOriginalBag(ui,ui.world.profile);
  };
  detail.querySelector('[data-guard-name-fix]').onclick=()=>{
   const name=window.prompt('怪物名稱（1–32 字）')?.trim();
   if(name)ui.emit('server-action',{action:'guard-name',guardId:item.id,name});
  };
 }
 const name=detail.querySelector('[data-guard-name]'),summary=detail.querySelector('[data-guard-status]');
 if(name.textContent!==item.name)name.textContent=item.name;
 const label='Lv '+item.level+' · '+status;if(summary.textContent!==label)summary.textContent=label;
 showGuardStats(ui,detail.querySelector('[data-guard-stats]'),item,{retry});
 const list=detail.querySelector('[data-guard-list]'),listLabel=item.price?'管理上架':'上架販售';
 if(list.textContent!==listLabel)list.textContent=listLabel;
 const fix=detail.querySelector('[data-guard-name-fix]'),hideFix=!(item.unnamed&&!item.price);if(fix.hidden!==hideFix)fix.hidden=hideFix;
}
export function refreshBagGuardInspection(ui,profile){
 const detail=ui.content.querySelector('#bag-detail'),id=detail?.dataset.guardInspection;
 if(!id)return;
 const tab=ui.bagCategory||'all';
 const item=profile?.guards?.find(g=>g.id===id);
 if(!item||tab==='artist-list'){
  delete detail.dataset.guardInspection;detail.textContent='Tap to inspect · Double tap to equip / remove';return;
 }
 inspectGuard(ui,item,tab);
}
export function renderOriginalBag(ui,profile){
 const scroll={content:ui.content.scrollTop,items:ui.content.querySelector('#bag-items')?.scrollTop||0,tabs:ui.content.querySelector('#bag-tabs')?.scrollLeft||0};
 ui.bagObserver?.disconnect();
 const tieredItem=(id,index)=>{
  const base=itemById(id);
  if(!base||base.slot!=='weapon')return base;
  const uid=profile.inventoryInstances?.[index]?.uid;
  const purchasedGrade=profile.fusionByInstance?.[uid]?.shopTier??
    profile.inventoryInstances?.[index]?.shopTier;
  // Keep ungraded legacy melee/staff copies exactly as originally obtained.
  if(!base.exotic&&!Number.isInteger(purchasedGrade))return base;
  // A legacy T3 copy must never inherit the tier of another equipped UID.
  const tier=purchasedGrade??
   (index>=0?base.tier:profile.fusion?.[id]?.shopTier??base.tier);
  return shopWeaponVariant(base,tier)||base;
 };
 let readFusion=createFusionRecordReader(profile);
 const tab=selectBagCategory(ui,ui.bagCategory==='garden'?'all':ui.bagCategory||'all'),
  items=(tab==='monsters'?[]:profile.inventory||[]).map((id,index)=>({item:tieredItem(id,index),index})).filter(v=>v.item&&v.item.slot!=='armor'),
  equipped=(i,index)=>profile.equipment?.[i.slot]===i.id&&
   (!Number.isInteger(index)||!profile.equippedInstanceIds?.[i.slot]||
   profile.equippedInstanceIds[i.slot]===profile.inventoryInstances?.[index]?.uid),
  recordAt=(i,index)=>Number.isInteger(index)?(readFusion?readFusion(index):fusionRecordAt(profile,index)):profile.fusion?.[i.id];
 const listing=tab==='artist-list',eligible=new Set(listing?(ui.world?.customWings||[]).filter(w=>canListArtistWing(profile,w)).map(w=>w.id):[]);
 const unseenIds=new Set((profile.inventoryInstances||[]).filter(row=>row.viewed===false).map(row=>row.itemId));
 const cell=(item,index=null,count=1)=>{const f=weaponPresentation(item,recordAt(item,index));return `<button class="bag-cell ${equipped(item,index)?'equipped':''} ${listing&&ui.artistListSelected===item.id?'selected':''}" ${listing?`data-artist-list-select="${esc(item.id)}" aria-pressed="${ui.artistListSelected===item.id}"`:`data-bag-item="${item.id}"`} data-bag-key="${esc(profile.inventoryInstances?.[index]?.uid||item.id+':'+String(index))}" ${!listing&&Number.isInteger(index)?`data-inventory-index="${index}"`:``} data-rarity="${item.rarity}" style="--rarity:${RARITIES.find(r=>r.id===item.rarity)?.color||'#eadcf4'}" draggable="${!listing}" title="${esc([f.title,artistCredit(item)].filter(Boolean).join(' · '))}" aria-label="${esc([f.title,artistCredit(item)].filter(Boolean).join(' · '))}${count>1?' ×'+count:''}">${previewMarkup(item,{defer:tab!=='equipment'})}${item.slot==='weapon'?`<small class="range-mark">${({near:'C',mid:'M',far:'L'})[weaponClass(item)]||''}</small>`:''}${f.level?`<small class="fusion-level">+${f.level}</small>`:''}${count>1?`<span class="bag-stack-count" aria-hidden="true">×${count}</span>`:''}${unseenIds.has(item.id)?'<small class="bag-new-mark" aria-label="New item">NEW</small>':''}</button>`;};
 ui.bagReorderGroups=null;
 let body='';if(tab==='equipment'){const slot=s=>{const base=itemById(profile.equipment?.[s]),index=profile.inventoryInstances?.findIndex(v=>v.uid===profile.equippedInstanceIds?.[s]&&v.itemId===base?.id)??-1,i=tieredItem(base?.id,index);return `<div class="equip-position"><b>${s.toUpperCase()}${i?.slot==='weapon'?' · '+({near:'Close Range',mid:'Mid Range',far:'Long Range'}[weaponClass(i)]||''):''}</b>${i?cell(i,index>=0?index:null):'<div class="bag-cell"></div>'}<span>${esc(i?weaponPresentation(i,recordAt(i,index>=0?index:null)).title:'Empty')}</span>${artistCreditMarkup(i)}</div>`;};body=`<div class="equipment-layout"><div class="equip-column">${['head','outfit','weapon'].map(slot).join('')}</div><div id="bag-portrait-frame"><canvas id="bag-portrait" role="img" aria-label="Front-facing full 3D character wearing current equipment"></canvas></div><div class="equip-column">${['wings','shield'].map(slot).join('')}${guardSlot(ui,profile.guards)}</div></div>`;}else{const filter={weapons:['weapon'],head:['head'],outfit:['outfit'],wings:['wings'],shields:['shield'],comfort:['consumable']}[tab];const list=items.filter(({item:i})=>listing?eligible.has(i.id):!filter||filter.includes(i.slot));
 const grouped=groupInventoryStacks(list,recordAt);
 if(ui.bagSort!=='manual'){
  // Cache the exact sort keys once per stack, not for each comparator call.
  // Large stacks must not spread their complete inventory into Math.max.
  const quality=ui.bagSort==='quality',ranks={common:1,uncommon:2,rare:3,relic:4,epic:5};
  for(const row of grouped){
   let recent=-Infinity;for(const i of row.indices)recent=Math.max(recent,profile.inventoryInstances?.[i]?.acquiredAt??i);
   row.sortRecent=recent;if(quality)row.sortRank=ranks[row.item.rarity]||1;
  }
  grouped.sort((a,b)=>(quality?b.sortRank-a.sortRank:0)||b.sortRecent-a.sortRecent||b.index-a.index);
 }
 // Use the same visible stack order for mouse and touch reordering.
 if(!listing)ui.bagReorderGroups=grouped;
 body=(!listing&&profile.maskScrolls>0&&['all','head'].includes(tab)?`<button type="button" class="bag-cell wing-canvas-note" data-mask-painter data-bag-key="mask-painter" aria-label="${uiLanguage()==='zh-Hant'?'頭飾繪卷':'Headwear drawing scroll'}" title="${uiLanguage()==='zh-Hant'?'頭飾繪卷':'Headwear drawing scroll'}"><img src="${paintedMaskScrollIcon}" alt="" width="54" height="38" style="width:54px;height:38px;object-fit:contain;pointer-events:none"><b>×${profile.maskScrolls}</b></button>`:'')+(tab==='monsters'?guildBookCell():'')+(listing||tab==='monsters'?(profile.guards||[]).map(g=>guardCell(g,listing,ui.guardTogglePending?.has(g.id))).join(''):'')+
 (!listing&&['all','monsters'].includes(tab)&&profile.bossScrolls>0?`<button type="button" class="bag-cell wing-canvas-note monster-note boss-note" aria-label="${uiLanguage()==='zh-Hant'?'BOSS繪卷':'BOSS drawing scroll'}" title="${uiLanguage()==='zh-Hant'?'BOSS繪卷':'BOSS drawing scroll'}" data-boss-scroll>${bossScrollArtwork}<b>×${profile.bossScrolls}</b></button>`:'')+
 (!listing&&tab==='all'&&profile.monsterScrolls>0?`<button type="button" class="bag-cell wing-canvas-note monster-note" aria-label="${uiLanguage()==='zh-Hant'?'怪物繪卷':'Monster drawing scroll'}" title="${uiLanguage()==='zh-Hant'?'怪物繪卷':'Monster drawing scroll'}" data-monster-scroll>${scrollFrame}${guardFace}</svg><b>×${profile.monsterScrolls}</b></button>`:'')+
 (['all','wings'].includes(tab)&&profile.wingDesignCredits>0?`<button class="bag-cell wing-canvas-note" data-wing-canvas aria-label="${uiLanguage()==='zh-Hant'?'翅膀繪卷':'Wing drawing scroll'}" title="${uiLanguage()==='zh-Hant'?'翅膀繪卷':'Wing drawing scroll'}">${wingCanvasArtwork}<b>×${profile.wingDesignCredits}</b></button>`:'')+grouped.map(({item,index,count})=>cell(item,index,count)).join('')+
  '<div class="bag-cell" aria-hidden="true"></div>'.repeat(Math.max(0,42-grouped.length-((listing||tab==='monsters')?profile.guards?.length||0:0)-(tab==='monsters'?1:0)));}
 if(tab==='equipment'){
  const quick=Array.isArray(profile.quickSlots)?profile.quickSlots:Array(CONSUMABLE_QUICK_SLOTS).fill(null);
  const stock=new Map();for(const {item} of items)if(item.slot==='consumable')
   stock.set(item.id,(stock.get(item.id)||0)+1);
  const assigned=Array.from({length:CONSUMABLE_QUICK_SLOTS},(_,slot)=>{
   const id=quick[slot];
   const item=itemById(id),amount=stock.get(id)||0,empty=!item,selected=ui.selectedQuickSlot===slot;
   return `<button type="button" class="comfort-equip-slot ${empty?'empty':''} ${item&&!amount?'depleted':''} ${selected?'selected':''}"
     data-quick-slot-target="${slot}" aria-pressed="${selected}" title="Shortcut ${slot+1} · Double tap a consumable to assign">
     <b>${slot+1}</b>${item?`${previewMarkup(item)}<span class="comfort-equip-count">×${amount}</span>`:'<span>EMPTY</span>'}
    </button>`;
  }).join('');
  const supply=[...stock].map(([id,count])=>{
   const item=itemById(id),index=items.find(v=>v.item.id===id)?.index;
   return `<div class="comfort-supply">${cell(item,index,count)}</div>`;
  }).join('');
  const statRows=equipmentStatRows(profile);
  body+=`<section class="equip-stat-summary"><small data-equip-xp>XP ${Math.floor(profile.xp||0)} / ${levelXpRequired(profile.level)}</small>${statRows.map(({label,total,base,level,gear})=>`<div data-equip-stat="${label}"><b>${label} ${total}${['ATK','DEF','SPD','JUMP'].includes(label)?'%':''}</b> (<span class="stat-o">${base}</span> + <span class="stat-a">${level}</span> + <span class="stat-b">${gear}</span>)</div>`).join('')}<small>O Base · A Level · B Gear / active effects</small>${profile.equipment?.weapon?`<div class="bag-mana-cost">${esc(weaponManaLabel(weaponManaQuote(ui.world,equippedItem(profile,itemById(profile.equipment.weapon)),profile.fusion?.[profile.equipment.weapon])))}</div>`:''}</section>`;
  body+=`<section class="comfort-bag-gear" aria-label="Comfort for the Soul">
   <h3>Comfort for the Soul</h3>
   <p>Double tap a consumable, then choose shortcut 1, 2 or 3 in the popup. Restock at SHOP.</p>
   <div class="comfort-equip-slots">${assigned}</div>
   <div class="comfort-bag-supplies">${supply||'<small>EMPTY · BUY AT SHOP</small>'}</div>
  </section>`;
 }
 const starter=profile.starterWeaponId||'saber-2',starterIndex=profile.inventory?.indexOf(starter)??-1;
 const sellable=items.filter(({item,index})=>{const row=profile.inventoryInstances?.[index];return row?.uid&&!equipped(item,index)&&!(item.id===starter&&starterIndex===index);});
 const sellSlots=[['weapon','Weapons'],['outfit','Outfits'],['head','Headwear'],['shield','Shields'],['wings','Wings'],['consumable','Consumables']];
 const saleSlot=ui.bagSaleSlot||({weapons:'weapon',outfit:'outfit',head:'head',shields:'shield',wings:'wings',comfort:'consumable'}[tab]||'weapon'),saleRarity=ui.bagSaleRarity||'common';
 const saleMatches=sellable.filter(({item})=>item.slot===saleSlot&&item.rarity===saleRarity),saleTotal=saleMatches.reduce((sum,{item,index})=>sum+shopResalePrice(item,profile.inventoryInstances[index],ui.world?.shopPrices),0);
 const bulkMarkup=`<div class="bag-sale-tools" id="bag-sale-tools" ${!listing&&tab!=='monsters'&&ui.bagSaleOpen?'':'hidden'}><label>Category<select id="bag-sale-slot">${sellSlots.map(([id,name])=>`<option value="${id}" ${id===saleSlot?'selected':''}>${name}</option>`).join('')}</select></label><label>Quality<select id="bag-sale-rarity">${['common','uncommon','rare','relic','epic'].map((id,i)=>`<option value="${id}" ${id===saleRarity?'selected':''}>${['White','Green','Blue','Gold','Purple'][i]}</option>`).join('')}</select></label><button type="button" id="bag-sell-bulk" ${saleMatches.length?'':'disabled'}>SELL ${saleMatches.length} · +${saleTotal.toLocaleString('en-US')}</button></div>`;
 const used=profile.inventory?.length||0,capacity=inventoryCapacity(profile);
 const bagStatus=`<div class="bag-capacity"><strong>BAG · ${used.toLocaleString('en-US')} / ${capacity.toLocaleString('en-US')}</strong><span>${Math.max(0,capacity-used).toLocaleString('en-US')} FREE</span></div><div class="bag-inventory-status" data-inventory-error role="status" aria-live="polite" ${ui.inventoryActionError||ui.inventoryActionNotice?'':'hidden'}>${esc(ui.inventoryActionError||ui.inventoryActionNotice||'')}</div>`;
 const keepPortrait=tab==='equipment'&&ui.content.querySelector('.equipment-view');
 const keepGrid=tab!=='equipment'&&ui.bagLastCategory===tab&&ui.content.querySelector('.original-bag #bag-items:not(.equipment-view)');
 if(keepPortrait){
  // Keep the actual canvas connected during equipment changes. Detaching
  // and recreating it invalidates all GL state, textures and programs.
  const fresh=document.createElement('template');fresh.innerHTML=body;
  keepPortrait.querySelectorAll('.equip-column').forEach((column,i)=>{
   const next=fresh.content.querySelectorAll('.equip-column')[i];
   const top=column.scrollTop;patchBagNode(column,next);column.scrollTop=top;
  });
  const nextStats=fresh.content.querySelector('.equip-stat-summary'),currentStats=keepPortrait.querySelector('.equip-stat-summary');if(nextStats&&currentStats)patchBagNode(currentStats,nextStats);
  const nextCash=fresh.content.querySelector('.comfort-bag-gear');
  const currentCash=keepPortrait.querySelector('.comfort-bag-gear');
  if(nextCash&&currentCash)patchBagNode(currentCash,nextCash);
  else if(nextCash)keepPortrait.append(nextCash);
 }else if(keepGrid){
  const fresh=document.createElement('template');fresh.innerHTML=body;
  reconcileBagGrid(keepGrid,fresh.content);
  if(!listing&&!ui.content.querySelector('#bag-detail').dataset.guardInspection)ui.content.querySelector('#bag-detail').textContent='Tap to inspect · Double tap to equip / remove';
  ui.content.querySelector('#bag-sort').value=ui.bagSort||'recent';
 }else{
  ui.content.innerHTML=`<div class="original-bag">${bagStatus}<nav id="bag-tabs">${bagTabRows(tab).map(row=>`<div class="bag-tab-row">${row.map(([id,label])=>`<button type="button" ${id==='fusion'?'id="fusion-toggle"':id==='artist-list'?'id="artist-list-button" class="artist-market-glow"':''} data-category="${id}" aria-pressed="${id==='fusion'?!!ui.bagFusionMode:id===tab}">${id==='fusion'?'FUSION: '+(ui.bagFusionMode?'ON':'OFF'):label}</button>`).join('')}</div>`).join('')}</nav><div class="bag-toolbar" ${listing||tab==='monsters'?'hidden':''}><label class="bag-sort-control">SORT <select id="bag-sort"><option value="recent" ${!ui.bagSort||ui.bagSort==='recent'?'selected':''}>Newest first</option><option value="quality" ${ui.bagSort==='quality'?'selected':''}>Quality ↓</option><option value="manual" ${ui.bagSort==='manual'?'selected':''}>Manual order</option></select></label><button type="button" id="bag-sale-toggle" aria-expanded="${!!ui.bagSaleOpen}" aria-controls="bag-sale-tools">SELL</button></div>${bulkMarkup}<div id="bag-items" class="${tab==='equipment'?'equipment-view':''}">${body}</div><div id="bag-detail">Tap to inspect · Double tap to equip / remove</div><p id="bag-feedback">${!listing&&ui.bagFusionMode?'Drag same-category gear to fuse.':''}</p></div>`;
  if(tab==='equipment'){
   const fresh=ui.content.querySelector('#bag-portrait');
   if(ui.bagPortraitCanvas&&!ui.bagPortraitCanvas.dataset.portraitRetired)fresh.replaceWith(ui.bagPortraitCanvas);
   else ui.bagPortraitCanvas=fresh;
  }
 }
 // Restore both nested grid and outer panel positions after each fusion.
 if(ui.bagLastCategory===tab){
  ui.content.scrollTop=scroll.content;
  ui.content.querySelector('#bag-items').scrollTop=scroll.items;
  ui.content.querySelector('#bag-tabs').scrollLeft=scroll.tabs;
 }
 ui.bagLastCategory=tab;
 if(keepPortrait||keepGrid){
  const fresh=document.createElement('template');fresh.innerHTML=bagStatus+bulkMarkup;
  for(const selector of ['.bag-capacity','.bag-inventory-status','.bag-sale-tools']){
   const old=ui.content.querySelector(selector),next=fresh.content.querySelector(selector);
   if(old&&next)patchBagNode(old,next);
  }
  ui.content.querySelector('#bag-sale-slot').value=saleSlot;
  ui.content.querySelector('#bag-sale-rarity').value=saleRarity;
 }
 readFusion=null; // do not retain a stale snapshot index in event handlers
 ui.content.querySelector('#bag-sale-toggle').onclick=e=>{ui.bagSaleOpen=!ui.bagSaleOpen;e.currentTarget.setAttribute('aria-expanded',String(ui.bagSaleOpen));ui.content.querySelector('.bag-sale-tools').hidden=!ui.bagSaleOpen;};
 ui.content.querySelector('#bag-sale-slot').onchange=e=>{ui.bagSaleSlot=e.target.value;renderOriginalBag(ui,ui.world.profile);};
 ui.content.querySelector('#bag-sale-rarity').onchange=e=>{ui.bagSaleRarity=e.target.value;renderOriginalBag(ui,ui.world.profile);};
 ui.content.querySelector('#bag-sell-bulk').onclick=()=>{if(ui.shopPurchasePending||!saleMatches.length||!window.confirm(`Sell ${saleMatches.length} ${saleRarity} ${saleSlot} items for ${saleTotal} coins? Equipped items and one starter copy are protected.`))return;ui.emit('server-action',{action:'sell-bulk',slot:saleSlot,rarity:saleRarity,uids:saleMatches.map(({index})=>profile.inventoryInstances[index].uid)});};
 ui.content.querySelector('#bag-tabs').onclick=e=>{const b=e.target.closest('[data-category]');if(!b)return;const id=b.dataset.category;if(id==='fusion'){ui.bagFusionMode=!ui.bagFusionMode;b.textContent='FUSION: '+(ui.bagFusionMode?'ON':'OFF');b.setAttribute('aria-pressed',String(ui.bagFusionMode));const feedback=ui.content.querySelector('#bag-feedback');if(feedback)feedback.textContent=!listing&&ui.bagFusionMode?'Drag same-category gear to fuse.':'';return;}if(id==='artist-list'&&!listing){ui.artistListReturnCategory=tab;ui.artistListSelected=null;}else if(id!=='artist-list')ui.artistListSelected=null;ui.bagCategory=selectBagCategory(ui,id);ui.bagSaleSlot=undefined;renderOriginalBag(ui,ui.world.profile);};
 ui.content.querySelector('#bag-sort').onchange=e=>{ui.bagSort=e.target.value;renderOriginalBag(ui,ui.world.profile);};
 ui.content.querySelector('#bag-items').onclick=e=>{
  if(e.target.closest('[data-mask-painter]')){ui.openPanel('mask-painter');return;}
  if(listing){const picked=e.target.closest('[data-artist-list-select]');if(!picked)return;ui.artistListSelected=picked.dataset.artistListSelect;for(const cell of ui.content.querySelectorAll('[data-artist-list-select]')){const selected=cell===picked;cell.classList.toggle('selected',selected);cell.setAttribute('aria-pressed',String(selected));}renderArtistListingDetail(ui,ui.world.profile);return;}
  if(e.target.closest('[data-monster-guild-book]')){
   const detail=ui.content.querySelector('#bag-detail');delete detail.dataset.guardInspection;
   const now=performance.now(),twice=Number.isFinite(ui.guildBookTap)&&now-ui.guildBookTap<500;ui.guildBookTap=twice?null:now;
   detail.textContent=uiLanguage()==='zh-Hant'?'怪物 Guild Book · 雙擊開啟手冊':'Monster Guild Book · Double tap to open';
   if(twice)ui.emit('monster-guild-book-open');
   return;
  }
  ui.guildBookTap=null;
  if(e.target.closest('[data-open-monsters]'))return ui.content.querySelector('[data-category=monsters]').click();
  const guard=e.target.closest('[data-guard-item]');
  if(guard){
   const guardId=guard.dataset.guardItem,now=Number.isFinite(e.timeStamp)?e.timeStamp:performance.now();
   const item=ui.world.profile.guards?.find(g=>g.id===guardId);
   if(!item)return;
   const on=item.equipped===true;
   if(ui.guardTogglePending?.has(guardId))return;
   const elapsed=now-ui.guardTap?.time;
   if(!(ui.guardTap?.id===guardId&&ui.guardTap.on===on&&elapsed>=0&&(elapsed<650||e.detail===2))){
    ui.guardTap={id:guardId,time:now,on};inspectGuard(ui,item,tab,true);return;
   }
   ui.guardTap=null;
   const pending={on};
   (ui.guardTogglePending??=new Map()).set(guardId,pending);
   guard.setAttribute('aria-busy','true');inspectGuard(ui,item,tab);
   // No locally manufactured equip state. Acknowledge the server mutation,
   // then resume input; meanwhile rapid repeated taps cannot flip it twice.
   ui.emit('server-action',{action:on?'guard-stow':'guard-equip',guardId,complete:(error)=>{
    if(ui.guardTogglePending?.get(guardId)!==pending)return;
    ui.guardTogglePending.delete(guardId);
    for(const cell of ui.content.querySelectorAll('[data-guard-item]'))
     if(cell.dataset.guardItem===guardId)cell.removeAttribute('aria-busy');
    if(ui.content.querySelector('#bag-detail')?.dataset.guardInspection!==guardId)return;
    const current=ui.world.profile?.guards?.find(g=>g.id===guardId);
    if(current)inspectGuard(ui,current,ui.bagCategory||tab);
    if(error){const label=ui.content.querySelector('[data-guard-status]');if(label)label.textContent=String(error);}
   }});return;
  }
  ui.guardTap=null;
  const canvas=e.target.closest('[data-wing-canvas]');if(canvas){delete ui.content.querySelector('#bag-detail').dataset.guardInspection;const now=performance.now();if(ui.canvasTap&&now-ui.canvasTap<500){ui.canvasTap=0;ui.openPanel('wing-personal-painter');}else{ui.canvasTap=now;ui.content.querySelector('#bag-detail').textContent='Wing drawing scroll · Double tap to design your own wings';}return;}
  const target=e.target.closest('[data-quick-slot-target]');
  if(target){
   ui.selectedQuickSlot=Number(target.dataset.quickSlotTarget);
   renderOriginalBag(ui,ui.world.profile);return;
  }
  const b=e.target.closest('[data-bag-item]');if(!b)return;delete ui.content.querySelector('#bag-detail').dataset.guardInspection;const i=tieredItem(b.dataset.bagItem,Number(b.dataset.inventoryIndex??-1));if(!i)return;
  // Acknowledgement occurs on explicit BAG inspection only, not on purchase,
  // drag, hover, tab changes or automatic equipment rendering.
  if(unseenIds.has(i.id)){
   unseenIds.delete(i.id);
   for(const instance of profile.inventoryInstances||[])
    if(instance.itemId===i.id)instance.viewed=true;
   for(const cell of ui.content.querySelectorAll('[data-bag-item]'))
    if(cell.dataset.bagItem===i.id)cell.querySelector('.bag-new-mark')?.remove();
   ui.emit('server-action',{action:'inspect-item',itemId:i.id});
  }const index=b.hasAttribute('data-inventory-index')?Number(b.dataset.inventoryIndex):-1,key=profile.inventoryInstances?.[index]?.uid||i.id,now=performance.now(),twice=ui.bagTap?.id===key&&now-ui.bagTap.time<400;ui.bagTap={id:twice?null:key,time:now};ui.content.querySelectorAll('.selected').forEach(n=>n.classList.remove('selected'));b.classList.add('selected');const record=recordAt(i,index>=0?index:null),f=weaponPresentation(i,record);
 const odds=fusionChance(profile,i.id,index>=0?index:undefined),completed=Math.max(0,Math.floor(Number(record?.layer)||0));
 const ownedCount=profile.inventory.filter(id=>id===i.id).length;
 const comfort=i.slot==='consumable';
 const description=comfort?`<div class="comfort-bag-description">${esc(i.description)} · ${Math.round((i.manaFraction||i.healFraction)*100)}% ${i.manaFraction?'MP':'HP'} · CD ${i.cooldownMs/1000}s · STOCK ×${ownedCount}</div>
  <div>Double tap to choose shortcut 1, 2 or 3. ${(profile.quickSlots||[]).slice(0,CONSUMABLE_QUICK_SLOTS).map((id,j)=>id===i.id?'SLOT '+(j+1):'').filter(Boolean).join(' · ')}</div>`:'';
 ui.content.querySelector('#bag-detail').innerHTML=`<strong>${esc(f.title)}</strong> <span>${esc(i.category||i.rarity)}</span>
  ${artistCreditMarkup(i)}  <div>${esc(explainEquipment(tunedEquipment(ui.world,i),record))}</div>${i.slot==='weapon'&&i.id!=='black-cat'?`<div class="bag-mana-cost">${esc(weaponManaLabel(weaponManaQuote(ui.world,equippedItem(profile,itemById(i.id),{...record,shopTier:i.shopTier??record?.shopTier??i.tier}),record)))}</div>`:''}${description}${(i.personalMask||i.personalWing)&&Number.isInteger(i.drawingScore)?`<div>${uiLanguage()==='zh-Hant'?'系統評分':'System rating'}: ${i.drawingScore}/100 — ${esc(drawingComment(i.drawingComment,uiLanguage()!=='zh-Hant',i.drawingScore))}</div>`:''}
  ${comfort||i.personalMask?'':`<div>Next Fusion: +${completed+1} · Success Chance: ${(odds*100).toFixed(5).replace(/0+$/,'').replace(/\.$/,'')}% · Failure consumes the ingredient but does not increase fusion level or lower future odds</div>`}
  ${f.traits.length&&!comfort?`<div class="weapon-traits">${f.traits.map(t=>`<span class="weapon-trait" title="${esc(t.details)}">${esc(t.name)} · ${esc(t.details)}</span>`).join('')}</div>`:''}
  ${f.bonuses.length&&!comfort?`<div class="weapon-bonuses">${f.bonuses.map(x=>`<span>${esc(x)}</span>`).join(' · ')}</div>`:''}
  <div>${comfort?'Double tap to assign':equipped(i,index>=0?index:null)?'Equipped · Double tap to remove':'Double tap to equip'}
   ${!comfort&&EQUIPPABLE_SLOTS.includes(i.slot)?equipped(i,index>=0?index:null)?
   `<button type="button" data-unequip="${esc(i.slot)}">UNEQUIP</button>`:
   `<button type="button" data-equip="${esc(i.id)}" ${index>=0?`data-equip-index="${index}"`:''}>EQUIP NOW</button>`:''}
  ${!equipped(i,index>=0?index:null)?`<button type="button" data-sell="${i.id}" data-sell-uid="${esc(profile.inventoryInstances?.[index]?.uid||'')}">SELL · +${shopResalePrice(i,profile.inventoryInstances?.[index],ui.world?.shopPrices)}</button>`:''}</div>`;
 if(twice){
  if(comfort)showConsumableSlotPicker(ui,i,profile);
  else if(EQUIPPABLE_SLOTS.includes(i.slot))
   ui.emit('server-action',equipped(i,index>=0?index:null)?
    {action:'unequip',slot:i.slot}:
    {action:'equip',itemId:i.id,...(index>=0?{inventoryIndex:index}:{})});
  else ui.emit('use-item',i.id);
 }
 };
 // Every full preview is produced during startup; for a newly designed GM
 // wing, hydrate all pending DOM thumbnails together after its first render.
 if(listing)renderArtistListingDetail(ui,profile);
 else refreshBagGuardInspection(ui,profile);
 void hydrateItemPreviews(ui.content);
 if(tab==='equipment')ui.emit('equipment-portrait');
}
