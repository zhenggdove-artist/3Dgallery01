import {drawBoss,itemPreview,loadBossPortrait} from './boss-reward-art.js';
import {mountWantedFrame,stopWantedFrame} from './wanted-list.js';
import {uiLanguage} from './ui-language.js';
import {normalizeBossArtistTitle,applyBossFoil,mountBossFoil,unmountBossFoil} from './shared/entry-settings.js';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const t=(zh,en)=>uiLanguage()==='en'?en:zh;
const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/i.test(id);
const source=(base,path,id)=>base+path+encodeURIComponent(id);

export function bindBossSpotlight({ui,network,world,ready,canOpen,lock=()=>{}}){
 let modal,panel,content,abort=null,attempted=false,closing=false,session=0,timer=null,foilStage=null,foilRevision=-1;
 const isOpen=()=>!!modal?.open;
 function clear(){
  clearTimeout(timer);timer=null;abort?.abort();abort=null;
  if(!modal?.open)return;
  unmountBossFoil(content.querySelector('.boss-foil-stage'));foilStage=null;foilRevision=-1;stopWantedFrame(panel);for(const c of content.querySelectorAll('canvas'))c.width=c.height=0;
  for(const img of content.querySelectorAll('img'))img.removeAttribute('src');
  content.replaceChildren();modal.close();modal.classList.remove('boss-fading');closing=false;lock(false);
 }
 function close(){
  if(!isOpen()||closing)return;closing=true;abort?.abort();
  // Native dialog remains modal during the fade; no click-through to attacks.
  modal.classList.add('boss-fading');timer=setTimeout(clear,190);
 }
 function ensure(){
  if(modal)return;
  modal=el('dialog','boss-spotlight-dialog');modal.id='boss-spotlight-dialog';modal.setAttribute('aria-label',t('怪物製造者','Monster maker'));modal.dataset.i18nIgnore='';
  panel=el('section','entry-drawing-guide-window boss-spotlight-window');
  const title=el('header','boss-spotlight-title','BOSSSSSSS / GGTEMPLE');const x=el('button','boss-spotlight-x','×');x.type='button';x.setAttribute('aria-label','Close');title.append(x);
  content=el('div','boss-spotlight-content');const footer=el('footer','boss-spotlight-footer');
  panel.append(title,content,footer);modal.append(panel);document.body.append(modal);
  modal.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();close();});
  modal.addEventListener('cancel',event=>{event.preventDefault();close();});
  for(const event of ['pointerdown','pointerup','touchstart','touchend','mousedown','mouseup'])modal.addEventListener(event,e=>e.stopPropagation());
 }
 function show(boss,status,signal){
  ensure();if(closing)return;
  unmountBossFoil(content.querySelector('.boss-foil-stage'));foilStage=null;foilRevision=-1;content.replaceChildren();
  const artistTitle=normalizeBossArtistTitle(boss?.artistTitle);
  panel.querySelector('footer').textContent=t('點選任意處關閉','Click anywhere to close');
  if(!boss){content.append(el('p','boss-spotlight-empty',status||t('目前尚未指定當期 BOSS','No featured BOSS this season')));}
  else{
   const profile=el('section','boss-profile');
   const portrait=el('div','boss-profile-image');
   portrait.textContent=t('藝術家','ARTIST');
   if(validId(boss.artist?.avatar))void loadBossPortrait(portrait,source(network.base,'/api/wanted/media/',boss.artist.avatar),boss.artist.name||'',boss.artist.crop,signal);
   const info=el('div','boss-profile-info');info.append(el('small','boss-kicker',t(artistTitle.zh,artistTitle.en)),el('h2','',boss.artist?.name||t('藝術家未署名','Artist uncredited')));
   if(boss.artist?.quote)info.append(el('p','boss-artist-quote',boss.artist.quote));
   if(boss.artist?.website)info.append(el('small','boss-artist-site',boss.artist.website));
   if(!boss.artist?.quote&&!boss.artist?.website)info.append(el('p','boss-artist-quote',t('尚未提供個人簡介','Profile not provided')));
   profile.append(portrait,info);
   const hero=el('section','boss-hero');hero.append(el('h2','boss-headline','The Boss'));
   const imageArea=el('div','boss-original-art'),foilLayer=el('div','boss-foil-layer'),backdrop=el('img','boss-original-backdrop'),drawing=el('canvas');backdrop.width=1536;backdrop.height=1151;backdrop.alt='';backdrop.decoding='async';backdrop.src=new URL('../art/boss-spotlight-background.jpg',import.meta.url).href;drawing.width=drawing.height=256;drawing.setAttribute('aria-label',boss.name);imageArea.classList.add('boss-foil-stage');applyBossFoil(imageArea,boss.foil);foilStage=imageArea;
   // API and realtime snapshots can arrive in either order; use the newer
   // settings revision, never let an older world snapshot erase a GM save.
   const live=world()?.entrySettings,serverRevision=Number.isSafeInteger(boss.foilRevision)?boss.foilRevision:null;
   foilRevision=serverRevision??(Number.isSafeInteger(live?.revision)?live.revision:-1);
   if(serverRevision!==null&&Number.isSafeInteger(live?.revision)&&live.revision>foilRevision&&live.bossFoil){foilRevision=live.revision;applyBossFoil(imageArea,live.bossFoil);}foilLayer.append(backdrop);imageArea.append(foilLayer,drawing);hero.append(imageArea,el('p','boss-art-name',boss.name));
   const reward=el('section','boss-reward');reward.append(el('span','boss-reward-badge',t('擊敗獎勵','DEFEAT REWARD')));
   const row=el('div','boss-reward-row'),slot=el('div','boss-reward-image');const info2=el('div','boss-reward-description');row.append(slot,info2);reward.append(row);
   if(boss.reward){const reward=boss.reward,kind=reward.kind==='monster'?t('怪物','monster'):reward.kind==='headwear'?t('頭飾','headwear'):t('翅膀','wing');slot.textContent=kind;info2.append(el('strong','',reward.name),el('small','boss-reward-artist',t('作者：','Artist: ')+(reward.artistName||boss.artist?.name||t('未記錄','Unrecorded'))),el('p','',reward.count>1?t('擊敗後隨機掉落作者的 '+reward.count+' 款物件之一','One of '+reward.count+' artist-designed rewards drops on defeat'):t('擊敗後掉落藝術家自繪'+kind,'Artist-designed '+kind+' drops on defeat')));
    if(reward.kind==='monster'){const canvas=el('canvas');canvas.width=canvas.height=256;slot.replaceChildren(canvas);void drawBoss(canvas,network.base,reward.media,signal).catch(()=>{if(!signal.aborted&&canvas.isConnected)slot.textContent=kind;});}else void itemPreview(slot,reward,world(),network,signal);
   }
   else {slot.textContent='BOSS';info2.append(el('strong','',t('BOSS 繪卷','BOSS drawing scroll')),el('p','',t('藝術家尚無可掉落物件時，獎勵繪卷','Awarded when no artist-designed item is available')));}
   content.append(profile,hero,reward);
   void drawBoss(drawing,network.base,boss.media,signal).then(()=>{
    if(signal.aborted||!drawing.isConnected)return;
    // Use an ordinary immutable image on the separate foreground plane. Keep
    // the already decoded canvas until the lossless PNG is actually displayed.
    let src;try{src=drawing.toDataURL('image/png');}catch{return;}
    if(!src.startsWith('data:image/png'))return;
    const img=el('img','boss-original-drawing');img.alt=boss.name;
    img.onload=()=>{img.onload=img.onerror=null;if(signal.aborted||!drawing.isConnected)return;drawing.replaceWith(img);drawing.width=drawing.height=0;};
    img.onerror=()=>{img.onload=img.onerror=null;img.removeAttribute('src');};
    img.src=src;
   }).catch(()=>{if(!signal.aborted&&drawing.isConnected){drawing.remove();const message=el('p','boss-original-error',t('原始圖案暫時無法載入','Original drawing unavailable'));message.style.cssText='position:absolute;inset:0;margin:0;display:grid;place-items:center;text-align:center;pointer-events:none';imageArea.append(message);}});
  }
  if(!modal.open){modal.showModal();lock(true);mountWantedFrame(panel,world()?.wantedSettings?.zalgo);}
  mountBossFoil(content.querySelector('.boss-foil-stage'));
 }
 async function open(manual=false){
  if(!ready()||!canOpen()||isOpen()||abort)return;
  const ticket=session;abort=new AbortController();const signal=abort.signal;
  if(manual)show(null,t('載入中…','Loading…'),signal);
  try{
   const data=await network.request('/api/boss-spotlight',{timeoutMs:7000,abortController:abort});
   if(signal.aborted||session!==ticket||!ready())return;
   if(manual||data.boss&&canOpen())show(data.boss,null,signal);else if(data.boss&&!canOpen())attempted=false;
  }catch(error){if(manual&&!signal.aborted&&isOpen())show(null,t('暫時無法載入 BOSS 資料','Unable to load BOSS information'),signal);}
  finally{if(!isOpen()&&session===ticket)abort=null;}
 }
 function sync(){
  if(!ready()){if(attempted||abort||isOpen()){session++;attempted=false;clear();}return;}
  if(foilStage&&isOpen()&&!closing){const live=world()?.entrySettings;if(Number.isSafeInteger(live?.revision)&&live.revision>foilRevision&&live.bossFoil){foilRevision=live.revision;applyBossFoil(foilStage,live.bossFoil);}}
  if(!attempted&&canOpen()){attempted=true;void open();}
 }
 ui.addEventListener('boss-spotlight-open',()=>{if(!ready()||!canOpen())return;ui.hud.classList.remove('functions-open');document.getElementById('function-toggle').setAttribute('aria-expanded','false');attempted=true;void open(true);});
 return {sync,isOpen,hide:clear};
}
