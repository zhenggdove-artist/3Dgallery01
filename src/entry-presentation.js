import {mountGmAiReview} from './ai-art-review-client.js';
import {ENTRY_DEVICES,ENTRY_GUIDE_DEFAULT,ENTRY_IMAGE_MAX,DRAWING_GUIDE_MAX,DRAWING_GUIDE_SIZE_MIN,DRAWING_GUIDE_SIZE_MAX,normalizeDrawingGuide,normalizeEntrySettings,adjustGuideFormats,replaceGuideFormat,MONSTER_GUILD_BOOK_MAX,normalizeMonsterGuildBook,BOSS_ARTIST_TITLE_MAX,normalizeBossFoil,applyBossFoil,mountBossFoil,unmountBossFoil} from './shared/entry-settings.js';
import {uiLanguage} from './ui-language.js';
import {DRAWING_REVIEW_TIERS,DRAWING_REVIEW_MAX,DRAWING_REVIEW_TIER_LIMIT,normalizeDrawingReviews,DRAWING_LEVEL_DEFAULT,DRAWING_LEVEL_MAX,validDrawingLevelCap,normalizeDrawingLevelCap} from './shared/monster-drawing-score.js';
import {mountWantedFrame,stopWantedFrame} from './wanted-list.js';
import {normalizeZalgo} from './shared/wanted-style.js';
let current=normalizeEntrySettings(),zalgo=normalizeZalgo(),base='',signature='',observer=null;
// Replace the two published December backgrounds without touching the saved GM
// settings. A subsequent GM upload has a new ID and takes precedence; clear
// still restores the green background. Both login and Loading use this path.
const exhibitionBackgrounds=Object.freeze({
 '72b70c79-909f-48be-9459-11d94c2cf592':'savage-debris-loading-desktop-20270301.jpg',
 'e6dbe66d-cede-4c13-80ec-8b24a99e09af':'savage-debris-loading-mobile-20270301.jpg'
});
export const imageUrl=(base,id)=>{
 const local=id&&exhibitionBackgrounds[id];
 return local?new URL('../assets/'+local,import.meta.url).href:id?base+'/api/entry-background/'+encodeURIComponent(id):'';
};
const cssImage=url=>url?'url('+JSON.stringify(url)+')':'none';
function syncLoginFrame(){
 const entry=document.getElementById('entry'),card=entry?.querySelector('.temple-entry-card');if(!card)return;
 if(!entry.hidden&&document.body.classList.contains('ready'))mountWantedFrame(card,zalgo);else stopWantedFrame(card);
}
export function applyEntryPresentation(value,backend,style){
 const next=normalizeEntrySettings(value),z=normalizeZalgo(style??value?.zalgo),key=JSON.stringify([next,z,backend]);
 if(backend===base&&next.revision<current.revision)return;
 if(key===signature)return;signature=key;current=next;zalgo=z;base=backend;
 const entry=document.getElementById('entry');
 // Preview is isolated and must retain its guest/GM sign-in route.
 const localHost=/^(localhost|127\.0\.0\.1)$/.test(globalThis.location?.hostname||'')&&/^https?:\/\/(localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/.test(backend);
 entry?.toggleAttribute('data-guest-login-disabled',!window.TEMPLE_CONFIG?.preview&&!localHost&&!next.guestLoginEnabled);
 const root=document.documentElement.style;
 document.documentElement.toggleAttribute('data-entry-march-mobile',next.loadingBackground.mobile==='e6dbe66d-cede-4c13-80ec-8b24a99e09af');
 document.documentElement.toggleAttribute('data-entry-march-desktop',next.loadingBackground.desktop==='72b70c79-909f-48be-9459-11d94c2cf592');
 for(const d of ENTRY_DEVICES){const size=next.loadingSize[d];root.setProperty('--entry-loading-bg-'+d,cssImage(imageUrl(base,next.loadingBackground[d])));root.setProperty('--entry-loading-width-'+d,size.width+'px');root.setProperty('--entry-loading-height-'+d,size.height?'min('+size.height+'px, calc(100dvh - 36px))':'auto');}
 root.setProperty('--entry-loading-opacity',String(next.loadingOpacity/100));root.setProperty('--entry-login-opacity',String(next.loginOpacity/100));
 syncLoginFrame();
}
export function startEntryPresentation(){
 const backend=String(window.TEMPLE_CONFIG?.backendUrl||'').replace(/\/$/,'');
 if(!observer){observer=new MutationObserver(syncLoginFrame);observer.observe(document.body,{attributes:true,attributeFilter:['class']});const entry=document.getElementById('entry');if(entry)observer.observe(entry,{attributes:true,attributeFilter:['hidden']});}
 // Public metadata is fetched once, concurrently with startup; failure retains
 // the original green screen and never blocks login or changes loading progress.
 applyEntryPresentation(current,backend,zalgo);
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
 fetch(backend+'/api/entry-settings',{cache:'no-store',signal:controller.signal}).then(r=>{if(!r.ok)throw Error('Entry settings unavailable');return r.json();}).then(s=>applyEntryPresentation(s,backend,s.zalgo)).catch(()=>{}).finally(()=>clearTimeout(timer));
}
export function galleryGuideCopy(value,language='zh'){const settings=normalizeEntrySettings(value);return language==='en'?settings.guideEn:settings.guide||ENTRY_GUIDE_DEFAULT;}
export function renderGalleryGuideText(node,value,language='zh'){
 const settings=normalizeEntrySettings(value),key=language==='en'?'guideEn':'guide',copy=settings[key],ranges=settings.guideFormats[key];
 const fragment=document.createDocumentFragment();let cursor=0;
 for(const r of ranges){
  if(r.start>cursor)fragment.append(document.createTextNode(copy.slice(cursor,r.start)));
  const span=document.createElement('span');span.textContent=copy.slice(r.start,r.end);
  if(r.color)span.style.color=r.color;if(r.background)span.style.backgroundColor=r.background;
  if(r.bold)span.style.fontWeight='700';if(r.italic)span.style.fontStyle='italic';
  fragment.append(span);cursor=r.end;
 }
 fragment.append(document.createTextNode(copy.slice(cursor)));node.replaceChildren(fragment);
}
// Both the player tutorial and the in-panel preview use this same shell and text renderer.
export function mountEntryDrawingGuideFrame(node){mountWantedFrame(node,zalgo);}
export function renderEntryDrawingGuideText(node,settings,language='zh'){
 const guide=normalizeDrawingGuide(settings),en=language==='en';
 node.style.setProperty('--drawing-guide-color',guide.color);
 node.style.setProperty('--drawing-guide-size',guide.size+'px');
 node.lang=en?'en':'zh-Hant';
 node.querySelector('p').textContent=en?guide.en:guide.zh;
}
const latestMonsterGuildBook=ui=>normalizeMonsterGuildBook(((ui.world?.entrySettings?.revision??0)>=current.revision?ui.world?.entrySettings:current)?.monsterGuildBook);
export function showMonsterGuildBook(ui){
 if(document.getElementById('monster-guild-book'))return;
 const english=uiLanguage()!=='zh-Hant',book=latestMonsterGuildBook(ui);
 const dialog=document.createElement('dialog');dialog.id='monster-guild-book';
 dialog.className='entry-drawing-guide-window monster-guild-book-window';
 dialog.setAttribute('aria-labelledby','monster-guild-book-title');
 dialog.lang=english?'en':'zh-Hant';
 dialog.innerHTML='<header class="monster-guild-book-title"><strong id="monster-guild-book-title"></strong><button type="button" data-monster-book-close aria-label="Close">×</button></header><div class="monster-guild-book-copy" tabindex="0" data-i18n-ignore></div>';
 dialog.querySelector('strong').textContent=english?'Monster Guild Book':'怪物 Guild Book';
 dialog.querySelector('.monster-guild-book-copy').textContent=english?book.en:book.zh;
 const close=()=>{stopWantedFrame(dialog);dialog.remove();};
 dialog.querySelector('[data-monster-book-close]').onclick=()=>dialog.close();
 dialog.addEventListener('close',close,{once:true});
 document.body.append(dialog);dialog.showModal();
 mountWantedFrame(dialog,ui.world?.wantedSettings?.zalgo??zalgo);
}
export function bindEntrySettings(ui,network){
 ui.addEventListener('monster-guild-book-open',()=>showMonsterGuildBook(ui));
 ui.addEventListener('monster-drawing-reviews-gm-open',()=>{
  if(!ui.isGM()||ui.self?.gmSpectatorPreview)return;
  const english=uiLanguage()!=='zh-Hant',t=(en,zh)=>english?en:zh;
  const path='/api/gm/monster-drawing-reviews';
  ui.content.innerHTML=`<section class="entry-settings-form" data-monster-level-settings><h3>${t('Monster starting level','怪物評測等級上限')}</h3><p>${t('Applies to new guardian, wild and BOSS drawings. 100/100 earns the selected starting level; existing monsters are unchanged.','適用於新繪製的守護怪物、野生怪物及 BOSS。評分 100 分時達到所設定的初始等級；不影響既有怪物。')}</p><label>${t('Maximum starting level','最高初始等級')}<input data-drawing-max-level type="number" min="1" max="${DRAWING_LEVEL_MAX}" step="1" value="${DRAWING_LEVEL_DEFAULT}" disabled></label><button type="button" data-level-save disabled>${t('Save level cap','儲存等級上限')}</button><small role="status" data-level-status></small></section><form data-monster-review-form class="entry-settings-form"><h3>${t('Monster art critiques','怪物藝術評語')}</h3><p>${t('Add bilingual reviews to any score tier. New drawings can receive a custom review in that range. The score and combat stats are unchanged.','選擇分數區間，新增中英文評語。區間內的新怪物有機會抽到自訂評語；分數與戰鬥素質完全不變。')}</p><label>${t('Score tier','評語分數區間')}<select name="tier" required></select></label><label>中文<textarea name="zh" lang="zh-Hant" rows="4" maxlength="${DRAWING_REVIEW_MAX}" required data-i18n-ignore></textarea></label><label>English<textarea name="en" lang="en" rows="4" maxlength="${DRAWING_REVIEW_MAX}" required data-i18n-ignore></textarea></label><button type="submit" disabled>${t('Add review','新增評語')}</button><small role="status" data-review-status></small><button type="button" data-review-refresh>${t('Refresh list','重新整理清單')}</button><h3>${t('Custom reviews','已新增的評語')}</h3><section data-review-list></section><button type="button" data-review-back>${t('Return to GM','返回 GM')}</button></form>`;
  const form=ui.content.querySelector('[data-monster-review-form]'),f=form.elements,list=form.querySelector('[data-review-list]'),status=form.querySelector('[data-review-status]'),refresh=form.querySelector('[data-review-refresh]'),submit=form.querySelector('[type=submit]');
  const maxInput=ui.content.querySelector('[data-drawing-max-level]'),levelSave=ui.content.querySelector('[data-level-save]'),levelStatus=ui.content.querySelector('[data-level-status]');
  let busy=false,loaded=false,rows=[];
  const active=()=>ui.panelName==='monster-drawing-reviews-gm'&&form.isConnected&&ui.isGM()&&!ui.self?.gmSpectatorPreview;
  const setBusy=value=>{busy=value;submit.disabled=value||!loaded;refresh.disabled=value;maxInput.disabled=levelSave.disabled=value||!loaded;for(const button of list.querySelectorAll('button'))button.disabled=value;};
  for(const tier of DRAWING_REVIEW_TIERS){const option=document.createElement('option');option.value=tier.id;option.textContent=english?tier.en:tier.zh;f.tier.append(option);}
  const render=()=>{
   list.replaceChildren();
   for(const tier of DRAWING_REVIEW_TIERS){
    const group=document.createElement('section'),title=document.createElement('h4'),items=rows.filter(r=>r.tier===tier.id);
    title.textContent=(english?tier.en:tier.zh)+' ('+items.length+'/'+DRAWING_REVIEW_TIER_LIMIT+')';group.append(title);
    if(!items.length){const empty=document.createElement('small');empty.textContent=t('No custom reviews; default reviews remain active.','尚無自訂評語，內建評語仍會出現。');group.append(empty);}
    for(const row of items){
     const card=document.createElement('div'),zh=document.createElement('p'),en=document.createElement('p'),remove=document.createElement('button');
     card.className='entry-background-row';zh.lang='zh-Hant';en.lang='en';
     for(const node of [zh,en]){node.setAttribute('data-i18n-ignore','');node.style.whiteSpace='pre-wrap';node.style.overflowWrap='anywhere';node.style.margin='4px 0';}
     zh.textContent=row.zh;en.textContent=row.en;remove.type='button';remove.textContent=t('Remove from future draws','移除（不影響已評分怪物）');
     remove.onclick=()=>{if(!busy&&active()&&confirm(t('Remove this review from future drawings? Previously reviewed monsters keep it.','移除此評語？已收到的怪物評語會保留。')))void mutate({action:'remove',id:row.id});};
     card.append(zh,en,remove);group.append(card);
    }
    list.append(group);
   }
  };
  const load=async()=>{
   if(busy||!active())return;setBusy(true);status.textContent=t('Loading reviews…','讀取評語中…');
   try{const data=await network.request(path,{timeoutMs:15000});if(!active())return;rows=normalizeDrawingReviews(data.reviews);maxInput.value=normalizeDrawingLevelCap(data.maxLevel);loaded=true;render();status.textContent=t('Ready','已載入');}
   catch(error){if(active())status.textContent=error.message;}
   finally{if(active())setBusy(false);}
  };
  const mutate=async body=>{
   if(busy||!loaded||!active())return;setBusy(true);status.textContent=t('Saving…','儲存中…');
   try{
    const data=await network.request(path,{method:'POST',body,timeoutMs:15000});if(!active())return;
    rows=normalizeDrawingReviews(data.reviews);if(body.action==='set-level-cap'){maxInput.value=normalizeDrawingLevelCap(data.maxLevel);levelStatus.textContent=t('Level cap saved: ','已儲存等級上限：')+maxInput.value;}render();if(body.action==='add'){f.zh.value='';f.en.value='';}
    status.textContent=body.action==='add'?t('Review added','已新增全服評語'):body.action==='remove'?t('Review removed','已移除評語'):t('Ready','已載入');
   }catch(error){if(active()){status.textContent=error.message;if(body.action==='set-level-cap')levelStatus.textContent=error.message;}}
   finally{if(active())setBusy(false);}
  };
  levelSave.onclick=()=>{if(busy||!loaded||!active())return;const maxLevel=maxInput.valueAsNumber;if(!validDrawingLevelCap(maxLevel)){levelStatus.textContent=t('Enter a whole number from 1 to 999.','請輸入 1～999 的整數。');return;}levelStatus.textContent=t('Saving…','儲存中…');void mutate({action:'set-level-cap',maxLevel});};
  mountGmAiReview(ui,network,ui.content,active);
  ui.content.prepend(maxInput.closest('[data-monster-level-settings]'));
  form.onsubmit=e=>{e.preventDefault();const zh=f.zh.value.trim(),en=f.en.value.trim();if(!zh||!en){status.textContent=t('Both languages are required','中英文評語均須填寫');return;}void mutate({action:'add',tier:f.tier.value,zh,en});};
  refresh.onclick=()=>void load();form.querySelector('[data-review-back]').onclick=()=>ui.openPanel('gm');
  void load();
 });

 ui.addEventListener('panel',e=>{if(!e.detail.open||ui.panelName!=='bag')document.getElementById('monster-guild-book')?.close();});
 ui.addEventListener('monster-guild-book-gm-open',()=>{
  if(!ui.isGM()||ui.self?.gmSpectatorPreview)return;
  const draft=latestMonsterGuildBook(ui);
  ui.content.innerHTML=`<form data-monster-book-form class="entry-settings-form"><h3>怪物 Guild Book 文字內容</h3><label>中文<textarea name="zh" rows="12" maxlength="${MONSTER_GUILD_BOOK_MAX}" required data-i18n-ignore></textarea></label><label>English<textarea name="en" rows="12" maxlength="${MONSTER_GUILD_BOOK_MAX}" required data-i18n-ignore></textarea></label><button type="submit">儲存全服手冊</button><small role="status" data-book-status></small><button type="button" data-book-back>返回 GM</button></form>`;
  const form=ui.content.querySelector('[data-monster-book-form]'),status=form.querySelector('[data-book-status]'),submit=form.querySelector('[type=submit]');
  const active=()=>ui.panelName==='monster-guild-book-gm'&&form.isConnected;
  form.elements.zh.value=draft.zh;form.elements.en.value=draft.en;
  form.querySelector('[data-book-back]').onclick=()=>ui.openPanel('gm');
  form.onsubmit=async e=>{
   e.preventDefault();if(submit.disabled||!ui.isGM()||ui.self?.gmSpectatorPreview)return;
   const zh=form.elements.zh.value.trim(),en=form.elements.en.value.trim();
   if(!zh||!en){status.textContent='請輸入中英文手冊文字';return;}
   submit.disabled=true;status.textContent='儲存中…';
   try{
    const data=await network.request('/api/gm/entry-settings',{method:'POST',body:{monsterGuildBook:{zh,en}},timeoutMs:15000});
    applyEntryPresentation(data,network.base,data.zalgo);
    if(active()){form.elements.zh.value=data.monsterGuildBook.zh;form.elements.en.value=data.monsterGuildBook.en;status.textContent='已儲存全服手冊';}
   }catch(error){if(active())status.textContent=error.message;}
   finally{if(active())submit.disabled=false;}
  };
 });

 let openDrawingPreview,openFoilPreview;
 ui.addEventListener('panel',e=>{if(!e.detail.open||ui.panelName!=='entry-settings'){stopWantedFrame(openDrawingPreview);openDrawingPreview=null;unmountBossFoil(openFoilPreview);openFoilPreview=null;}});
 ui.addEventListener('entry-settings-open',()=>{
  if(!ui.isGM())return;
  unmountBossFoil(openFoilPreview);openFoilPreview=null;
  let draft=normalizeEntrySettings(ui.world?.entrySettings),device='desktop',busy=false;
  const active=()=>ui.panelName==='entry-settings'&&form.isConnected;
  ui.content.innerHTML=`<form data-entry-settings class="entry-settings-form"><h3>Loading／登入共用背景</h3><p>上傳後同時套用於 Loading 與登入畫面。JPG / PNG / WebP，每張最大 5 MB。電腦版建議 1920 × 1080（16:9）；手機版建議 1080 × 1920（直式 9:16）。畫面等比例填滿，邊緣可能裁切。</p>
   <div data-entry-backgrounds></div><h3>Loading 進度視窗</h3>
   <label>預覽裝置<select name="device"><option value="desktop">電腦版</option><option value="mobile">手機版</option></select></label>
   <div class="entry-preview-stage"><section class="loading-window entry-loading-sample"><header class="win98-titlebar"><span>GGTemple</span><span>▁ ▣ ×</span></header><div class="loading-body"><p>Loading GGTemple…</p><div class="loading-track"><i style="width:65%"></i></div><output>65%</output><small>Preparing arena</small></div><button type="button" data-size-handle aria-label="拖曳改變視窗尺寸">↘</button></section></div>
   <label>寬度 <output data-value="width"></output><input name="width" type="range" min="160" max="1000" step="1"></label><label>高度 <output data-value="height"></output><input name="height" type="range" min="100" max="700" step="1"></label>
   <button type="button" data-auto-height>恢復自動高度</button>
   <label>Loading 視窗不透明度 <output data-value="loadingOpacity"></output><input name="loadingOpacity" type="range" min="10" max="100" step="1"></label>
   <h3>登入視窗</h3><label>不透明度 <output data-value="loginOpacity"></output><input name="loginOpacity" type="range" min="10" max="100" step="1"></label><div class="entry-login-preview"><div class="entry-login-sample"><div>GGTEMPLE — Sign In</div><p>GGTEMPLE</p><button type="button" disabled>Choose Google Account</button></div></div><small>藍色亂碼邊帶同步使用 Wanted List 設定。</small>
   <h3 data-i18n-ignore>${uiLanguage()==='en'?'Guest entry':'訪客登入'}</h3><label data-i18n-ignore><input name="guestLoginEnabled" type="checkbox"> ${uiLanguage()==='en'?'Allow new guest sessions':'允許訪客登入'}</label><small data-i18n-ignore>${uiLanguage()==='en'?'Google entry and existing sessions are unchanged.':'不影響 Google 登入及已登入玩家。'}</small><button type="button" data-save-guest-login data-i18n-ignore>${uiLanguage()==='en'?'Save guest entry':'儲存訪客登入設定'}</button><small role="status" data-guest-login-status data-i18n-ignore></small>
   <h3>首次進場小視窗</h3><p>新玩家選好武器後顯示。依玩家的語言設定選擇中文或英文，不會改動右上燈泡的操作說明。</p>
   <label>中文<textarea name="drawingGuideZh" lang="zh-Hant" rows="4" maxlength="${DRAWING_GUIDE_MAX}" required></textarea></label>
   <label>English<textarea name="drawingGuideEn" lang="en" rows="4" maxlength="${DRAWING_GUIDE_MAX}" required></textarea></label>
   <label>文字顏色 <input name="drawingGuideColor" type="color"></label>
   <label>文字大小 <output data-drawing-guide-size></output><input name="drawingGuideSize" type="range" min="${DRAWING_GUIDE_SIZE_MIN}" max="${DRAWING_GUIDE_SIZE_MAX}" step="1"></label>
   <label>預覽語言<select name="drawingGuidePreviewLanguage"><option value="zh">中文</option><option value="en">English</option></select></label>
   <div class="entry-drawing-guide-preview-stage" data-drawing-guide-preview-stage><div class="entry-drawing-guide-window" data-drawing-guide-preview><p data-i18n-ignore></p></div></div>
   <h3>當期 BOSS 藝術家</h3><p>自動顯示最近建立的啟用 BOSS，或指定當期 BOSS。使用該作者的公開 Wanted List Profile、原始怪物圖案及實際掉落物。</p><label>當期 BOSS<select name="seasonBoss"><option value="">自動（最新啟用）</option><option value="none">無當期 BOSS</option></select></label><button type="button" data-save-season-boss>儲存當期 BOSS</button><small role="status" data-season-boss-status></small>
   <h3>怪物製造者標題 / Monster maker title</h3><p>此標題顯示於當期 BOSS 視窗的藝術家姓名上方。</p><label>中文<input name="bossArtistTitleZh" lang="zh-Hant" maxlength="${BOSS_ARTIST_TITLE_MAX}" data-i18n-ignore></label><label>English<input name="bossArtistTitleEn" lang="en" maxlength="${BOSS_ARTIST_TITLE_MAX}" data-i18n-ignore></label><button type="button" data-save-boss-artist-title>儲存 BOSS 藝術家標題</button><small role="status" data-boss-artist-title-status></small>
   <h3>當期 BOSS 閃卡底圖 · C Diamond Dust</h3><p>只套用當期 BOSS 底圖。下方可調整色彩，或一鍵套用已核准的 C 原版；怪物本身不會變色。</p>
   <div class="entry-boss-foil-preview boss-foil-stage" data-boss-foil-preview><img class="boss-original-backdrop" src="${new URL('../art/boss-spotlight-background.jpg',import.meta.url).href}" width="1536" height="1151" alt=""></div>
   <label>色相旋轉 <output data-boss-foil-value="hue"></output><input name="bossFoilHue" type="range" min="0" max="359" step="1"></label>
   <label>飽和度 <output data-boss-foil-value="saturation"></output><input name="bossFoilSaturation" type="range" min="0" max="100" step="1"></label>
   <label>閃卡強度（0% = 關閉） <output data-boss-foil-value="intensity"></output><input name="bossFoilIntensity" type="range" min="0" max="100" step="1"></label>
   <label>流光週期（秒） <output data-boss-foil-value="speed"></output><input name="bossFoilSpeed" type="range" min="3" max="16" step="1"></label>
   <small data-boss-foil-effect-state role="status"></small><button type="button" data-apply-approved-foil>套用已核准 C 閃卡（全服）</button><button type="button" data-save-boss-foil>儲存自訂 BOSS 底圖色彩</button><small role="status" data-boss-foil-status></small>
   <h3>右上燈泡操作說明</h3><label>中文（中）<textarea name="guide" lang="zh-Hant" rows="10" maxlength="4000" required></textarea></label><label>English (EN)<textarea name="guideEn" lang="en" rows="10" maxlength="4000" required></textarea></label><section data-guide-format-tools><h3>選取文字格式</h3><small>先在中文或英文欄位反白文字，再套用格式。</small><label>語言<select name="formatLanguage"><option value="guide">中文</option><option value="guideEn">English</option></select></label><label><input name="useColor" type="checkbox"> 字色 <input name="formatColor" type="color" value="#d00000"></label><label><input name="useBackground" type="checkbox"> 底色 <input name="formatBackground" type="color" value="#fff275"></label><label><input name="formatBold" type="checkbox"> 粗體</label><label><input name="formatItalic" type="checkbox"> 斜體</label><button type="button" data-apply-guide-format>套用至選取文字</button><button type="button" data-clear-guide-format>清除選取文字格式</button><p class="gallery-guide-copy" style="white-space:pre-wrap" data-guide-format-preview></p></section><button type="submit">儲存全服設定</button><small data-entry-status role="status"></small></form>`;
  const form=ui.content.querySelector('[data-entry-settings]'),f=form.elements,stage=form.querySelector('.entry-preview-stage'),sample=stage.querySelector('.loading-window'),login=form.querySelector('.entry-login-sample'),status=form.querySelector('[data-entry-status]'),backgrounds=form.querySelector('[data-entry-backgrounds]');
  if(current.revision>draft.revision)draft.guestLoginEnabled=current.guestLoginEnabled;
  f.guestLoginEnabled.checked=draft.guestLoginEnabled;
  form.querySelector('[data-save-guest-login]').onclick=async()=>{
   if(busy)return;const label=form.querySelector('[data-guest-login-status]'),guestLoginEnabled=f.guestLoginEnabled.checked;
   setBusy(true);try{
    const data=await network.request('/api/gm/entry-settings',{method:'POST',body:{guestLoginEnabled},timeoutMs:15000});
    if(data?.guestLoginEnabled!==guestLoginEnabled)throw Error(uiLanguage()==='en'?'Guest setting could not be verified.':'無法確認訪客設定已儲存。');
    applyEntryPresentation(data,network.base,data.zalgo);
    if(active()){draft.guestLoginEnabled=guestLoginEnabled;label.textContent=uiLanguage()==='en'?'Guest entry saved.':'已儲存訪客登入設定';}
   }catch(e){if(active())label.textContent=e.message;}finally{if(active())setBusy(false);}
  };
  const bosses=ui.world?.profile?.wildMonsterSpawns||[];
  for(const b of bosses.filter(b=>b.boss)){const option=document.createElement('option');option.value=b.id;option.textContent=(b.name||'BOSS')+(b.artistName?' · '+b.artistName:'')+(b.enabled?'':'（停用）');f.seasonBoss.append(option);}
  if(draft.seasonBossId&&!Array.from(f.seasonBoss.options).some(o=>o.value===draft.seasonBossId)){const option=document.createElement('option');option.value=draft.seasonBossId;option.textContent='已移除的 BOSS';f.seasonBoss.append(option);}
  f.seasonBoss.value=draft.seasonBossDisabled?'none':draft.seasonBossId||'';
  form.querySelector('[data-save-season-boss]').onclick=async()=>{if(busy)return;const label=form.querySelector('[data-season-boss-status]');setBusy(true);try{const data=await network.request('/api/gm/entry-settings',{method:'POST',body:f.seasonBoss.value==='none'?{seasonBossId:null,seasonBossDisabled:true}:{seasonBossId:f.seasonBoss.value||null},timeoutMs:15000});applyEntryPresentation(data,network.base);if(active()){draft.seasonBossId=normalizeEntrySettings(data).seasonBossId;draft.seasonBossDisabled=normalizeEntrySettings(data).seasonBossDisabled;label.textContent='已儲存當期 BOSS';}}catch(e){if(active())label.textContent=e.message;}finally{if(active())setBusy(false);}};
  if(current.revision>draft.revision)draft.bossArtistTitle=current.bossArtistTitle;
  f.bossArtistTitleZh.value=draft.bossArtistTitle.zh;f.bossArtistTitleEn.value=draft.bossArtistTitle.en;
  form.querySelector('[data-save-boss-artist-title]').onclick=async()=>{
   if(busy)return;const label=form.querySelector('[data-boss-artist-title-status]'),zh=f.bossArtistTitleZh.value.trim(),en=f.bossArtistTitleEn.value.trim();
   if(!zh||!en){label.textContent=uiLanguage()==='en'?'Enter both titles.':'請填寫中英文標題。';return;}
   setBusy(true);try{
    const data=await network.request('/api/gm/entry-settings',{method:'POST',body:{bossArtistTitle:{zh,en}},timeoutMs:15000});
    if(data?.bossArtistTitle?.zh!==zh||data?.bossArtistTitle?.en!==en)throw Error(uiLanguage()==='en'?'Title save could not be verified.':'無法確認標題已儲存，請重新操作。');
    applyEntryPresentation(data,network.base);
    if(active()){draft.bossArtistTitle=normalizeEntrySettings(data).bossArtistTitle;f.bossArtistTitleZh.value=draft.bossArtistTitle.zh;f.bossArtistTitleEn.value=draft.bossArtistTitle.en;label.textContent=uiLanguage()==='en'?'Title saved.':'已儲存全服標題';}
   }catch(e){if(active())label.textContent=e.message;}finally{if(active())setBusy(false);}
  };
  const foilPreview=form.querySelector('[data-boss-foil-preview]'),foilFields={hue:f.bossFoilHue,saturation:f.bossFoilSaturation,intensity:f.bossFoilIntensity,speed:f.bossFoilSpeed};
  const showFoil=(value)=>{const foil=normalizeBossFoil(value);for(const [key,input] of Object.entries(foilFields)){input.value=foil[key];form.querySelector('[data-boss-foil-value="'+key+'"]').textContent=foil[key]+(key==='hue'?'°':key==='speed'?' s':'%');}applyBossFoil(foilPreview,foil);form.querySelector('[data-boss-foil-effect-state]').textContent=foil.intensity===0?'閃卡已關閉（強度 0%）；玩家只會看到原始底圖。':foil.saturation===0?'飽和度 0%：閃卡不會顯示彩色。':'閃卡已啟用；C 原版為色相 0°、飽和度 100%、強度 78%、週期 7 秒。';};
  const readFoil=()=>{const entries=Object.entries(foilFields);if(entries.some(([,input])=>!Number.isInteger(input.valueAsNumber)||!input.checkValidity()))return null;return Object.fromEntries(entries.map(([key,input])=>[key,input.valueAsNumber]));};
  if(current.revision>draft.revision)draft.bossFoil=current.bossFoil;
  showFoil(draft.bossFoil);openFoilPreview=foilPreview;mountBossFoil(foilPreview);
  for(const input of Object.values(foilFields))input.addEventListener('input',()=>{const foil=readFoil();if(foil)showFoil(foil);});
  const saveFoil=async approved=>{
   if(busy)return;const label=form.querySelector('[data-boss-foil-status]'),bossFoil=approved?normalizeBossFoil(null):readFoil();
   if(!bossFoil){label.textContent='請輸入有效的閃卡色彩設定';return;}if(approved)showFoil(bossFoil);
   setBusy(true);try{
    const data=await network.request('/api/gm/entry-settings',{method:'POST',body:{bossFoil},timeoutMs:15000});
    if(!data?.bossFoil||Object.keys(bossFoil).some(k=>data.bossFoil[k]!==bossFoil[k]))throw Error('無法確認底圖設定已儲存，請重新操作');
    applyEntryPresentation(data,network.base);
    if(active()){draft.bossFoil=normalizeBossFoil(data.bossFoil);showFoil(draft.bossFoil);label.textContent=approved?'已套用 C Diamond Dust 原版至全服':bossFoil.intensity===0?'已儲存（閃卡關閉）':'已儲存當期 BOSS 底圖色彩';}
   }catch(e){if(active())label.textContent=e.message;}finally{if(active())setBusy(false);}
  };
  form.querySelector('[data-save-boss-foil]').onclick=()=>void saveFoil(false);
  form.querySelector('[data-apply-approved-foil]').onclick=()=>void saveFoil(true);
  f.guide.value=draft.guide;f.guideEn.value=draft.guideEn;f.loadingOpacity.value=draft.loadingOpacity;f.loginOpacity.value=draft.loginOpacity;
  const drawingPreview=form.querySelector('[data-drawing-guide-preview]'),drawingSize=form.querySelector('[data-drawing-guide-size]');
  stopWantedFrame(openDrawingPreview);openDrawingPreview=drawingPreview;
  f.drawingGuideZh.value=draft.drawingGuide.zh;f.drawingGuideEn.value=draft.drawingGuide.en;
  f.drawingGuideColor.value=draft.drawingGuide.color;f.drawingGuideSize.value=draft.drawingGuide.size;
  const readDrawing=()=>{draft.drawingGuide={zh:f.drawingGuideZh.value,en:f.drawingGuideEn.value,color:f.drawingGuideColor.value,size:+f.drawingGuideSize.value};};
  const previewDrawing=()=>{drawingSize.textContent=draft.drawingGuide.size+' px';renderEntryDrawingGuideText(drawingPreview,draft.drawingGuide,f.drawingGuidePreviewLanguage.value);mountEntryDrawingGuideFrame(drawingPreview);};
  const setBusy=v=>{busy=v;for(const el of form.querySelectorAll('button,input,textarea,select'))if(!el.closest('.entry-login-sample'))el.disabled=v;};
  const previewGuide=()=>renderGalleryGuideText(form.querySelector('[data-guide-format-preview]'),draft,f.formatLanguage.value==='guideEn'?'en':'zh');
  const read=()=>{for(const key of ['guide','guideEn']){if(draft[key]!==f[key].value){draft.guideFormats[key]=adjustGuideFormats(draft.guideFormats[key],draft[key],f[key].value);draft[key]=f[key].value;}}draft.loadingOpacity=+f.loadingOpacity.value;draft.loginOpacity=+f.loginOpacity.value;};
  const selections={};for(const key of ['guide','guideEn']){
   const remember=()=>{const input=f[key];if(input.selectionEnd>input.selectionStart)selections[key]=[input.selectionStart,input.selectionEnd];else if(document.activeElement===input)delete selections[key];};
   for(const event of ['select','keyup','pointerup','blur'])f[key].addEventListener(event,remember);
   f[key].addEventListener('focus',()=>{f.formatLanguage.value=key;previewGuide();});
   f[key].addEventListener('input',()=>delete selections[key]);
  }
  const formatSelection=clear=>{if(busy)return;read();const key=f.formatLanguage.value,input=f[key],[start,end]=input.selectionEnd>input.selectionStart?[input.selectionStart,input.selectionEnd]:selections[key]||[0,0];if(start===end){status.textContent='請先反白要設定格式的文字';return;}draft.guideFormats[key]=replaceGuideFormat(draft.guideFormats[key],start,end,clear?null:{color:f.useColor.checked?f.formatColor.value:null,background:f.useBackground.checked?f.formatBackground.value:null,bold:f.formatBold.checked,italic:f.formatItalic.checked},draft[key].length);previewGuide();status.textContent='文字格式已更新，請儲存全服設定';};
  form.querySelector('[data-apply-guide-format]').onclick=()=>formatSelection(false);
  form.querySelector('[data-clear-guide-format]').onclick=()=>formatSelection(true);
  f.formatLanguage.onchange=previewGuide;
  f.drawingGuidePreviewLanguage.onchange=previewDrawing;
  f.drawingGuideZh.onfocus=()=>{f.drawingGuidePreviewLanguage.value='zh';previewDrawing();};
  f.drawingGuideEn.onfocus=()=>{f.drawingGuidePreviewLanguage.value='en';previewDrawing();};
  const logicalWidth=()=>device==='mobile'?375:1280;
  const paint=()=>{stage.dataset.device=device;const size=draft.loadingSize[device],scale=Math.min(1,stage.clientWidth/logicalWidth())||1;stage.style.backgroundImage=cssImage(imageUrl(network.base,draft.loadingBackground[device]));sample.style.width=Math.min(size.width,logicalWidth()-36)+'px';sample.style.height=size.height?Math.min(size.height,(device==='mobile'?628:720)-36)+'px':'auto';sample.style.transform='scale('+scale+')';sample.style.opacity=String(draft.loadingOpacity/100);login.parentElement.dataset.device=device;login.parentElement.style.backgroundImage=stage.style.backgroundImage;login.style.opacity=String(draft.loginOpacity/100);for(const key of ['width','height','loadingOpacity','loginOpacity'])form.querySelector('[data-value="'+key+'"]').textContent=key==='width'?size.width+' px':key==='height'?(size.height?size.height+' px':'Auto'):draft[key]+'%';};
  const loadSize=()=>{f.width.value=draft.loadingSize[device].width;f.height.value=draft.loadingSize[device].height||180;paint();};
  const renderBackgrounds=()=>{backgrounds.replaceChildren();for(const d of ENTRY_DEVICES){const row=document.createElement('div');row.className='entry-background-row';const title=document.createElement('strong');title.textContent=d==='desktop'?'電腦版 1920 × 1080':'手機版 1080 × 1920';const thumbnail=document.createElement('div');thumbnail.className='entry-background-thumb';thumbnail.style.backgroundImage=cssImage(imageUrl(network.base,draft.loadingBackground[d]));const input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';input.setAttribute('aria-label',title.textContent);const clear=document.createElement('button');clear.type='button';clear.textContent='恢復綠色背景';const upload=async file=>{if(busy)return;if(file&&(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>ENTRY_IMAGE_MAX)){status.textContent='僅接受 JPG / PNG / WebP，最大 5 MB';return;}setBusy(true);status.textContent='儲存背景…';try{const res=await fetch(network.base+'/api/gm/entry-background?device='+d+(file?'':'&clear=1'),{method:'POST',headers:{Authorization:'Bearer '+network.token,...(file?{'Content-Type':file.type}:{})},body:file||undefined});const data=await res.json();if(!res.ok)throw Error(data.error);draft.loadingBackground=normalizeEntrySettings(data).loadingBackground;applyEntryPresentation(data,network.base);if(active()){status.textContent='背景已更新';renderBackgrounds();paint();}}catch(error){if(active())status.textContent=error.message;}finally{if(active())setBusy(false);}};input.onchange=()=>{if(input.files[0])void upload(input.files[0]);};clear.onclick=()=>void upload(null);row.append(title,thumbnail,input,clear);backgrounds.append(row);}};
  f.device.onchange=()=>{device=f.device.value;loadSize();};
  form.addEventListener('input',e=>{if(e.target.name?.startsWith('bossFoil'))return;read();if(e.target===f.width||e.target===f.height)draft.loadingSize[device][e.target.name]=+e.target.value;if(e.target===f.guide||e.target===f.guideEn||e.target===f.formatLanguage)previewGuide();if(e.target.name?.startsWith('drawingGuide')){readDrawing();previewDrawing();}paint();});
  form.querySelector('[data-auto-height]').onclick=()=>{draft.loadingSize[device].height=0;loadSize();};
  const handle=form.querySelector('[data-size-handle]');let drag=null;
  handle.onpointerdown=e=>{if(busy||e.button!==0)return;e.preventDefault();const r=sample.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,w:draft.loadingSize[device].width,h:draft.loadingSize[device].height||sample.offsetHeight,scale:r.width/Math.max(1,sample.offsetWidth)};handle.setPointerCapture(e.pointerId);};
  handle.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;const s=Math.max(.01,drag.scale);draft.loadingSize[device]={width:Math.max(160,Math.min(1000,Math.round(drag.w+2*(e.clientX-drag.x)/s))),height:Math.max(100,Math.min(700,Math.round(drag.h+2*(e.clientY-drag.y)/s)))};loadSize();};
  handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=()=>{drag=null;};
  form.onsubmit=async e=>{e.preventDefault();if(busy)return;read();readDrawing();setBusy(true);status.textContent='儲存中…';try{const data=await network.request('/api/gm/entry-settings',{method:'POST',body:{guide:draft.guide,guideEn:draft.guideEn,guideFormats:draft.guideFormats,drawingGuide:draft.drawingGuide,loadingSize:draft.loadingSize,loadingOpacity:draft.loadingOpacity,loginOpacity:draft.loginOpacity},timeoutMs:15000});applyEntryPresentation(data,network.base);if(active()){draft=normalizeEntrySettings(data);status.textContent='已儲存全服設定';loadSize();}}catch(error){if(active())status.textContent=error.message;}finally{if(active())setBusy(false);}};
  renderBackgrounds();loadSize();previewGuide();previewDrawing();
 });
}
