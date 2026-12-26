import {uiLanguage} from './ui-language.js';
import {drawBoss} from './boss-reward-art.js';
import {makeCollectModelThumbnail} from './collect-model-thumbnail.js';
import {makeCollectThumbnail,publishCollectThumbnail} from './collect-thumbnail.js';
import {artworkImageResidency} from './artwork-surface.js';
import {originalArtworkLOD} from './artwork-image-residency.js';
import {artworkVideoOwners} from './artwork-video-view.js';

// Never trigger an artwork load, GPU readback, video seek or full-size decode.
async function residentSnapshot(root,kind){
 if(kind==='model')return root.userData.model&&root.children[0]?makeCollectModelThumbnail(root.children[0]):null;
 if(kind==='video'){
  const video=artworkVideoOwners.get(root)?.video||root.userData.video;
  return video?.readyState>=2?makeCollectThumbnail(video):null;
 }
 const state=artworkImageResidency.get(root),texture=state?.texture||root.userData.depthParts?.front?.material?.map;
 if(!texture)return null;
 const lod=originalArtworkLOD(texture)?.levels?.find(level=>level.size===64);
 if(lod?.data&&lod.width*lod.height<=4096){
  const canvas=document.createElement('canvas');canvas.width=lod.width;canvas.height=lod.height;
  try{const ctx=canvas.getContext('2d');if(!ctx)return null;ctx.putImageData(new ImageData(new Uint8ClampedArray(lod.data),lod.width,lod.height),0,0);return await makeCollectThumbnail(canvas);}finally{canvas.width=canvas.height=0;}
 }
 // Old non-LOD stills/GIFs: use only already resident, bounded drawable pixels.
 const source=texture.image;
 if(!source?.width||!source.height||source.width*source.height>4194304||source.data)return null;
 return makeCollectThumbnail(source);
}
export function bindCollect(ui,network,arena){
 // Cache only tiny JPEG data URLs; one serial, on-demand recovery queue.
 const snapshotCache=new Map();let snapshotQueue=Promise.resolve();
 function snapshotFallback(entry,img){
  const key=JSON.stringify([entry.id,entry.mediaId||'']);
  const current=()=>opened&&ui.panelName==='collect'&&img.isConnected;
  const existing=snapshotCache.get(key);if(existing)return existing;
  let publish=Promise.resolve();
  const job=snapshotQueue.then(async()=>{
   if(!current())return null;
   const root=arena?.artworks.get(entry.id);
   if(!root||(entry.mediaId&&root.userData.record?.mediaId!==entry.mediaId))return null;
   await new Promise(resolve=>setTimeout(resolve,0));
   if(!current()||arena.artworks.get(entry.id)!==root)return null;
   const blob=await residentSnapshot(root,entry.kind);if(!blob)return null;
   // The original uploader or authenticated GM can repair the shared immutable
   // asset. Other collectors can display resident pixels without modifying it.
   const authorized=ui.world?.profile?.admin===true||ui.self?.profile?.admin===true||!!ui.self?.key&&root.userData.record?.owner===ui.self.key;
   if(entry.mediaId&&authorized)publish=publishCollectThumbnail(network,entry.mediaId,blob);
   return await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(typeof reader.result==='string'?reader.result:null);reader.onerror=reader.onabort=()=>resolve(null);reader.readAsDataURL(blob);});
  }).catch(()=>null);
  snapshotQueue=job.then(()=>publish);snapshotCache.set(key,job);
  if(snapshotCache.size>32)snapshotCache.delete(snapshotCache.keys().next().value);
  void job.then(value=>{if(!value&&snapshotCache.get(key)===job)snapshotCache.delete(key);});return job;
 }

 let epoch=0,page=0,monsterPage=0,opened=false,admin=false,tab='artworks',currentRequest=null;
 const panelActive=()=>opened&&ui.panelName===(admin?'gm-monster-catalogue':'collect');
 let artAbort=null,observer=null,canvases=[];
 function clearMonsterArt(){artAbort?.abort();artAbort=null;observer?.disconnect();observer=null;for(const canvas of canvases)canvas.width=canvas.height=0;canvases=[];}
 function replace(app){clearMonsterArt();ui.content.replaceChildren(app);}
 const t=(en,cn)=>uiLanguage()==='zh-Hant'?cn:en;
 function el(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!=null)e.textContent=value;return e;}
 function makeApp(){
 const app=el('section','wanted-app collect-app');app.dataset.i18nIgnore='';
 const tabs=el('nav','collect-tabs');tabs.setAttribute('aria-label',t('Collection','圖鑑'));
 if(admin){const back=el('button','',t('Return to GM','返回 GM'));back.type='button';back.onclick=()=>ui.openPanel('gm');tabs.append(back);}
 else for(const [key,label] of [['artworks','Artworks'],['monsters','Monsters']]){
  const b=el('button','',label);b.type='button';b.dataset.collectTab=key;b.setAttribute('aria-pressed',String(tab===key));b.onclick=()=>{if(tab===key)return;tab=key;void load(false);};tabs.append(b);
 }
 app.append(tabs);return app;
 }
 function render(data){
 const app=makeApp();
 app.append(el('p','collect-help',t('Artworks you have commented on or carried to a Collector and sold appear here. Comment on 10 different artworks OR sell 10 different artworks to earn one wing drawing scroll.','曾留言或搬運給藏家成功販售的作品會顯示在這裡。留言十件不同作品或售出十件不同作品，即可獲得一張翅膀繪卷。')));
 app.append(el('p','collect-progress',t('COMMENTS','留言')+' '+data.comments+'/10 · '+t('SOLD','販售')+' '+data.sales+'/10'),el('small','collect-reward',data.rewarded?t('Wing drawing scroll earned','已獲得翅膀繪卷'):t('Reward: 1 wing drawing scroll','獎勵：一張翅膀繪卷')));
 const grid=el('div','collect-grid');for(const entry of data.entries||[]){
 const card=el('article','collect-card'),picture=el('div','collect-picture'),fallback=el('span','',entry.kind==='video'?'VIDEO':entry.kind==='model'?'3D':'ART');picture.append(fallback);if(entry.kind==='video'||entry.kind==='model'){const type=el('small','collect-media-type',entry.kind==='video'?'VIDEO':'3D');picture.append(type);}
 if(entry.mediaId||['image','video','model'].includes(entry.kind)){
  const img=el('img');img.alt=entry.title||'Artwork';img.width=96;img.height=96;img.loading='lazy';img.decoding='async';img.onload=()=>{fallback.hidden=true;};
  const recover=async()=>{img.onerror=null;const src=await snapshotFallback(entry,img);if(!img.isConnected)return;if(src){img.onerror=()=>img.remove();img.src=src;}else img.remove();};
  img.onerror=()=>void recover();picture.append(img);
  if(entry.mediaId)img.src=network.base+'/api/collect-thumb/'+encodeURIComponent(entry.mediaId)+(entry.kind==='model'?'?snapshot=2':'');
  else if(entry.id==='platform-01')img.src=network.base+'/art/collect-builtin-platform-01.jpg?snapshot=2';
  else queueMicrotask(()=>void recover());
 }
 card.append(picture,el('b','collect-name',entry.title||'Untitled'),el('small','collect-flags',[entry.commented?t('COMMENT','留言'):'',entry.sold?t('SOLD','販售'):''].filter(Boolean).join(' · ')));grid.append(card);}
 if(!grid.children.length)grid.append(el('p','',t('No collected artworks yet.','尚未蒐集作品。')));app.append(grid);
 const controls=el('div','collect-pages');for(const [label,disabled,fn] of [[t('Previous','上一頁'),page===0,()=>{page--;void load(false);}],[t('Refresh','重新整理'),false,()=>void load(true)],[t('Next','下一頁'),!data.more,()=>{page++;void load(false);}]]){
 const b=el('button','',label);b.type='button';b.disabled=disabled;b.onclick=fn;controls.append(b);}
 app.append(controls);replace(app);
 }
 // The idle drawing is already stored losslessly in the existing paper atlas.
 // Restore one 256px bitmap at a time, only when its card is in view.
 function monsterArt(stage,entry){
 const canvas=el('canvas');canvas.width=canvas.height=0;canvas.setAttribute('aria-label',entry.name||'Monster');
 const fallback=el('span','collect-monster-fallback',t('Loading…','讀取中…'));stage.append(canvas,fallback);
 return {stage,canvas,fallback,entry};
 }
 function beginMonsterArt(art){
 artAbort=new AbortController();const signal=artAbort.signal;let queue=Promise.resolve();
 const enqueue=({canvas,fallback,entry})=>{
  queue=queue.then(async()=>{
   if(signal.aborted||!canvas.isConnected)return;
   canvas.width=canvas.height=256;
   try{await drawBoss(canvas,network.base,entry.media,signal);if(!signal.aborted)fallback.hidden=true;}
   catch{if(!signal.aborted){canvas.width=canvas.height=0;fallback.textContent=t('Image unavailable','無法讀取圖片');}}
  }).catch(()=>{});
 };
 canvases=art.map(a=>a.canvas);
 if(typeof IntersectionObserver==='function'){
  const map=new Map(art.map(a=>[a.stage,a]));
  observer=new IntersectionObserver(entries=>{if(signal.aborted)return;for(const item of entries)if(item.isIntersecting){observer.unobserve(item.target);enqueue(map.get(item.target));}},{root:ui.content});
  for(const a of art)observer.observe(a.stage);
 }else for(const a of art)enqueue(a);
 }
 const typeName=kind=>kind==='boss'?'BOSS':kind==='guardian'?t('Guardian','守護怪物'):t('Wild','野生怪物');
 function monsterDetail(entry,data){
 const app=makeApp(),close=el('button','collect-detail-close','×');close.type='button';close.setAttribute('aria-label',t('Close monster preview','關閉怪物預覽'));close.onclick=()=>{renderMonsters(data);const card=ui.content.querySelectorAll('.collect-monster-card')[data.entries.indexOf(entry)];card?.focus({preventScroll:true});};app.querySelector('.collect-tabs').append(close);
 const view=el('article','collect-monster-detail'),stage=el('div','collect-monster-stage'),art=monsterArt(stage,entry);
 view.append(stage,el('b','collect-name',entry.name||t('Untitled','未命名')),el('small','collect-flags',(entry.artistName?'by '+entry.artistName+' · ':'')+typeName(entry.kind)));
 app.append(view);replace(app);beginMonsterArt([art]);close.focus({preventScroll:true});
 }
 function renderMonsters(data){
 monsterPage=data.page;
 const app=makeApp(),art=[];
 app.append(el('p','collect-help',admin?t('Remove or restore an entry in the public catalogue. No monster or original artwork is deleted.','移除或恢復公開圖鑑項目，不會刪除怪物本體或原畫。'):t('All monsters drawn by players appear here automatically.','玩家繪製的怪物都會自動收錄於此。')));
 const grid=el('div','collect-grid collect-monster-grid');for(const entry of data.entries||[]){
  const card=el('button','collect-card collect-monster-card'),stage=el('div','collect-monster-stage');
  card.type='button';art.push(monsterArt(stage,entry));
  card.append(stage,el('b','collect-name',entry.name||t('Untitled','未命名')),el('small','collect-flags',(entry.artistName?'by '+entry.artistName+' · ':'')+typeName(entry.kind)));
  card.onclick=()=>monsterDetail(entry,data);
  if(admin){
   const row=el('article','collect-gm-card');const remove=el('button','collect-gm-remove',entry.hidden?t('Restore','恢復收錄'):t('Remove','刪除圖鑑項目'));
   remove.type='button';remove.dataset.catalogueHidden=String(!!entry.hidden);
   remove.onclick=async()=>{
    if(!panelActive()||remove.disabled)return;
    if(!entry.hidden&&!window.confirm(t('Remove this monster from the public catalogue? ','從公開怪物圖鑑移除此項目？')+(entry.name||'')))return;
    remove.disabled=true;const serial=epoch;
    try{const result=await network.request('/api/gm/monster-catalogue',{method:'POST',body:{action:entry.hidden?'restore':'remove',media:entry.media,name:entry.name,artistName:entry.artistName},timeoutMs:10000});if(serial===epoch&&panelActive()){if(!result.ok||result.hidden===!!entry.hidden)throw Error(t('Change not confirmed','伺服器未確認變更'));void load(false);}}
    catch(error){if(serial===epoch&&panelActive()){remove.disabled=false;ui.toast?.(String(error.message));}}
   };
   row.append(card,remove);grid.append(row);
  }else grid.append(card);
 }
 if(!grid.children.length)grid.append(el('p','',t('No drawn monsters yet.','尚無玩家繪製的怪物。')));
 app.append(grid);const controls=el('div','collect-pages');
 for(const [label,disabled,fn] of [[t('Previous','上一頁'),monsterPage===0,()=>{monsterPage--;void load(false);}],[t('Refresh','重新整理'),false,()=>void load(false)],[t('Next','下一頁'),!data.more,()=>{monsterPage++;void load(false);}]]){const b=el('button','',label);b.type='button';b.disabled=disabled;b.onclick=fn;controls.append(b);}
 app.append(controls);replace(app);beginMonsterArt(art);
 }
 async function load(sync){
 const serial=++epoch,selected=tab;currentRequest?.abort();const controller=new AbortController();currentRequest=controller;
 const app=makeApp();app.append(el('p','',t('Loading collection…','讀取圖鑑…')));replace(app);
 const active=()=>serial===epoch&&panelActive()&&tab===selected;
 try{
  const data=selected==='monsters'?await network.request((admin?'/api/gm/monster-catalogue':'/api/monster-catalogue')+'?page='+monsterPage,{timeoutMs:10000,abortController:controller}):await network.request('/api/collect?page='+page,{method:sync?'POST':'GET',...(sync?{body:{}}:{}),timeoutMs:10000,abortController:controller});
  if(active())selected==='monsters'?renderMonsters(data):render(data);
 }catch(error){if(active()){const app=makeApp(),b=el('button','',t('Retry','重試'));b.type='button';b.onclick=()=>void load(sync);app.append(el('p','',String(error.message)),b);replace(app);}}
 finally{if(currentRequest===controller)currentRequest=null;}
 }
 ui.addEventListener('collect-open',e=>{const gm=e.detail?.admin===true;if(gm&&(!ui.isGM?.()||ui.self?.gmSpectatorPreview))return;if(opened&&admin===gm)return;opened=true;admin=gm;page=monsterPage=0;tab=admin?'monsters':'artworks';const panel=ui.content.closest('#panel');if(panel&&!panel.querySelector('.collect-zalgo')){const border=el('div','collect-zalgo');border.setAttribute('aria-hidden','true');for(const side of ['top','right','bottom','left'])border.append(el('i','collect-zalgo-'+side));panel.append(border);}void load(true);});
 ui.addEventListener('panel',e=>{if((!e.detail.open||!panelActive())&&opened){opened=false;epoch++;currentRequest?.abort();clearMonsterArt();ui.content.closest('#panel')?.querySelector('.collect-zalgo')?.remove();if(!e.detail.open)ui.content.replaceChildren();}});
 ui.addEventListener('collect-sale',()=>{if(opened){page=0;if(tab==='artworks')void load(false);}});
 document.addEventListener('temple-language-change',()=>{if(opened)void load(false);});
}
