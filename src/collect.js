import {uiLanguage} from './ui-language.js';
export function bindCollect(ui,network){
 let epoch=0,page=0,opened=false;
 const t=(en,cn)=>uiLanguage()==='zh-Hant'?cn:en;
 function el(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!=null)e.textContent=value;return e;}
 function render(data){
 const app=el('section','wanted-app collect-app');app.dataset.i18nIgnore='';
 app.append(el('p','collect-help',t('Artworks you have commented on or carried to a Collector and sold appear here. Comment on 10 different artworks OR sell 10 different artworks to earn one wing canvas.','曾留言或搬運給藏家成功販售的作品會顯示在這裡。留言十件不同作品或售出十件不同作品，即可獲得一個翅膀畫布。')));
 app.append(el('p','collect-progress',t('COMMENTS','留言')+' '+data.comments+'/10 · '+t('SOLD','販售')+' '+data.sales+'/10'),el('small','collect-reward',data.rewarded?t('Wing canvas earned','已獲得翅膀畫布'):t('Reward: 1 wing canvas','獎勵：一個翅膀畫布')));
 const grid=el('div','collect-grid');for(const entry of data.entries||[]){
 const card=el('article','collect-card'),picture=el('div','collect-picture'),fallback=el('span','',entry.kind==='video'?'VIDEO':entry.kind==='model'?'3D':'ART');picture.append(fallback);if(entry.kind==='video'||entry.kind==='model'){const type=el('small','collect-media-type',entry.kind==='video'?'VIDEO':'3D');picture.append(type);}
 if(entry.mediaId){const img=el('img');img.alt=entry.title||'Artwork';img.width=96;img.height=96;img.loading='lazy';img.decoding='async';img.onload=()=>{fallback.hidden=true;};img.onerror=()=>img.remove();img.src=network.base+'/api/collect-thumb/'+encodeURIComponent(entry.mediaId);picture.append(img);}
 card.append(picture,el('b','collect-name',entry.title||'Untitled'),el('small','collect-flags',[entry.commented?t('COMMENT','留言'):'',entry.sold?t('SOLD','販售'):''].filter(Boolean).join(' · ')));grid.append(card);}
 if(!grid.children.length)grid.append(el('p','',t('No collected artworks yet.','尚未蒐集作品。')));app.append(grid);
 const controls=el('div','collect-pages');for(const [label,disabled,fn] of [[t('Previous','上一頁'),page===0,()=>{page--;void load(false);}],[t('Refresh','重新整理'),false,()=>void load(true)],[t('Next','下一頁'),!data.more,()=>{page++;void load(false);}]]){
 const b=el('button','',label);b.type='button';b.disabled=disabled;b.onclick=fn;controls.append(b);}
 app.append(controls);ui.content.replaceChildren(app);
 }
 async function load(sync){const serial=++epoch;ui.content.replaceChildren(el('p','',t('Loading collection…','讀取蒐集紀錄…')));
 try{const data=await network.request('/api/collect?page='+page,{method:sync?'POST':'GET',...(sync?{body:{}}:{}),timeoutMs:10000});if(serial===epoch&&opened&&ui.panelName==='collect')render(data);}
 catch(error){if(serial===epoch&&opened&&ui.panelName==='collect'){const b=el('button','',t('Retry','重試'));b.type='button';b.onclick=()=>void load(sync);ui.content.replaceChildren(el('p','',String(error.message)),b);}}
 }
 ui.addEventListener('collect-open',()=>{opened=true;page=0;const panel=ui.content.closest('#panel');if(panel&&!panel.querySelector('.collect-zalgo')){const border=el('div','collect-zalgo');border.setAttribute('aria-hidden','true');for(const side of ['top','right','bottom','left'])border.append(el('i','collect-zalgo-'+side));panel.append(border);}void load(true);});
 ui.addEventListener('panel',e=>{if((!e.detail.open||ui.panelName!=='collect')&&opened){opened=false;epoch++;ui.content.closest('#panel')?.querySelector('.collect-zalgo')?.remove();if(!e.detail.open)ui.content.replaceChildren();}});
 ui.addEventListener('collect-sale',()=>{if(opened){page=0;void load(false);}});
 document.addEventListener('temple-language-change',()=>{if(opened)void load(false);});
}
