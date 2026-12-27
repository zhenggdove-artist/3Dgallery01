import {mountMaskPainter} from './mask-painter.js';
import {ControlLayout} from './control-layout.js';
import {renderSummonedGuardVitals,bindGuardianCommands} from './guard-vitals.js';
import {DEFAULT_GUARD_HEAL_FLASH_COLOR,normalizeGuardHealFlashColor} from './shared/damage-events.js';
import {bindAttackInput} from './attack-input.js';
import {bindHudMultitouch} from './hud-multitouch.js';
import {initUiLanguage,uiLanguage,setUiLanguage,translateUi} from './ui-language.js';
import {loadFrameLimit,saveFrameLimit,GRAPHICS_QUALITIES,loadGraphicsQuality,saveGraphicsQuality} from './graphics-quality.js';
import {gmArtworkGroups} from './shared/gm-artwork-manager.js';
import {GIF_LIMIT_LABEL} from './shared/artwork-gif.js';
import {ARTWORK_MAX_SCALE} from './shared/artwork-library.js';
import {renderGalleryGuideText} from './entry-presentation.js';
import {mountWantedFrame,stopWantedFrame} from './wanted-list.js';
import {viewWidth,viewHeight,gmMobilePreviewActive,gmEditingEnabled,portraitViewActive,setGmMobilePreview,previewLocalRect,controlDevice} from './gm-mobile-preview.js';
import {equipmentStatRows,levelXpRequired} from './shared/player-stats.js';
import {terrainStyle,TERRAIN_DEFAULTS,TERRAIN_SLIDERS} from './shared/terrain-style.js';
import {equippedItem} from './shared/fusion-adapter.js';
import {tuningFields,equipmentTuning,tunedEquipment,tuningDamageRatio,weaponManaQuote,weaponManaLabel,restorativeCooldown} from './shared/equipment-tuning.js';
import {FloatingGmEditorPanel} from './gm-floating-panel.js';
import {renderOriginalBag,refreshBagGuardInspection,monsterIcon,wingCanvasIcon,paintedMaskScrollIcon} from './bag-view.js';
import {isOfficialShopItem,isArtistListing,artistOwner} from './shared/artist-market.js';
import {buyArtistItem,updateArtistGift,showGuardStats,artistCredit,artistCreditMarkup} from './artist-market-ui.js';
import {patchShopContent} from './bag-dom.js';
import {weaponRangeClass} from './reletter/odd-weapons.js';
import {ART_ACCEPT} from './artwork-upload.js';
import {bindBagDrag,reorderBag} from './bag-drag.js';
import {PLATFORMS} from './shared/arena.js';
import {wildRespawnSeconds} from './shared/monster-pack.js';
import {playerArtworkAppearanceMarkup} from './art-editor-panel.js';
import {CONSUMABLE_QUICK_SLOTS,ECONOMY,RARITIES,SHOP_ITEMS,SHOP_WEAPON_GRADES,shopWeaponGroups,EQUIPPABLE_SLOTS,ITEMS,itemById,attackStats,shopWeaponVariant,inventoryCapacity,shopOutfitCollection,shopPrice} from './shared/catalog.js';
import {shopGroupDelisted,isRemovedShopAsset,shopQualityIds,isDelisted} from './shared/shop-retirement.js';
import {SOUND_PROFILES} from './game-audio.js';
import {pvpShotDamage} from './shared/combat-balance.js';
import {weaponQuality} from './shared/weapon-abilities.js';
import {weaponPresentation} from './shared/weapon-presentation.js';
import {explainEquipment} from './shared/weapon-info.js';
import {guardThumbnail,previewMarkup,hydrateItemPreviews,releaseInventoryPreviews} from './item-preview.js';
import {drawingForm,attachDrawing,mediaMarkup} from './media-ui.js';
import {SWALLOWTAIL_WINGS} from './reletter/wing-catalog.js';
import {wingIcon} from './reletter/garden-art.js';
import {wingRarity,WING_QUALITY_NAMES,WING_QUALITY_COLORS} from './shared/wing-shop.js';
import {mountWingPainter} from './gm-wing-painter.js';
import {bindChatLayout} from './chat-layout.js';
import {comfortCashImage} from './comfort-cash-art.js';
import {OperationPromptLayout} from './operation-prompt-layout.js';

const GM_ROSTER_PAGE=40;
let gmDateFormatter;
function gmDate(time){const ms=Number(time);if(!Number.isFinite(ms))return '—';gmDateFormatter??=new Intl.DateTimeFormat('zh-TW',{year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric',hour12:false});return gmDateFormatter.format(ms);}
const gmSearchText=value=>String(value??'').normalize('NFKC').toLocaleLowerCase();
export function filterGmTargets(targets,query='',filter='all'){
 const terms=gmSearchText(query).trim().split(/\s+/).filter(Boolean);
 return targets.filter(p=>(filter==='all'||filter==='online'&&p.online||filter==='offline'&&!p.online||filter==='saved'&&p.persistent!==false)&&terms.every(t=>gmSearchText(p.name+' '+p.key).includes(t)));
}
const $=id=>document.getElementById(id),escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

// Item inspection is a read receipt. Ignore only the 'viewed' bit when
// deciding whether a full BAG re-render is necessary, preserving the selected
// cell and open description while NEW is removed in place.
function setHudText(id,value){const node=$(id);const localized=translateUi(value,uiLanguage(),id==='weapon');if(node.textContent!==localized)node.textContent=localized;}
function setHudMeter(node,max,value){if(node.max!==max)node.max=max;if(node.value!==value)node.value=value;}
// Linked inputs share one stored value. Only the last explicitly edited
// damage unit is submitted, so rounding the preview never rewrites a hit.
function syncUltimateInputs(input){
 const field=input.dataset.gmTuningField,form=input.closest('.gm-equipment-tuning');
 if(!form||!['ultimateDamage','ultimateDps','ultimateIntervalMs','chargeMs','cooldown'].includes(field))return;
 const byKey=key=>form.querySelector('[data-gm-tuning-field="'+key+'"]');
 const interval=byKey('ultimateIntervalMs'),hit=byKey('ultimateDamage'),dps=byKey('ultimateDps');
 if(!hit)return;
 const ms=interval?interval.valueAsNumber:Math.max(byKey('chargeMs').valueAsNumber,byKey('cooldown').valueAsNumber);
 const rate=form.querySelector('[data-ultimate-rate]');
 if(rate)rate.textContent=Number.isFinite(ms)&&ms>0?+(1000/ms).toFixed(2)+' 次／秒':'—';
 if(!dps)return;
 if(field==='ultimateDamage'||field==='ultimateDps')form.dataset.damageUnit=field;
 const fromDps=form.dataset.damageUnit==='ultimateDps',source=fromDps?dps:hit,target=fromDps?hit:dps;
 if(!(ms>0)||!Number.isFinite(ms)||!Number.isFinite(source.valueAsNumber))return;
 const value=source.valueAsNumber*(fromDps?ms/1000:1000/ms);
 target.value=String(+value.toFixed(6));
}
function ultimateHint(fields,tuning){
 const get=key=>tuning[key]??fields.find(f=>f.key===key)?.value;
 if(get('ultimateDamage')===undefined)return '';
 const interval=get('ultimateIntervalMs'),ms=interval??Math.max(get('chargeMs'),get('cooldown'));
 const timing=interval?'同一目標的命中上限':'蓄滿連放上限，受蓄力與冷卻限制';
 const units=get('ultimateDps')!==undefined?'大絕傷害與 DPS 自動換算。':'調整間隔時維持基礎 DPS。';
 return '<small>'+timing+' <b data-ultimate-rate>'+ +(1000/ms).toFixed(2)+' 次／秒</b>。'+units+'實際傷害會受命中、屬性與防禦影響。</small>';
}

export function inventoryPanelSignature(profile,panel='shop'){
 if(panel==='wing-shop')return (profile?.monsterScrolls||0)+':'+(profile?.bossScrolls||0)+':'+String(Math.max(0,Number(profile?.wingDesignCredits)||0));
 return JSON.stringify([
  profile?.inventory,profile?.equipment,profile?.equippedInstanceIds,panel==='bag'?null:profile?.wallet,profile?.fusion,profile?.inventoryCapacity,profile?.admin,
  profile?.wingDesignCredits,profile?.monsterScrolls,profile?.bossScrolls,profile?.maskScrolls,panel==='bag'?profile?.guards?.map(({id,name,media,level,equipped,readyAt,price,unnamed,artistName})=>[id,name,media,level,equipped,readyAt,price,unnamed,artistName]):null,profile?.quickSlots,profile?.level,
  (profile?.inventoryInstances||[]).map(row=>[row.uid,row.itemId,row.shopTier])
 ]);
}

export class TempleUI extends EventTarget{
  constructor(){
    super();this.photoMode=false;this.world=null;this.players=[];this.self=null;this.panelName='';this.toastTimer=0;this.near=null;this.chat=[];this.buildKind='';this.selectedPlant=null;this.saveCode='';this.platformDeleteMode=false;this.gmPresenceData=null;this.gmPresenceError='';this.gmPresenceLoading=false;this.lastWingDraw=null;this.wingPaymentStatus=null;this.firebaseIdToken='';this.googleAuthenticated=false;this.authMode='firebase';this.pendingLoginMode='firebase';this.joining=false;this.selectedQuickSlot=null;this.quickBarSignature='';this.shopQuantities={};
    this.entry=$('entry');this.form=$('entry-form');this.hud=$('hud');this.panel=$('panel');this.content=$('panel-content');this.buildFloat=new FloatingGmEditorPanel(this.panel,{force:true,storageKey:'temple-build-floating-v1'});this.buildTab='upload';
    bindBagDrag(this);this.chatLayout=bindChatLayout();this.operationPrompts=new OperationPromptLayout(this);this.controlLayout=new ControlLayout(this);addEventListener('resize',()=>{this.scheduleRosterLayout();this.layoutArtworkPrompt();});
    this.bind();
    initUiLanguage();
    document.addEventListener('temple-language-change',()=>{this.refreshHUD();this.setNear(this.near,this.nearHolding);const role=$('hud-role');if(this.self)role.textContent=String(this.self.role||'fighter').toUpperCase()+(this.isGM()?' · GM':'');});
    const hotbar=$('comfort-hotbar');
    const quickUse=event=>{
      const button=event.target.closest?.('[data-quick-use]');
      if(!button||button.disabled||this.panelName||this.self?.role!=='fighter')return;
      const slot=Number(button.dataset.quickUse),now=performance.now();
       this.lastQuickUseAt??=new Map();
       if(now-(this.lastQuickUseAt.get(slot)??-Infinity)<140)return;
       this.lastQuickUseAt.set(slot,now);
       this.emit('quick-use',{slot});
    };
    // Dispatch on pointer DOWN, independently of the held left-thumb joystick.
    // iOS may suppress the later synthetic click during simultaneous touches.
    hotbar?.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      const button=event.target.closest?.('[data-quick-use]');
      if(!button||button.disabled)return;
      event.preventDefault();event.stopPropagation();
      quickUse(event);
    },{passive:false});
    // iOS sometimes suppresses pointerdown on a second finger while moving.
     hotbar?.addEventListener('touchstart',event=>{
       const button=event.target.closest?.('[data-quick-use]');
       if(!button||button.disabled)return;
       event.preventDefault();event.stopPropagation();
       quickUse(event);
     },{capture:true,passive:false});
     // Keyboard / accessibility activation has no preceding pointerdown.
     hotbar?.addEventListener('click',event=>{
      if(event.detail===0)quickUse(event);
    });
    this.content.addEventListener('input',event=>{
     if(event.target.dataset.gmTuningField){syncUltimateInputs(event.target);return;}
     const input=event.target.closest('[data-shop-quantity]');
     if(!input||this.panelName!=='shop')return;
     const card=input.closest('.item'),buyButton=card?.querySelector('[data-buy]'),
       base=itemById(buyButton?.dataset.buy),
       item=base&&buyButton?.dataset.shopTier?
        shopWeaponVariant(base,Number(buyButton.dataset.shopTier)):base;
     if(!item)return;
     const raw=Number(input.value),quantity=Number.isSafeInteger(raw)?raw:0;
     this.shopQuantities[input.dataset.shopQuantity]=quantity;
     const valid=quantity>=1&&quantity<=99,profile=this.world?.profile,price=shopPrice(item,this.world?.shopPrices);
     const affordable=profile?.admin||this.isGM()||Number(profile?.wallet)>=price*quantity;
     const room=(profile?.inventory?.length||0)+quantity<=inventoryCapacity(this.isGM()?{...profile,admin:true}:profile);
     const button=card.querySelector('[data-buy]'),label=card.querySelector('[data-buy-total]');
     if(button){button.toggleAttribute('data-coin-error',valid&&!affordable&&room);button.disabled=!valid||!affordable||!room;button.textContent=!room&&valid?'BAG FULL':!affordable&&valid?'NOT ENOUGH COINS':'BUY '+(valid?'×'+quantity:'')+' · '+(valid?((price*quantity).toLocaleString('en-US')+' COINS'):'—');}
     if(label)label.textContent=!valid?'QUANTITY 1–99':!room?'BAG FULL · '+inventoryCapacity(profile)+' MAX':'TOTAL · '+(price*quantity).toLocaleString('en-US')+' COINS';
    });
    this.content.addEventListener('change',event=>{
     const select=event.target.closest('[data-shop-variant]');
     if(!select||!['shop','shop-prices'].includes(this.panelName))return;
     this.shopVariantChoice??={};
     this.shopVariantChoice[select.dataset.shopVariant]=select.value;
     const offset=this.content.scrollTop;
     this.renderShop(this.world?.profile||this.self?.profile||{inventory:[],equipment:{},wallet:0});
     this.content.scrollTop=offset;
     const next=[...this.content.querySelectorAll('[data-shop-variant]')].find(el=>el.dataset.shopVariant===select.dataset.shopVariant);
     next?.focus({preventScroll:true});
    });$('gm-help').onclick=()=>this.openPanel('help');const gmTitle=$('gm-title');const openGmTitle=()=>{if(this.photoMode){this.setPhotoMode(false);return;}if(this.isGM()&&!this.self.gmSpectatorPreview)this.openPanel('gm');};gmTitle.addEventListener('click',openGmTitle);gmTitle.addEventListener('keydown',e=>{if(gmTitle.getAttribute('role')==='button'&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();if(!e.repeat)openGmTitle();}});this.content.addEventListener('dragstart',e=>{const cell=e.target.closest('[data-bag-item]');if(cell&&this.panelName==='bag'&&cell.dataset.inventoryIndex!==undefined){
     e.dataTransfer.setData('text/plain',cell.dataset.bagItem);
     e.dataTransfer.setData('application/x-temple-slot',cell.dataset.inventoryIndex);
     e.dataTransfer.setData('application/x-temple-uid',cell.dataset.bagKey||'');
     e.dataTransfer.effectAllowed=this.bagFusionMode?'copyMove':'move';
    }});this.content.addEventListener('dragover',e=>{if(this.panelName==='bag')e.preventDefault();});this.content.addEventListener('drop',e=>{if(this.panelName!=='bag')return;e.preventDefault();
    const target=e.target.closest('[data-inventory-index]');
    const sourceIndex=Number(e.dataTransfer.getData('application/x-temple-slot'));
    const from=e.dataTransfer.getData('application/x-temple-slot');
    if(!target||!from||!Number.isInteger(sourceIndex))return;
    const sourceId=this.world?.profile?.inventory?.[sourceIndex],targetId=target.dataset.bagItem;
    if(this.bagFusionMode){
     if(sourceId&&targetId&&sourceIndex!==Number(target.dataset.inventoryIndex)){const targetIndex=Number(target.dataset.inventoryIndex),ids=this.world?.profile?.inventoryInstances||[];this.emit('server-action',{action:'fuse',sourceId,targetId,sourceIndex,targetIndex,sourceInstanceUid:ids[sourceIndex]?.uid,targetInstanceUid:ids[targetIndex]?.uid,requestId:crypto.randomUUID()});}
    }else reorderBag(this,sourceIndex,Number(target.dataset.inventoryIndex),e.dataTransfer.getData('application/x-temple-uid'));
   });
    $('function-toggle').onclick=()=>{const open=this.hud.classList.toggle('functions-open');$('function-toggle').setAttribute('aria-expanded',String(open));};
    // A single IME Return commits and sends the completed text.
    const chatInput=$('chat-input');let composing=false,imeEnter=false;
    const chatFocus=(active,force=false)=>{if(this.chatLayout?.setTyping)this.chatLayout.setTyping(active,force);else document.body.classList.toggle('chat-typing',active);};
    chatInput.addEventListener('focus',()=>chatFocus(true));chatInput.addEventListener('blur',()=>chatFocus(false));
    window.addEventListener('pagehide',()=>chatFocus(false,true));
    const sendChat=()=>{if(composing)return;const value=chatInput.value.trim();if(!value)return;chatInput.value='';imeEnter=false;chatInput.blur();this.emit('chat',value);};
    chatInput.addEventListener('compositionstart',()=>{composing=true;});
    chatInput.addEventListener('compositionend',()=>{composing=false;if(imeEnter){imeEnter=false;setTimeout(()=>{if(!composing)sendChat();},0);}});
    chatInput.addEventListener('keydown',event=>{if(event.key!=='Enter')return;if(composing||event.isComposing||event.keyCode===229){imeEnter=true;return;}event.preventDefault();sendChat();});
    chatInput.addEventListener('keyup',event=>{if(event.key==='Enter'&&imeEnter&&!composing){imeEnter=false;sendChat();}});
    $('chat-form').onsubmit=event=>{event.preventDefault();if(!composing&&!imeEnter)sendChat();};
  }
  bind(){
    // Suppress native Safari text selection / Lookup / loupe on game controls.
    // Inputs remain selectable and editable; BAG scrolling and paint tools are untouched.
    const mobileControl=target=>target?.closest?.('#attack-button,#dock [data-action="jump"],#mobile-stick');
    const editable=target=>target?.closest?.('input,textarea,select,[contenteditable="true"]');
    document.addEventListener('selectstart',event=>{
      if(!editable(event.target)&&event.target?.closest?.('#game,#hud,#dock'))event.preventDefault();
    },{capture:true});
    document.addEventListener('pointerdown',event=>{
      if(!mobileControl(event.target))return;
      // A selection left by the chat field can make iOS magnify the A button.
      // Clear it only on gameplay controls, never during text editing.
      const active=document.activeElement;
      if(editable(active))active.blur();
      const selection=window.getSelection?.();
      if(selection?.rangeCount)selection.removeAllRanges();
    },{capture:true});
    document.addEventListener('selectionchange',()=>{
      // Safari may select the A/JUMP label after a long press even when
      // selectstart was canceled. Clear only selection anchored in gameplay.
      const selection=window.getSelection?.(),anchor=selection?.anchorNode;
      const element=anchor?.nodeType===1?anchor:anchor?.parentElement;
      if(selection?.rangeCount&&element?.closest?.('#dock,#mobile-stick,#game'))
       selection.removeAllRanges();
    });
    document.addEventListener('dragstart',event=>{
      // Stop native drag previews over touch controls without interfering
      // with equipment drag-and-drop in BAG.
      if(mobileControl(event.target))event.preventDefault();
    },{capture:true});
    document.addEventListener('contextmenu',event=>{
      if(!editable(event.target)&&event.target?.closest?.('#game,#hud,#dock'))event.preventDefault();
    });
    document.addEventListener('touchstart',event=>{
      if(mobileControl(event.target))event.preventDefault();
    },{capture:true,passive:false});
    document.addEventListener('gesturestart',event=>{
      if(!editable(event.target)&&event.target?.closest?.('#game,#hud,#dock'))event.preventDefault();
    },{capture:true,passive:false});
    this.entry.addEventListener('click',event=>{
      const button=event.target.closest('[data-google-login]');
      if(!button||button.disabled)return;
      // Retry the verified identity after a failed game connection.
      // Only the initial click opens Google's account chooser.
      // Keep native user activation intact for iOS Safari's Google popup.
      // Guard rapid duplicate taps with a flag rather than disabling the
      // clicked element while the browser is opening its auth window.
      if(this.googleLoginBusy)return;
      this.googleLoginBusy=true;
      this.pendingLoginMode='firebase';
      this.form.hidden=true;
      $('entry-error').textContent='';
      $('account-login-status').textContent=this.firebaseIdToken?'Reconnecting your verified account…':'正在開啟 Google 帳號選擇視窗…';
      this.emit('firebase-login');
    });
    $('guest-form').addEventListener('submit',event=>{
      event.preventDefault();
      if(this.joining)return;
      if(this.entry.hasAttribute('data-guest-login-disabled')){this.pendingLoginMode='guest';this.joinError('Guest entry is temporarily closed. Please sign in with Google.');return;}
       if(this.googleAuthenticated||this.firebaseIdToken){
        this.pendingLoginMode='firebase';
        this.joinError('Google account already selected. Create or enter with Google.');
        return;
       }
       $('guest-error').textContent='';
       this.pendingLoginMode='guest';
      this.emit('join',{name:$('guest-name').value.trim(),color:$('guest-color').value,
        mode:'guest',...(window.TEMPLE_CONFIG.preview?{previewGmKey:$('preview-admin-key')?.value||''}:{}),backendUrl:window.TEMPLE_CONFIG.backendUrl});
    });
    this.form.addEventListener('submit',event=>{
      event.preventDefault();$('entry-error').textContent='';
      this.pendingLoginMode='firebase';
      if(!this.firebaseIdToken)return this.joinError('Select a Google account first.');
      this.emit('join',{name:$('player-name').value.trim(),color:$('clothing-color').value,
        firebaseIdToken:this.firebaseIdToken,backendUrl:window.TEMPLE_CONFIG.backendUrl});
    });
    bindHudMultitouch(this.hud,{blocked:()=>!!(this.controlLayout?.editor||this.operationPrompts?.editor)});
    bindGuardianCommands($('monster-hud'),{
     canUse:()=>!!this.self&&this.self.role==='fighter'&&!this.photoMode&&!this.panelName&&!this.controlLayout?.editor&&!this.operationPrompts?.editor,
     send:action=>this.emit('server-action',{action})
    });
    bindAttackInput($('attack-button'),{emit:type=>this.emit(type)});
    const jump=document.querySelector('[data-action=jump]');
    let photoJumpPointer=null;
    jump.onpointerdown=e=>{e.preventDefault();if(this.photoMode){photoJumpPointer=e.pointerId;jump.classList.add('photo-jump-held');}try{jump.setPointerCapture(e.pointerId);}catch{}this.emit('jump');};
    const releasePhotoJump=e=>{if(e.pointerId===photoJumpPointer){photoJumpPointer=null;jump.classList.remove('photo-jump-held');}};
    for(const type of ['pointerup','pointercancel','lostpointercapture'])jump.addEventListener(type,releasePhotoJump);
    jump.onclick=e=>{if(e.detail===0)this.emit('jump');e.stopPropagation();};
    addEventListener('keydown',event=>{if(!this.photoMode&&this.self&&!this.panelName&&event.code==='KeyQ'&&!event.repeat&&!/INPUT|TEXTAREA|SELECT/.test(event.target?.tagName)){event.preventDefault();this.emit('attack-start');}});
    addEventListener('keyup',event=>{if(event.code==='KeyQ')this.emit('attack-release');});
    addEventListener('gm-mobile-preview-change',()=>{this.syncGmInteraction();this.shopGift=null;if(this.panelName&&!this.controlLayout?.editor)this.closePanel();});$('photo-button').onclick=()=>this.emit('photo-request');$('graphics-button').onclick=()=>this.openPanel('graphics');$('gallery-guide').onclick=()=>this.openPanel('gallery-guide');$('wing-gift-button').onclick=()=>this.openPanel('wing-personal-painter');
    $('monster-gift-button').onclick=()=>{
     if(this.photoMode||this.operationPrompts?.editor||this.controlLayout?.editor||this.self?.gmSpectatorPreview)return;
     const p=this.world?.profile;
     if(p?.bossScrolls>0&&p?.monsterScrolls>0){this.bagCategory='all';this.openPanel('bag');}
     else if(p?.bossScrolls>0)this.emit('use-monster-scroll',{boss:true});
     else if(p?.monsterScrolls>0)this.emit('use-monster-scroll');
    };
    $('mask-gift-button').onclick=()=>{if(this.photoMode||this.operationPrompts?.editor||this.controlLayout?.editor||this.self?.gmSpectatorPreview||!(this.world?.profile?.maskScrolls>0))return;this.openPanel('mask-painter');};
    $('panel-close').onclick=()=>this.closePanel();document.getElementById('dock').addEventListener('click',event=>{const button=event.target.closest('button');if(!button)return;if(button.dataset.panel)this.openPanel(button.dataset.panel);else if(button.id==='wing-gift-button')this.openPanel('wing-personal-painter');else if(button.dataset.action)this.emit(button.dataset.action);});
    $('build-confirm').onclick=()=>this.emit('build-confirm');$('build-rotate').onclick=()=>this.emit('build-rotate');$('build-cancel').onclick=()=>this.emit('build-cancel');$('build-randomize').onclick=()=>{$('build-randomize').blur();this.emit('build-randomize');};
    $('build-random-continuous').onchange=e=>{this.emit('build-random-continuous',{enabled:e.target.checked});e.target.blur();};
    this.content.addEventListener('click',event=>this.panelClick(event));this.content.addEventListener('submit',event=>this.panelSubmit(event));
    // Native color inputs dispatch 'input' continuously while the picker
    // moves. Preview the selected owner's artwork without a network save.
    this.content.addEventListener('input',event=>{
     const form=event.target.closest('[data-form="art-bomb-appearance"]');
     if(!form||!event.target.name)return;
     const values=new FormData(form);
     this.emit('art-bomb-appearance-preview',{
      id:String(values.get('id')),
      appearance:{
       labelBackground:String(values.get('labelBackground')||'#000000'),
       labelColor:String(values.get('labelColor')||'#ffffff'),
       labelFontSize:Number(values.get('labelFontSize')||44),
       labelWidth:Number(values.get('labelWidth')||3.5),
       labelHeight:Number(values.get('labelHeight')||.492)
      }
     });
    });
    this.content.addEventListener('click',event=>{
     const button=event.target.closest('[data-apply-my-label-style]');
     if(!button)return;
     const form=button.closest('[data-form="art-bomb-appearance"]');
     if(!form)return;
     const data=new FormData(form);
     this.emit('apply-my-label-style',{style:{
      labelBackground:String(data.get('labelBackground')||'#000000'),
      labelColor:String(data.get('labelColor')||'#ffffff'),
      labelFontSize:Number(data.get('labelFontSize')||44),
      labelWidth:Number(data.get('labelWidth')||3.5),
      labelHeight:Number(data.get('labelHeight')||.492)
     }});
    });

    this.content.addEventListener('change',event=>{
       const input=event.target.closest('[data-gm-music-file]');
       if(!input||!this.isGM()||!input.files?.[0])return;
       this.emit('gm-music-upload',input.files[0]);
       input.value='';
     });
     this.content.addEventListener('change',event=>{const el=event.target.closest('[data-gm-video-volume],[data-gm-video-distance]');if(!el||!this.isGM())return;const value=Number(el.value);this.emit('gm-video-audio',el.hasAttribute('data-gm-video-distance')?{value}:{id:el.dataset.gmVideoVolume,value:value/100});});
      this.content.addEventListener('change',event=>{const el=event.target.closest('[data-gm-volume]');if(!el||!this.isGM())return;const value=Math.max(0,Math.min(2,Number(el.value)||0));this.emit('gm-audio-setting',{key:el.dataset.gmVolume,value});});
     this.content.addEventListener('input',event=>{
  const el=event.target.closest('[data-gm-volume],[data-gm-fusion-chance]');
  if(!el)return;
  const label=el.parentElement.querySelector('output');
  if(label)label.value=el.hasAttribute('data-gm-fusion-chance')?el.value+'%':Math.round(Number(el.value)*100)+'%';
 });
 this.content.addEventListener('input',event=>{
  if(!this.isGM())return;
  if(event.target.matches('[data-gm-player-search]')){this.gmTargetKey='';this.gmTargetPage=0;this.refreshGmPlayerTargets();}

 });
 this.content.addEventListener('change',event=>{
  if(!this.isGM())return;
  if(event.target.matches('[data-gm-player-filter]')){this.gmTargetKey='';this.gmTargetPage=0;this.refreshGmPlayerTargets();return;}
  const chance=event.target.closest('[data-gm-fusion-chance]');
  if(chance){this.emit('gm-fusion-chance',{percent:Number(chance.value)});return;}
  const invincible=event.target.closest('[data-gm-invincible]');
  if(invincible)this.emit('gm-invincible',{enabled:invincible.checked});
 });
     this.content.addEventListener('click',event=>{const action=event.target.closest('[data-gm-action]')?.dataset.gmAction;if(!action||!this.isGM())return;if(action==='artworks')this.openPanel('gm-artworks');else if(action==='asset-retry')this.emit('gm-artwork-retry');else if(action==='compile-artwork-renders')this.emit('gm-compile-artwork-renders');else if(action==='copy-runtime')this.emit('gm-copy-runtime');else if(action==='refresh')this.requestGmPresence();else if(action==='editor')this.openPanel('editor');else if(action==='wanted')this.openPanel('wanted-gm');else if(action==='entry-settings')this.openPanel('entry-settings');else if(action==='monster-guild-book')this.openPanel('monster-guild-book-gm');else if(action==='monster-drawing-reviews')this.openPanel('monster-drawing-reviews-gm');else if(action==='monster-catalogue')this.openPanel('gm-monster-catalogue');else if(action==='help')this.openPanel('help');else if(action==='wing-painter')this.openPanel('wing-painter');else if(action==='wing-player-preview')this.openPanel('wing-player-preview');else if(action==='wing-manage')this.openPanel('wing-manage');
      else if(action==='player-kick'){
       if(this.gmPlayerActionPending||this.panelName!=='gm')return;
       const player=(this.players||[]).find(p=>p.key===this.gmTargetKey&&p.id&&p.key!==this.self?.key&&p.profile?.admin!==true);
       if(!player)return this.toast('Select an online player first.');
       const label=player.name+' · #'+player.key.slice(-8);
       if(!confirm(uiLanguage()==='zh-Hant'?'確認將 '+label+' 踢出遊戲？角色存檔與作品保留。':'Remove '+label+' from the game? Saved character and artworks will be preserved.'))return;
       this.emit('gm-player-kick',{targetKey:player.key,targetSessionId:player.id});
      }
      else if(['player-all-item','player-all-canvas','player-all-monster','player-all-mask'].includes(action)){
       if(this.gmPlayerActionPending)return;
       const gift=action==='player-all-item'?this.shopGift:null;
       if(action==='player-all-item'&&(!gift||this.panelName!=='shop'))return;
       const label=gift?gift.name+' ×'+gift.quantity:action==='player-all-canvas'?'翅膀繪卷 ×1':action==='player-all-mask'?'頭飾繪卷 ×1':'怪物繪卷 ×1';
       if(!confirm('普發「'+label+'」給所有存檔玩家與在線訪客？'+(gift?'背包空間不足者會跳過。':'')))return;
       this.emit('server-action',{action:gift?'gm-gift-item':action==='player-all-canvas'?'gm-wing-canvas':action==='player-all-mask'?'gm-mask-scroll':'gm-monster-scroll',allPlayers:true,
        ...(gift?{itemId:gift.itemId,qualityTier:gift.qualityTier||undefined,quantity:gift.quantity}:{})});
      }
      else if(action==='player-mail-from'){const target=this.gmPlayerTargets().find(p=>p.key===this.gmTargetKey);if(!target)return this.toast('請選擇寄件玩家');this.gmMailSender=target.key;this.refreshGmPlayerTargets();}
      else if(action==='player-mail-artists'){if(this.gmMailPending)return;const sender=this.self.key,target='all-artists',body=this.content.querySelector('[data-gm-mail-body]')?.value.trim();if(!body||body.length>500)return this.toast('請輸入訊息（1–500 字元）');if(!confirm('以 GM 身分寄送給所有目前有上傳作品的藝術家（包含離線玩家）？'))return;const previous=this.gmMailRequest,requestId=previous?.sender===sender&&previous?.target===target&&previous?.body===body?previous.requestId:crypto.randomUUID();this.gmMailRequest={sender,target,body,requestId,broadcast:true};this.emit('gm-player-mail',this.gmMailRequest);}
      else if(action==='player-mail-send'){if(this.gmMailPending)return;const sender=this.gmMailSender||this.self.key,target=this.gmTargetKey,body=this.content.querySelector('[data-gm-mail-body]')?.value.trim();if(!target||target===sender||!body||body.length>500)return this.toast('請選擇不同的寄件人與收件人並輸入訊息');const previous=this.gmMailRequest,requestId=previous?.sender===sender&&previous?.target===target&&previous?.body===body?previous.requestId:crypto.randomUUID();this.gmMailRequest={sender,target,body,requestId};this.emit('gm-player-mail',this.gmMailRequest);}
      else if(action==='player-prev'||action==='player-next'){this.gmTargetPage=Math.max(0,(this.gmTargetPage||0)+(action==='player-next'?1:-1));this.gmTargetKey='';this.refreshGmPlayerTargets();}
      else if(['self-level','player-level','player-canvas','player-monster','player-mask','player-boss','player-3d-grant','player-3d-revoke','player-3d-clear','player-gift-item','player-gift-coins'].includes(action)){
       if(this.gmPlayerActionPending)return;
       if(action.startsWith('player-3d-')&&this.world?.environment?.spacePaintSuspended===true)return;
       const selfOnly=action==='self-level',targetKey=selfOnly?this.self.key:this.gmTargetKey;
       if(!targetKey)return this.toast('請選擇玩家');
       const target=this.gmPlayerTargets().find(p=>p.key===targetKey);
       if(!target)return this.toast('找不到玩家資料');
       if(action==='player-gift-item'||action==='player-gift-coins'){
        if(!target.online&&target.persistent===false)return this.toast('離線訪客無法領取贈送');
        if(action==='player-gift-item'){
         const gift=this.shopGift;if(!gift||this.panelName!=='shop')return this.toast('請從商店選擇商品');
         this.emit('server-action',{action:'gm-gift-item',targetKey,itemId:gift.itemId,...(gift.qualityTier?{qualityTier:gift.qualityTier}:{}),quantity:gift.quantity});
        }else{
         const amount=Number(this.content.querySelector('[data-gm-gift-coins]')?.value);
         if(!Number.isSafeInteger(amount)||amount<1)return this.toast('請輸入正整數金幣數量');
         if(confirm('贈送 '+target.name+'（'+target.key.slice(-8)+'） '+amount.toLocaleString()+' 金幣？'))this.emit('server-action',{action:'gm-gift-coins',targetKey,amount});
        }
       }else if(action==='player-3d-grant'||action==='player-3d-revoke'){if(targetKey===this.self.key)return this.toast('GM 已具有 3D 畫筆權限');if(action==='player-3d-grant'&&!target.online&&target.persistent===false)return this.toast('訪客已離線，請指定仍在線或 Google 登入的玩家');this.emit('server-action',{action:'gm-space-paint-access',targetKey,enabled:action==='player-3d-grant'});}
       else if(action==='player-3d-clear'){if(confirm('永久移除 '+target.name+' 的所有 3D 筆跡及其表面塗鴉？'))this.emit('server-action',{action:'gm-space-paint-clear',targetKey});}
       else if(action==='player-boss'){if(!target.online&&target.persistent===false)return this.toast('訪客需在線才能領取');this.emit('server-action',{action:'gm-boss-scroll',targetKey});}
       else if(action==='player-mask'){if(!target.online&&target.persistent===false)return this.toast('訪客需在線才能領取');this.emit('server-action',{action:'gm-mask-scroll',targetKey});}
       else if(action==='player-monster'){if(!target.online&&target.persistent===false)return this.toast('訪客需在線才能領取');this.emit('server-action',{action:'gm-monster-scroll',targetKey});}
       else if(action==='player-canvas'){if(!target.online&&target.persistent===false)return this.toast('訪客帳號不保留登入身分，請待玩家上線後贈送');this.emit('server-action',{action:'gm-wing-canvas',targetKey});}
       else{const level=Number(this.content.querySelector(selfOnly?'[data-gm-self-level]':'[data-gm-level]')?.value);if(!Number.isInteger(level)||level<1||level>999)return this.toast('等級須為 1–999');this.emit('server-action',{action:'gm-player-level',targetKey,level});}
      }
      else if(action==='gm-chat-refresh'||action==='gm-chat-older'){
       if(this.gmChatLoading)return;
       this.gmChatLoading=true;this.gmChatError='';this.renderGm();
       this.emit('gm-chat-history-request',action==='gm-chat-older'?this.gmChatCursor:null);
      }
      else if(action==='mobile-preview'){this.closePanel();try{setGmMobilePreview(!gmMobilePreviewActive());}catch(error){this.toast(error.message);}}
       else if(action==='operation-prompt-edit')this.operationPrompts.edit();
      else if(action==='control-layout-edit')this.controlLayout.edit();
      else if(action==='chat-position-edit'){this.closePanel();this.chatLayout?.prepare();this.toast('拖曳 CHAT 的 ＋ 至指定位置，再開啟 GM 控制中心儲存');}
      else if(action==='chat-position-save'){this.closePanel();requestAnimationFrame(()=>{const position=this.chatLayout?.position();if(position)this.emit('server-action',{action:'gm-chat-default',device:controlDevice(),...position});});}
      else if(action==='recover-misplaced-artwork')this.emit('server-action',{action:'recover-misplaced-artwork'});
      else if(action==='paper-enemy')this.emit('gm-paper-enemy');
      else if(action==='bookstore')this.emit('gm-bookstore');
      else if(action==='reset-buildings')this.emit('server-action',{action:'reset-buildings'});
       else if(action==='clean-graffiti'&&window.confirm('確定清除全部永久保存的房屋塗鴉？這個操作無法復原。'))this.emit('server-action',{action:'clean-graffiti'});
      else if(action==='reset-messages'&&window.confirm('確定要永久清空所有留言樹記錄與聊天室訊息？'))this.emit('server-action',{action:'reset-messages'});
       else if(action==='spectator-test')this.emit('gm-spectator-test');});
    this.content.addEventListener('click',event=>{const b=event.target.closest('button');if(b?.dataset.unequip)this.emit('server-action',{action:'unequip',slot:b.dataset.unequip});if(b?.dataset.use)this.emit('use-item',b.dataset.use);});
    this.content.addEventListener('click',event=>{const b=event.target.closest('[data-original]');if(!b)return;this.emit('original-action',{action:b.dataset.original,id:b.dataset.id,hole:b.dataset.hole,item:b.dataset.item,pond:b.dataset.pond});});
    $('gm-spectator-test-exit').addEventListener('click',()=>this.emit('gm-spectator-test'));
     for(const button of document.querySelectorAll('[data-spectator-lift]')){
       const direction=Number(button.dataset.spectatorLift);
       let pointer=null;
       button.addEventListener('pointerdown',event=>{
         if(this.self?.role!=='spectator'||pointer!==null)return;
         event.preventDefault();pointer=event.pointerId;
         button.setPointerCapture(event.pointerId);
         this.emit('spectator-lift',direction);
       });
       const stop=event=>{
         if(pointer!==event.pointerId)return;
         pointer=null;this.emit('spectator-lift',0);
       };
       for(const type of ['pointerup','pointercancel','lostpointercapture'])
        button.addEventListener(type,stop);
     }
     addEventListener('keydown',event=>{if(this.photoMode)return;if(!this.panelName&&this.self?.role==='fighter'&&!event.repeat&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&
      !/INPUT|TEXTAREA|SELECT/.test(event.target?.tagName)&&/^Digit[123]$/.test(event.code)){
      event.preventDefault();this.emit('quick-use',{slot:Number(event.code.slice(-1))-1});return;
     }if(event.code==='Escape'&&this.panelName){event.preventDefault();this.closePanel();return;}if(/INPUT|TEXTAREA|SELECT/.test(event.target?.tagName))return;const code=event.code;if(this.buildKind){if(code==='KeyE'||this.buildKind==='art-bomb'&&code==='KeyA'&&!event.ctrlKey&&!event.altKey&&!event.metaKey){event.preventDefault();if(!event.repeat)this.emit('build-confirm');}if(code==='KeyR')this.emit('build-rotate');if(code==='Escape')this.emit('build-cancel');return;}if(code==='Tab'&&this.self?.role==='spectator'){event.preventDefault();this.emit('spectator-cycle');return;}if(code==='KeyJ')this.emit('attack');if(code==='KeyB')this.openPanel('bag');if(code==='KeyI')this.openPanel('shop');if(code==='KeyV')this.openPanel('build');if(code==='Escape')this.closePanel();if(code==='KeyY'&&event.shiftKey&&!gmMobilePreviewActive()){event.preventDefault();this.openPanel('editor');}});
  }
  setLoading(progress,label){$('loading-fill').style.width=`${Math.round(progress*100)}%`;$('loading-detail').textContent=label;$('loading-percent').textContent=`${Math.round(progress*100)}%`;}
  ready(){document.body.classList.add('ready');document.body.classList.remove('booting');try{const kicked=sessionStorage.getItem('temple-removed-by-gm')==='1',renew=sessionStorage.getItem('temple-renew-sign-in')==='1';if(kicked||renew){sessionStorage.removeItem('temple-removed-by-gm');sessionStorage.removeItem('temple-renew-sign-in');const notice=document.createElement('p');notice.className='temple-guest-notice';notice.setAttribute('role','alert');notice.textContent=kicked?'You have been removed from the game by a GM.':'Your previous session has ended. Please sign in again.';document.getElementById('account-login')?.before(notice);}}catch{}}
  setFirebaseLoginStatus(enabled,message=''){
    this.googleLoginBusy=false;
    const button=this.entry.querySelector('[data-google-login]');
    if(button){button.disabled=!enabled;const label=button.querySelector('span:last-child');if(label)label.textContent=this.firebaseIdToken?'Retry connection':'Choose Google Account';}
    $('account-login-status').textContent=message||(
      enabled?'Choose an account to continue.':
      'Google sign-in is unavailable.'
    );
  }
  confirmGoogleIdentity(token){
     if(!token)return;
     this.googleAuthenticated=true;
     this.firebaseIdToken=token;
     this.pendingLoginMode='firebase';
     $('guest-form').hidden=true;
     $('guest-enter').disabled=true;
     $('guest-error').textContent='';
   }
   selectFirebaseAccount(token,profile=null){
     this.confirmGoogleIdentity(token);
     this.googleLoginBusy=false;
    this.pendingLoginMode='firebase';
    this.entry.querySelector('[data-google-login]').disabled=false;
    this.firebaseIdToken=token;
    const existing=!!profile;
    this.entryExistingProfile=existing;
    $('account-login-status').textContent=existing?
      'Account verified. Enter your character.':
      'Account verified. Create your character.';
    $('entry-profile-heading').textContent=existing?'Confirm Character':'Create Character';
    $('player-name').value=existing?String(profile.name||''):'';
    $('clothing-color').value=existing&&/^#[0-9a-fA-F]{6}$/.test(profile.color||'')?profile.color:'#43b59a';
    $('enter-button').textContent=existing?'Enter Game':'Create & Enter';
    this.form.hidden=false;
    this.entry.querySelector('[data-google-login]').hidden=true;
    $('player-name').required=true;
    if(!existing)$('player-name').focus();
  }
  joinBusy(value){
    this.joining=!!value;
    $('enter-button').disabled=value;
    $('enter-button').textContent=value?'Connecting…':this.entryExistingProfile?'Enter Game':'Create & Enter';
    $('guest-enter').disabled=value;
    $('guest-enter').textContent=value&&this.pendingLoginMode==='guest'?'Connecting…':'Enter as Guest';
  }
  joinGalleryProgress(done,total){
    const button=$(this.pendingLoginMode==='guest'?'guest-enter':'enter-button');
    button.textContent=done===total?'Connecting…':`Loading gallery ${done}/${total}…`;
  }
  joinError(message){
    const details=String(message||'Sign-in failed');
    if(this.pendingLoginMode==='guest')$('guest-error').textContent=details;
    else{
      $('entry-error').textContent=details;
      const status=$('account-login-status');
      if(status&&this.entry&&!this.entry.hidden)
       status.textContent='Character loading failed. '+details+(this.firebaseIdToken?' Retry your verified account.':' Select your Google account to retry.');
    }
    this.googleLoginBusy=false;
    const login=this.entry.querySelector('[data-google-login]');login.disabled=false;const label=login.querySelector('span:last-child');if(label)label.textContent=this.firebaseIdToken?'Retry connection':'Choose Google Account';
    this.joinBusy(false);
  }
  setPhotoMode(active){active=!!active;if(this.photoMode===active)return;this.photoMode=active;const notice=$('photo-notice');this.dismissPhotoNotice??=()=>{notice.hidden=true;};document.removeEventListener('pointerdown',this.dismissPhotoNotice,true);notice.hidden=!active;document.body.classList.toggle('photo-mode',active);document.querySelector('#dock [data-action=jump]')?.classList.remove('photo-jump-held');if(active)document.addEventListener('pointerdown',this.dismissPhotoNotice,{capture:true,once:true});this.syncGmTitle();document.activeElement?.blur();}
  isGM(){return gmEditingEnabled(this.self?.profile);}
  syncGmInteraction(){if(!this.self)return;$('hud-role').textContent=String(this.self.role||'fighter').toUpperCase()+(this.isGM()?' · GM':'');$('gm-help').hidden=!this.isGM()||!!this.self.gmSpectatorPreview;this.syncGmTitle();this.refreshSpectatorControls();}
  syncGmTitle(){const title=$('gm-title');if(this.photoMode){title.setAttribute('role','button');title.tabIndex=0;title.setAttribute('aria-label','GGTEMPLE — Exit photo mode');title.title='Exit photo mode';return;}const enabled=!!this.isGM()&&!this.self.gmSpectatorPreview;if(enabled){title.setAttribute('role','button');title.tabIndex=0;title.setAttribute('aria-label','GGTEMPLE — GM menu');title.title='GM menu';}else{title.removeAttribute('role');title.removeAttribute('tabindex');title.removeAttribute('aria-label');title.removeAttribute('title');}}
  refreshSpectatorControls(){
     const isViewer=this.self?.role==='spectator';
     $('spectator-fly-controls').hidden=!isViewer;
     $('gm-spectator-test-exit').hidden=!(this.isGM()&&this.self?.gmSpectatorPreview);
   }
   enter(data){this.setPhotoMode(false);document.activeElement?.blur();this.clearChat();this.gmChatMessages=[];this.gmWildControlReceipt=null;this.gmWildActionMessage='';this.gmWildActionPending=false;this.gmWildActionError=false;this.gmWildActionId=null;this.gmMonsterAdminData=null;this.gmMonsterAdminQuery='';this.gmMonsterAdminPending=false;this.gmMonsterAdminError='';this.gmChatCursor=null;this.gmChatLoaded=false;this.gmChatError='';this.gmKnownPlayers=new Map();this.gmPresenceData=null;this.gmTargetKey='';this.gmTargetPage=0;this.self=data.self;this.refreshGalleryGuideAttention();this.authMode=data.authMode||'firebase';this.world=data.world;this.chatLayout?.applyDefault(data.world?.chatDefault);this.controlLayout.setWorld(data.world?.controlLayout);this.players=data.players||[];this.joinedAt=Date.now();this.entry.hidden=true;this.firebaseIdToken='';this.hud.hidden=false;document.body.append($('toast'));this.layoutArtworkPrompt();document.body.classList.toggle('spectator',data.role==='spectator');$('hud-name').textContent=data.self.name;$('hud-role').textContent=data.role.toUpperCase()+(data.self.profile?.admin?' · GM':'');$('gm-help').hidden=!data.self.profile?.admin||!!data.self.gmSpectatorPreview;this.syncGmTitle();$('wing-shop-button').hidden=false;this.refreshSpectatorControls();this.refreshHUD();this.joinBusy(false);}
  setSelf(self){this.self={...this.self,...self};if(!this.self?.profile?.admin&&gmMobilePreviewActive()&&!portraitViewActive())setGmMobilePreview(false);$('hud-name').textContent=this.self.name;$('hud-role').textContent=String(this.self.role||'fighter').toUpperCase()+(this.isGM()?' · GM':'');document.body.classList.toggle('spectator',this.self.role==='spectator');$('gm-help').hidden=!this.isGM()||!!this.self.gmSpectatorPreview;this.syncGmTitle();$('wing-shop-button').hidden=false;this.refreshSpectatorControls();this.refreshHUD();this.layoutArtworkPrompt();if(!this.paperEditorActive&&this.panelName&&!['bag','wing-shop','wanted','wanted-gm','terrain-style','operation-prompt-layout','entry-settings','monster-guild-book-gm','monster-drawing-reviews-gm','gm-monster-catalogue','gm-monster-list','gm-monster-respawn','control-layout','wing-painter','wing-personal-painter','wing-player-preview'].includes(this.panelName)){if(!['shop','shop-prices'].includes(this.panelName)||this.panelSignature!==inventoryPanelSignature(this.world?.profile,this.panelName)||this.shopPriceSignature!==JSON.stringify([this.world?.shopPrices||{},this.world?.equipmentTuning||{},this.world?.delistedShopItems||{},this.world?.removedShopAssets||{}]))this.renderPanel();}}
  setPlayers(players){this.players=players||[];this.refreshHUD();if(this.panelName==='gm-artworks'&&!this.paperEditorActive)this.renderGmArtworks();if(!this.paperEditorActive&&(this.panelName==='gm'||this.shopGift&&this.panelName==='shop'))this.refreshGmPlayerTargets();}
  setWorld(world){const promptChanged=this.world?.artworkPromptPositions!==world.artworkPromptPositions&&JSON.stringify(this.world?.artworkPromptPositions||{})!==JSON.stringify(world.artworkPromptPositions||{});const guideChanged=this.world?.entrySettings?.revision!==world.entrySettings?.revision||this.world?.entrySettings?.guide!==world.entrySettings?.guide||this.world?.entrySettings?.guideEn!==world.entrySettings?.guideEn;const beforePlants=this.world?.plants||[],afterPlants=world.plants||[];const plantsChanged=beforePlants.length!==afterPlants.length||beforePlants.at(-1)?.id!==afterPlants.at(-1)?.id;const healColorChanged=this.world?.guardHealFlashColor!==world.guardHealFlashColor;this.world=world;if(this.panelName==='gm-monster-respawn'&&!this.paperEditorActive)this.refreshGmWildMonsters();if(this.panelName==='gm'&&!this.paperEditorActive){if(healColorChanged){const color=normalizeGuardHealFlashColor(world.guardHealFlashColor)||DEFAULT_GUARD_HEAL_FLASH_COLOR;const current=this.content.querySelector('[data-gm-guard-heal-current]');if(current)current.textContent='目前顏色：'+color;}}if(this.panelName==='graphics')this.syncFocusMode();if(plantsChanged&&this.panelName==='plant-list'&&!this.content.querySelector('textarea')?.value)this.renderPlantList();if(this.panelName==='gm-artworks'&&!this.paperEditorActive)this.renderGmArtworks();if(guideChanged&&this.panelName==='gallery-guide'){const copy=this.content.querySelector('.gallery-guide-copy');if(copy)renderGalleryGuideText(copy,world.entrySettings,this.galleryGuideLanguage);}if(promptChanged)this.layoutArtworkPrompt();this.chatLayout?.applyDefault(world.chatDefault);this.controlLayout.setWorld(world.controlLayout);this.refreshHUD();if(!this.paperEditorActive&&['bag','shop','shop-prices','wing-shop'].includes(this.panelName)&&(this.panelSignature!==inventoryPanelSignature(world.profile,this.panelName)||(['shop','shop-prices'].includes(this.panelName)&&this.shopPriceSignature!==JSON.stringify([world.shopPrices||{},world.equipmentTuning||{},world.delistedShopItems||{},world.removedShopAssets||{}])))&&!(/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)&&this.content.contains(document.activeElement)))this.renderPanel();if(this.panelName==='bag'&&!this.paperEditorActive)refreshBagGuardInspection(this,world.profile);}
  refreshHUD(){const profile=this.world?.profile||this.self?.profile;if(profile){if(!this.artistWalletAnimation)setHudText('wallet',`${profile.wallet}`);setHudMeter($('hp'),profile.maxHp||100,profile.hp||0);setHudText('hp-label',Math.ceil(profile.hp||0)+'/'+profile.maxHp);setHudText('player-level','LV. '+(profile.level||1));if(!this.paperEditorActive&&this.panelName==='bag'&&this.bagCategory==='equipment'){const xp=this.content.querySelector('[data-equip-xp]'),label='XP '+Math.floor(profile.xp||0)+' / '+levelXpRequired(profile.level);if(xp&&xp.textContent!==label)xp.textContent=label;
  const summary=this.content.querySelector('.equip-stat-summary');
  if(summary)for(const row of equipmentStatRows(profile)){
   const el=summary.querySelector('[data-equip-stat="'+row.label+'"]');if(!el)continue;
   const total=row.label+' '+row.total+(['ATK','DEF','SPD','JUMP'].includes(row.label)?'%':'');
   for(const [selector,value] of [['b',total],['.stat-o',row.base],['.stat-a',row.level],['.stat-b',row.gear]]){
    const node=el.querySelector(selector),text=String(value);if(node&&node.textContent!==text)node.textContent=text;
   }
  }
 }
 const mp=$('mana-bar'),mpLabel=$('mana-label');if(mp&&mpLabel){setHudMeter(mp,profile.maxMana||100,profile.mana??(profile.maxMana||100));const text=Math.floor(mp.value)+'/'+mp.max;if(mpLabel.textContent!==text)mpLabel.textContent=text;}
 const shieldItem=itemById(profile.equipment?.shield),shieldDisplay=$('shield-readout');
 if(shieldDisplay){
  const hasShield=shieldItem?.slot==='shield';if(shieldDisplay.hidden===hasShield)shieldDisplay.hidden=!hasShield;
  if(hasShield){
   const max=Math.max(0,Math.ceil(Number(profile.shield?.maxHp??shieldItem.capacity*10)||0));
   const current=Math.min(max,Math.max(0,Math.ceil(Number(profile.shield?.hp??max)||0)));
   setHudText('shield-label',current+'/'+max);
  }
 }
 const held=itemById(profile.equipment?.weapon);
 setHudText('weapon',(held?weaponPresentation(held,profile.fusion?.[held.id]).title:'UNARMED').toUpperCase());
}const fighters=this.players.filter(p=>p.role==='fighter').length,spectators=this.players.length-fighters;setHudText('online',`${fighters} · ${spectators}/100`);this.renderRoster();this.renderQuickBar(profile);
    const gift=$('wing-gift-button');
    if(gift){const hidden=!(Number(profile?.wingDesignCredits)||0);if(gift.hidden!==hidden)gift.hidden=hidden;}
    const monsterGift=$('monster-gift-button'),hideMonster=!(profile?.monsterScrolls>0||profile?.bossScrolls>0);
    if(monsterGift&&monsterGift.hidden!==hideMonster)monsterGift.hidden=hideMonster;
    const maskGift=$('mask-gift-button'),hideMask=!(profile?.maskScrolls>0);
    if(maskGift&&maskGift.hidden!==hideMask)maskGift.hidden=hideMask;
    this.showCanvasGrant(profile);updateArtistGift(this,profile);
    renderSummonedGuardVitals($('monster-hud'),profile,this.world?.monsters,uiLanguage());}
  showCanvasGrant(profile){
   const grant=profile?.lastWingCanvasGrant;if(!grant?.id||!profile?.key||!this.self||document.getElementById('hud').hidden)return;
   const key='ggtemple-canvas-grant:'+profile.key;
   if(this.seenCanvasGrant===grant.id)return;
   try{if(localStorage.getItem(key)===grant.id)return;localStorage.setItem(key,grant.id);}catch{}
   this.seenCanvasGrant=grant.id;
   const monster=grant.reward==='monster',boss=grant.reward==='boss',mask=grant.reward==='mask';
   if(!(boss?profile.bossScrolls>0:monster?profile.monsterScrolls>0:mask?profile.maskScrolls>0:profile.wingDesignCredits>0))return;
   document.querySelector('.canvas-grant-celebration')?.remove();
   const el=document.createElement('div');el.className='canvas-grant-celebration';el.setAttribute('role','status');
   el.innerHTML=`<strong>${grant.source==='boss-defeat'?'BOSS DEFEATED!':'THANK YOU!'}</strong><span>${boss?translateUi('BOSS drawing scroll'):monster?monsterIcon+' '+translateUi('Monster drawing scroll'):mask?translateUi('Headwear drawing scroll'):translateUi('Wing drawing scroll')} ×${Number(grant.quantity)||1}</span><small>${grant.source==='boss-defeat'?(uiLanguage()==='zh-Hant'?'已獲得BOSS繪卷':'BOSS drawing scroll earned'):grant.source==='exhibition'?(uiLanguage()==='zh-Hant'?'參展藝術家獎勵':'Exhibition artist reward'):grant.source==='gm'?'A gift from GGTEMPLE':grant.source==='collect'?'Collection milestone completed':grant.source==='welcome'?'Your one-time welcome wing':'Thank you for supporting GGTEMPLE'}</small>`;
   document.body.append(el);setTimeout(()=>el.remove(),3600);
  }
  renderQuickBar(profile){
   const root=$('comfort-hotbar');if(!root)return;
   if(!this.self||this.self.role!=='fighter'){root.hidden=true;return;}
   root.hidden=false;
   const assigned=Array.isArray(profile?.quickSlots)?profile.quickSlots:Array(CONSUMABLE_QUICK_SLOTS).fill(null);
   const inventory=profile?.inventory||[];
   if(this.quickCountInventory!==inventory||!this.quickItemCounts){
    this.quickCountInventory=inventory;this.quickItemCounts=new Map();
    for(const id of inventory)if(itemById(id)?.slot==='consumable')this.quickItemCounts.set(id,(this.quickItemCounts.get(id)||0)+1);
   }
   const slots=Array.from({length:CONSUMABLE_QUICK_SLOTS},(_,i)=>{
    const item=itemById(assigned[i]),count=item?.slot==='consumable'?(this.quickItemCounts.get(item.id)||0):0;
    return {item:item?.slot==='consumable'?item:null,count};
   });
   const until=slots.map(v=>v.item?restorativeCooldown(profile,v.item):0),remaining=until.some(v=>v>Date.now());
   const signature=JSON.stringify([slots.map(v=>[v.item?.id||null,v.count]),until]);
   if(this.quickBarSignature===signature&&root.children.length===CONSUMABLE_QUICK_SLOTS){this.updateQuickCooldown();return;}
   this.quickBarSignature=signature;this.quickCooldownUntil=until;clearInterval(this.quickCooldownTimer);
   root.innerHTML=slots.map(({item,count},i)=>{
    const empty=!item,depleted=!!item&&count===0;
    const label=item?`${item.name} · ${item.manaFraction!==undefined?'MP':'HP'} ${Math.round((item.manaFraction??item.healFraction)*100)}% · ${count} remaining`:`Quick slot ${i+1} · Empty`;
    return `<button type="button" class="comfort-quick-slot ${depleted?'depleted':''}" data-quick-use="${i}" ${empty||depleted||until[i]>Date.now()?'disabled':''}
     aria-label="${escape(label)}" title="${escape(label)}">
     ${item?decodeURIComponent(comfortCashImage(item).split(',')[1]).replaceAll('id="shadow"',`id="quick-cash-shadow-${i}"`).replaceAll('url(#shadow)',`url(#quick-cash-shadow-${i})`):''}
     <span class="comfort-quick-key">${i+1}</span>${item?'<span class="comfort-cooldown" hidden></span>':''}
     ${item?`<span class="comfort-quick-count">×${count}</span>`:'<span class="comfort-quick-blank">+</span>'}
    </button>`;
   }).join('');
   this.updateQuickCooldown();if(remaining)this.quickCooldownTimer=setInterval(()=>this.updateQuickCooldown(),100);
  }
  updateQuickCooldown(){let active=false;for(const b of document.querySelectorAll('#comfort-hotbar [data-quick-use]')){const overlay=b.querySelector('.comfort-cooldown');if(!overlay)continue;const remaining=Math.max(0,(this.quickCooldownUntil?.[Number(b.dataset.quickUse)]||0)-Date.now());active||=remaining>0;const hidden=!remaining,text=remaining?(remaining/1000).toFixed(1):'',disabled=!!remaining||b.classList.contains('depleted');if(overlay.hidden!==hidden)overlay.hidden=hidden;if(overlay.textContent!==text)overlay.textContent=text;if(b.disabled!==disabled)b.disabled=disabled;}if(!active)clearInterval(this.quickCooldownTimer);}
  setAmbientPlayers(players){this.ambientPlayers=players||[];this.renderRoster();}
  renderRoster(){
    const box=$('player-roster');if(!box)return;
    const team=this.teamKeys,players=this.players.filter(p=>p.role==='fighter').sort((a,b)=>Number(!!team?.has(b.key))-Number(!!team?.has(a.key))).slice(0,4).concat(this.ambientPlayers||[]);
    const rows=this.rosterRows??=new Map(),live=new Set();let layoutChanged=false;
    const setAttr=(node,key,value)=>{const text=String(value);if(node.getAttribute(key)!==text)node.setAttribute(key,text);};
    for(let i=0;i<players.length;i++){
      const p=players[i];live.add(p.key);let e=rows.get(p.key);
      if(!e){
        const row=document.createElement('div'),label=document.createElement('div'),name=document.createElement('span'),score=document.createElement('small'),track=document.createElement('div'),fill=document.createElement('i');
        label.className='roster-title';name.className='roster-name';track.className='roster-track';track.setAttribute('role','progressbar');track.setAttribute('aria-valuemin','0');label.append(name,score);track.append(fill);row.append(label,track);
        e={row,name,score,track,fill};rows.set(p.key,e);layoutChanged=true;
      }
      if(box.children[i]!==e.row){box.insertBefore(e.row,box.children[i]||null);layoutChanged=true;}
      const label=p.name||'PLAYER',className='roster-player'+(p.key===this.self?.key?' roster-self':'')+(p.npc?' roster-npc':''),max=Math.max(1,Number(p.profile?.maxHp)||100),hp=Math.max(0,Number(p.profile?.hp)||0),score=Math.ceil(hp)+' / '+max;
      if(e.row.className!==className)e.row.className=className;
      if(e.name.textContent!==label)e.name.textContent=label;
      if(e.score.textContent!==score)e.score.textContent=score;
      setAttr(e.track,'aria-label',label+' health');setAttr(e.track,'aria-valuemax',max);setAttr(e.track,'aria-valuenow',hp);
      const width=Math.min(100,hp/max*100)+'%',isTeam=!!team?.has(p.key);
      if(e.lastWidth!==width){e.fill.style.width=width;e.lastWidth=width;}
      if(e.team!==isTeam){e.fill.style.background=isTeam?'#399bff':'';e.team=isTeam;}
      e.fill.classList.toggle('critical',!isTeam&&hp/max<.25);
    }
    for(const [key,e] of rows)if(!live.has(key)){e.row.remove();rows.delete(key);layoutChanged=true;}
    // All rows have fixed height/width and single-line labels. HP changes
    // cannot alter roster bounds, so no forced layout or node replacement.
    if(layoutChanged)this.scheduleRosterLayout();
  }
  scheduleRosterLayout(){
    cancelAnimationFrame(this.rosterLayoutFrame||0);
    this.rosterLayoutFrame=requestAnimationFrame(()=>{
      const roster=$('player-roster');if(!roster?.childElementCount||this.hud?.hidden)return;
      // Previous scale was .4: enlarge 1.3x, shrink an additional 10%
      // only when viewport bounds or other HUD elements would be covered.
      roster.style.setProperty('--roster-scale','.52');
      const box=previewLocalRect(roster.getBoundingClientRect());
      const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
      const ids=['wallet','identity','chat-hud','dock','mobile-stick','map-cluster','gm-help'];
      const obstructed=ids.some(id=>{
        const node=$(id);if(!node||node.hidden||getComputedStyle(node).display==='none')return false;
        return overlap(box,previewLocalRect(node.getBoundingClientRect()));
      });
      if(obstructed||box.left<6||box.right>viewWidth()-6||box.top<6||box.bottom>viewHeight()-6)
        roster.style.setProperty('--roster-scale','.468');
    });
  }
  showKillEvents(events=[]){
    if(!this.self)return;
    this.seenKillEvents??=new Set();
    for(const e of events){
      if(!e?.id||this.seenKillEvents.has(e.id))continue;
      this.seenKillEvents.add(e.id);
      if(e.killerKey!==this.self.key||e.victimKey===this.self.key||e.time<(this.joinedAt||0)-500||Date.now()-e.time>5500)continue;
      const notice=$('kill-notice');notice.textContent='YOU ELIMINATED '+(e.victimName||'PLAYER');
      notice.hidden=false;clearTimeout(this.killNoticeTimer);this.killNoticeTimer=setTimeout(()=>{notice.hidden=true},3000);
    }
    if(this.seenKillEvents.size>128)this.seenKillEvents.clear();
  }
  layoutArtworkPrompt(){this.operationPrompts?.schedule();}
  setNear(near,holding=false,replacing=false){this.near=near;this.nearHolding=holding;const prompt=$('prompt');let text='';const touch=gmMobilePreviewActive()||matchMedia('(pointer:coarse)').matches;if(this.platformToolMode==='place')text=this.platformToolKind==='house'?'GM PLACE · ENTER / E / PLACE · ESC':'GM PLACE · A / ENTER / E / PLACE · ESC';else if(this.platformToolMode==='edit')text='GM EDIT · CLICK DISC / PEDESTAL → BLUE';else if(replacing)text='A · PLACE';else if(this.buildKind)text=touch?'A · PLACE':this.buildKind==='art-bomb'?'A / E · PLACE  R · ROTATE  ESC · CANCEL':'E · PLACE  R · ROTATE  ESC · CANCEL';else if(holding)text='HOLD A · CHARGE THROW';else if(near?.type==='coin'||near?.type==='drop')text='';else if(near?.type==='artwork')text='A · TAKE ARTWORK';else if(near?.type==='plant')text='';else if(near?.type==='structure')text='ATTACK · DAMAGE STRUCTURE';const localized=translateUi(text);if(prompt.textContent===localized&&this.nearPromptText===text)return;this.nearPromptText=text;prompt.textContent=localized;prompt.classList.toggle('artwork-pickup-hint',text==='A · TAKE ARTWORK');prompt.classList.toggle('artwork-throw-hint',text==='HOLD A · CHARGE THROW');prompt.classList.toggle('visible',!!text);this.layoutArtworkPrompt();}
  showCollectorSale(sale,key){
   // Fresh server-confirmed sale notifications are displayed exactly once.
   // Once visible, the appraisal NEVER times out or disappears on world sync.
   if(!sale||!key||sale.buyer!==key||this.seenCollectorSaleId===sale.id||
      !Number.isFinite(sale.time)||Date.now()-sale.time>10_000)return;
   if(this.collectorSaleOverlay){
    this.pendingCollectorSale={sale,key};
    return;
   }
   this.seenCollectorSaleId=sale.id;if(this.panelName==='collect')this.emit('collect-sale');
   const overlay=document.createElement('div');
   overlay.id='collector-sale-overlay';overlay.setAttribute('role','dialog');
   overlay.setAttribute('aria-modal','true');
   overlay.setAttribute('aria-label','Collector appraisal');
   const card=document.createElement('div');card.id='collector-sale-card';
   const title=document.createElement('small');title.textContent='COLLECTOR · APPRAISAL';
   const quote=document.createElement('p');quote.textContent=String(sale.review||'');
   const reward=document.createElement('strong');
   reward.textContent='+'+Number(sale.price||0).toLocaleString('en-US')+' COINS';
   const hint=document.createElement('small');hint.textContent='TAP ANYWHERE TO CLOSE';
   card.append(title,quote,reward,hint);overlay.append(card);
   overlay.addEventListener('pointerdown',event=>{
    event.preventDefault();event.stopPropagation();
    overlay.remove();
    if(this.collectorSaleOverlay===overlay)this.collectorSaleOverlay=null;
    const pending=this.pendingCollectorSale;
    this.pendingCollectorSale=null;
    if(pending)this.showCollectorSale(pending.sale,pending.key);
   });
   document.body.append(overlay);
   this.collectorSaleOverlay=overlay;
  }
  setShopPurchasePending(pending){
    this.shopPurchasePending=pending;
    for(const button of this.content.querySelectorAll('[data-buy]')){
      if(pending){if(!button.hasAttribute('data-idle-label')){button.dataset.idleLabel=button.textContent;button.dataset.idleDisabled=String(button.disabled);}button.disabled=true;button.textContent='PURCHASING…';}
      else if(button.hasAttribute('data-idle-label')){button.textContent=button.dataset.idleLabel;button.disabled=button.dataset.idleDisabled==='true';delete button.dataset.idleLabel;delete button.dataset.idleDisabled;}
    }
  }
  showPurchaseStatus(state,message){
    const notice=$('purchase-notice');if(!notice)return;
    clearTimeout(this.purchaseNoticeTimer);clearTimeout(this.purchaseHideTimer);
    notice.dataset.state=state;notice.textContent=message;notice.hidden=false;
    notice.classList.remove('leaving');notice.classList.add('visible');this.layoutArtworkPrompt();
    if(state==='pending')return;
    this.purchaseNoticeTimer=setTimeout(()=>{notice.classList.add('leaving');this.purchaseHideTimer=setTimeout(()=>{notice.classList.remove('visible','leaving');notice.hidden=true;this.layoutArtworkPrompt();},250);},3500);
  }
  purchaseNotice(itemName,quantity){
    this.showPurchaseStatus('success','PURCHASE SUCCESSFUL · '+String(itemName||'ITEM')+' ×'+String(quantity||1));
  }
  toast(message){if(/^(?:not enough mana|insufficient mana|魔力不足|法力不足)[.!。！]?$/i.test(String(message).trim())){const notice=$('mana-notice');notice.textContent=message;notice.classList.add('visible');clearTimeout(this.manaNoticeTimer);this.manaNoticeTimer=setTimeout(()=>notice.classList.remove('visible'),2200);return;}clearTimeout(this.toastTimer);const toast=$('toast');toast.classList.remove('coin-error','guard-created');
   if(/not enough coins|insufficient coins|金幣不足/i.test(String(message))){
    void toast.offsetWidth;toast.classList.add('coin-error');
   }
   toast.textContent=message;toast.classList.add('visible');this.layoutArtworkPrompt();this.toastTimer=setTimeout(()=>{toast.classList.remove('visible','coin-error');this.layoutArtworkPrompt();},2200);}
  fusionFeedback(success,message=''){
    clearTimeout(this.fusionTimer);
    this.fusionIndicator?.remove();
    const box=document.createElement('div');box.id='fusion-outcome';
    box.setAttribute('role','status');box.textContent=success?'FUSION SUCCESS':'FUSION FAILED';
    box.title=String(message).slice(0,240);
    box.style.cssText='position:fixed;left:50%;top:28%;transform:translateX(-50%);z-index:9999;pointer-events:none;padding:10px 20px;border-radius:8px;text-align:center;font:700 24px system-ui,sans-serif;letter-spacing:.12em;background:rgba(17,22,35,.64);border:1px solid '+(success?'rgba(108,255,195,.6)':'rgba(255,100,125,.65)')+';color:'+(success?'#91ffcf':'#ff8ca6')+';text-shadow:0 1px 6px #000;opacity:0.88;max-width:75vw';
    document.body.append(box);this.fusionIndicator=box;
    box.animate([{opacity:.9,offset:0},{opacity:.9,offset:.5},{opacity:0,offset:1}],{duration:1000,fill:'forwards'});
    this.fusionTimer=setTimeout(()=>{box.remove();if(this.fusionIndicator===box)this.fusionIndicator=null;},1020);
  }
  death(until,killer=''){if(this.deathUntil===until&&this.deathKiller===killer)return;this.deathUntil=until;this.deathKiller=killer;clearTimeout(this.deathTimer);const overlay=$('death');$('death-killer').textContent=killer?'KILLED BY '+killer:'';if(!until||until<=Date.now()){overlay.hidden=true;return;}overlay.hidden=false;const update=()=>{const left=Math.max(0,Math.ceil((until-Date.now())/1000));$('respawn-count').textContent=left;if(left)this.deathTimer=setTimeout(update,200);else overlay.hidden=true;};update();}
  renderGalleryGuide(){
    const row=document.createElement('div');row.className='gallery-guide-language-row';
    const button=document.createElement('button');button.type='button';button.className='gallery-guide-language';button.setAttribute('aria-label','切換中文／English');button.textContent='中 / EN';
    const p=document.createElement('p');p.className='gallery-guide-copy';
    const refresh=()=>{const english=this.galleryGuideLanguage==='en';button.setAttribute('aria-pressed',String(english));p.lang=english?'en':'zh-Hant';renderGalleryGuideText(p,this.world?.entrySettings,this.galleryGuideLanguage);};
    button.addEventListener('click',event=>{event.stopPropagation();this.galleryGuideLanguage=this.galleryGuideLanguage==='en'?'zh':'en';refresh();});
    row.append(button);this.content.replaceChildren(row,p);refresh();
  }
  syncFocusMode(){const toggle=this.content.querySelector('#focus-mode');if(toggle){toggle.checked=this.world?.profile?.focusMode===true;toggle.disabled=!!this.focusModePending||!this.world?.profile;}}
  renderGraphicsSettings(){
    $('panel-title').textContent='GRAPHICS SETTINGS';
    const current=this.graphicsQuality??loadGraphicsQuality();
    this.content.innerHTML='<label for="graphics-quality">Render quality</label><select class="panel-input" id="graphics-quality">'+GRAPHICS_QUALITIES.map(p=>'<option value="'+p.id+'"'+(p.id===current?' selected':'')+'>'+p.label+'</option>').join('')+'</select><p>Low: ground texture only, no 3D grass or flowers, no ambient city props or wires. Medium: central grass only, no flowers or ambient city props. Standard: original scene. High: original scene at higher resolution. Artwork, player graffiti, buildings, skills and gameplay remain unchanged. Saved on this device.</p>';
    const langRow=document.createElement('label');langRow.htmlFor='interface-language';langRow.textContent='Interface language';const langSelect=document.createElement('select');langSelect.className='panel-input';langSelect.id='interface-language';langSelect.innerHTML='<option value="en">EN</option><option value="zh-Hant">CH</option>';langSelect.value=uiLanguage();this.content.prepend(langRow,langSelect);langSelect.onchange=e=>setUiLanguage(e.target.value);
    // A player setting is not a device-specific GM preview. Keep the exit toggle in portrait mode.
    if(portraitViewActive()||!gmMobilePreviewActive()){
      const row=document.createElement('label'),box=document.createElement('input');
      row.style.cssText='display:flex;align-items:center;gap:8px';
      box.type='checkbox';box.id='portrait-view';box.checked=portraitViewActive();
      row.append(box,document.createTextNode('16:9 · '+(uiLanguage()==='zh-Hant'?'直式（高 × 寬）':'Portrait (height × width)')));
      this.content.prepend(row);
      box.onchange=()=>{
       try{setGmMobilePreview(box.checked,'mobile',true);}
       catch(error){this.toast(error.message);}
       box.checked=portraitViewActive();
      };
    }
    const rateLabel=document.createElement('label'),rate=document.createElement('select');
    rate.id=rateLabel.htmlFor='frame-limit';rate.className='panel-input';
    rateLabel.textContent=uiLanguage()==='zh-Hant'?'畫面幀率上限':'Frame rate limit';
    rate.add(new Option('30 FPS','30'));rate.add(new Option('60 FPS','60'));
    rate.value=String(this.frameLimit??loadFrameLimit());
    rate.onchange=()=>{this.frameLimit=saveFrameLimit(rate.value);this.emit('frame-limit',{limit:this.frameLimit});};
    this.content.prepend(rateLabel,rate);
    const focusLabel=document.createElement('label');focusLabel.htmlFor='focus-mode';focusLabel.style.cssText='display:flex;align-items:center;gap:8px';
    const focusToggle=document.createElement('input');focusToggle.id='focus-mode';focusToggle.type='checkbox';
    const focusText=document.createElement('span');focusText.textContent='Focus mode';focusLabel.append(focusToggle,focusText);
    const focusHelp=document.createElement('p');focusHelp.textContent='Browse and install artworks without combat. You cannot attack or be harmed. Turn off to return to normal combat.';
    this.content.append(focusLabel,focusHelp);this.syncFocusMode();
    focusToggle.onchange=e=>{if(this.focusModePending)return;const enabled=e.target.checked;this.focusModePending=true;this.syncFocusMode();this.emit('focus-mode',{enabled});};
    this.content.querySelector('#graphics-quality').onchange=e=>{
      this.graphicsQuality=saveGraphicsQuality(e.target.value);
      this.emit('graphics-quality',{quality:this.graphicsQuality});
    };
  }
  galleryGuideKey(){return 'temple-gallery-guide-read-v1:'+String(this.self?.key||'guest');}
  refreshGalleryGuideAttention(){const key=this.galleryGuideKey();let read=this.galleryGuideReadKey===key;try{read=read||localStorage.getItem(key)==='1';}catch{}$('gallery-guide').classList.toggle('guide-unread',!read);}
  markGalleryGuideRead(){const key=this.galleryGuideKey();this.galleryGuideReadKey=key;try{localStorage.setItem(key,'1');}catch{}$('gallery-guide').classList.remove('guide-unread');}
  openPanel(name,fromJourney=false,fromBuild=false){if(this.photoMode||!this.self||this.operationPrompts?.editor||this.controlLayout?.editor)return;if(gmMobilePreviewActive()&&['gm','gm-artworks','editor','help','sky-color','terrain-style','wing-manage','wing-painter','wing-player-preview','shop-prices','wanted-gm','entry-settings','monster-guild-book-gm','monster-drawing-reviews-gm','gm-monster-catalogue','gm-monster-list','gm-monster-respawn','operation-prompt-layout'].includes(name))return;if(name==='boss-spotlight'){this.emit('boss-spotlight-open');return;}if(name!=='shop')this.shopGift=null;if(this.self.gmSpectatorPreview&&['gm','editor','help','sky-color','terrain-style','wing-manage','wing-painter','wing-personal-painter','wing-player-preview','shop-prices'].includes(name))return;
     if(['gm','wing-manage','shop-prices','wing-player-preview','wing-painter'].includes(name)&&!this.isGM())return;
     if(name==='gm-artworks'&&!this.isGM())return;
     if(name==='entry-settings'&&!this.isGM())return;
     if(name==='monster-guild-book-gm'&&(!this.isGM()||this.self?.gmSpectatorPreview))return;
     if(name==='monster-drawing-reviews-gm'&&(!this.isGM()||this.self?.gmSpectatorPreview))return;
     if(name==='gm-monster-catalogue'&&(!this.isGM()||this.self?.gmSpectatorPreview))return;
     if(['gm-monster-list','gm-monster-respawn'].includes(name)&&(!this.isGM()||this.self?.gmSpectatorPreview))return;
     if(name==='wanted-gm'&&(!this.isGM()||this.self.gmSpectatorPreview))return;
     // Sky editing is a separate GM capability; retain the existing SUPPORT access contract.
     if(name==='sky-color'&&!this.isGM())return;
     if(name==='terrain-style'&&!this.isGM())return;
    if(name==='mask-painter'&&!(this.world?.profile?.maskScrolls>0))return;if(name==='wing-personal-painter'&&!(this.world?.profile?.wingDesignCredits>0))return;if(name==='social'&&!fromJourney&&this.self.role!=='spectator'){this.emit('write-start');return;}this.hud.classList.remove('functions-open');$('function-toggle').setAttribute('aria-expanded','false');if(name==='shop'&&this.panelName!=='shop'){this.shopTab='head';this.shopSelectedKey=null;}this.wantedFromBuild=name==='wanted'&&fromBuild;const previousPanel=this.panelName;if(previousPanel!==name&&this.disposeWingPainter){this.disposeWingPainter();this.disposeWingPainter=null;}if(previousPanel==='bag'&&name!=='bag'){this.bagReorderGroups=null;if(this.bagCategory==='artist-list')this.bagCategory=this.artistListReturnCategory||'all';this.artistListSelected=null;}if(previousPanel!==name&&['bag','shop','shop-prices'].includes(previousPanel))releaseInventoryPreviews(this.content);this.panelName=name;const inventoryMountStart=globalThis.templeIphoneDiag&&['bag','shop','shop-prices'].includes(name)?performance.now():0;if(['wanted','wanted-gm'].includes(name)&&previousPanel!==name)this.emit('wanted-memory-stage',{stage:'before-mount',name});if(['bag','shop','shop-prices'].includes(name))this.emit('inventory-memory-stage',{stage:'before-mount',name,previousPanel});if(name==='gm')this.emit('gm-memory-stage',{stage:'before-mount'});this.panel.classList.toggle('wanted-window',['wanted','wanted-gm','collect','gm-monster-catalogue'].includes(name));this.panel.classList.toggle('collect-window',['collect','gm-monster-catalogue'].includes(name));const drawingScroll=['wing-painter','wing-personal-painter','wing-player-preview','mask-painter'].includes(name);this.panel.classList.toggle('drawing-scroll-window',drawingScroll);document.body.classList.add('panel-open');document.body.classList.toggle('panel-wing-painter',['wing-painter','wing-personal-painter','wing-player-preview','mask-painter'].includes(name));document.body.classList.toggle('panel-wing-shop',['wing-shop','wing-manage'].includes(name));this.panel.hidden=false;this.panel.classList.toggle('build-floating',['build','sky-color','terrain-style','gallery-guide','plant-list'].includes(name));this.panel.classList.toggle('sky-color-floating',name==='sky-color');this.panel.classList.toggle('terrain-style-floating',name==='terrain-style');this.panel.classList.toggle('gallery-guide-floating',name==='gallery-guide');this.panel.classList.toggle('plant-list-floating',name==='plant-list');if(['build','sky-color','terrain-style','gallery-guide','plant-list'].includes(name)){this.buildFloat.open();this.buildFloat.setCollapsed(false);}else{this.buildFloat.mobile=false;this.panel.classList.remove('gm-mobile-floating');}this.renderPanel();if(inventoryMountStart)this.emit('inventory-memory-stage',{stage:'mounted',name,elapsed:performance.now()-inventoryMountStart,cells:this.content.querySelectorAll('.bag-cell').length});if(['wanted','wanted-gm'].includes(name))this.emit('wanted-memory-stage',{stage:'mounted',name});if(name==='gm')this.emit('gm-memory-stage',{stage:'mounted'});this.layoutArtworkPrompt();this.emit('panel',{open:true,name});if(drawingScroll)mountWantedFrame(this.panel,{...this.world?.wantedSettings?.zalgo,color:'#142fb8'});
    if(name==='wing-shop'){$('panel-close').focus({preventScroll:true});this.emit('wing-payment-status-request');}
    if(name==='gm-monster-catalogue')this.content.scrollTop=0;
    if(name==='gm-monster-list'&&previousPanel!==name){this.gmMonsterAdminQuery??='';this.emit('gm-monster-admin-list',{q:this.gmMonsterAdminQuery,page:0});}
    if(name==='gm-monster-respawn'&&previousPanel!==name)this.requestGmPresence();
    if(name==='gm'||name==='gm-artworks'){this.content.scrollTop=0;this.requestGmPresence();this.content.scrollTop=0;}}
  closePanel(){this.guardMarket=null;this.guardFetch=null;this.shopGift=null;if(this.controlLayout?.editor){this.controlLayout.editor.cancel();return;}if(this.operationPrompts?.editor){this.operationPrompts.editor.cancel();return;}if(this.panel.hidden)return;if(this.disposeWingPainter){this.disposeWingPainter();this.disposeWingPainter=null;}stopWantedFrame(this.panel);this.panel.hidden=true;this.buildFloat.mobile=false;this.panel.classList.remove('build-floating','gm-mobile-floating','sky-color-floating','terrain-style-floating','gallery-guide-floating','plant-list-floating','wanted-window','wanted-dimmed','collect-window','drawing-scroll-window');document.body.classList.remove('panel-open','panel-wing-painter','panel-wing-shop');this.wingGalleryObserver?.disconnect();const closed=this.panelName;this.panelName='';if(closed==='bag'){this.bagReorderGroups=null;if(this.bagCategory==='artist-list')this.bagCategory=this.artistListReturnCategory||'all';this.artistListSelected=null;}if(['bag','shop','shop-prices'].includes(closed)){releaseInventoryPreviews(this.content);this.emit('inventory-memory-stage',{stage:'closed',name:closed});}if(['wanted','wanted-gm'].includes(closed)){this.content.replaceChildren();this.emit('wanted-memory-stage',{stage:'closed',name:closed});}if(['gm-monster-list','gm-monster-respawn'].includes(closed))this.content.replaceChildren();if(closed==='gm'){this.content.replaceChildren();this.emit('gm-memory-stage',{stage:'closed'});}this.layoutArtworkPrompt();this.emit('panel',{open:false});}
  renderPanel(){if(this.paperEditorActive)return;if(['bag','shop','shop-prices','wing-shop'].includes(this.panelName))this.panelSignature=inventoryPanelSignature(this.world?.profile,this.panelName);if(this.panelName==='graphics'){this.renderGraphicsSettings();return;}const profile=this.world?.profile||(this.panelName==='wing-shop'?(this.self?.profile||{}):null);if(!profile)return;const titles={'mask-painter':uiLanguage()==='zh-Hant'?'頭飾繪圖工作室':'Mask painting studio','monster-drawing-reviews-gm':uiLanguage()==='zh-Hant'?'GM · 怪物藝術評語':'GM · Monster art critiques','monster-guild-book-gm':'GM · Monster Guild Book','entry-settings':'GM · 登入／Loading／操作說明','terrain-style':'草地環境','sky-color':'星空底色','gallery-guide':'GGTEMPLE · 操作說明','wanted':'Wanted List','wanted-gm':'Wanted List · GM','collect':'Collect','gm-monster-catalogue':uiLanguage()==='zh-Hant'?'GM · 怪物圖鑑':'GM · Monster catalogue',bag:'BAG',shop:'TEMPLE SHOP','shop-prices':'GM · 售價／裝備數值','wing-shop':'SUPPORT',build:'BUILD',social:'WRITE',plant:'MESSAGE PLANT','plant-list':'留言之樹',editor:'GM 編輯器','gm-artworks':'GM · Artworks',gm:'GM 控制中心','gm-monster-list':uiLanguage()==='zh-Hant'?'GM · 全部怪物清單':'GM · All monsters','gm-monster-respawn':uiLanguage()==='zh-Hant'?'GM · 野怪／BOSS 重生管理':'GM · Wild / BOSS respawn','wing-painter':uiLanguage()==='zh-Hant'?'翅膀繪圖工作室':'Wing painting studio','wing-personal-painter':uiLanguage()==='zh-Hant'?'翅膀繪圖工作室':'Wing painting studio','wing-player-preview':uiLanguage()==='zh-Hant'?'翅膀繪圖工作室 · GM 測試':'Wing painting studio · GM test','wing-manage':'GM · 翅膀上架管理',save:'SAVE / MEMORY CODE'};$('panel-title').textContent=titles[this.panelName]||'TEMPLE';
    if(this.panel.classList.contains('drawing-scroll-window')){
      const title=$('panel-title'),mask=this.panelName==='mask-painter',zh=uiLanguage()==='zh-Hant';
      title.innerHTML=(mask?'<img class="drawing-scroll-icon" src="'+paintedMaskScrollIcon+'" alt="" width="54" height="38">':wingCanvasIcon)+'<span>'+(mask?(zh?'頭飾繪卷':'Headwear drawing scroll'):(zh?'翅膀繪卷':'Wing drawing scroll'))+(this.panelName==='wing-player-preview'?(zh?' · GM 測試':' · GM test'):'')+'</span>';
      title.firstElementChild?.setAttribute('aria-hidden','true');
    }

    if(this.panelName==='sky-color'){this.renderSkyColor();return;}
    if(this.panelName==='terrain-style'){this.renderTerrainStyle();return;}
    if(this.panelName==='entry-settings'){if(this.isGM())this.emit('entry-settings-open');return;}
    if(this.panelName==='monster-guild-book-gm'){if(this.isGM()&&!this.self?.gmSpectatorPreview)this.emit('monster-guild-book-gm-open');return;}
    if(this.panelName==='monster-drawing-reviews-gm'){if(this.isGM()&&!this.self?.gmSpectatorPreview){this.emit('monster-drawing-reviews-gm-open');this.content.scrollTop=0;}return;}
    if(this.panelName==='gallery-guide'){this.renderGalleryGuide();this.markGalleryGuideRead();return;}
    if(this.panelName==='collect'){this.emit('collect-open');return;}
    if(this.panelName==='gm-monster-catalogue'){if(this.isGM()&&!this.self?.gmSpectatorPreview)this.emit('collect-open',{admin:true});return;}
    if(['wanted','wanted-gm'].includes(this.panelName)){this.emit('wanted-open',{admin:this.panelName==='wanted-gm'});return;}
    if(this.panelName==='gm'){this.renderGm();return;}
    if(['gm-monster-list','gm-monster-respawn'].includes(this.panelName)){this.renderGmMonsterPanel();return;}
    if(this.panelName==='gm-artworks'){this.renderGmArtworks();return;}
     if(this.panelName==='mask-painter'){if(!this.disposeWingPainter)mountMaskPainter(this);return;}
     if(['wing-painter','wing-personal-painter','wing-player-preview'].includes(this.panelName)){mountWingPainter(this,{personal:this.panelName==='wing-personal-painter',preview:this.panelName==='wing-player-preview'});return;}
    if(this.panelName==='help'){this.content.innerHTML='<h3>GM 編輯快捷鍵</h3><p>點擊作品選取。<br>Shift + Y：設定／匯出／上傳／新增圓盤<br>Shift + T：縮放（四角等比、中點單軸）<br>Shift + R：三軸旋轉<br>Shift + G：三軸移動<br>Shift + O：圓盤／三角檯座編輯（點選變藍，可修改座標與尺寸、DELETE 刪除、ESC 離開）<br>滑鼠中鍵拖曳：編輯模式下自由旋轉視角<br>跟隨 GM：讓作品隨玩家移動<br>儲存：發布預設位置與尺寸<br>ESC：取消尚未儲存修改</p><h3>GM 指令</h3><p><code>/enemy+1</code>：在 GM 所在地單次召喚測試 Art Master<br><code>/reset building</code>：復原全部破損房屋（保留塗鴉）<br><code>/clean graffic</code>：永久清除牆面塗鴉<br><code>/reset message</code>：永久清空中央留言與聊天室<br><code>/reset</code>：清空玩家上傳作品<br><code>/recovery</code>：還原藝術品</p>';return;}if(this.panelName==='save')this.renderSave();if(this.panelName==='bag')this.renderBag(profile);if(['shop','shop-prices'].includes(this.panelName))this.renderShop(profile);if(this.panelName==='wing-shop')this.renderWingShop(profile);if(this.panelName==='wing-manage')this.renderWingManage(profile);if(this.panelName==='build')this.renderBuild(profile);if(this.panelName==='social')this.renderSocial(profile);if(this.panelName==='plant')this.renderPlant();if(this.panelName==='plant-list')this.renderPlantList();if(this.panelName==='editor'){this.renderEditor();if(this.isGM())this.content.insertAdjacentHTML('beforeend',`<section class="gm-wing-workspace"><h3>GM 觀眾模式測試</h3><p>使用正式觀眾權限及無模型自由鏡頭；測試期間保留 GM 戰鬥席。</p><button type="button" class="panel-button" data-gm-action="spectator-test">${this.self.gmSpectatorPreview?'結束測試／返回 GM':'以觀眾模式遊玩（實際測試）'}</button><hr><h3>GM 翅膀編輯工作區</h3><p>繪製、上架及下架管理。</p><div class="gm-tools"><button type="button" data-gm-action="wing-painter">畫翅膀／上架</button><button type="button" data-gm-action="wing-player-preview">測試玩家已開通的繪圖介面</button><button type="button" data-gm-action="wing-manage">已上架翅膀／下架</button></div></section><hr><h3>編輯展示圓盤與檯座</h3>
 <div class="gm-tools">
  <button type="button" data-gm-platform-tool="edit">編輯圓盤／三角檯座</button>
  <button type="button" data-gm-platform-tool="place" data-gm-platform-kind="disc">增加圓盤</button>
  <button type="button" data-gm-platform-tool="place" data-gm-platform-kind="pedestal">增加灰色三角檯座</button>
 </div>
 <p>編輯：直接點選場景中的物件使其變藍，再修改位置／半徑／高度，SAVE 儲存或 DELETE 刪除。新增：物件跟隨 GM，按 PLACE / ENTER 固定。</p>
 <button type="button" class="panel-button" data-gm-action="artworks">Manage / Locate / Delete Artworks</button><hr><h3>Upload Artwork</h3><form data-form="upload-artwork"><p>PNG／JPEG／WebP／GIF、MP4／WebM／MOV and other videos、GLB／glTF／FBX。 Select model textures and BIN files together. Converted files: up to 32 MB, 500,000 triangles and 200 meshes. Image transparency is preserved; incompatible videos are converted to MP4 automatically; models are packed into GLB.${GIF_LIMIT_LABEL}</p><label>Artwork Title<input name="title" type="text" maxlength="100" required placeholder="Enter artwork title"></label><label>Artist Name<input name="author" type="text" maxlength="100" value="${escape(profile.wanted?.name||'')}" placeholder="Artist Name"></label><label>Label Background<input name="labelBackground" type="color" value="#000000" aria-label="Artwork label background"></label><input name="artwork" type="file" accept="${ART_ACCEPT}" multiple required><label><input type="checkbox" name="audioEnabled"> Enable video sound (video only)</label><button class="panel-button" data-upload-submit>Validate & Publish</button><p data-upload-status role="status"></p></form>`);}
  }
  renderGmArtworks(){
    if(!this.isGM()){this.content.textContent='GM only';return;}
    const groups=gmArtworkGroups(this.world,[...this.players,this.self],this.gmKnownPlayers),videoAudio=this.world?.audioSettings?.artworkVideo||{},videos=new Map((this.world?.customArtworks||[]).filter(a=>a.type==='video').map(a=>[a.id,a])),signature=JSON.stringify([groups,videoAudio,[...videos.values()].map(a=>[a.id,a.audioEnabled])]);
    if(this.content.querySelector('[data-gm-artwork-manager]')&&signature===this.gmArtworkSignature)return;
    const scroll=this.content.scrollTop,checked=new Set([...this.content.querySelectorAll('[data-delete-artwork]:checked')].map(n=>n.value));this.gmArtworkSignature=signature;
    this.content.innerHTML=`<section data-gm-artwork-manager><div class="gm-tools"><button type="button" data-gm-back>Back to GM</button><button type="button" data-gm-action="editor">Upload / Edit</button></div><label>Video sound distance (3–80 m)<input class="panel-input" type="number" min="3" max="80" step="1" data-gm-video-distance value="${videoAudio.distance??20}"></label><p>${groups.reduce((n,g)=>n+g.works.length,0)} artworks · Select a title to locate</p>${groups.map(g=>`<section style="margin:8px 0;border-top:1px solid #888;padding-top:5px"><b>${escape(g.label)} (${g.works.length})</b>${g.works.map(a=>`<div style="display:flex;gap:4px;align-items:center;padding:3px 0"><input type="checkbox" data-delete-artwork value="${escape(a.id)}" ${checked.has(a.id)?'checked':''} aria-label="Select ${escape(a.title)}"><button type="button" style="flex:1;min-width:0;text-align:left;overflow-wrap:anywhere" data-gm-artwork-jump="${escape(a.id)}">${escape(a.title||'Untitled')}${a.author?`<small style="display:block">Artist: ${escape(a.author)}</small>`:''}</button><button type="button" data-gm-artwork-delete="${escape(a.id)}">Delete</button></div><details style="margin:0 0 4px 25px"><summary>Edit / Repair</summary>${videos.has(a.id)?`<label>Video volume (%)${videos.get(a.id).audioEnabled?'':' · Sound not enabled by uploader'}<input class="panel-input" type="number" min="0" max="100" step="1" data-gm-video-volume="${escape(a.id)}" value="${Math.round((videoAudio.volumes?.[a.id]??1)*100)}"></label>`:''}<button type="button" data-gm-artwork-select="${escape(a.id)}">Edit</button><button type="button" data-gm-artwork-repair="${escape(a.id)}">Unlock & Move Here</button></details>`).join('')}</section>`).join('')||'<p>No artworks</p>'}<button type="button" class="panel-button" data-gm-delete-artworks>Delete Selected Artworks</button><button type="button" class="panel-button" data-gm-action="asset-retry">Retry Failed Artwork Loads</button><button type="button" class="panel-button" data-gm-action="compile-artwork-renders" ${this.renderMigrationActive?'disabled':''}>Compile GPU Artwork Assets (Desktop)</button><p data-gm-render-status>${escape(this.renderMigrationStatus||'Originals are preserved. Existing compiled assets are skipped.')}</p></section>`;
    this.content.scrollTop=scroll;
  }
  requestGmPresence(){
    if(!this.isGM())return;
    if(this.gmPresenceLoading)return;
    this.gmPresenceError='';this.gmPresenceLoading=true;
    if(this.panelName==='gm')this.renderGm();else if(this.shopGift)this.refreshGmPlayerTargets();
    this.emit('gm-presence-request');
  }
  setGmPresence(data){
    if(!this.isGM())return;
    this.gmPresenceData={online:Array.isArray(data?.online)?data.online:[],events:Array.isArray(data?.events)?data.events:[]};
    this.gmLegacyGuardRecovery=Array.isArray(data?.legacyGuardRecovery)?data.legacyGuardRecovery:[];
    if(this.panelName==='gm-monster-respawn'&&!this.paperEditorActive)this.refreshGmWildMonsters();
    this.gmKnownPlayers??=new Map();for(const p of Array.isArray(data?.knownPlayers)?data.knownPlayers:[])if(p.key)this.gmKnownPlayers.set(p.key,{...this.gmKnownPlayers.get(p.key),...p});
    this.gmPresenceLoading=false;this.gmPresenceError='';
    if(this.panelName==='gm'){this.renderGm();this.emit('gm-memory-stage',{stage:'presence-applied'});}else if(this.panelName==='gm-artworks'&&!this.paperEditorActive)this.renderGmArtworks();else if(this.shopGift)this.refreshGmPlayerTargets();
  }
  setGmPresenceError(message){
    this.gmPresenceLoading=false;this.gmPresenceError=String(message||'無法讀取上下線紀錄');
    if(this.panelName==='gm')this.renderGm();else if(this.shopGift)this.refreshGmPlayerTargets();
  }
  gmPlayerTargets(){
   const own={key:this.self.key,name:this.self.name,level:this.world?.profile?.level||this.self.profile?.level||1,online:true,persistent:true,spacePaintEnabled:this.world?.environment?.spacePaintSuspended!==true};
   const known=this.gmKnownPlayers??=new Map(),online=new Set();
   // Remember players observed since the last directory fetch, even after they log out.
   for(const p of this.players||[])if(p.key&&p.key!==own.key){online.add(p.key);known.set(p.key,{...known.get(p.key),key:p.key,name:p.name,level:p.profile?.level||known.get(p.key)?.level||1,role:p.role,persistent:!p.key.startsWith('guest:'),spacePaintEnabled:!!p.profile?.spacePaintEnabled});}
   const merged=[...known.values()].filter(p=>p.key!==own.key).map(p=>({...p,online:online.has(p.key)}));
   merged.sort((a,b)=>Number(b.online)-Number(a.online)||Number(b.persistent!==false)-Number(a.persistent!==false)||String(a.name).localeCompare(String(b.name))||a.key.localeCompare(b.key));
   return [own,...merged];
  }
  refreshGmPlayerTargets(targetsOverride=null){
   const select=this.content.querySelector('[data-gm-player]');if(!select)return;
   const targets=targetsOverride||this.gmPlayerTargets(),query=this.content.querySelector('[data-gm-player-search]')?.value||'',filter=this.content.querySelector('[data-gm-player-filter]')?.value||'all';
   const matches=filterGmTargets(targets,query,filter),selected=matches.find(p=>p.key===this.gmTargetKey);
   if(!selected)this.gmTargetKey='';
   const pages=Math.max(1,Math.ceil(matches.length/GM_ROSTER_PAGE));
   this.gmTargetPage=Math.min(pages-1,Math.max(0,this.gmTargetPage||0));
   const visible=matches.slice(this.gmTargetPage*GM_ROSTER_PAGE,(this.gmTargetPage+1)*GM_ROSTER_PAGE);
   // Keep server ordering, including when the selected player goes offline.
   const signature=JSON.stringify([visible.map(p=>[p.key,p.name,p.level,p.online,p.persistent,p.spacePaintEnabled]),this.gmTargetKey]);
   if(select.dataset.rosterSignature!==signature){
    const scroll=select.scrollTop;
    select.innerHTML=visible.map(p=>'<button type="button" class="gm-recipient" data-gm-recipient="'+escape(p.key)+'" aria-pressed="'+(p.key===this.gmTargetKey)+'"><strong>'+escape(p.name+(p.key===this.self.key?'（自己）':''))+'</strong><span>'+escape((p.online?'在線':p.persistent===false?'離線訪客':'離線')+' · LV '+p.level+' · #'+p.key.slice(-8))+'</span></button>').join('')||'<p>找不到符合條件的玩家</p>';
    select.scrollTop=scroll;select.dataset.rosterSignature=signature;
   }
   const count=this.content.querySelector('[data-gm-player-count]');if(count)count.textContent=this.gmPresenceLoading?'讀取中…':this.gmPresenceError||matches.length+'／'+targets.length+' 位 · 第 '+(this.gmTargetPage+1)+'／'+pages+' 頁';
   const detail=this.content.querySelector('[data-gm-player-detail]');
   if(detail)detail.textContent=selected?selected.name+' · #'+selected.key.slice(-8)+' · '+(selected.online?'在線':selected.persistent===false?'離線訪客（無法領取）':'離線存檔')+' · LV '+selected.level+' · 3D '+(selected.spacePaintEnabled?'ON':'OFF'):'尚未選擇玩家';
   const mailFrom=this.content.querySelector('[data-gm-mail-sender]');if(mailFrom){const sender=targets.find(p=>p.key===(this.gmMailSender||this.self.key));const label=sender?sender.name+' · #'+sender.key.slice(-8):'尚未選擇';if(mailFrom.textContent!==label)mailFrom.textContent=label;}
   const pending=this.gmPlayerActionPending;
   for(const b of select.querySelectorAll('button'))b.disabled=!!pending;
   for(const button of this.content.querySelectorAll('.gm-player-controls [data-gm-action^="player-"]')){
    const action=button.dataset.gmAction;
    if(action.startsWith('player-all-')){button.disabled=!!pending;continue;}
    if(action==='player-kick'){button.disabled=!!pending||!selected||selected.key===this.self.key||!this.players?.some(p=>p.key===selected.key&&p.id&&p.profile?.admin!==true);continue;}
    if(action==='player-mail-artists'){button.disabled=!!pending||!!this.gmMailPending;continue;}
    button.disabled=!!pending||(action==='player-mail-send'&&(this.gmMailPending||selected?.key===(this.gmMailSender||this.self.key)))||(action==='player-prev'?this.gmTargetPage===0:action==='player-next'?this.gmTargetPage>=pages-1:!selected||((action==='player-canvas'||action==='player-monster'||action==='player-mask'||action==='player-boss'||action.startsWith('player-gift-'))&&!selected.online&&selected.persistent===false));
   }
  }
  gmRosterMarkup(search='',filter='all'){
   return `<div class="gm-roster-search"><input data-gm-player-search type="search" placeholder="搜尋玩家名稱或 ID" aria-label="搜尋玩家" value="${escape(search)}"><select data-gm-player-filter aria-label="玩家狀態">${[['all','全部玩家'],['online','在線'],['offline','離線'],['saved','有存檔']].map(([v,label])=>'<option value="'+v+'" '+(v===filter?'selected':'')+'>'+label+'</option>').join('')}</select></div>
    <div id="gm-target-player" data-gm-player role="group" aria-label="指定玩家"></div>
    <div class="gm-roster-nav"><button type="button" data-gm-action="player-prev">上一頁</button><small data-gm-player-count></small><button type="button" data-gm-action="player-next">下一頁</button><button type="button" data-gm-action="refresh">重新整理</button></div>
    <small data-gm-player-detail role="status"></small>`;
  }
  renderShopGift(){
   if(!this.shopGift||!this.isGM())return;
   if(this.content.querySelector('[data-gm-player]')&&this.content.querySelector('[data-gm-gift-back]')){this.refreshGmPlayerTargets();return;}
   const gift=this.shopGift,search=this.content.querySelector('[data-gm-player-search]')?.value||'',filter=this.content.querySelector('[data-gm-player-filter]')?.value||'all';
   this.content.innerHTML=`<section class="gm-player-controls"><button type="button" data-gm-gift-back>返回商品</button><h3>贈送 ${escape(gift.name)} ×${gift.quantity}</h3><small>指定品質與數量已從商店帶入，選擇收件玩家後送出。</small>${this.gmRosterMarkup(search,filter)}<button type="button" data-gm-action="player-gift-item">確認贈送</button><button type="button" data-gm-action="player-all-item">贈送所有人</button><small data-gm-player-status role="status">${escape(this.gmPlayerActionMessage||'')}</small></section>`;
   this.refreshGmPlayerTargets();
  }
  setGmPlayerActionState(pending,message=''){
   this.gmPlayerActionPending=pending;this.gmPlayerActionMessage=message;
   const card=this.content.querySelector('.gm-player-controls');if(!card)return;
   for(const button of card.querySelectorAll('button'))button.disabled=pending;
   const status=card.querySelector('[data-gm-player-status]');if(status)status.textContent=message;
   if(!pending)this.refreshGmPlayerTargets();
  }
  setGmChatHistory(data,append){
   this.gmChatLoading=false;this.gmChatLoaded=true;this.gmChatError='';
   this.gmChatMessages=[...(append?this.gmChatMessages||[]:[]),...(data.messages||[])];this.gmChatCursor=data.next||null;
   if(this.panelName==='gm')this.renderGm();
  }
  setGmChatHistoryError(message){this.gmChatLoading=false;this.gmChatError=String(message);if(this.panelName==='gm')this.renderGm();}
  renderGm(){
    if(!this.isGM()){this.content.textContent='GM only';return;}
    const suspended=this.world?.environment?.spacePaintSuspended===true;
    const mounted=this.content.querySelector('.gm-admin');
    if(mounted&&mounted.dataset.paintSuspended===String(suspended)){
      this.refreshGmControls(mounted);return;
    }
    const openAudio=new Set([...mounted?.querySelectorAll('details[data-gm-audio][open]')||[]].map(node=>node.dataset.gmAudio));
    const selectedTarget=this.gmTargetKey||'',selectedLevel=this.content.querySelector('[data-gm-level]')?.value,selfLevel=this.content.querySelector('[data-gm-self-level]')?.value;
    const targets=this.gmPlayerTargets(),target=targets.find(p=>p.key===selectedTarget),disabled=this.gmPlayerActionPending?'disabled':'';
    const saved=Object.fromEntries(['player-search','player-filter','gift-coins'].map(k=>[k,this.content.querySelector('[data-gm-'+k+']')?.value]));
    const focused=document.activeElement,focusKey=Object.keys(saved).find(k=>focused?.matches('[data-gm-'+k+']')),caret=focusKey&&focused.selectionStart,scroll=this.content.scrollTop;
    this.content.innerHTML=`<section class="gm-admin" data-paint-suspended="${suspended}">
      <section class="gm-admin-group gm-monster-hub" data-gm-group="monsters">
       <h3>${uiLanguage()==='zh-Hant'?'怪物管理':'Monster management'}</h3>
       <div class="gm-monster-shortcuts">
        <button class="gm-review-primary" type="button" data-gm-monster-panel="gm-monster-list">${uiLanguage()==='zh-Hant'?'全部怪物清單':'All monsters'}</button>
        <button class="gm-review-primary gm-respawn-primary" type="button" data-gm-monster-panel="gm-monster-respawn">${uiLanguage()==='zh-Hant'?'野怪／BOSS 重生管理':'Wild / BOSS respawn'}</button>
        <button class="gm-review-primary" type="button" data-gm-action="monster-drawing-reviews">${uiLanguage()==='zh-Hant'?'怪物藝術評語管理':'Monster art critiques'}</button>
        <button class="gm-review-primary" type="button" data-gm-action="monster-catalogue">${uiLanguage()==='zh-Hant'?'怪物圖鑑管理（縮圖）':'Monster catalogue management'}</button>
       </div>
       <details class="gm-monster-secondary">
        <summary>${uiLanguage()==='zh-Hant'?'其他怪物設定（手冊、繪製、補血）':'Other monster settings (guide, drawing, healing)'}</summary>
        <div class="gm-tools"><button type="button" data-gm-action="monster-guild-book">怪物 Guild Book 文字內容</button><button type="button" data-gm-action="paper-enemy">Paper enemy · 繪製敵人</button></div>
      <details class="gm-wild-controls" data-gm-guard-heal-controls>
       <summary>守護怪物 · 補血閃光</summary>
       <label>全服補血顏色 <input type="color" data-gm-guard-heal-color value="${normalizeGuardHealFlashColor(this.world?.guardHealFlashColor)||DEFAULT_GUARD_HEAL_FLASH_COLOR}"></label>
       <button type="button" data-gm-guard-heal-save>儲存補血顏色</button>
       <small data-gm-guard-heal-current role="status">目前顏色：${normalizeGuardHealFlashColor(this.world?.guardHealFlashColor)||DEFAULT_GUARD_HEAL_FLASH_COLOR}</small>
      </details>
       </details>
      </section>
      <section class="gm-admin-group gm-player-controls" data-gm-group="players" aria-label="GM 玩家測試與贈送">
       <h3>${uiLanguage()==='zh-Hant'?'玩家與贈送':'Players & gifts'}</h3>
       <label for="gm-self-level" data-gm-self-level-label>自身等級 · LV ${targets[0].level}</label>
       <div class="gm-player-row"><input id="gm-self-level" data-gm-self-level type="number" inputmode="numeric" min="1" max="999" step="1" value="${escape(selfLevel??targets[0].level)}"><button type="button" data-gm-action="self-level" ${disabled}>調整自身等級</button></div>
       <label for="gm-target-player">指定玩家</label>
       ${this.gmRosterMarkup(saved['player-search']||'',saved['player-filter']||'all')}
       <button type="button" data-gm-action="player-kick" disabled>${uiLanguage()==='zh-Hant'?'踢出指定在線玩家':'Kick selected online player'}</button>
       <div class="gm-player-row"><input data-gm-level aria-label="指定玩家等級" type="number" inputmode="numeric" min="1" max="999" step="1" value="${escape(target?(selectedLevel??target.level):1)}"><button type="button" data-gm-action="player-level" ${disabled}>調整玩家等級</button></div>
       <button class="gm-canvas-gift" type="button" data-gm-action="player-canvas" ${disabled}>贈送翅膀繪卷 ×1</button><button class="gm-canvas-gift" type="button" data-gm-action="player-all-canvas">普發翅膀繪卷 ×1</button>
       <button class="gm-canvas-gift" type="button" data-gm-action="player-monster" ${disabled}>贈送怪物繪卷 ×1</button><button class="gm-canvas-gift" type="button" data-gm-action="player-all-monster">普發怪物繪卷 ×1</button><button class="gm-canvas-gift" type="button" data-gm-action="player-mask" ${disabled}>贈送頭飾繪卷 ×1</button><button class="gm-canvas-gift" type="button" data-gm-action="player-all-mask">普發頭飾繪卷 ×1</button><button class="gm-canvas-gift" type="button" data-gm-action="player-boss" ${disabled}>贈送 BOSS繪卷 ×1</button>
       <small>商店商品請直接在 SHOP 選擇品質與數量後按「贈送」。</small>
       <label>贈送金幣</label><div class="gm-player-row"><input data-gm-gift-coins type="number" inputmode="numeric" min="1" step="1" value="${escape(saved['gift-coins']??'')}" placeholder="金幣數量" aria-label="金幣數量"><button type="button" data-gm-action="player-gift-coins" ${disabled}>贈送金幣</button></div>
${this.world?.environment?.spacePaintSuspended===true?'<small>3D PAINT 暫停使用（全服）</small>':`       <div class="gm-player-row"><button type="button" data-gm-action="player-3d-grant" ${disabled}>開通 3D PAINT</button><button type="button" data-gm-action="player-3d-revoke" ${disabled}>回收 3D PAINT</button></div>
       <button type="button" data-gm-action="player-3d-clear" ${disabled}>移除指定玩家全部 3D 筆跡</button>`}
       <small data-gm-player-status role="status">${escape(this.gmPlayerActionMessage||'可贈送曾登入的玩家（包含離線）。')}</small>
       <h3>玩家私訊</h3><small>寄件人：<span data-gm-mail-sender data-i18n-ignore></span>。先從上方名單選擇寄件人並設定，再選擇收件人。</small>
       <button type="button" data-gm-action="player-mail-from">將指定玩家設為寄件人</button>
       <textarea data-gm-mail-body maxlength="500" rows="3" placeholder="輸入訊息" aria-label="訊息內容"></textarea>
       <button type="button" data-gm-action="player-mail-send">寄送給指定玩家</button>
       <button type="button" data-gm-action="player-mail-artists">以 GM 身分寄送給所有參與藝術家</button><small>包含目前有上傳作品的離線藝術家，每個帳號只寄一封。</small>
      </section>
      <section class="gm-admin-group" data-gm-group="world">
       <h3>${uiLanguage()==='zh-Hant'?'展場、建築與環境':'Exhibition, buildings & environment'}</h3>
       <div class="gm-tools"><button type="button" data-gm-action="artworks">Manage Artworks</button><button type="button" data-gm-action="editor">Artwork & Disc Editor</button><button type="button" data-gm-platform-tool="place" data-gm-platform-kind="house">GM 蓋房子</button><button type="button" data-gm-platform-tool="edit" data-gm-platform-kind="house">GM 編輯房屋</button><button type="button" data-gm-action="bookstore">Build gg bookstore · 建造書店</button><button type="button" data-gm-action="wanted">Wanted List 管理</button><button type="button" data-open-sky-color>星空環境底色</button><button type="button" data-open-terrain-style>草地／地板／迷霧／圓盤顏色</button></div>

      </section>
      <section class="gm-admin-group" data-gm-group="equipment">
       <h3>${uiLanguage()==='zh-Hant'?'物品、繪圖與商店':'Items, drawing & shop'}</h3>
       <div class="gm-tools"><button type="button" data-gm-action="wing-painter">畫翅膀／上架翅膀</button><button type="button" data-gm-action="wing-player-preview">測試玩家已開通的繪圖介面</button><button type="button" data-gm-action="wing-manage">翅膀上架管理／下架</button><button type="button" data-open-shop-prices>商品售價／裝備數值編輯</button></div>

      </section>
      <section class="gm-admin-group" data-gm-group="ui">
       <h3>${uiLanguage()==='zh-Hant'?'登入與介面設定':'Entry & interface'}</h3>
       <div class="gm-tools"><button type="button" data-gm-action="entry-settings">登入／Loading／操作說明</button><button type="button" data-gm-action="chat-position-edit">調整全服 CHAT 預設位置</button><button type="button" data-gm-action="chat-position-save">儲存目前 CHAT 位置為全服預設</button><button type="button" data-gm-action="control-layout-edit">調整全服方向鍵／A／跳躍／補品三格</button></div>
      <h3>全服操作提示</h3>
      <p>直接在遊戲畫面拖曳提示框位置、右下角調整大小，拖曳透明度滑桿後儲存；手機與電腦皆可同步。</p>
      <button type="button" data-gm-action="operation-prompt-edit">編輯操作提示位置／尺寸／透明度</button>

      </section>
      <section class="gm-admin-group" data-gm-group="audio">
       <h3>${uiLanguage()==='zh-Hant'?'音樂與音效':'Music & sound'}</h3>
       <h3>GM 背景音樂（MP3）</h3><p>上傳後取代所有玩家的背景音樂，循環播放。支援最大 7.5 MB。</p><label>選擇背景 MP3<input data-gm-music-file type="file" accept=".mp3,audio/mpeg"></label><small data-gm-music-status>${this.world?.musicVersion?'已上傳 · '+escape(new Date(this.world.musicVersion).toLocaleString('zh-TW')):'尚未上傳專用背景音樂，使用預設曲目'}</small><h3>全服音效控制（GM）</h3><p>調整後放開滑桿即同步所有玩家。100% 為預設值。</p>
      <details data-gm-audio="sound"><summary>音效類型與背景音樂</summary></details>
      <details data-gm-audio="weapon"><summary>每把武器的獨立音量</summary></details>

      </section>
      <section class="gm-admin-group" data-gm-group="monitor">
       <h3>${uiLanguage()==='zh-Hant'?'玩家與聊天紀錄':'Player & chat records'}</h3>
       <div class="gm-tools"><button type="button" data-gm-action="refresh" data-gm-presence-refresh>${this.gmPresenceLoading?'讀取中…':'重新整理紀錄'}</button></div>
      <h3 data-gm-online-heading>目前在線（0）</h3>
      <div class="gm-presence-live"></div>
      <h3>玩家上下線紀錄</h3>
      <p>以伺服器時間記錄登入及離線，顯示最近 200 筆；斷線重連的 45 秒寬限期不視為離線。</p>
      <p role="alert" data-gm-presence-error hidden></p>
      <div class="gm-presence-list" role="log" data-gm-presence-log></div>
      <h3>GM 聊天歷史紀錄</h3>
      <div class="gm-tools"><button type="button" data-gm-action="gm-chat-refresh" ${this.gmChatLoading?'disabled':''}>讀取／重新整理聊天紀錄</button><button type="button" data-gm-action="gm-chat-older" ${!this.gmChatCursor||this.gmChatLoading?'disabled':''}>載入更早紀錄</button></div>
      <p role="alert" data-gm-chat-error hidden></p>
      <div class="gm-presence-list" role="log" data-gm-chat-log style="max-height:320px;overflow:auto;overflow-wrap:anywhere"></div>

      </section>
      <section class="gm-admin-group" data-gm-group="diagnostics">
       <h3>${uiLanguage()==='zh-Hant'?'測試、診斷與 GM 個人設定':'Testing, diagnostics & GM settings'}</h3>
       <div class="gm-tools"><button type="button" data-gm-action="copy-runtime">複製目前效能診斷</button><button type="button" data-gm-action="spectator-test">${this.self.gmSpectatorPreview?'結束測試／返回 GM':'以觀眾模式遊玩（實際測試）'}</button><button type="button" data-gm-action="mobile-preview">切換手機版畫面預覽（直式 9:16）</button><button type="button" data-gm-action="help" aria-label="GM instructions and shortcuts">！ GM 說明與快捷鍵</button></div>
      <h3>GM 個人設定</h3>
       <label style="display:flex;gap:10px;align-items:center"><input data-gm-invincible type="checkbox" ${this.world?.profile?.gmInvincible!==false?'checked':''}>自身無敵（可關閉以接受正常傷害）</label>
       <label style="display:grid;grid-template-columns:7em 1fr 4em;align-items:center;gap:8px">合成成功率
         <input data-gm-fusion-chance type="range" min="0" max="100" step="1" value="${Math.round((this.world?.profile?.gmFusionChance??1)*100)}">
         <output>${Math.round((this.world?.profile?.gmFusionChance??1)*100)}%</output>
       </label><small>僅影響 GM 自己的合成；其他玩家每次嘗試 50% / 25% / 12.5% 依次減半。失敗消耗素材。</small>
      <p><strong>GM 指令：</strong><code>/enemy+1</code> 單次召喚測試 Art Master · <code>/recoverposition</code> 找回座標 -100 的作品 · <code>/reset building</code> 復原房屋（保留塗鴉） · <code>/clean graffic</code> 清除塗鴉 · <code>/reset message</code> 清空留言 · <code>/reset</code> 清空玩家作品 · <code>/recovery</code> 還原藝術品</p>

      </section>
      <section class="gm-admin-group" data-gm-group="maintenance">
       <h3>${uiLanguage()==='zh-Hant'?'全服維護（請謹慎操作）':'World maintenance (use with care)'}</h3>
       <div class="gm-tools"><button type="button" data-gm-action="reset-buildings">/reset building · 復原所有房屋（保留塗鴉）</button><button type="button" data-gm-action="clean-graffiti">/clean graffic · 永久清除牆面塗鴉</button><button type="button" data-gm-action="reset-messages">/reset message · 清空留言</button></div>

      </section>
    </section>`;
    this.content.querySelector('[data-gm-player-filter]').value=saved['player-filter']||'all';
    const admin=this.content.querySelector('.gm-admin');
    for(const details of admin.querySelectorAll('details[data-gm-audio]')){
      details.addEventListener('toggle',()=>{if(details.isConnected&&details.open)this.mountGmAudio(details);});
      if(openAudio.has(details.dataset.gmAudio)){details.open=true;this.mountGmAudio(details);}
    }
    this.refreshGmControls(admin,targets);
    if(focusKey){const next=this.content.querySelector('[data-gm-'+focusKey+']');next?.focus({preventScroll:true});if(typeof caret==='number'&&next?.setSelectionRange)try{next.setSelectionRange(caret,caret);}catch{}}
    this.content.scrollTop=scroll;
  }
  renderGmMonsterPanel(){
    if(!this.isGM()||this.self?.gmSpectatorPreview){this.content.replaceChildren();return;}
    const list=this.panelName==='gm-monster-list',zh=uiLanguage()==='zh-Hant';
    if(this.content.querySelector(list?'[data-gm-monster-records]':'[data-gm-wild-controls]')){this.refreshGmWildMonsters();return;}
    this.content.innerHTML=`<section class="gm-monster-manager">
      <nav class="gm-monster-nav" aria-label="${zh?'怪物管理':'Monster management'}">
       <button type="button" data-gm-monster-panel="gm">${zh?'返回 GM':'Back to GM'}</button>
       <button type="button" data-gm-monster-panel="gm-monster-list" ${list?'aria-current="page" disabled':''}>${zh?'全部怪物清單':'All monsters'}</button>
       <button type="button" data-gm-monster-panel="gm-monster-respawn" ${!list?'aria-current="page" disabled':''}>${zh?'重生管理':'Respawn management'}</button>
      </nav>
      ${list?`<section data-gm-monster-records>
       <p>${uiLanguage()==='zh-Hant'?'可修改骨架、永久刪除指定怪物（含背包守護怪物）。永久刪除與收回不同，不可復原；共用圖檔在其他怪物仍使用時會保留。':'Edit the skeleton or permanently delete a specific monster, including guardians in bags. Deletion is irreversible, unlike recall. Shared images remain while other monsters use them.'}</p>
       <div class="gm-tools"><input data-gm-monster-search type="search" maxlength="100" placeholder="${uiLanguage()==='zh-Hant'?'怪物／玩家名稱或 ID':'Monster / player name or ID'}" value="${escape(this.gmMonsterAdminQuery||'')}"><button type="button" data-gm-monster-search-submit>${uiLanguage()==='zh-Hant'?'搜尋／重新整理':'Find / refresh'}</button></div>
       <p role="status" data-gm-monster-admin-status></p><div class="gm-presence-list" data-gm-monster-admin-list></div><div class="gm-tools"><button type="button" data-gm-monster-admin-prev>${uiLanguage()==='zh-Hant'?'上一頁':'Previous'}</button><button type="button" data-gm-monster-admin-next>${uiLanguage()==='zh-Hant'?'下一頁':'Next'}</button></div>
      </section>`:`<section class="gm-wild-controls" data-gm-wild-controls>
       <p>每隻怪物可獨立設定重生秒數。取消勾選並儲存後，下次不再生成；按「立即收回」則立刻離場，保留原始設計。</p>
       <label>BOSS 生命值倍率（以同等級野生怪物為基準）<input type="number" min="1" max="100" step="any" data-gm-boss-hp value="${Number(this.world?.profile?.bossHpMultiplier)||3}"></label><button type="button" data-gm-boss-hp-save>儲存 BOSS 生命倍率</button><small data-gm-boss-hp-current>目前倍率：${Number(this.world?.profile?.bossHpMultiplier)||3}×</small><small data-gm-wild-action-status role="status" aria-live="polite"></small>
       <div class="gm-presence-list" data-gm-wild-list></div>
       <small data-gm-wild-empty hidden>目前沒有手繪野生怪物。</small>
       <details class="gm-monster-secondary"><summary>舊版手繪怪物歸還／歷史原件</summary>
       <p>可歸還有完整原始資料的舊版怪物（含仍有紀錄的已倒下怪物）。伺服器會核對原始創作者；不會用同名怪物或重新生成的資料代替。</p>
       <label>舊版手繪怪物<select data-gm-return-monster></select></label>
       <label>原創作者的完整名稱<input data-gm-return-owner type="text" maxlength="64" autocomplete="off"></label>
       <button type="button" data-gm-return-monster-submit>歸還至創作者背包</button><button type="button" data-gm-legacy-wild-recall>立即收回所選舊版野生怪物</button>
       <hr><h4>已核對的歷史原件</h4>
       <p>僅顯示已備妥歷史原件的個案，不會產生同名複製品。</p>
       <div data-gm-staged-guard-list></div></details>
      </section>`}
    </section>`;
    this.content.scrollTop=0;
    this.refreshGmWildMonsters();
  }
  refreshGmStagedGuards(controls){
    const list=controls.querySelector('[data-gm-staged-guard-list]'),items=this.gmLegacyGuardRecovery||[];
    if(!list)return;
    const labels={ready:'可歸還',restored:'已歸還',unverified:'原始歸屬未核對',conflict:'已有紀錄，無法重複歸還',unavailable:'暫不可歸還'};
    const signature=JSON.stringify([items,!!this.gmStagedGuardPending]);if(list.dataset.signature===signature)return;
    list.innerHTML=items.length?items.map(row=>`<article class="gm-presence-row"><strong>${escape(row.name)} · Lv ${escape(row.level)} · ${escape(row.ownerName||'原創作者未核對')}</strong><small>${escape(labels[row.status]||'暫不可歸還')} · #${escape(String(row.id).slice(-8))}</small>${row.status==='ready'?'<button type="button" data-gm-staged-guard-return="'+escape(row.id)+'" '+(this.gmStagedGuardPending?'disabled':'')+'>歸還原件</button>':''}</article>`).join(''):'<small>目前沒有備妥的歷史原件。</small>';
    list.dataset.signature=signature;
  }
  setGmWildActionState(pending,message='',error=false,id=this.gmWildActionId){
    this.gmWildActionId=id;
    this.gmWildActionPending=pending;
    this.gmWildActionMessage=message;
    this.gmWildActionError=error;
    this.refreshGmWildMonsters();
  }
  refreshGmWildMonsters(){
    if(!this.isGM()||this.self?.gmSpectatorPreview)return;
    this.refreshGmMonsterAdmin();
    const controls=this.content.querySelector('[data-gm-wild-controls]');if(!controls)return;
    this.refreshGmStagedGuards(controls);
    const pending=!!this.gmWildActionPending,statusNode=controls.querySelector('[data-gm-wild-action-status]');
    if(statusNode){const message=this.gmMonsterAdminError||(this.gmMonsterAdminPending?(uiLanguage()==='zh-Hant'?'讀取／儲存中…':'Loading / saving…'):this.gmWildActionMessage||'');if(statusNode.textContent!==message)statusNode.textContent=message;statusNode.hidden=!message;statusNode.classList.toggle('gm-wild-error',!!this.gmMonsterAdminError||!!this.gmWildActionError);}
    const authoritative=this.world?.profile;
    const receipt=this.gmWildControlReceipt;
    const profile=receipt&&receipt.revision>(this.world?.revision??-1)?{...authoritative,...receipt.controls}:authoritative;
    if(receipt&&receipt.revision<=(this.world?.revision??-1))this.gmWildControlReceipt=null;
    const mult=Number(profile?.bossHpMultiplier)||3,field=controls.querySelector('[data-gm-boss-hp]');
    const saveMult=controls.querySelector('[data-gm-boss-hp-save]');
    if(saveMult&&saveMult.disabled!==pending)saveMult.disabled=pending;
    if(field&&document.activeElement!==field&&(field.dataset.previous===undefined||field.value===field.dataset.previous))field.value=String(mult);
    if(field)field.dataset.previous=String(mult);
    const multLabel=controls.querySelector('[data-gm-boss-hp-current]');if(multLabel&&multLabel.textContent!=='目前倍率：'+mult+'×')multLabel.textContent='目前倍率：'+mult+'×';
    const legacy=(this.world?.monsters||[]).filter(m=>(m.active&&m.hp>0||m.active===false&&(m.hp<=0&&Number.isFinite(m.defeatedAt)&&m.defeatedAt>0||m.hp>0&&m.wild&&Number.isFinite(m.recalledAt)&&m.recalledAt>0))&&m.drawn===true&&!m.wildSpawnId);
    const select=controls.querySelector('[data-gm-return-monster]'),signature=JSON.stringify(legacy.map(m=>[m.id,m.name,m.level,m.active]));
    if(select.dataset.signature!==signature){
     const before=select.value;
     select.innerHTML='<option value="">'+(legacy.length?'選擇原始怪物':'沒有可驗證的原始怪物資料')+'</option>'+legacy.map(m=>`<option value="${escape(m.id)}">${escape(m.name||'未命名怪物')} · Lv ${escape(m.level||1)} · ${m.active?'場上':m.recalledAt?'已收回':'已倒下'} · #${escape(String(m.id).slice(-8))}</option>`).join('');
     if(legacy.some(m=>m.id===before))select.value=before;
     select.dataset.signature=signature;
    }
    const list=controls.querySelector('[data-gm-wild-list]'),rows=profile?.wildMonsterSpawns||[];
    controls.querySelector('[data-gm-wild-empty]').hidden=rows.length>0;
    const retained=new Map([...list.children].map(row=>[row.dataset.gmWildId,row]));
    for(const data of rows){
      const id=String(data.id),seconds=wildRespawnSeconds(data),enabled=data.enabled!==false;
      let row=retained.get(id);retained.delete(id);
      if(!row){
        row=document.createElement('article');row.dataset.gmWildId=id;row.className='gm-presence-row';
        row.innerHTML=`<strong data-gm-wild-name data-i18n-ignore></strong><small data-gm-wild-status></small><label>重生間隔（秒）<input type="number" inputmode="numeric" min="10" max="86400" step="1" required data-gm-wild-seconds></label><label><input type="checkbox" data-gm-wild-enabled>允許重生</label><div class="gm-tools"><button type="button" data-gm-wild-save>儲存設定</button><button type="button" data-gm-wild-respawn>立刻復活</button><button type="button" data-gm-wild-recall>立即收回</button><button type="button" data-gm-wild-rig>${uiLanguage()==='zh-Hant'?'編輯骨架':'Edit skeleton'}</button><button type="button" data-gm-boss-loot hidden>${uiLanguage()==='zh-Hant'?'設定 BOSS（當期／掉落物）':'BOSS settings'}</button><button type="button" data-gm-wild-delete>${uiLanguage()==='zh-Hant'?'永久刪除':'Delete permanently'}</button></div><small data-gm-wild-hint></small>`;
        row.querySelector('[data-gm-wild-enabled]').addEventListener('change',()=>this.refreshGmWildMonsters());
        list.append(row);
      }
      const {name,active,nextSpawnAt}=data,heading=row.querySelector('[data-gm-wild-name]'),status=row.querySelector('[data-gm-wild-status]');
      const label=(data.boss?'BOSS · ':'')+String(name||'未命名怪物')+(data.artistName?' · '+artistCredit(data):''),state=active&&!enabled?'在地圖上（已停用重生）':!enabled?'停用重生':active?'在地圖上':nextSpawnAt>0?'預定重生：'+gmDate(nextSpawnAt):'等待生成';
      if(heading.textContent!==label)heading.textContent=label;if(status.textContent!==state)status.textContent=state;
      const interval=row.querySelector('[data-gm-wild-seconds]'),toggle=row.querySelector('[data-gm-wild-enabled]');
      if(row.gmWildSeconds===undefined||interval.value===String(row.gmWildSeconds)&&document.activeElement!==interval)interval.value=String(seconds);
      if(row.gmWildEnabled===undefined||toggle.checked===row.gmWildEnabled)toggle.checked=enabled;
      row.gmWildSeconds=seconds;row.gmWildEnabled=enabled;
      const loot=row.querySelector('[data-gm-boss-loot]');if(loot){loot.hidden=!data.boss;loot.disabled=pending||!!this.gmMonsterAdminPending;}
      const disabledByState=[['[data-gm-wild-save]',pending],['[data-gm-wild-respawn]',pending||!enabled||!toggle.checked||!!active],['[data-gm-wild-recall]',pending||!enabled&&!active],['[data-gm-wild-rig]',pending||!!this.gmMonsterAdminPending],['[data-gm-wild-delete]',pending||!!this.gmMonsterAdminPending]];
      for(const [selector,disabled] of disabledByState){const b=row.querySelector(selector);if(b.disabled!==disabled)b.disabled=disabled;}
      const hint=row.querySelector('[data-gm-wild-hint]'),hintText=active?'怪物已在地圖上；可立即收回。':!enabled?'已停止重生；先勾選「允許重生」並儲存，再按立刻復活。':!toggle.checked?'尚未儲存停用設定。':'可立刻復活。';
      const text=this.gmWildActionId===id&&this.gmWildActionMessage?this.gmWildActionMessage+' · '+hintText:hintText;
      if(hint.textContent!==text)hint.textContent=text;
    }
    for(const row of retained.values())row.remove();
  }
  refreshGmMonsterAdmin(controls=this.content.querySelector('[data-gm-monster-records]')){
    const list=controls?.querySelector('[data-gm-monster-admin-list]');if(!list)return;
    const zh=uiLanguage()==='zh-Hant',data=this.gmMonsterAdminData,status=controls.querySelector('[data-gm-monster-admin-status]');
    const pending=!!this.gmMonsterAdminPending||!!this.gmWildActionPending;
    controls.querySelector('[data-gm-monster-search-submit]').disabled=pending;
    controls.querySelector('[data-gm-monster-admin-prev]').disabled=pending||!(data?.page>0);
    controls.querySelector('[data-gm-monster-admin-next]').disabled=pending||!data?.more;
    const message=this.gmMonsterAdminError||(pending?(zh?'讀取／儲存中…':'Loading / saving…'):data?(zh?'共 '+data.total+' 筆':'Total '+data.total):zh?'按搜尋／重新整理載入資料。':'Choose Find / refresh to load records.');
    if(status.textContent!==message)status.textContent=message;
    const signature=JSON.stringify([data?.items||[],pending,zh]);
    if(list.dataset.signature===signature)return;
    list.replaceChildren();
    for(const record of data?.items||[]){
      const row=document.createElement('article');row.className='gm-presence-row';row.dataset.monsterAdminId=record.id;row.dataset.monsterAdminKind=record.kind;
      const title=document.createElement('strong'),small=document.createElement('small'),tools=document.createElement('div');tools.className='gm-tools';
      title.textContent=(record.boss?'BOSS · ':'')+(record.name||(zh?'未命名怪物':'Unnamed monster'))+' · Lv '+record.level;
      title.setAttribute('data-i18n-ignore','');small.textContent=(record.artistName?artistCredit(record)+' · ':'')+(record.ownerName?record.ownerName+' · ':'')+(record.kind==='guard'?(zh?'守護怪物':'Guardian'):record.kind==='legacy'?(zh?'舊版怪物':'Legacy monster'):(zh?'野生怪物':'Wild monster'))+' · '+(record.active?(zh?'場上':'Active'):(zh?'未召喚／已收回':'Stored / recalled'))+' · #'+String(record.id).slice(-8);
      for(const [key,label] of [['gm-monster-rig',zh?'編輯骨架':'Edit skeleton'],['gm-monster-delete',zh?'永久刪除':'Delete permanently']]){const b=document.createElement('button');b.type='button';b.setAttribute('data-'+key,'');b.textContent=label;b.disabled=pending;tools.append(b);}
      row.append(title,small,tools);list.append(row);
    }
    list.dataset.signature=signature;
  }
  mountGmAudio(details){
    if(details.dataset.mounted==='true')return;
    const volumes=this.world?.audioSettings||{};
    const slider=(key,label)=>{const value=Math.max(0,Math.min(2,Number(volumes[key]??1)));return `<label style="display:grid;grid-template-columns:minmax(90px,1fr) minmax(80px,2fr) 3em;align-items:center;gap:10px;padding:3px 0"><span>${escape(label)}</span><input data-gm-volume="${escape(key)}" type="range" min="0" max="2" step=".05" value="${value}" aria-label="${escape(label)}"><output>${Math.round(value*100)}%</output></label>`;};
    const html=details.dataset.gmAudio==='sound'?['master','music',...Object.keys(SOUND_PROFILES)].map(key=>slider(key,key==='master'?'總音量':key==='music'?'背景音樂':key)).join(''):ITEMS.filter(item=>item.slot==='weapon').map(item=>slider('weapon-'+item.id,item.name||item.id)).join('');
    details.insertAdjacentHTML('beforeend',html);details.dataset.mounted='true';
  }
  refreshGmControls(admin,targets=null){
    const data=this.gmPresenceData,online=data?.online||this.players||[],events=data?.events||[];
    const date=gmDate;
    const node=selector=>admin.querySelector(selector);
    const text=(selector,value)=>{const el=node(selector);if(el&&el.textContent!==value)el.textContent=value;};
    const error=(selector,value)=>{const el=node(selector);if(el){if(el.textContent!==value)el.textContent=value;el.hidden=!value;}};
    // Update only a changed section, never replace the whole GM panel for
    // request start, response, chat page or authoritative settings.
    const markup=(selector,rows,fields,empty,render)=>{
      const el=node(selector);if(!el)return;
      const previous=el.gmRows;
      if(previous&&previous.length===rows.length&&(rows.length?previous===rows||rows.every((r,i)=>fields.every(k=>r[k]===previous[i][k])):el.gmEmpty===empty))return;
      const scroll=el.scrollTop;el.innerHTML=rows.length?rows.map(render).join(''):empty;el.gmRows=rows;el.gmEmpty=empty;el.scrollTop=scroll;
    };
    targets??=this.gmPlayerTargets();
    text('[data-gm-self-level-label]','自身等級 · LV '+targets[0].level);
    text('[data-gm-action="spectator-test"]',this.self.gmSpectatorPreview?'結束測試／返回 GM':'以觀眾模式遊玩（實際測試）');
    text('[data-gm-presence-refresh]',this.gmPresenceLoading?'讀取中…':'重新整理紀錄');
    text('[data-gm-online-heading]','目前在線（'+online.length+'）');
    text('[data-gm-music-status]',this.world?.musicVersion?'已上傳 · '+new Date(this.world.musicVersion).toLocaleString('zh-TW'):'尚未上傳專用背景音樂，使用預設曲目');
    error('[data-gm-chat-error]',this.gmChatError||'');error('[data-gm-presence-error]',this.gmPresenceError||'');
    const refresh=node('[data-gm-action="gm-chat-refresh"]'),older=node('[data-gm-action="gm-chat-older"]');
    if(refresh)refresh.disabled=!!this.gmChatLoading;if(older)older.disabled=!this.gmChatCursor||!!this.gmChatLoading;
    const invincible=node('[data-gm-invincible]');if(invincible)invincible.checked=this.world?.profile?.gmInvincible!==false;
    const chance=node('[data-gm-fusion-chance]');if(chance&&document.activeElement!==chance){const value=Math.round((this.world?.profile?.gmFusionChance??1)*100);chance.value=String(value);chance.nextElementSibling.value=value+'%';}
    const volumes=this.world?.audioSettings||{};
    for(const el of admin.querySelectorAll('[data-gm-volume]'))if(document.activeElement!==el){const value=Math.max(0,Math.min(2,Number(volumes[el.dataset.gmVolume]??1)));if(Number(el.value)!==value){el.value=String(value);el.nextElementSibling.value=Math.round(value*100)+'%';}}
    markup('.gm-presence-live',online,['name','role'],'<small>目前沒有在線玩家</small>',p=>`<span>${escape(p.name)} · ${p.role==='fighter'?'玩家':'觀眾'}</span>`);
    markup('[data-gm-presence-log]',events,['name','event','role','time'],this.gmPresenceLoading?'<p>正在取得紀錄…</p>':'<p>目前沒有可顯示的上下線紀錄。</p>',e=>`<div class="gm-presence-row"><strong>${escape(e.name)} · ${e.event==='online'?'上線':'下線'} · ${e.role==='fighter'?'玩家':'觀眾'}</strong><time>${escape(date(e.time))}</time></div>`);
    markup('[data-gm-chat-log]',this.gmChatMessages||[],['name','text','time'],this.gmChatLoaded?'<small>沒有聊天紀錄。</small>':'<small>點擊讀取歷史紀錄。</small>',m=>`<div class="gm-presence-row"><strong>${escape(m.name)} · ${escape(m.text)}</strong><time>${escape(date(m.time))}</time></div>`);
    const status=node('[data-gm-player-status]');if(status&&this.gmPlayerActionMessage)status.textContent=this.gmPlayerActionMessage;
    const selfAction=node('[data-gm-action="self-level"]');if(selfAction)selfAction.disabled=!!this.gmPlayerActionPending;
    this.refreshGmPlayerTargets(targets);
  }
  renderSave(){
    if(this.authMode==='firebase'){
      this.content.innerHTML='<h3>帳號進度自動儲存</h3><p>使用 Firebase Google 登入時，裝備、翅膀、等級、背包與遊戲進度都儲存在伺服器。下次使用相同帳號登入即可恢復，無需 Memory Code。</p>';
      return;
    }
    const code=this.saveCode||this.self?.saveCode||'';this.content.innerHTML=`<h3>MEMORY CODE</h3><p>將目前的等級、裝備、背包與遊戲進度儲存至伺服器。重新進入遊戲時，在 Memorycode 欄位輸入代碼恢復。</p><label for="save-code-output">存檔代碼<input id="save-code-output" readonly autocomplete="off" spellcheck="false" class="panel-input" value="${escape(code)}" placeholder="尚未產生代碼"></label><button type="button" class="panel-button" data-save-code>產生／重新取得代碼</button><button type="button" class="panel-button" data-copy-save-code ${code?'':'disabled'}>複製存檔代碼</button><p>請妥善保管代碼。擁有代碼的人可能存取你的存檔。</p>`;}
  showSaveCode(code){this.saveCode=String(code||'');this.openPanel('save');this.content.querySelector('#save-code-output')?.select();}
  renderBag(profile){renderOriginalBag(this,profile);}
  refreshBagAfterAction(){
   // HTTP action and WebSocket world revisions can describe the same change.
   if(this.panelSignature!==inventoryPanelSignature(this.world?.profile,this.panelName)||!this.content.querySelector('.original-bag')){this.renderPanel();return;}
   const status=this.content.querySelector('[data-inventory-error]');
   if(status){const message=this.inventoryActionError||this.inventoryActionNotice||'';if(status.textContent!==message)status.textContent=message;status.hidden=!message;}
  }
  renderShop(profile){
    if(this.shopGift&&this.panelName==='shop'&&this.isGM()){this.renderShopGift();return;}
    this.shopPriceSignature=JSON.stringify([this.world?.shopPrices||{},this.world?.equipmentTuning||{},this.world?.delistedShopItems||{},this.world?.removedShopAssets||{}]);
    const editing=this.panelName==='shop-prices'&&!!(profile.admin||this.isGM()),prices=this.world?.shopPrices||{};
    const tab=(editing&&this.shopTab==='artist')||['owned','armor'].includes(this.shopTab)?'head':this.shopTab||'head',weaponTabs=['near','mid','far','mystery'],weaponActive=weaponTabs.includes(tab),tabs={
     weapons:'Weapons',
     near:'Near',mid:'Mid',far:'Far',mystery:'Mystery Weapons',
     comfort:'Comfort for the Soul',shield:'Shields',head:'Headwear',
     outfit:'Outfits',wings:'Wings',artist:'ARTIST STUFF'};
    const artist=!editing&&tab==='artist';
    // One card per family: the shop has five qualities, not five separate
    // native weapon IDs each with a second set of grades.
    const groups=artist?(this.world?.customWings||[]).filter(isArtistListing).sort((a,b)=>(b.artistListing.updatedAt||0)-(a.artistListing.updatedAt||0)).map(item=>({key:item.id,base:item,variants:[item]})):editing?shopWeaponGroups([...new Map([...SHOP_ITEMS,...ITEMS.filter(i=>['weapon','head','outfit','shield','wings','consumable'].includes(i.slot)),...(this.world?.customWings||[])].filter(i=>!i.retired&&!isRemovedShopAsset(this.world,i.id)).map(i=>[i.id,i])).values()]):shopWeaponGroups(SHOP_ITEMS.filter(i=>isOfficialShopItem(i)&&!Object.hasOwn(this.world?.delistedShopItems||{},i.id)));
    if(artist&&this.guardMarket)for(const item of this.guardMarket.items)groups.push({key:item.id,base:item,variants:[item]});
    const ownedIndicesFor=variant=>(profile.inventory||[]).flatMap((id,index)=>{
     if(id!==variant.id)return [];
     if(!variant.shopTier)return [index];
     const row=profile.inventoryInstances?.[index],base=itemById(id);
     const tier=profile.fusionByInstance?.[row?.uid]?.shopTier??row?.shopTier??
       (base?.exotic?Math.min(5,base.tier):base?.tier);
     return Number(tier)===variant.shopTier?[index]:[];
    });
    const visible=groups.filter(group=>{
     const base=group.base;
     if(artist)return true;
     if(tab==='mystery')return base.mysteryWeapon;
     if(['near','mid','far'].includes(tab))return base.slot==='weapon'&&!base.mysteryWeapon&&weaponRangeClass(base)===tab;
     return base.slot===tab||(tab==='comfort'&&base.slot==='consumable');
    });
    this.shopVariantChoice??={};this.shopQuantities??={};
    const scroll=this.content.querySelector('.shop-grid')?.scrollTop||0;
    const chosen=visible.find(g=>g.key===this.shopSelectedKey);
    const cards=(chosen?[chosen]:[]).map(group=>{
     const {key,variants}=group;
     const selected=variants.find(v=>String(v.shopTier??v.id)===this.shopVariantChoice[key])||
       variants.find(v=>v.shopTier===3)||variants[0];
     if(artist&&selected.token){
      const price=selected.artistListing.price,affordable=Number(profile.admin?profile.artistMarketWallet:profile.wallet)>=price;
      const wait=selected.readyAt>Date.now()?' · 冷卻至 '+new Date(selected.readyAt).toLocaleTimeString():'';
      return `<article class="guard-offer"><strong>${escape(selected.name)} · Lv ${selected.level}</strong>${guardThumbnail(selected.media,256)}<div data-guard-stats></div><small data-i18n-ignore>${uiLanguage()==='zh-Hant'?'賣家：':'Seller: '}${escape(selected.artistListing.seller)}${escape(wait)}</small><div class="shop-purchase"><button type="button" data-artist-buy="${escape(selected.id)}" data-guard-token="${escape(selected.token)}" data-artist-price="${price}" ${selected.own||!affordable||this.artistMarketPending?'disabled':''}>${selected.own?'YOUR WORK':!affordable?'NOT ENOUGH COINS':'BUY'} · ${price} COINS</button></div></article>`;
     }
     const ownedIndices=ownedIndicesFor(selected),ownedCount=ownedIndices.length;
     const equippedUid=profile.equippedInstanceIds?.[selected.slot];
     const equippedInstance=profile.inventoryInstances?.find(row=>row.uid===equippedUid);
     const equippedTier=profile.fusionByInstance?.[equippedUid]?.shopTier??equippedInstance?.shopTier??
       itemById(selected.id)?.tier;
     const selectedEquipped=profile.equipment?.[selected.slot]===selected.id&&
       (!selected.shopTier||Number(equippedTier)===selected.shopTier);
     if(artist){
      const price=selected.artistListing.price,own=artistOwner(selected)===profile.key,owned=ownedCount>0,affordable=Number(profile.admin?profile.artistMarketWallet:profile.wallet)>=price,room=(profile.inventory?.length||0)<inventoryCapacity(profile);
      const label=own?'YOUR WORK':owned?'ALREADY OWNED':!room?'BAG FULL':!affordable?'NOT ENOUGH COINS':'BUY ×1 · '+price.toLocaleString('en-US')+' COINS';
      return itemCard(selected,`<div class="shop-purchase"><small data-i18n-ignore>${uiLanguage()==='zh-Hant'?'賣家：':'Seller: '}${escape(selected.artistListing.seller)}</small><div class="shop-unit-price">UNIT PRICE · ${price.toLocaleString('en-US')} COINS</div><button type="button" data-artist-buy="${escape(selected.id)}" data-artist-price="${price}" ${own||owned||!room||!affordable||this.artistMarketPending?'disabled':''}>${label}</button></div>`);
     }
     const quantity=this.shopQuantities[key]??1;
     const valid=Number.isSafeInteger(quantity)&&quantity>=1&&quantity<=99;
     const price=shopPrice(selected,prices),total=valid?price*quantity:0;
     const affordable=profile.admin||this.isGM()||Number(profile.wallet)>=total;
     const room=(profile.inventory?.length||0)+quantity<=inventoryCapacity(this.isGM()?{...profile,admin:true}:profile);
     const outfitCollection=shopOutfitCollection(selected);
     const familyName=outfitCollection||(selected.slot==='weapon'&&!selected.exotic?
       selected.name.replace(/^(?:Seed|Dawn|Radiant|Celestial|Eternal)\s+/,''):group.base.name);
     const selection=variants.length>1?`<label class="shop-quality-picker">${outfitCollection?'OUTFIT VARIANT / PRICE':'WEAPON QUALITY / PRICE'}
       <select data-shop-variant="${escape(key)}" aria-label="Choose variant for ${escape(familyName)}">
       ${variants.map(v=>{
        const grade=v.slot==='weapon'&&v.shopTier?SHOP_WEAPON_GRADES[v.shopTier-1]:null;
        const value=String(v.shopTier??v.id),current=String(selected.shopTier??selected.id);
        return `<option value="${escape(value)}" ${value===current?'selected':''}>${escape(grade?.label||v.name)} · ${escape((grade?.rarity||v.rarity||'common').toUpperCase())} — ${shopPrice(v,prices).toLocaleString('en-US')} Coins</option>`;
       }).join('')}
       </select></label>`:'';
     const actions=`<div class="shop-purchase"><div class="shop-unit-price">UNIT PRICE · ${price.toLocaleString('en-US')} COINS</div>
       <label class="shop-quantity-label">QUANTITY
         <input type="number" min="1" max="99" step="1" inputmode="numeric"
          data-shop-quantity="${escape(key)}" value="${escape(quantity)}" aria-label="Purchase quantity for ${escape(familyName)}">
       </label>
       <output data-buy-total>${!valid?'QUANTITY 1–99':!room?'BAG FULL · '+inventoryCapacity(profile)+' MAX':'TOTAL · '+total.toLocaleString('en-US')+' COINS'}</output>
       <button type="button" data-buy="${escape(selected.id)}" ${selected.shopTier?`data-shop-tier="${selected.shopTier}"`:''} ${valid&&!affordable&&room?'data-coin-error':''} ${!valid||!affordable||!room?'disabled':''}>${!room&&valid?'BAG FULL':!affordable&&valid?'NOT ENOUGH COINS':`BUY ×${valid?quantity:1} · ${total.toLocaleString('en-US')} COINS`}</button>
       ${this.isGM()&&!this.self.gmSpectatorPreview?`<button type="button" data-shop-gift="${escape(selected.id)}" ${selected.shopTier?`data-shop-tier="${selected.shopTier}"`:''}>贈送</button>`:''}
     </div>`;
     const canPrice=SHOP_ITEMS.some(i=>i.id===selected.id),tuning=equipmentTuning(this.world,selected),fields=tuningFields(selected,this.world),gradeAttr=selected.shopTier?`data-shop-tier="${selected.shopTier}"`:'';
     const edit=editing?(canPrice?`<section class="shop-price-editor"><strong>${shopGroupDelisted(this.world,selected.id)?'全部品質已下架':'全服商品回收'}</strong>${shopGroupDelisted(this.world,selected.id)?`<button type="button" data-gm-relist="${escape(selected.id)}">重新上架全部品質</button><small>恢復商店販售及地面／怪物掉落，不補發已回收的副本。</small>`:`<button type="button" data-gm-delist="${escape(selected.id)}">下架並回收全部品質</button><small>一次回收同商品所有品質與所有玩家副本，不退還金幣。</small>`}<button type="button" data-gm-remove-asset="${escape(selected.id)}">永久移除商品資產（全部品質）</button><small>不可由後台重新上架；之後啟動不再預渲染此商品。</small></section>`:'')+(canPrice?`<section class="shop-price-editor"><label>UNIT PRICE (COINS)<input type="number" inputmode="numeric" min="1" max="100000000" step="1" data-gm-price-input value="${price}"></label><div class="shop-price-actions"><button type="button" data-gm-price-save="${escape(selected.id)}" ${selected.shopTier?`data-shop-tier="${selected.shopTier}"`:''}>SAVE PRICE</button><button type="button" data-gm-price-reset="${escape(selected.id)}" ${selected.shopTier?`data-shop-tier="${selected.shopTier}"`:''}>RESET DEFAULT</button></div><small>Applies to this exact quality / style for every player.</small></section>`:'')+`<section class="gm-equipment-tuning"><h3>裝備數值測試</h3><small>修改任一品質後按套用，同系列品質按目前比例同步調整。售價仍獨立。魔力欄位分別控制大絕首次消耗與持續施法每秒消耗（如適用）。</small>${ultimateHint(fields,tuning)}<div class="gm-tuning-grid">${fields.map(f=>`<label>${escape(f.label)}<input type="number" inputmode="decimal" data-gm-tuning-field="${f.key}" data-current-value="${tuning[f.key]??f.value}" min="${f.min}" max="${f.max}" step="${f.step===1?1:'any'}" value="${tuning[f.key]??f.value}"></label>`).join('')}</div><div class="shop-price-actions"><button type="button" data-gm-tuning-save="${escape(selected.id)}" ${gradeAttr}>套用數值</button><button type="button" data-gm-tuning-reset="${escape(selected.id)}" ${gradeAttr}>恢復預設</button></div></section>`:'';
     return itemCard({...tunedEquipment(this.world,selected),name:selected.name,manaQuote:weaponManaQuote(this.world,selected),gmDamageRatio:tuningDamageRatio(this.world,selected,false)},selection+(editing?edit:actions));
    });
    const shopMarkup=`<div class="armory-balance"><span>Equipment · ${(profile.inventory?.length||0).toLocaleString('en-US')}/${inventoryCapacity(profile).toLocaleString('en-US')} BAG</span><b>${artist?(profile.admin?profile.artistMarketWallet:profile.wallet):profile.admin?'∞':profile.wallet} coins</b></div>
     <div data-inventory-error role="alert" ${this.inventoryActionError?'':'hidden'} style="color:#9c2740;font-size:12px;overflow-wrap:anywhere">${escape(this.inventoryActionError||'')}</div><nav class="shop-tabs">${[['head','outfit','wings'],['weapons','shield','comfort'],...(!editing?[['artist']]:[]),...(weaponActive?[weaponTabs]:[])].map(row=>`<div class="shop-tab-row">${row.map(id=>`<button data-shop-tab="${id}" ${id==='artist'?'class="artist-market-glow"':''} aria-pressed="${tab===id||(id==='weapons'&&weaponActive)}">${tabs[id]}</button>`).join('')}</div>`).join('')}</nav>
     ${artist&&this.guardMarket&&(this.guardMarket.more||this.guardMarket.page)?`<div><button data-guard-page="${this.guardMarket.page-1}" ${this.guardMarket.page?'':'disabled'}>上一頁</button> 怪物 ${this.guardMarket.page+1} <button data-guard-page="${this.guardMarket.page+1}" ${this.guardMarket.more?'':'disabled'}>下一頁</button></div>`:''}
     <div class="shop-layout ${chosen?'has-selection':''}"><div class="shop-grid" role="group" aria-label="Shop items">${visible.map(g=>{
      const item=g.variants.find(v=>String(v.shopTier??v.id)===this.shopVariantChoice[g.key])||g.variants.find(v=>v.shopTier===3)||g.base;
      const label=shopOutfitCollection(item)||g.base.name;
      const color=RARITIES.find(v=>v.id===item.rarity)?.color||'#eadcf4';
      return `<button type="button" class="bag-cell shop-cell ${g===chosen?'selected':''}" data-shop-select="${escape(g.key)}" data-rarity="${escape(item.rarity)}" style="--rarity:${color}" aria-pressed="${g===chosen}" title="${escape([label,artistCredit(item)].filter(Boolean).join(' · '))}">${artist&&item.token?guardThumbnail(item.media):previewMarkup(item,{defer:true})+('<span class="shop-cell-name">'+escape(label)+'</span>')}</button>`;
     }).join('')||'<p>There are no items in this category.</p>'}</div>
     <div class="shop-detail">${chosen?'<button type="button" class="shop-close-detail" data-close-shop-detail>BACK TO ITEMS</button>':''}${cards.join('')||'<p>Select an item to inspect its stats, quality and price.</p>'}</div></div>`;
    patchShopContent(this.content,shopMarkup);
    if(artist&&chosen?.base.token)showGuardStats(this,this.content.querySelector('[data-guard-stats]'),chosen.base);
    const grid=this.content.querySelector('.shop-grid');if(grid.scrollTop!==scroll)grid.scrollTop=scroll;
    if(this.shopPurchasePending)this.setShopPurchasePending(true);
    void hydrateItemPreviews(this.content);
  }

  // SUPPORT sells authoring entitlements, not chance-based capsules.
  // The merchant/checkout status is provided by the authenticated Worker.
  renderWingShop(profile){
   const credits=Math.max(0,Number(profile.wingDesignCredits)||0);
   const status=this.wingPaymentStatus;
   const ready=status?.checkoutEnabled===true;
   const stage=status?.checkoutMode==='stage-only',busy=!!this.wingCheckoutBusy;
   const amount=Number.isInteger(status?.amount)&&status.amount>0?status.amount:30;
   const flexible=status?.flexibleAmount===true,maxQuantity=flexible?(status.maxQuantity||100):1,maxAmount=flexible?(status.maxAmount||20000):amount;
   const draft=this.wingSupportDraft??={quantity:1,extra:'',reward:'wing'};
   const zh=uiLanguage()==='zh-Hant',t=(en,tw)=>zh?tw:en;
   const options={
    wing:{label:t('Wing drawing scroll','翅膀繪卷'),icon:wingCanvasIcon},
    monster:{label:t('Monster drawing scroll','怪物繪卷'),icon:monsterIcon}
   };
   const quantity=Math.min(maxQuantity,Math.max(1,Number(draft.quantity)||1));
   this.content.innerHTML=`<section class="wing-shop-panel wing-support-app wing-design-support" aria-label="${t('Support GGTEMPLE','贊助 GGTEMPLE')}">
    <div class="y2k-shell-header"><strong>▣ &nbsp; GGTEMPLE — SUPPORT.EXE</strong>${stage?`<small>${t('TEST MODE','測試模式')}</small>`:''}</div>
    <div class="wing-support-controls" data-i18n-ignore>
     <header class="wing-shop-hero"><div>
      <h3>${t('Buy extra wing or monster drawing scrolls','購買額外的翅膀繪卷或怪物繪卷')}</h3>
      <p>${t('Choose a drawing scroll to draw your own wings or a monster, and support GGTEMPLE.','選一種繪卷，就能畫自己的翅膀或怪物，同時支持 GGTEMPLE。')}</p>
     </div></header>
     <div class="wing-design-options" role="group" aria-label="${t('Choose a drawing scroll','選擇繪卷類型')}">
      ${Object.entries(options).map(([reward,item])=>`<button type="button" data-design-reward="${reward}" aria-pressed="${(draft.reward||'wing')===reward}" ${busy?'disabled':''}><span aria-hidden="true">${item.icon}</span><strong>${item.label}</strong><small>NT$${amount}</small></button>`).join('')}
     </div>
     <section class="wing-payment-preview">
      <div class="wing-order-line"><span data-design-unit></span><strong><label>${t('Qty','數量')} <select data-wing-order-quantity aria-label="${t('Quantity','購買數量')}" ${!flexible||busy?'disabled':''}>${Array.from({length:maxQuantity},(_,i)=>`<option value="${i+1}" ${quantity===i+1?'selected':''}>${i+1}</option>`).join('')}</select></label></strong></div>
      <div class="wing-order-line"><label for="wing-extra-support">${t('Custom total (optional)','自訂總金額（選填）')}</label><input id="wing-extra-support" data-wing-order-amount type="number" inputmode="numeric" min="${quantity*amount}" max="${maxAmount}" step="1" placeholder="NT$${quantity*amount}" value="${escape(draft.extra)}" ${!flexible||busy?'disabled':''} style="width:8em;max-width:45%;min-height:32px"></div>
      <small>${t('Both drawing scroll types cost NT$'+amount+' each. Any amount above the order total is additional support.','兩種繪卷皆為每份 NT$'+amount+'。超出訂單金額的部分為額外贊助。')}</small>
      <div class="wing-order-line" aria-live="polite"><span data-wing-order-summary></span><strong data-wing-order-total></strong></div>
      <button type="button" class="panel-button wing-support-pay" data-wing-checkout ${ready&&!busy?'':'disabled'}>${busy?t('Opening checkout…','正在開啟結帳…'):ready?stage?t('Open test checkout','開啟測試結帳'):t('Continue to ECPay ↗','前往綠界結帳 ↗'):status?t('Checkout unavailable','暫時無法結帳'):t('Checking availability…','正在確認付款狀態…')}</button>
      <small class="wing-payment-hint" role="status">${busy?t('Preparing your order.','正在準備訂單。'):ready?stage?t('Test mode · no real charge.','測試模式，不會實際扣款。'):t('Payment takes place on ECPay.','付款將在綠界完成。'):status?t('Online checkout is not available right now.','目前無法線上付款。'):t('Checking payment status.','正在確認付款狀態。')}</small>
      ${status?.requestFailed&&!busy?`<button type="button" class="panel-button" data-wing-status-retry>${t('Retry payment status','重新確認付款狀態')}</button>`:''}
      ${profile.bossScrolls>0?`<button type="button" class="panel-button wing-gift-action" data-boss-scroll>${monsterIcon} ${t('Use a BOSS drawing scroll','使用 BOSS繪卷')} ×${profile.bossScrolls}</button>`:''}
      ${profile.monsterScrolls>0?`<button type="button" class="panel-button wing-gift-action" data-monster-scroll>${monsterIcon} ${t('Use a monster drawing scroll','使用怪物繪卷')} ×${profile.monsterScrolls}</button>`:''}
      ${credits>0?`<button type="button" class="panel-button wing-gift-action" data-open-gift>${wingCanvasIcon} ${t('Use a wing drawing scroll','使用翅膀繪卷')} ×${credits}</button>`:''}
     </section>
    </div>
    <footer class="y2k-taskbar"><span>${t('DRAWING STUDIO','繪製工作室')}</span><span>${t('One-time purchase','單次購買')}</span></footer>
   </section>`;
   const qty=this.content.querySelector('[data-wing-order-quantity]'),custom=this.content.querySelector('[data-wing-order-amount]'),pay=this.content.querySelector('[data-wing-checkout]');
   const choices=[...this.content.querySelectorAll('button[data-design-reward]')];
   const refresh=()=>{
    const n=Number(qty.value),min=n*amount;
    custom.min=String(min);custom.placeholder='NT$'+min;
    const total=custom.value===''?min:Number(custom.value);
    const valid=Number.isSafeInteger(n)&&n>=1&&n<=maxQuantity&&Number.isSafeInteger(total)&&total>=min&&total<=maxAmount&&!custom.validity.badInput;
    draft.quantity=n;draft.extra=custom.value;
    const monster=draft.reward==='monster',unit=options[monster?'monster':'wing'].label;
    for(const button of choices)button.setAttribute('aria-pressed',String(button.dataset.designReward===(monster?'monster':'wing')));
    this.content.querySelector('[data-design-unit]').textContent=t(unit+' · NT$'+amount+' each',unit+' · 每份 NT$'+amount);
    this.content.querySelector('[data-wing-order-summary]').textContent=n+' × '+unit;
    this.content.querySelector('[data-wing-order-total]').textContent=valid?'NT$'+total.toLocaleString('en-US'):t('Invalid amount','金額無效');
    custom.setCustomValidity(valid?'':t('Enter a whole amount from NT$'+min+' to NT$'+maxAmount+'.','請輸入 NT$'+min+' 至 NT$'+maxAmount+' 之間的整數。'));
    pay.disabled=!ready||busy||!valid;this.wingSupportSelection=valid?{quantity:n,amount:total,...(monster?{reward:'monster'}:{})}:null;
   };
   qty.addEventListener('change',()=>{if(custom.value!==''&&Number(custom.value)<Number(qty.value)*amount)custom.value='';refresh();});
   for(const button of choices)button.addEventListener('click',()=>{draft.reward=button.dataset.designReward;refresh();});
   custom.addEventListener('input',refresh);refresh();
  }
  setWingPaymentStatus(value){
   if(JSON.stringify(this.wingPaymentStatus)===JSON.stringify(value))return;
   this.wingPaymentStatus=value;
   if(this.panelName==='wing-shop')this.renderPanel();
  }
  hydrateWingGalleryImages(){
   this.wingGalleryObserver?.disconnect();
   const images=[...this.content.querySelectorAll('img[data-wing-icon]')];
   const load=img=>{
    if(!img.isConnected||!img.dataset.wingIcon)return;
    const id=img.dataset.wingIcon;
    const item=itemById(id)||SWALLOWTAIL_WINGS.find(wing=>wing.id===id)||(this.world?.customWings||[]).find(wing=>wing.id===id);
    if(!item)return;
    delete img.dataset.wingIcon;
    try{
     const url=wingIcon(item);
     if(!url||!url.startsWith('data:image/'))throw Error('Empty wing artwork');
     img.onerror=()=>{
      img.onerror=null;
      const fallback=document.createElement('canvas');fallback.width=256;fallback.height=180;
      const ctx=fallback.getContext('2d');ctx.fillStyle=item.color||'#cacadd';ctx.fillRect(18,30,220,120);
      ctx.fillStyle='#262638';ctx.font='bold 14px sans-serif';ctx.textAlign='center';
      ctx.fillText('WING ART PREVIEW',128,96);img.src=fallback.toDataURL('image/png');
     };
     img.src=url;
    }catch(error){console.error('Wing preview failed',id,error);img.alt=item.name+' (preview unavailable)';}
   };
   images.slice(0,16).forEach(load);
   if(typeof IntersectionObserver!=='undefined'){
    const observer=new IntersectionObserver(entries=>{
     for(const entry of entries)if(entry.isIntersecting){
      observer.unobserve(entry.target);load(entry.target);
     }
    },{root:null,rootMargin:'700px'});
    this.wingGalleryObserver=observer;
    images.slice(16).forEach(img=>observer.observe(img));
   }else images.slice(16).forEach(load);
  }
  renderWingManage(profile){
   if(!this.isGM()){this.content.textContent='GM only';return;}
   this.wingGalleryObserver?.disconnect();
   const all=(this.world?.customWings||[]).filter(w=>w.design!=='painted-mask');
   const active=all.filter(wing=>wing.retired!==true);
   const retired=all.filter(wing=>wing.retired===true);
   this.content.innerHTML=`<section class="wing-manage-app">
    <div class="wing-manage-header"><strong>▣ WING MANAGER.EXE</strong><p>管理 GM 自製翅膀，可編輯或下架；已取得的玩家仍可使用。</p>
     <p>上架數量：${active.length}/24</p>
     <div class="wing-support-gm-tools"><button class="panel-button" type="button" data-open-wing-painter>新增翅膀</button><button class="panel-button" type="button" data-open-wing-shop>返回贊助頁面</button></div></div>
    <div class="wing-manage-list">${active.map(item=>`
     <article class="wing-manage-row" data-managed-wing="${escape(item.id)}">
      <img alt="${escape(item.name)}" data-wing-icon="${escape(item.id)}" loading="lazy">
      <div class="wing-manage-meta"><strong>${escape(item.name)}</strong><small>${escape(WING_QUALITY_NAMES[wingRarity(item)])} · ${escape(item.id)}</small></div>
       <button class="panel-button" type="button" data-wing-edit="${escape(item.id)}">編輯後重新上架</button>
      <button class="panel-button wing-remove-button" type="button" data-wing-remove="${escape(item.id)}">刪除上架</button>
     </article>`).join('')||'<p>目前沒有上架的 GM 自製翅膀。</p>'}</div>
    ${retired.length?`<details class="wing-manage-retired"><summary>已下架翅膀（${retired.length}）</summary>
      <p>已下架翅膀保留原有資料；過去已取得的玩家仍可使用。</p>
      ${retired.map(item=>`<div>${escape(item.name)} · 已下架</div>`).join('')}
     </details>`:''}
   </section>`;
   this.hydrateWingGalleryImages();
  }
  beginWingDraw(){
   if(this.gachaOverlay)return false;
   this.content.querySelector('.wing-gacha-machine')?.classList.add('is-spinning');
   const overlay=document.createElement('div');
   overlay.className='wing-gacha-overlay';
   overlay.setAttribute('role','status');overlay.setAttribute('aria-live','polite');
   overlay.innerHTML='<div class="gacha-animation"><div class="gacha-win98-bar">▣ CAPSULE.EXE <span>▁ □ ×</span></div><div class="gacha-spinner">↻</div><div class="gacha-pop-capsule">?</div><strong>DRAW IN PROGRESS...</strong><small>SERVER CHECK · PLEASE DO NOT CLOSE</small></div>';
   document.body.append(overlay);this.gachaOverlay=overlay;this.gachaStartedAt=performance.now();return true;
  }
  cancelWingDraw(){
   this.content.querySelector('.wing-gacha-machine')?.classList.remove('is-spinning');
   this.gachaOverlay?.remove();this.gachaOverlay=null;
  }
  showWingDraw(drawn){
   if(!drawn?.itemId)return;
   this.lastWingDraw=drawn;
   const item=itemById(drawn.itemId),epic=drawn.quality==='epic';
   if(!this.gachaOverlay)this.beginWingDraw();
   const overlay=this.gachaOverlay;
   const after=Math.max(0,1750-(performance.now()-(this.gachaStartedAt||0)));
   setTimeout(()=>{
    if(this.gachaOverlay!==overlay)return;
    const confetti=epic?Array.from({length:70},(_,i)=>`<i class="wing-confetti" style="--i:${i};--h:${(i*47)%360}deg;--x:${(i*73)%100}vw;--d:${(i%11)*.035}s"></i>`).join(''):'';
    const poppers=epic?'<span class="wing-party-popper wing-party-left"></span><span class="wing-party-popper wing-party-right"></span>':'';
    overlay.classList.toggle('wing-epic-win',epic);
    const icon=item?wingIcon(item):null;
    overlay.innerHTML=`<div class="gacha-animation gacha-result">${confetti}${poppers}
     <h3>${epic?'恭喜！PURPLE · EPIC！':'恭喜抽中翅膀'}</h3>
     <div class="gacha-result-image">${icon?`<img src="${escape(icon)}" alt="${escape(item.name)}">`:''}</div>
     <strong>${escape(item?.name||drawn.itemId)}</strong>
     <small>${escape(WING_QUALITY_NAMES[drawn.quality]||drawn.quality)} · 已加入背包${Number.isFinite(drawn.drawsLeft)?' · 免費次數剩餘 '+drawn.drawsLeft:''}</small>
     <button type="button" class="panel-button" data-gacha-close>確定</button>
    </div>`;
    overlay.querySelector('[data-gacha-close]').onclick=()=>{
      this.cancelWingDraw();if(this.panelName==='wing-shop')this.renderPanel();
    };
    setTimeout(()=>{if(this.gachaOverlay===overlay){this.cancelWingDraw();if(this.panelName==='wing-shop')this.renderPanel();}},11000);
   },after);
  }
  renderBuild(profile){const ownBombs=(this.world?.customArtworks||[]).filter(a=>a.owner===this.self?.key);
    const list=`<div class="build-art-list">${ownBombs.map(a=>`<div class="build-art-manage-row"><button type="button" class="build-art-row" data-own-artwork="${escape(a.id)}"><span><b>${escape(a.title)}</b><small>${escape(a.author||'')}</small></span><span>EDIT</span></button><button type="button" class="build-art-delete" data-own-artwork-delete="${escape(a.id)}" aria-label="Delete ${escape(a.title)}">DELETE</button></div>`).join('')||'<small>No uploaded artworks.</small>'}</div>`;
    const upload=!profile.wanted?.name?`<p>Register in the Wanted List before uploading artwork.</p><button type="button" class="panel-button" data-build-wanted>REGISTER IN WANTED LIST</button>`:`<form data-form="art-bomb-upload"><label>Artwork Title<input type="text" name="title" maxlength="100" required placeholder="Artwork Title"></label><label>Artist Name<input type="text" name="author" maxlength="100" value="${escape(profile.wanted?.name||'')}" placeholder="Artist Name"></label><label class="build-inline">Label Background<input type="color" name="labelBackground" value="#000000"></label><label>YOUR ARTWORK<input type="file" name="artwork" accept="${ART_ACCEPT}" multiple required></label><label><input type="checkbox" name="audioEnabled"> Enable video sound (video only)</label><label>Initial size<input type="range" name="size" min="1" max="${ARTWORK_MAX_SCALE}" step=".1" value="1"></label><button class="panel-button" type="submit">UPLOAD → PLACE</button><small>8 MB<br>${GIF_LIMIT_LABEL}</small></form>`;
    this.content.innerHTML=`<nav class="build-tabs" aria-label="BUILD functions"><button data-build-tab="upload">UPLOAD</button><button data-build-tab="manage">MY ART (${ownBombs.length})</button><button data-build-tab="stuff">Stuff</button></nav><section data-build-page="upload">${upload}</section><section data-build-page="manage">${list}</section>
    <section data-build-page="stuff">
     <div class="stuff-seed"><label for="stuff-seed">House seed</label><input id="stuff-seed" type="text" inputmode="numeric" maxlength="9" placeholder="${translateUi('Random',uiLanguage())}" autocomplete="off"></div>
     <div class="stuff-options">
      <button type="button" data-stuff="cube"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#dbcaef" d="M3 8 16 2 29 8 16 15Z"/><path fill="#a78ac7" d="M3 8 16 15V30L3 23Z"/><path fill="#775595" d="M16 15 29 8V23L16 30Z"/></svg><b>BLOCK</b><span>${ECONOMY.buildCosts.cube} <span>COINS</span></span></button>
      <button type="button" data-stuff="house"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#f4d9b5" d="M4 12H28V29H4Z"/><path fill="#b8716c" d="M1 13 7 4H25L31 13Z"/><path fill="#6b8f8c" d="M7 17H15V24H7Z M19 17H25V29H19Z"/></svg><b>HOUSE</b><span>${ECONOMY.buildCosts.house} <span>COINS</span></span></button>
     </div>
    </section>`;
    this.applyBuildTab();
  }
  applyBuildTab(){this.content.scrollTop=0;for(const b of this.content.querySelectorAll('[data-build-tab]'))b.setAttribute('aria-pressed',String(b.dataset.buildTab===this.buildTab));for(const page of this.content.querySelectorAll('[data-build-page]'))page.hidden=page.dataset.buildPage!==this.buildTab;}
  renderTerrainStyle(){
   this.terrainDraft=terrainStyle(this.world?.environment);
   const tabs=[['meadowColor','草地'],['grassColor','草葉'],['floorColor','地板'],['flowerYellow','黃花'],['flowerPurple','紫花'],['flowerBlue','藍花'],['fogColor','迷霧剪影'],['discTopColor','圓盤上面'],['discSideColor','圓盤側邊'],['discBottomColor','圓盤底部']];let selected='meadowColor';
   this.content.innerHTML=`<div class="sky-color-tools terrain-style-tools"><div class="terrain-color-tabs">${tabs.map(([key,label])=>`<button type="button" data-terrain-tab="${key}" aria-pressed="${key===selected}"><i style="background:${this.terrainDraft[key]}"></i>${label}</button>`).join('')}</div><input type="color" data-terrain-color value="${this.terrainDraft[selected]}" aria-label="環境顏色"><div class="sky-swatches">${['#295218','#4a8a38','#2e6658','#d7b96c','#dc77a8','#d5d9df'].map(color=>`<button type="button" data-terrain-swatch="${color}" style="background:${color}" aria-label="${color}"></button>`).join('')}</div><label>色相<input data-terrain-hue type="range" min="0" max="359"></label><label>飽和度<input data-terrain-sat type="range" min="0" max="100"></label><label>明度<input data-terrain-light type="range" min="0" max="100"></label><label class="terrain-length-row">草長<input data-terrain-length type="range" min="10" max="300" step="1" value="${Math.round(this.terrainDraft.grassLength*100)}"><output>${Math.round(this.terrainDraft.grassLength*100)}%</output></label><details class="terrain-meadow-controls"><summary>草葉、風力、撥草、野花、迷霧、作品距離與遮擋透明度</summary>${TERRAIN_SLIDERS.map(([key,label,min,max])=>`<label class="terrain-meadow-row">${label}<input type="range" data-terrain-param="${key}" min="${Math.round(min*((key==='fogDistance'||key==='artworkRenderDistance')?1:100))}" max="${Math.round(max*((key==='fogDistance'||key==='artworkRenderDistance')?1:100))}" step="1" value="${Math.round(this.terrainDraft[key]*((key==='fogDistance'||key==='artworkRenderDistance')?1:100))}"><output>${(key==='fogDistance'||key==='artworkRenderDistance')?Math.round(this.terrainDraft[key])+'m':(key==='grassPushRadius'||key==='artworkNearDistance')?(this.terrainDraft[key].toFixed(2)+'m'):(Math.round(this.terrainDraft[key]*100)+'%')}</output></label>`).join('')}</details><div class="sky-color-actions"><button type="button" data-terrain-reset>恢復預設</button><button type="button" data-terrain-save>儲存</button><button type="button" data-terrain-back>返回 GM</button></div><small data-terrain-status role="status">即時預覽；儲存後全服同步。</small></div>`;
   const q=s=>this.content.querySelector(s),picker=q('[data-terrain-color]'),h=q('[data-terrain-hue]'),s=q('[data-terrain-sat]'),l=q('[data-terrain-light]'),length=q('[data-terrain-length]');
   const emit=()=>{this.emit('terrain-preview',{...this.terrainDraft});q('[data-terrain-status]').textContent='預覽中 · 尚未儲存';};
   const syncSliders=color=>{const [r,g,b]=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,light=(max+min)/2;let hue=0;if(d)hue=max===r?((g-b)/d+6)%6:max===g?(b-r)/d+2:(r-g)/d+4;h.value=Math.round(hue*60)%360;s.value=d?Math.round(100*d/(1-Math.abs(2*light-1))):0;l.value=Math.round(light*100);};
   const params=this.content.querySelectorAll('[data-terrain-param]');const updateParam=range=>{const key=range.dataset.terrainParam;range.value=Math.round(this.terrainDraft[key]*((key==='fogDistance'||key==='artworkRenderDistance')?1:100));range.nextElementSibling.textContent=(key==='fogDistance'||key==='artworkRenderDistance')?range.value+'m':(key==='grassPushRadius'||key==='artworkNearDistance')?this.terrainDraft[key].toFixed(2)+'m':range.value+'%';};
   const refresh=()=>{for(const range of params)updateParam(range);picker.value=this.terrainDraft[selected];syncSliders(picker.value);for(const tab of this.content.querySelectorAll('[data-terrain-tab]')){tab.setAttribute('aria-pressed',String(tab.dataset.terrainTab===selected));tab.querySelector('i').style.background=this.terrainDraft[tab.dataset.terrainTab];}length.value=Math.round(this.terrainDraft.grassLength*100);length.nextElementSibling.textContent=length.value+'%';};
   const preview=color=>{this.terrainDraft[selected]=color;picker.value=color;q('[data-terrain-tab][aria-pressed=true] i').style.background=color;emit();};
   const fromSliders=()=>{const hue=Number(h.value)/60,light=Number(l.value)/100,c=(1-Math.abs(2*light-1))*Number(s.value)/100,x=c*(1-Math.abs(hue%2-1)),m=light-c/2,channels=hue<1?[c,x,0]:hue<2?[x,c,0]:hue<3?[0,c,x]:hue<4?[0,x,c]:hue<5?[x,0,c]:[c,0,x];preview('#'+channels.map(v=>Math.round((v+m)*255).toString(16).padStart(2,'0')).join(''));};
   for(const tab of this.content.querySelectorAll('[data-terrain-tab]'))tab.onclick=()=>{selected=tab.dataset.terrainTab;refresh();};for(const swatch of this.content.querySelectorAll('[data-terrain-swatch]'))swatch.onclick=()=>{syncSliders(swatch.dataset.terrainSwatch);preview(swatch.dataset.terrainSwatch);};
   for(const range of [h,s,l])range.addEventListener('input',fromSliders);picker.addEventListener('input',()=>{syncSliders(picker.value);preview(picker.value);});length.addEventListener('input',()=>{this.terrainDraft.grassLength=Number(length.value)/100;length.nextElementSibling.textContent=length.value+'%';emit();});for(const range of params)range.addEventListener('input',()=>{this.terrainDraft[range.dataset.terrainParam]=Number(range.value)/((range.dataset.terrainParam==='fogDistance'||range.dataset.terrainParam==='artworkRenderDistance')?1:100);updateParam(range);emit();});q('[data-terrain-reset]').onclick=()=>{this.terrainDraft={...TERRAIN_DEFAULTS};refresh();emit();};refresh();
  }
  renderSkyColor(){
   this.skyDraft=this.world?.environment?.skyBaseColor||'#101b36';
   this.content.innerHTML=`<div class="sky-color-tools"><input type="color" data-sky-color value="${escape(this.skyDraft)}" aria-label="星空底色"><div class="sky-swatches">${['#101b36','#260f39','#390d26','#06322e','#101010','#422107'].map(color=>`<button type="button" data-sky-swatch="${color}" style="background:${color}" aria-label="${color}"></button>`).join('')}</div><label>色相<input data-sky-hue type="range" min="0" max="359" value="220"></label><label>飽和度<input data-sky-sat type="range" min="0" max="100" value="54"></label><label>明度<input data-sky-light type="range" min="0" max="100" value="14"></label><div class="sky-color-actions"><button type="button" data-sky-save>儲存</button><button type="button" data-sky-back>返回 GM</button></div></div>`;
   const picker=this.content.querySelector('[data-sky-color]'),h=this.content.querySelector('[data-sky-hue]'),s=this.content.querySelector('[data-sky-sat]'),l=this.content.querySelector('[data-sky-light]');
   const preview=color=>{this.skyDraft=color;picker.value=color;this.emit('sky-color-preview',{color});};
   const syncSliders=color=>{const [r,g,b]=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,light=(max+min)/2;let hue=0;if(d)hue=max===r?((g-b)/d+6)%6:max===g?(b-r)/d+2:(r-g)/d+4;h.value=Math.round(hue*60)%360;s.value=d?Math.round(100*d/(1-Math.abs(2*light-1))):0;l.value=Math.round(light*100);};
   const fromSliders=()=>{const hue=Number(h.value)/60,light=Number(l.value)/100,c=(1-Math.abs(2*light-1))*Number(s.value)/100,x=c*(1-Math.abs(hue%2-1)),m=light-c/2,channels=hue<1?[c,x,0]:hue<2?[x,c,0]:hue<3?[0,c,x]:hue<4?[0,x,c]:hue<5?[x,0,c]:[c,0,x];preview('#'+channels.map(v=>Math.round((v+m)*255).toString(16).padStart(2,'0')).join(''));};
   syncSliders(this.skyDraft);for(const range of [h,s,l])range.addEventListener('input',fromSliders);picker.addEventListener('input',()=>{syncSliders(picker.value);preview(picker.value);});for(const b of this.content.querySelectorAll('[data-sky-swatch]'))b.onclick=()=>{syncSliders(b.dataset.skySwatch);preview(b.dataset.skySwatch);};
  }
  renderSocial(profile){this.content.innerHTML=`<h3>WRITE / PLANT</h3>${this.self?.role==='spectator'?'<p>觀眾直接在中央 WRITE 樹留下留言；不需角色飛升儀式。</p>':''}<form data-form="plant"><textarea class="panel-input" name="text" maxlength="500" rows="4" placeholder="Leave a message in the garden"></textarea>${drawingForm}<button class="panel-button">PLANT MESSAGE</button></form>`;attachDrawing(this.content);}
  renderPlantList(){
   const entries=[...(this.world?.plants||[])].reverse(),pageSize=20;
   const selected=entries.find(p=>p.id===this.selectedPlant?.id);this.selectedPlant=selected||null;
   const pages=Math.max(1,Math.ceil(entries.length/pageSize));this.plantPage=Math.min(pages-1,Math.max(0,this.plantPage||0));
   const page=entries.slice(this.plantPage*pageSize,(this.plantPage+1)*pageSize);
   const parent=selected?.parentId&&entries.find(p=>p.id===selected.parentId);
   this.content.innerHTML=`<div class="plant-list-summary">${entries.length} messages · ${this.plantPage+1}/${pages}</div><div class="plant-list-rows">${page.map(p=>`<button type="button" class="plant-list-entry" data-open-plant="${escape(p.id)}" aria-pressed="${p.id===selected?.id}"><b>${escape(p.author)}</b><span>${p.parentId?'↳ ':''}${escape(p.text||'Media').slice(0,120)}</span></button>`).join('')||'<small>No messages yet.</small>'}</div><div class="plant-list-pages"><button type="button" data-plant-page="${this.plantPage-1}" ${this.plantPage===0?'disabled':''}>Previous</button><button type="button" data-plant-page="${this.plantPage+1}" ${this.plantPage===pages-1?'disabled':''}>Next</button></div>${selected?`<article class="plant-message"><b>${escape(selected.author)}</b><small>${new Date(selected.createdAt).toLocaleString()}</small><p>${escape(selected.text)}</p>${mediaMarkup(selected.media,window.TEMPLE_CONFIG.backendUrl)}${parent?`<small>↳ ${escape(parent.author)}: ${escape(parent.text).slice(0,80)}</small>`:''}</article><form data-form="plant-reply"><textarea class="panel-input" name="text" maxlength="500" rows="2" required placeholder="Reply to this plant"></textarea><button class="panel-button">REPLY</button></form>`:''}`;
  }
  renderPlant(){const plant=this.selectedPlant;if(!plant)return this.closePanel();const parent=plant.parentId&&(this.world?.plants||[]).find(entry=>entry.id===plant.parentId);this.content.innerHTML=`<article class="plant-message"><small>${new Date(plant.createdAt).toLocaleString()}</small><h3>${escape(plant.author)}</h3><p>${escape(plant.text)}</p>${mediaMarkup(plant.media,window.TEMPLE_CONFIG.backendUrl)}${parent?`<small>Reply to ${escape(parent.author)}：${escape(parent.text).slice(0,80)}</small>`:''}</article><h3>REPLY BRANCH</h3><form data-form="plant-reply"><textarea class="panel-input" name="text" maxlength="500" rows="4" placeholder="Grow a reply branch from this plant"></textarea><button class="panel-button">PLANT REPLY</button></form>`;}
  renderEditor(){const saved=JSON.parse(localStorage.getItem('temple-editor-settings')||'{}');this.content.innerHTML=`<p><b>Shift + Y</b> 開啟編輯設定，<b>Shift + O</b> 編輯圓盤位置與尺寸；編輯時按住滑鼠中鍵拖曳可旋轉視角。</p><form data-form="editor"><label>解析度倍率上限<input class="panel-input" name="pixelRatio" type="number" min="0.6" max="2" step="0.05" value="${saved.pixelRatio||1.35}"></label><label>霧氣濃度<input class="panel-input" name="fog" type="number" min="0" max="0.04" step="0.0001" value="${saved.fog??.0008}"></label><label>作品漂浮幅度<input class="panel-input" name="artFloat" type="number" min="0" max="0.6" step="0.01" value="${saved.artFloat??.17}"></label><button class="panel-button">儲存編輯結果</button></form><button type="button" class="panel-button" data-open-terrain-style>草地／草長／地板顏色</button><button class="panel-button" data-export-layout>下載 temple-layout.json</button><p>${PLATFORMS.length} 件預設作品，配置由伺服器保存。</p>`;}
  async panelClick(event){const button=event.target.closest('button');if(!button||button.disabled)return;
    if(button.hasAttribute('data-gm-monster-panel')){
     if(!this.isGM()||this.self?.gmSpectatorPreview)return;
     const name=button.dataset.gmMonsterPanel;if(['gm','gm-monster-list','gm-monster-respawn'].includes(name))this.openPanel(name);return;
    }
    if(button.hasAttribute('data-gm-guard-heal-save')){
     if(!this.isGM()||this.self.gmSpectatorPreview)return;
     const color=normalizeGuardHealFlashColor(button.closest('[data-gm-guard-heal-controls]')?.querySelector('[data-gm-guard-heal-color]')?.value);
     if(color)this.emit('server-action',{action:'gm-guard-heal-flash-color',color});
     return;
    }
    if(button.hasAttribute('data-gm-staged-guard-return')){
     if(!this.isGM()||this.self.gmSpectatorPreview||this.gmStagedGuardPending)return;
     const row=this.gmLegacyGuardRecovery?.find(r=>r.id===button.dataset.gmStagedGuardReturn&&r.status==='ready');
     if(row&&window.confirm('將歷史原件「'+row.name+'」歸還至「'+row.ownerName+'」？此動作不會產生副本。'))
      this.emit('server-action',{action:'gm-staged-drawn-monster-return',id:row.id,expectedMonsterName:row.name,expectedOwnerName:row.ownerName});
     return;
    }
    if(button.hasAttribute('data-gm-legacy-wild-recall')){
     if(!this.isGM()||this.self.gmSpectatorPreview)return;
     const id=button.closest('[data-gm-wild-controls]').querySelector('[data-gm-return-monster]').value;
     const m=this.world?.monsters?.find(m=>m.id===id&&m.active&&m.drawn&&m.wild&&!m.wildSpawnId);
     if(!m)return this.toast('請選擇仍在場上的舊版手繪野生怪物');
     this.emit('server-action',{action:'gm-wild-monster-recall',id});return;
    }
    if(button.hasAttribute('data-gm-return-monster-submit')){
     if(!this.isGM()||this.self.gmSpectatorPreview)return;
     const panel=button.closest('[data-gm-wild-controls]'),id=panel.querySelector('[data-gm-return-monster]').value,expectedOwnerName=panel.querySelector('[data-gm-return-owner]').value.trim();
     const m=this.world?.monsters?.find(m=>m.id===id&&(m.active&&m.hp>0||m.active===false&&(m.hp<=0&&Number.isFinite(m.defeatedAt)&&m.defeatedAt>0||m.hp>0&&m.wild&&Number.isFinite(m.recalledAt)&&m.recalledAt>0))&&m.drawn===true&&!m.wildSpawnId);
     if(!m?.name||!expectedOwnerName)return this.toast('請選擇有名稱的怪物，並輸入原創作者的完整名稱');
     if(window.confirm('將「'+m.name+'」歸還至「'+expectedOwnerName+'」的背包？伺服器會再次核對原創作者。'))this.emit('server-action',{action:'gm-drawn-monster-return',id,expectedMonsterName:m.name,expectedOwnerName});
     return;
    }
    if(button.matches('[data-gm-monster-search-submit],[data-gm-monster-admin-prev],[data-gm-monster-admin-next]')){
     if(!this.isGM()||this.self.gmSpectatorPreview||this.gmMonsterAdminPending||this.gmWildActionPending)return;
     this.gmMonsterAdminQuery=this.content.querySelector('[data-gm-monster-search]').value.trim();
     const page=button.hasAttribute('data-gm-monster-search-submit')?0:(this.gmMonsterAdminData?.page||0)+(button.hasAttribute('data-gm-monster-admin-prev')?-1:1);
     this.emit('gm-monster-admin-list',{q:this.gmMonsterAdminQuery,page});return;
    }
    if(button.hasAttribute('data-gm-boss-loot')){
     if(!this.isGM()||this.self.gmSpectatorPreview||this.gmMonsterAdminPending||this.gmWildActionPending)return;
     const id=button.closest('[data-gm-wild-id]')?.dataset.gmWildId;
     if(id){
      // A completed revive failure belongs to that earlier action, not
      // this independent featured/reward dialog. Clear only this row's
      // stale receipt, without attempting to spawn or mutating its schedule.
      if(this.gmWildActionId===id&&this.gmWildActionMessage)this.setGmWildActionState(false,'',false,null);
      this.emit('gm-boss-reward-open',{id});
     }return;
    }
    if(button.matches('[data-gm-monster-rig],[data-gm-monster-delete],[data-gm-wild-rig],[data-gm-wild-delete]')){
     if(!this.isGM()||this.self.gmSpectatorPreview||this.gmMonsterAdminPending||this.gmWildActionPending)return;
     const row=button.closest('[data-monster-admin-id],[data-gm-wild-id]'),id=row?.dataset.monsterAdminId||row?.dataset.gmWildId,kind=row?.dataset.monsterAdminKind||'wild';
     if(id)this.emit(button.matches('[data-gm-monster-rig],[data-gm-wild-rig]')?'gm-monster-rig':'gm-monster-delete',{id,kind});return;
    }
    if(button.hasAttribute('data-gm-boss-hp-save')){
     if(!this.isGM()||this.self.gmSpectatorPreview||this.gmWildActionPending)return;
     const field=this.content.querySelector('[data-gm-boss-hp]'),multiplier=field.valueAsNumber;
     if(!field.reportValidity()||!Number.isFinite(multiplier)||multiplier<1||multiplier>100)return this.setGmWildActionState(false,'請輸入 1 到 100 的生命倍率',true);
     this.emit('server-action',{action:'gm-boss-hp-multiplier',multiplier});return;
    }
    if(button.matches('[data-gm-wild-save],[data-gm-wild-respawn],[data-gm-wild-recall]')){
     if(!this.isGM()||this.self.gmSpectatorPreview||this.gmWildActionPending)return;
     const receipt=this.gmWildControlReceipt,profile=receipt&&receipt.revision>(this.world?.revision??-1)?receipt.controls:this.world?.profile;
     const row=button.closest('[data-gm-wild-id]'),id=row?.dataset.gmWildId,data=profile?.wildMonsterSpawns?.find(x=>String(x.id)===id);
     if(!data)return this.setGmWildActionState(false,'此怪物資料已變更，請重新整理。',true);
     if(button.matches('[data-gm-wild-recall]')){
      this.emit('server-action',{action:'gm-wild-monster-recall',id});return;
     }
     if(button.matches('[data-gm-wild-respawn]')){
      if(data.enabled!==false&&!data.active)this.emit('server-action',{action:'gm-wild-monster-respawn',id});return;
     }
     const interval=row.querySelector('[data-gm-wild-seconds]'),respawnSeconds=interval.valueAsNumber;
     if(!interval.reportValidity()||!Number.isInteger(respawnSeconds)||respawnSeconds<10||respawnSeconds>86400)return this.setGmWildActionState(false,'請輸入 10 到 86400 秒之間的整數',true);
     this.emit('server-action',{action:'gm-wild-monster-settings',id,respawnSeconds,enabled:row.querySelector('[data-gm-wild-enabled]').checked});return;
    }
    if(button.hasAttribute('data-guard-page')){this.shopSelectedKey=null;this.emit('guard-market-page',{page:Number(button.dataset.guardPage)});return;}
    if(button.dataset.artistBuy){void buyArtistItem(this,button);return;}
    if(button.dataset.gmRecipient){if(!this.isGM()||this.gmPlayerActionPending)return;this.gmTargetKey=button.dataset.gmRecipient;const target=this.gmPlayerTargets().find(p=>p.key===this.gmTargetKey),field=this.content.querySelector('[data-gm-level]');if(field)field.value=target?.level||1;this.refreshGmPlayerTargets();return;}
    if(button.hasAttribute('data-gm-gift-back')){if(this.gmPlayerActionPending)return;this.shopGift=null;this.renderShop(this.world.profile);return;}
    if(button.dataset.shopGift){if(!this.isGM()||this.self.gmSpectatorPreview||this.gmPlayerActionPending)return;const item=itemById(button.dataset.shopGift),qualityTier=Number(button.dataset.shopTier)||null,variant=qualityTier?shopWeaponVariant(item,qualityTier):item,quantity=Number(button.closest('.item')?.querySelector('[data-shop-quantity]')?.value);if(!variant||isDelisted(this.world,item.id)||!Number.isSafeInteger(quantity)||quantity<1||quantity>99)return this.toast('請選擇有效商品與數量 1–99');this.shopGift={itemId:item.id,qualityTier,quantity,name:variant.name};this.gmTargetKey='';this.gmTargetPage=0;this.gmPlayerActionMessage='';this.renderShopGift();this.requestGmPresence();return;}
    if(button.hasAttribute('data-open-sky-color')){this.openPanel('sky-color');return;}
    if(button.hasAttribute('data-open-terrain-style')){this.openPanel('terrain-style');return;}
    if(button.hasAttribute('data-terrain-save')){this.emit('terrain-save',{...this.terrainDraft});return;}
    if(button.hasAttribute('data-terrain-back')){this.openPanel('gm');return;}
    if(button.hasAttribute('data-sky-save')){this.emit('sky-color-save',{color:this.skyDraft});return;}
    if(button.hasAttribute('data-sky-back')){this.openPanel('editor');return;}
    if(button.hasAttribute('data-gm-back')&&this.isGM()){this.openPanel('gm');return;}
    if(button.dataset.gmArtworkJump&&this.isGM()){button.disabled=true;this.emit('gm-artwork-jump',{id:button.dataset.gmArtworkJump,button});return;}
    if(button.dataset.gmArtworkDelete&&this.isGM()){const id=button.dataset.gmArtworkDelete,a=gmArtworkGroups(this.world).flatMap(g=>g.works).find(a=>a.id===id);if(a&&confirm('Permanently delete artwork: '+a.title+'? This applies to all players.')){button.disabled=true;this.emit('gm-remove-artworks',{ids:[id],button});}return;}
    if(button.hasAttribute('data-gm-delete-artworks')){if(!this.isGM())return;const ids=[...this.content.querySelectorAll('[data-delete-artwork]:checked')].map(n=>n.value);if(!ids.length)return this.toast('Select artworks first');if(confirm('Delete the '+ids.length+' selected artworks? This applies to all players.'))this.emit('gm-remove-artworks',{ids});return;}
    if(button.hasAttribute('data-build-wanted')){this.openPanel('wanted',false,true);return;}
    if(button.dataset.stuff){
     const kind=button.dataset.stuff,raw=this.content.querySelector('#stuff-seed').value.trim();
     if(kind==='house'&&raw&&!/^[0-9]{1,9}$/.test(raw))return this.toast('Enter 1–9 digits');
     const seed=kind==='house'?(raw?Number(raw):Math.floor(Math.random()*1000000)):undefined;
     this.emit('build-stuff',{kind,seed});return;
    }
    if(button.dataset.buildTab){if(['upload','manage','stuff'].includes(button.dataset.buildTab)){this.buildTab=button.dataset.buildTab;this.applyBuildTab();}return;}
    if(button.dataset.ownArtworkDelete){const id=button.dataset.ownArtworkDelete,record=(this.world?.customArtworks||[]).find(a=>a.id===id&&a.owner===this.self?.key);if(record&&confirm('Permanently delete your artwork: '+record.title+'?')){button.disabled=true;this.emit('own-artwork-delete',{id,button});}return;}
    if(button.dataset.ownArtwork){this.emit('own-artwork-select',{id:button.dataset.ownArtwork});return;}
    if(button.hasAttribute('data-open-shop-prices')){if(!this.isGM())return;this.openPanel('shop-prices');return;}
    if(button.hasAttribute('data-close-shop-detail')){this.shopSelectedKey=null;this.renderShop(this.world.profile);return;}
    if(button.dataset.shopSelect){this.shopSelectedKey=button.dataset.shopSelect;this.renderShop(this.world.profile);return;}
    if(button.dataset.gmTuningSave||button.dataset.gmTuningReset){
     if(!this.isGM())return;
     const reset=!!button.dataset.gmTuningReset,values={};
     const form=button.closest('.gm-equipment-tuning');
     if(!reset)for(const input of form.querySelectorAll('[data-gm-tuning-field]')){
      if(!input.value.trim()||!input.checkValidity())return this.toast('請輸入有效數值 · '+input.dataset.gmTuningField);
      const field=input.dataset.gmTuningField;
      if(field==='ultimateDps'&&form.dataset.damageUnit!=='ultimateDps'||field==='ultimateDamage'&&form.dataset.damageUnit==='ultimateDps')continue;
      if(Number(input.value)!==Number(input.dataset.currentValue))values[field]=Number(input.value);
     }
     if(!reset&&form.dataset.damageUnit==='ultimateDps'&&['ultimateIntervalMs','chargeMs','cooldown'].some(k=>k in values))
      values.ultimateDps=form.querySelector('[data-gm-tuning-field="ultimateDps"]').valueAsNumber;
     if(!reset&&!Object.keys(values).length)return this.toast('數值未變更');button.blur();this.emit('server-action',{action:'gm-equipment-tuning',itemId:button.dataset.gmTuningSave||button.dataset.gmTuningReset,values:reset?null:values,...(button.dataset.shopTier?{qualityTier:Number(button.dataset.shopTier)}:{})});return;
    }
    if(button.dataset.gmRelist){if(!this.isGM())return;const item=itemById(button.dataset.gmRelist);if(!item||!window.confirm('重新上架 '+item.name+' 全部品質？恢復商店與掉落，不補發先前回收的物品。'))return;button.blur();this.emit('server-action',{action:'gm-shop-relist',itemId:item.id});return;}
    if(button.dataset.gmRemoveAsset){if(!this.isGM())return;const item=itemById(button.dataset.gmRemoveAsset);if(!item||!window.confirm('永久移除 '+item.name+' 整組商品（'+shopQualityIds(item.id).length+' 個商品 ID）及所有玩家副本？不退費，無法由後台復原。'))return;button.blur();this.emit('server-action',{action:'gm-shop-remove-asset',itemId:item.id});return;}
    if(button.dataset.gmDelist){if(!this.isGM())return;const item=itemById(button.dataset.gmDelist);if(!item||!window.confirm('下架 '+item.name+' 全部品質？所有玩家的副本均會回收，不退費。'))return;button.blur();this.emit('server-action',{action:'gm-shop-delist',itemId:item.id});return;}
    if(button.dataset.gmPriceSave||button.dataset.gmPriceReset){if(!this.isGM())return;const reset=!!button.dataset.gmPriceReset,field=button.closest('.shop-price-editor')?.querySelector('[data-gm-price-input]'),price=reset?null:Number(field?.value);if(!reset&&(!field?.value.trim()||!Number.isSafeInteger(price)||price<1||price>100000000))return this.toast('PRICE 1–100,000,000');button.blur();this.emit('server-action',{action:'gm-shop-price',itemId:button.dataset.gmPriceSave||button.dataset.gmPriceReset,price,...(button.dataset.shopTier?{qualityTier:Number(button.dataset.shopTier)}:{})});return;}
    if(button.dataset.gmPlatformTool&&this.isGM()){
       this.emit('gm-platform-tool',{mode:button.dataset.gmPlatformTool,
        kind:button.dataset.gmPlatformKind||'disc'});return;
     }
     if(button.dataset.gmArtworkSelect&&this.isGM()){
       this.emit('gm-artwork-select',{id:button.dataset.gmArtworkSelect,repair:false});return;
     }
     if(button.dataset.gmArtworkRepair&&this.isGM()){
       this.emit('gm-artwork-select',{id:button.dataset.gmArtworkRepair,repair:true});return;
     }
     if(button.hasAttribute('data-plant-page')){this.plantPage=Number(button.dataset.plantPage);this.renderPlantList();return;}
     if(button.dataset.openPlant){const plant=(this.world?.plants||[]).find(p=>p.id===button.dataset.openPlant);if(plant){this.selectedPlant=plant;if(this.panelName==='plant-list')this.renderPlantList();else this.showPlantList(plant.id);}return;}if(button.hasAttribute('data-open-wing-shop')){this.openPanel('wing-shop');return;}
    if(button.hasAttribute('data-open-wing-painter')){this.openPanel('wing-painter');return;}
    if(button.hasAttribute('data-boss-scroll')){this.emit('use-monster-scroll',{boss:true});return;}
    if(button.hasAttribute('data-monster-scroll')){this.emit('use-monster-scroll');return;}
    if(button.hasAttribute('data-open-gift')){this.openPanel('wing-personal-painter');return;}
    if(button.hasAttribute('data-wing-status-retry')){this.setWingPaymentStatus(null);this.emit('wing-payment-status-request');return;}
    if(button.hasAttribute('data-wing-checkout')){if(this.wingSupportSelection)this.emit('wing-payment-checkout',{...this.wingSupportSelection});return;}
    if(button.hasAttribute('data-open-wing-manage')){this.openPanel('wing-manage');return;}
    if(button.hasAttribute('data-wing-edit')){
      if(!this.isGM())return;
      const wing=(this.world?.customWings||[]).find(item=>item.id===button.dataset.wingEdit&&item.retired!==true);
      if(!wing)return this.toast('找不到可以修改的翅膀');
      this.wingDraft=structuredClone(wing);this.openPanel('wing-painter');return;
     }
     if(button.hasAttribute('data-start-wing-stage')){
      if(!this.isGM())return;
      this.emit('wing-payment-stage-checkout');return;
     }
     if(button.hasAttribute('data-wing-rate-save')){
     if(!this.isGM())return;
     const row=button.closest('.wing-manage-row'),field=row?.querySelector('[data-wing-rate]');
     const drawRatePct=Number(field?.value),wingId=button.dataset.wingRateSave;
     if(!field||!field.value.trim()||!Number.isFinite(drawRatePct)||drawRatePct<0||drawRatePct>100||
        Math.abs(drawRatePct*1000-Math.round(drawRatePct*1000))>1e-7){
      this.toast('中獎率必須是 0–100%，最多 3 位小數');return;
     }
     this.emit('server-action',{action:'gm-wing-set-rate',wingId,drawRatePct});return;
    }
    if(button.hasAttribute('data-wing-remove')){
     if(!this.isGM())return;
     const wingId=button.dataset.wingRemove;
     const wing=(this.world?.customWings||[]).find(item=>item.id===wingId&&item.retired!==true);
     if(!wing)return;
     if(!window.confirm('確定要將「'+wing.name+'」下架？已取得的玩家仍可裝備。'))return;
     this.emit('server-action',{action:'gm-wing-remove',wingId});return;
    }
    if(button.hasAttribute('data-draw-wing')){if(this.beginWingDraw())this.emit('server-action',{action:this.isGM()?'gm-wing-draw':'wing-draw'});return;}
    if(button.dataset.bagTab){this.bagTab=button.dataset.bagTab;this.renderPanel();return;}if(button.dataset.shopTab){this.guardMarket=null;this.guardFetch=null;if(button.dataset.shopTab==='artist')this.emit('guard-market-page',{page:0});this.shopTab=button.dataset.shopTab==='weapons'?(this.shopWeaponTab||'near'):button.dataset.shopTab;if(['near','mid','far','mystery'].includes(this.shopTab))this.shopWeaponTab=this.shopTab;this.shopSelectedKey=null;this.renderPanel();return;}try{if(button.dataset.buy){
     const quantity=Number(button.closest('.item')?.querySelector('[data-shop-quantity]')?.value??1);
     if(!Number.isSafeInteger(quantity)||quantity<1||quantity>99)return this.toast('QUANTITY 1–99');
     button.blur();
     if(this.shopPurchasePending)return;
     this.emit('server-action',{action:'buy',itemId:button.dataset.buy,quantity,
      ...(button.dataset.shopTier?{qualityTier:Number(button.dataset.shopTier)}:{})});
    }if(button.dataset.equip)this.emit('server-action',{action:'equip',itemId:button.dataset.equip,...(button.hasAttribute('data-equip-index')?{inventoryIndex:Number(button.dataset.equipIndex)}:{})});if(button.dataset.sell)this.emit('server-action',{action:'sell',itemId:button.dataset.sell,...(button.dataset.sellUid?{uid:button.dataset.sellUid}:{})});if(button.dataset.role)this.emit('role-change',button.dataset.role);if(button.hasAttribute('data-follow'))this.emit('spectator-follow',button.dataset.follow);if(button.hasAttribute('data-save-code'))this.emit('save-code');if(button.hasAttribute('data-copy-save-code')){const value=this.saveCode||this.self?.saveCode;if(value){if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(value);else{this.content.querySelector('#save-code-output')?.select();document.execCommand('copy');}this.toast('已複製存檔代碼');}}if(button.hasAttribute('data-export-layout'))this.exportLayout();}catch(error){this.toast(error.message);}}
  async panelSubmit(event){if(event.target.matches('[data-wanted-profile],[data-wanted-settings]'))return;event.preventDefault();const form=new FormData(event.target),kind=event.target.dataset.form;if(kind==='art-bomb-upload'){if(!this.world?.profile?.wanted?.name)return this.toast('Register in the Wanted List before uploading artwork.');const files=[...event.target.querySelector('[name=artwork]').files],title=String(form.get('title')||'').trim();if(files.length&&title)this.emit('art-bomb-upload',{files,title,size:Number(form.get('size')),author:String(form.get('author')||'').trim(),labelBackground:String(form.get('labelBackground')||'#000000'),audioEnabled:form.get('audioEnabled')==='on'});return;}if(kind==='art-bomb-resize'){this.emit('art-bomb-resize',{id:String(form.get('id')),size:Number(form.get('size'))});return;}if(kind==='art-bomb-appearance'){const appearance={depth:+form.get('depth'),brightness:+form.get('brightness'),contrast:+form.get('contrast'),saturation:+form.get('saturation'),blackPoint:+form.get('blackPoint'),tint:String(form.get('tint')),labelBackground:String(form.get('labelBackground')||'#000000'),labelColor:String(form.get('labelColor')||'#ffffff'),labelFontSize:Number(form.get('labelFontSize')||44),labelWidth:Number(form.get('labelWidth')||3.5),labelHeight:Number(form.get('labelHeight')||.492)};this.emit('art-bomb-appearance',{id:String(form.get('id')),expectedRevision:Number(form.get('revision')),appearance});return;}if(kind==='gm-platform'){this.emit('create-platform',{position:['x','y','z'].map(k=>Number(form.get(k))),radius:Number(form.get('radius'))});return;}if(kind==='upload-artwork'){const files=[...event.target.querySelector('input[type=file]').files],title=String(form.get('title')||'').trim();if(files.length&&title)this.emit('upload-artwork',{files,title,author:String(form.get('author')||'').trim(),labelBackground:String(form.get('labelBackground')||'#000000'),audioEnabled:form.get('audioEnabled')==='on'});return;}if(kind==='fusion')this.emit('server-action',{action:'fuse',sourceId:form.get('source'),targetId:form.get('target'),requestId:crypto.randomUUID()});if(kind==='chat'){const text=String(form.get('text')||'').trim();if(text)this.emit('chat',text);event.target.reset();}if(kind==='plant'||kind==='plant-reply'){const text=String(form.get('text')||'').trim();let file=form.get('media');if(!file?.size)file=null;const drawing=event.target.querySelector('[data-drawing][data-used]');if(drawing)file=await new Promise(resolve=>drawing.toBlob(resolve,'image/webp',.8));if(text||file)this.emit('plant',{text,file,parentId:kind==='plant-reply'?this.selectedPlant?.id:null});}if(kind==='editor'){const settings={pixelRatio:+form.get('pixelRatio'),fog:+form.get('fog'),artFloat:+form.get('artFloat')};localStorage.setItem('temple-editor-settings',JSON.stringify(settings));this.emit('editor-settings',settings);this.toast('已儲存編輯結果');}}
  clearChat(){
    this.chatLayout?.clearUnread();this.chat=[];const log=$('chat-messages');if(log)log.replaceChildren();
    this.selectedPlant=null;
    if(this.panelName==='social')this.renderSocial(this.world?.profile);
    if(['plant','plant-list'].includes(this.panelName))this.closePanel();
  }
  addChat(message){this.chatLayout?.incoming();const row=document.createElement('div');row.textContent=`${message.name}: ${message.text}`;const log=$('chat-messages');log.append(row);while(log.children.length>40)log.firstElementChild.remove();log.scrollTop=log.scrollHeight;this.chat.push(message);if(this.chat.length>100)this.chat.shift();if(this.panelName==='social'){const log=this.content.querySelector('.chat-log');if(log){log.querySelector('small')?.remove();const line=document.createElement('div');line.className='chat-line';line.textContent=`${new Date(message.time).toLocaleTimeString()} ${message.name}: ${message.text}`;log.append(line);while(log.children.length>30)log.firstElementChild.remove();log.scrollTop=log.scrollHeight;}}}
  emit(type,detail){this.dispatchEvent(new CustomEvent(type,{detail}));}
  setBuildKind(kind,bookstore=false){this.buildKind=kind;$('build-confirm').textContent=translateUi(kind==='art-bomb'?'A / E · PLACE':'E · PLACE');const randomize=$('build-randomize');randomize.hidden=kind!=='house'||bookstore;randomize.disabled=false;$('build-random-continuous-label').hidden=randomize.hidden;const continuous=$('build-random-continuous');continuous.checked=false;continuous.disabled=false;this.operationPrompts?.resetBuildToolbar();}
  clearBuildMode(){this.buildKind='';$('build-mode').hidden=true;this.operationPrompts?.resetBuildToolbar();}
  showPlant(plant){this.showPlantList(plant.id);}
  showPlantList(id){const entries=[...(this.world?.plants||[])].reverse();this.selectedPlant=entries.find(p=>p.id===id)||null;this.plantPage=Math.max(0,Math.floor(entries.findIndex(p=>p.id===id)/20));this.openPanel('plant-list');}
  exportLayout(){const settings=JSON.parse(localStorage.getItem('temple-editor-settings')||'{}'),blob=new Blob([JSON.stringify({version:1,settings,platforms:PLATFORMS},null,2)],{type:'application/json'}),link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='temple-layout.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);}
}

function option(item){return `<option value="${item.id}">${escape(item.name)}</option>`;}
function itemCard(item,action){const rarity=RARITIES.find(entry=>entry.id===item.rarity)||RARITIES[0],stats=item.slot==='weapon'?`PvP ${+(pvpShotDamage(item,attackStats(item,0),weaponQuality(item))*(item.gmDamageRatio??1)).toFixed(2)} / HIT · ${attackStats(item,0).range}m · CD ${item.cooldown}ms${item.id==='black-cat'?' · SCOPE ONLY':` · CHARGE ${item.chargeMs}ms · ${weaponManaLabel(item.manaQuote||weaponManaQuote(null,item))}`}`:item.slot==='consumable'?item.category+' · RECOVER '+Math.round((item.manaFraction||item.healFraction)*100)+(item.manaFraction?'% MAX MP':'% MAX HP')+' · CD '+(item.cooldownMs/1000)+'s':item.description||item.slot.toUpperCase();return `<article class="item" draggable="true" data-bag-item="${item.id}" style="border-color:${rarity.color}88"><h3>${escape(item.name)}</h3>${artistCreditMarkup(item)}<div class="shop-buy-controls">${action}</div>${previewMarkup(item)}<small class="rarity">${escape(rarity.name)} · T${item.tier||1}</small><small>${escape(stats)}</small><p class="equipment-description">${escape(explainEquipment(item))}</p>${item.slot==='weapon'?'<small class="weapon-enchantment-hint">Fixed shop stats. Random 3–15% affixes are exclusive to ground loot.</small>':''}</article>`;}
