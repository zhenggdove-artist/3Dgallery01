// Shared, versioned settings for the public entry screens; no image bytes in world snapshots.
export const ENTRY_GUIDE_DEFAULT="《GGTEMPLE》 是一座自由的虛擬藝廊。\n在這裡您可以點選 BUILD 功能上傳您的作品自由參與展出，\n或透過點選PAINT在周邊建築物上塗鴉。\n您可以將地圖上其他人的作品盜賣給地圖上的藏家快速賺取金錢\n接著在右上的功能欄位點選SHOP 可購買各種商品\n如果您還喜歡這個空間可以點選SUPPORT贊助GGdove NT$30，\n贊助後您的帳號可獲得一雙能自由塗鴉造型的永久翅膀。\nＡ鍵：攻擊／長按蓄氣／拿起／投擲物品";
export const ENTRY_GUIDE_EN_DEFAULT="GGTEMPLE is an open virtual gallery.\nUse BUILD to upload your work and exhibit freely.\nUse PAINT to leave graffiti on surrounding buildings.\nYou can steal and sell other people's artworks to collectors on the map to earn money quickly.\nOpen SHOP from the menu at the top right to buy items.\nIf you enjoy this space, you can support GGdove with NT$30 through SUPPORT.\nYour account will receive a permanent pair of wings that you can customise by drawing.\nA button: Attack / Hold to charge / Pick up / Throw items";
const LEGACY_DRAWING_GUIDE=Object.freeze({
 zh:'點選綠色禮物盒繪製一隻怪物加入這場鬧劇吧！\n點選紅色禮物盒替自己繪製一雙夢想ㄉ翅膀吧！',
 en:'Tap the green gift box to draw a monster and join the chaos!\nTap the red gift box to draw your dream wings!',
 color:'#111111',size:17
});
const MASK_GUIDE_LINE=Object.freeze({zh:'點選藍色禮物盒繪製自己的頭飾面具吧！',en:'Tap the blue gift box to draw your own headwear mask!'});
export const DRAWING_GUIDE_DEFAULT=Object.freeze({...LEGACY_DRAWING_GUIDE,zh:LEGACY_DRAWING_GUIDE.zh+'\n'+MASK_GUIDE_LINE.zh,en:LEGACY_DRAWING_GUIDE.en+'\n'+MASK_GUIDE_LINE.en});
export const DRAWING_GUIDE_MAX=240;
export const DRAWING_GUIDE_SIZE_MIN=11,DRAWING_GUIDE_SIZE_MAX=30;
const validDrawingCopy=v=>typeof v==='string'&&v.length<=DRAWING_GUIDE_MAX&&!!v.trim()&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v);
// The existing GM-authored copy was intentionally shorter and red. Extend
// precisely that revision, without overwriting any subsequent GM edits.
const CURRENT_DRAWING_GUIDE_COPY=Object.freeze({
 zh:'點選綠色/紅色禮物盒繪製一隻怪物/翅膀\n製造一些混沌吧！ᕦ⊙෴⊙ᕤ',
 en:'Tap the Green/Red gift box to draw a Monster/Wings and join the chaos!ᕦ⊙෴⊙ᕤ'
});
const UPDATED_DRAWING_GUIDE_COPY=Object.freeze({
 zh:'點選綠色/紅色/藍色禮物盒繪製怪物/翅膀/頭飾面具\n製造一些混沌吧！ᕦ⊙෴⊙ᕤ',
 en:'Tap the Green/Red/Blue gift box to draw a Monster/Wings/Headwear Mask and join the chaos!ᕦ⊙෴⊙ᕤ'
});
function drawingGuideCopy(value,locale){
 const copy=validDrawingCopy(value)?value.replace(/\r\n?/g,'\n').trim():null;
 if(!copy||copy===LEGACY_DRAWING_GUIDE[locale])return DRAWING_GUIDE_DEFAULT[locale];
 if(copy===CURRENT_DRAWING_GUIDE_COPY[locale])return UPDATED_DRAWING_GUIDE_COPY[locale];
 return copy;
}
export function normalizeDrawingGuide(value){
 const v=value||{},d=DRAWING_GUIDE_DEFAULT;
 return {zh:drawingGuideCopy(v.zh,'zh'),en:drawingGuideCopy(v.en,'en'),
  color:guideColor(v.color)||d.color,size:bounded(v.size,d.size,DRAWING_GUIDE_SIZE_MIN,DRAWING_GUIDE_SIZE_MAX)};
}
export const MONSTER_GUILD_BOOK_MAX=4000;
export const MONSTER_GUILD_BOOK_DEFAULT=Object.freeze({
 zh:'【守護怪物操作】\n點選守護怪物血條方塊下方的按鈕（同時指揮所有已召喚的守護怪物）：\n攻擊 — 攻擊模式。已有交戰對象時，即使你離開戰鬥，守護怪物仍會繼續攻擊，直到對方或自己被消滅。\n撤退 — 立即脫離戰鬥，返回你身邊。\n\n【如何幫怪物補血】\n關閉專心模式，靠近自己場上的守護怪物。等牠靜止並脫離戰鬥至少 3 秒，雙擊牠即可恢復最多 5% 最大生命值。\n\n【如何繪製怪物】\n點選綠色禮物盒使用怪物繪卷，依序畫輪廓、底色、紋理，調整骨架與尺寸，取名後儲存。勾選「線條閉合後填上底色」才會填色。AI 會評分怪物的藝術性，分數會影響初始素質。保留預設守護模式，最多可同時召喚 3 隻；在背包雙擊怪物圖示即可召喚或收回。守護怪物死亡後冷卻 60 秒才可再召喚。野生怪物則留在地圖上巡邏與重生，不會進入背包。',
 en:'GUARDIAN CONTROLS\nUse the buttons below the guardian health bars (controls all summoned guardians):\nATTACK — Attack mode. If a guardian is fighting an opponent, it keeps attacking even when you leave the fight, until either is defeated.\nRETREAT — Immediately disengage and return to your side.\n\nHOW TO HEAL A GUARDIAN\nTurn off Focus Mode and approach your own summoned guardian. Once it is still and out of combat for at least 3 seconds, double-click or double-tap it to restore up to 5% of its maximum HP.\n\nHOW TO DRAW A MONSTER\nTap the green gift box to use a monster drawing scroll. Draw the outline, base colour and texture, adjust the skeleton and size, then name and save it. Enable “Fill closed outlines” to fill closed shapes. AI rates the artwork and the score affects starting attributes. Keep the default guardian mode; you can summon up to 3 at once. Double-tap a monster in your bag to summon or stow it. A defeated guardian can be summoned again after a 60-second cooldown. Wild monsters patrol and respawn on the map instead of entering your bag.'
});
const validMonsterBookCopy=v=>typeof v==='string'&&v.length<=MONSTER_GUILD_BOOK_MAX&&!!v.trim()&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v);
export function normalizeMonsterGuildBook(value){
 const v=value||{},d=MONSTER_GUILD_BOOK_DEFAULT;
 // Migrate the old instructions in persisted GM-authored copies without
 // replacing other sections, language choices or custom guidance.
 const migrate=(text,lang)=>text.replace(/\r\n?/g,'\n').trim()
  .replace(/【守護怪物指令】\n在 CHAT 輸入並送出：/g,'【守護怪物操作】\n點選守護怪物血條方塊下方的按鈕（同時指揮所有已召喚的守護怪物）：')
  .replace(/GUARDIAN COMMANDS\nEnter and send these commands in CHAT:/g,'GUARDIAN CONTROLS\nUse the buttons below the guardian health bars (controls all summoned guardians):')
  .replace(/\/attack\b/gi,lang==='zh'?'攻擊':'ATTACK').replace(/\/back\b/gi,lang==='zh'?'撤退':'RETREAT');
 return {zh:validMonsterBookCopy(v.zh)?migrate(v.zh,'zh'):d.zh,en:validMonsterBookCopy(v.en)?migrate(v.en,'en'):d.en};
}
export const ENTRY_DEVICES=Object.freeze(['desktop','mobile']);
export const ENTRY_IMAGE_MAX=5*1024*1024;
const bounded=(v,fallback,min,max)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,Math.round(v))):fallback;
const imageId=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/i.test(v)?v:null;
// Bounded, non-overlapping plain-text style ranges; never accept HTML or arbitrary CSS.
const guideColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():null;
export function normalizeGuideFormats(value,length){
 if(!Array.isArray(value))return [];
 const result=[];let end=0;
 for(const r of value.slice(0,128)){
  if(!r||!Number.isInteger(r.start)||!Number.isInteger(r.end)||r.start<end||r.end<=r.start||r.end>length)continue;
  const style={color:guideColor(r.color),background:guideColor(r.background),bold:r.bold===true,italic:r.italic===true};
  if(!style.color&&!style.background&&!style.bold&&!style.italic)continue;
  result.push({start:r.start,end:r.end,...style});end=r.end;
 }
 return result;
}
export function replaceGuideFormat(ranges,start,end,style,length){
 if(start<0||end<=start||end>length)return normalizeGuideFormats(ranges,length);
 const next=[];
 for(const r of normalizeGuideFormats(ranges,length)){
  if(r.end<=start||r.start>=end)next.push(r);
  else{if(r.start<start)next.push({...r,end:start});if(r.end>end)next.push({...r,start:end});}
 }
 if(style)next.push({...style,start,end});
 return normalizeGuideFormats(next.sort((a,b)=>a.start-b.start),length);
}
export function adjustGuideFormats(ranges,before,after){
 if(before===after)return normalizeGuideFormats(ranges,after.length);
 let start=0,suffix=0;while(start<before.length&&start<after.length&&before[start]===after[start])start++;
 while(suffix<before.length-start&&suffix<after.length-start&&before[before.length-1-suffix]===after[after.length-1-suffix])suffix++;
 const oldEnd=before.length-suffix,delta=after.length-before.length,next=[];
 for(const r of normalizeGuideFormats(ranges,before.length)){
  if(r.end<=start)next.push(r);
  else if(r.start>=oldEnd)next.push({...r,start:r.start+delta,end:r.end+delta});
  else{if(r.start<start)next.push({...r,end:start});if(r.end>oldEnd)next.push({...r,start:oldEnd+delta,end:r.end+delta});}
 }
 return normalizeGuideFormats(next,after.length);
}
export const BOSS_ARTIST_TITLE_MAX=40;
export const BOSS_ARTIST_TITLE_DEFAULT=Object.freeze({zh:'怪物製造者',en:'MONSTER MAKER'});
const validBossArtistTitle=v=>typeof v==='string'&&v.trim().length>0&&v.length<=BOSS_ARTIST_TITLE_MAX&&!/[\x00-\x1f\x7f]/.test(v);
export function normalizeBossArtistTitle(value){
 return {zh:validBossArtistTitle(value?.zh)?value.zh.trim():BOSS_ARTIST_TITLE_DEFAULT.zh,en:validBossArtistTitle(value?.en)?value.en.trim():BOSS_ARTIST_TITLE_DEFAULT.en};
}
export const BOSS_FOIL_DEFAULT=Object.freeze({hue:0,saturation:100,intensity:78,speed:7});
const bossFoilRanges=Object.freeze({hue:[0,359],saturation:[0,100],intensity:[0,100],speed:[3,16]});
export function normalizeBossFoil(value){
 return Object.fromEntries(Object.entries(bossFoilRanges).map(([key,[min,max]])=>[key,bounded(value?.[key],BOSS_FOIL_DEFAULT[key],min,max)]));
}
function validBossFoil(value){
 return value&&Object.entries(bossFoilRanges).every(([key,[min,max]])=>Number.isInteger(value[key])&&value[key]>=min&&value[key]<=max);
}
// Apply only numeric, bounded settings to the independently composited foil.
export function applyBossFoil(element,value){
 const foil=normalizeBossFoil(value);
 element.style.setProperty('--boss-foil-hue',foil.hue+'deg');
 element.style.setProperty('--boss-foil-saturation',foil.saturation+'%');
 element.style.setProperty('--boss-foil-opacity',String(foil.intensity/100));
 element.style.setProperty('--boss-foil-duration',foil.speed+'s');
 // The selected preview is authored at full strength. The existing 78%
 // default reproduces it exactly, while 0 restores the unmodified source.
 element.style.setProperty('--boss-foil-video-opacity',String(Math.min(1,foil.intensity/78)));
 const brightness=1+Math.max(0,foil.intensity-78)/22*.15;
 element.style.setProperty('--boss-foil-video-brightness',String(brightness));
 element.style.setProperty('--boss-foil-video-filter',foil.hue===0&&foil.saturation===100&&brightness===1?'none':`hue-rotate(${foil.hue}deg) saturate(${foil.saturation}%) brightness(${brightness})`);
 const video=element.querySelector?.('.boss-foil-video');
 if(video)setBossFoilRate(video,foil.speed);
}
const activeBossFoils=new WeakMap();
function setBossFoilRate(video,speed){try{const rate=Math.max(.5,Math.min(2,BOSS_FOIL_DEFAULT.speed/speed));video.defaultPlaybackRate=rate;video.playbackRate=rate;}catch{}}
export function unmountBossFoil(element){if(element)activeBossFoils.get(element)?.();}
export function mountBossFoil(element){
 if(!element)return;
 unmountBossFoil(element);
 const layer=element.querySelector('.boss-foil-layer')||element;
 const poster=document.createElement('img');poster.className='boss-foil-poster';poster.alt='';poster.decoding='async';
 poster.onerror=()=>{poster.onerror=null;poster.remove();};
 poster.src=new URL('../../art/boss-foil-diamond-poster.jpg',import.meta.url).href;
 layer.append(poster);
 const preference=matchMedia('(prefers-reduced-motion: reduce)');
 let video=null,alternate=null,closed=false,watchdog=null;
 const clearWatchdog=()=>{if(watchdog!==null){clearTimeout(watchdog);watchdog=null;}};
 const release=()=>{
  clearWatchdog();
  if(!video)return;const current=video;video=null;
  layer.classList.remove('boss-foil-playing');current.onplaying=current.onerror=current.onwaiting=current.onstalled=current.onpause=null;
  // Clear handlers before pause/load, which can emit another media event.
  current.pause();current.removeAttribute('src');current.removeAttribute('poster');current.load();current.remove();
 };
 const releaseAlternate=()=>{
  layer.classList.remove('boss-foil-fallback');if(!alternate)return;
  const current=alternate;alternate=null;current.onload=current.onerror=null;current.removeAttribute('src');current.remove();
 };
 const canAnimate=()=>!closed&&!preference.matches&&!document.hidden;
 const showFallback=()=>{
  if(!canAnimate()||alternate)return;
  // Both stills come from the approved Diamond Dust video. If the browser
  // cannot play media, animate only their compositor opacity while this
  // modal is visible. No video decoder, canvas, RAF or persistent timer.
  const frame=document.createElement('img');alternate=frame;frame.className='boss-foil-alt';frame.alt='';frame.decoding='async';
  frame.onload=()=>{if(alternate===frame&&canAnimate())layer.classList.add('boss-foil-fallback');};
  frame.onerror=()=>{if(alternate===frame){frame.onload=frame.onerror=null;frame.remove();}};
  layer.append(frame);frame.src=new URL('../../art/boss-foil-diamond-alt.jpg',import.meta.url).href;
 };
 const synchronize=()=>{
  if(closed)return;
  if(!canAnimate()){release();releaseAlternate();return;}
  if(video||alternate)return;
  const current=document.createElement('video');video=current;current.className='boss-foil-video';current.setAttribute('aria-hidden','true');
  current.muted=true;current.defaultMuted=true;current.playsInline=true;current.autoplay=true;current.loop=true;current.preload='metadata';
  current.setAttribute('muted','');current.setAttribute('playsinline','');
  setBossFoilRate(current,parseFloat(element.style.getPropertyValue('--boss-foil-duration'))||BOSS_FOIL_DEFAULT.speed);
  const unavailable=()=>{if(video!==current)return;release();showFallback();};
  // Autoplay may remain pending indefinitely, or a decoder may stop after it
  // has begun. Use one cancellable deadline during startup/buffering only.
  const armWatchdog=()=>{if(video===current&&watchdog===null)watchdog=setTimeout(unavailable,3500);};
  current.onplaying=()=>{if(video===current){clearWatchdog();current.dataset.playing='true';layer.classList.add('boss-foil-playing');}};
  current.onerror=unavailable;current.onpause=unavailable;current.onwaiting=current.onstalled=armWatchdog;
  current.src=new URL('../../art/boss-foil-diamond.mp4',import.meta.url).href;
  layer.append(current);
  armWatchdog();
  try{current.play()?.catch(unavailable);}catch{unavailable();}
 };
 const cleanup=()=>{
  if(closed)return;closed=true;release();releaseAlternate();poster.onerror=null;poster.removeAttribute('src');poster.remove();
  if(preference.removeEventListener)preference.removeEventListener('change',synchronize);else preference.removeListener?.(synchronize);document.removeEventListener('visibilitychange',synchronize);activeBossFoils.delete(element);
 };
 activeBossFoils.set(element,cleanup);
 if(preference.addEventListener)preference.addEventListener('change',synchronize);else preference.addListener?.(synchronize);document.addEventListener('visibilitychange',synchronize);
 synchronize();
 return cleanup;
}
export function normalizeEntrySettings(value){
 const s=value||{},size=d=>({width:bounded(s.loadingSize?.[d]?.width,480,160,1000),height:bounded(s.loadingSize?.[d]?.height,0,0,700)});
 return {revision:bounded(s.revision,0,0,Number.MAX_SAFE_INTEGER),guestLoginEnabled:s.guestLoginEnabled===true,guide:typeof s.guide==='string'&&s.guide.length<=4000?s.guide:ENTRY_GUIDE_DEFAULT,
  guideEn:typeof s.guideEn==='string'&&s.guideEn.length<=4000&&s.guideEn.trim()?s.guideEn:ENTRY_GUIDE_EN_DEFAULT,
  guideFormats:{guide:normalizeGuideFormats(s.guideFormats?.guide,typeof s.guide==='string'&&s.guide.length<=4000?s.guide.length:ENTRY_GUIDE_DEFAULT.length),guideEn:normalizeGuideFormats(s.guideFormats?.guideEn,typeof s.guideEn==='string'&&s.guideEn.length<=4000&&s.guideEn.trim()?s.guideEn.length:ENTRY_GUIDE_EN_DEFAULT.length)},
  drawingGuide:normalizeDrawingGuide(s.drawingGuide),monsterGuildBook:normalizeMonsterGuildBook(s.monsterGuildBook),seasonBossId:imageId(s.seasonBossId),seasonBossDisabled:s.seasonBossDisabled===true,bossArtistTitle:normalizeBossArtistTitle(s.bossArtistTitle),bossFoil:normalizeBossFoil(s.bossFoil),
  loadingBackground:{desktop:imageId(s.loadingBackground?.desktop),mobile:imageId(s.loadingBackground?.mobile)},
  loadingSize:{desktop:size('desktop'),mobile:size('mobile')},
  loadingOpacity:bounded(s.loadingOpacity,100,10,100),loginOpacity:bounded(s.loginOpacity,100,10,100)};
}
export function updateEntrySettings(current,patch){
 const old=normalizeEntrySettings(current);
 if(patch&&Object.keys(patch).length===1&&Object.hasOwn(patch,'guestLoginEnabled')){
  if(typeof patch.guestLoginEnabled!=='boolean')throw Error('Invalid guest entry setting');
  return normalizeEntrySettings({...old,guestLoginEnabled:patch.guestLoginEnabled,revision:old.revision+1});
 }
 if(patch&&Object.hasOwn(patch,'seasonBossId')&&Object.keys(patch).every(k=>k==='seasonBossId'||k==='seasonBossDisabled')){
  if(patch.seasonBossId!==null&&!imageId(patch.seasonBossId))throw Error('Invalid season BOSS');
  if(Object.hasOwn(patch,'seasonBossDisabled')&&(typeof patch.seasonBossDisabled!=='boolean'||patch.seasonBossDisabled&&patch.seasonBossId!==null))throw Error('Invalid season BOSS mode');
  return normalizeEntrySettings({...old,seasonBossId:patch.seasonBossId,seasonBossDisabled:patch.seasonBossDisabled===true,revision:old.revision+1});
 }

 if(patch&&Object.keys(patch).length===1&&Object.hasOwn(patch,'bossFoil')){
  if(!validBossFoil(patch.bossFoil))throw Error('Invalid BOSS foil settings');
  return normalizeEntrySettings({...old,bossFoil:patch.bossFoil,revision:old.revision+1});
 }

 // Dedicated title update merges with the latest world settings.
 if(patch&&Object.keys(patch).length===1&&Object.hasOwn(patch,'bossArtistTitle')){
  const title=patch.bossArtistTitle;
  if(!validBossArtistTitle(title?.zh)||!validBossArtistTitle(title?.en))throw Error('BOSS title must be 1–'+BOSS_ARTIST_TITLE_MAX+' characters in each language');
  return normalizeEntrySettings({...old,bossArtistTitle:title,revision:old.revision+1});
 }

 // Book-only edit merges with latest settings; no unrelated GM fields changed.
 if(patch&&Object.keys(patch).length===1&&Object.hasOwn(patch,'monsterGuildBook')){
  const book=patch.monsterGuildBook;
  if(!validMonsterBookCopy(book?.zh)||!validMonsterBookCopy(book?.en))throw Error('怪物手冊中英文各須為 1–'+MONSTER_GUILD_BOOK_MAX+' 字');
  return normalizeEntrySettings({...old,monsterGuildBook:book,revision:old.revision+1});
 }
 if(typeof patch?.guide!=='string'||patch.guide.length>4000||!patch.guide.trim())throw Error('操作說明須為 1–4000 字');
 // Older GM clients omit guideEn; preserve the saved English text.
 const guideEn=Object.hasOwn(patch,'guideEn')?patch.guideEn:old.guideEn;
 if(typeof guideEn!=='string'||guideEn.length>4000||!guideEn.trim())throw Error('英文操作說明須為 1–4000 字');
 const drawingGuide=Object.hasOwn(patch,'drawingGuide')?patch.drawingGuide:old.drawingGuide;
 if(!validDrawingCopy(drawingGuide?.zh)||!validDrawingCopy(drawingGuide?.en))throw Error('新手進場說明的中英文各須為 1–'+DRAWING_GUIDE_MAX+' 字');
 if(!guideColor(drawingGuide.color)||!Number.isInteger(drawingGuide.size)||drawingGuide.size<DRAWING_GUIDE_SIZE_MIN||drawingGuide.size>DRAWING_GUIDE_SIZE_MAX)throw Error('Invalid new player guide style');
 for(const d of ENTRY_DEVICES){const v=patch.loadingSize?.[d];if(!v||!Number.isInteger(v.width)||v.width<160||v.width>1000||!Number.isInteger(v.height)||v.height!==0&&(v.height<100||v.height>700))throw Error('Invalid loading window size');}
 for(const key of ['loadingOpacity','loginOpacity'])if(!Number.isInteger(patch[key])||patch[key]<10||patch[key]>100)throw Error('Invalid opacity');
 return normalizeEntrySettings({...old,guide:patch.guide.replace(/\r\n?/g,'\n'),guideEn:guideEn.replace(/\r\n?/g,'\n'),drawingGuide,guideFormats:{guide:Object.hasOwn(patch,'guideFormats')?normalizeGuideFormats(patch.guideFormats?.guide,patch.guide.length):adjustGuideFormats(old.guideFormats.guide,old.guide,patch.guide),guideEn:Object.hasOwn(patch,'guideFormats')?normalizeGuideFormats(patch.guideFormats?.guideEn,guideEn.length):adjustGuideFormats(old.guideFormats.guideEn,old.guideEn,guideEn)},loadingSize:patch.loadingSize,loadingOpacity:patch.loadingOpacity,loginOpacity:patch.loginOpacity,revision:old.revision+1});
}
export const entryImageType=(type,b)=>b.length>=12&&(type==='image/png'?b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10:type==='image/jpeg'?b[0]===255&&b[1]===216&&b[2]===255:type==='image/webp'?String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP':false);
