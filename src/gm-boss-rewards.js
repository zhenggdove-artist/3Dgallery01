import {uiLanguage} from './ui-language.js';
import {drawBoss,itemPreview} from './boss-reward-art.js';
const t=(en,zh)=>uiLanguage()==='zh-Hant'?zh:en;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const PAGE=8;
const same=(a,b)=>a?.kind===b?.kind&&a?.id===b?.id;
export function bindGmBossRewards(ui,network){
 let generation=0,active=null;
 function open(id){
  if(!ui.isGM()||ui.self?.gmSpectatorPreview)return;
  if(active){const previous=active;active=null;previous.close();previous.remove();}
  const ticket=++generation,dialog=el('dialog',undefined,'artist-market-dialog gm-boss-reward-dialog');active=dialog;
  const header=el('header'),title=el('strong',t('BOSS reward settings','BOSS 掉落物設定')),x=el('button','×');x.type='button';x.onclick=()=>dialog.close();header.append(title,x);
  const body=el('form',undefined,'entry-settings-form'),context=el('p',t('Loading…','載入中…')),current=el('p',undefined,'gm-boss-current'),category=el('select'),grid=el('div',undefined,'gm-boss-reward-grid'),pager=el('div',undefined,'gm-boss-reward-pages'),prev=el('button','‹'),next=el('button','›'),pageText=el('span'),save=el('button',t('Save reward','儲存掉落物')),status=el('small');status.setAttribute('role','status');
  prev.type=next.type='button';pager.append(prev,pageText,next);
  const categories=[['auto',t('Automatic (original wings/headwear)','自動（原作者的翅膀／頭飾）')],['monster',t('Monster','怪物')],['wing',t('Wing','翅膀')],['headwear',t('Headwear','頭飾')]];
  for(const [value,label] of categories){const option=el('option',label);option.value=value;category.append(option);}
  const label=el('label',t('1. Category','1. 選擇分類'));label.append(category);
  const featureLabel=el('label',undefined,'gm-boss-feature-toggle'),feature=el('input');feature.type='checkbox';feature.checked=true;
  featureLabel.append(feature,document.createTextNode(t('Also show this BOSS and reward in the seasonal announcement','同時更新當期 BOSS 公告為此 BOSS 與掉落物')));
  const featuredStatus=el('small');
  const hint=el('small',t('Applies to the next defeat immediately, including the currently alive BOSS. Existing dropped loot is unchanged.','儲存後立即適用於這隻 BOSS 的下一次擊敗，不必重新生成；已經掉在地上的獎勵不會改動。'));
  body.append(context,current,label,el('strong',t('2. Specific artwork','2. 選擇特定物件')),grid,pager,featuredStatus,featureLabel,hint,save,status);save.type='submit';dialog.append(header,body);
  let data=null,busy=true,selection=null,page=0,artAbort=null;
  const valid=()=>active===dialog&&dialog.open&&ticket===generation&&ui.isGM();
  const list=()=>data?.options?.filter(v=>v.kind===category.value)||[];
  const chosen=()=>list().find(v=>v.id===selection?.id&&v.kind===selection?.kind);
  function controls(){
   const automatic=category.value==='auto',max=Math.max(1,Math.ceil(list().length/PAGE));
   category.disabled=busy;feature.disabled=busy||!data?.featureEligible;save.disabled=busy||(!automatic&&!chosen());
   prev.disabled=busy||page===0;next.disabled=busy||page>=max-1;
   pager.hidden=automatic||max<=1;
   pageText.textContent=(page+1)+' / '+max;
   for(const card of grid.querySelectorAll('[data-reward-id]')){card.disabled=busy;card.setAttribute('aria-pressed',String(!automatic&&card.dataset.rewardId===selection?.id));}
  }
  function releaseArt(){
   artAbort?.abort();artAbort=null;
   for(const c of grid.querySelectorAll('canvas'))c.width=c.height=0;
   for(const img of grid.querySelectorAll('img'))img.removeAttribute('src');
  }
  function renderCards(){
   releaseArt();grid.replaceChildren();artAbort=new AbortController();const signal=artAbort.signal;
   const options=list(),automatic=category.value==='auto';
   if(automatic)grid.append(el('p',t('Automatic: original artist wings/headwear, or BOSS scroll if none.','自動：原作者翅膀／頭飾，沒有適用物件時則掉落 BOSS 繪卷。')));
   else if(!options.length)grid.append(el('p',t('No eligible original artworks in this category.','這個分類沒有符合條件的原作。')));
   const queue=[];
   for(const v of options.slice(page*PAGE,(page+1)*PAGE)){
    const card=el('button',undefined,'gm-boss-reward-card'),art=el('span',t('Loading…','載入中…'),'gm-boss-reward-art'),name=el('strong',v.name),credit=el('small',t('Artist: ','作者：')+(v.artistName||data?.artistName||t('Unrecorded','未記錄')));
    card.type='button';card.dataset.rewardId=v.id;card.append(art,name,credit);card.onclick=()=>{if(busy)return;selection={kind:v.kind,id:v.id};controls();};grid.append(card);queue.push({v,art});
   }
   // At most two atlas decodes/fallback reads concurrently, eight artworks
   // per page. No image work while the settings window is closed.
   const load=async()=>{while(queue.length&&!signal.aborted){
    const {v,art}=queue.shift();
    try{
     if(v.kind==='monster'){
      const canvas=el('canvas');canvas.width=canvas.height=256;canvas.setAttribute('aria-label',v.name);art.replaceChildren(canvas);await drawBoss(canvas,network.base||'',v.media,signal);
     }else if(!await itemPreview(art,v,ui.world,null,signal)){
      const detail=await network.request('/api/gm/boss-reward?id='+encodeURIComponent(id)+'&art='+encodeURIComponent(v.id),{timeoutMs:8000,abortController:artAbort});
      if(signal.aborted||!art.isConnected)return;
      if(!await itemPreview(art,v,{customWings:[detail.art]},null,signal))throw Error('Artwork unavailable');
     }
    }catch{if(!signal.aborted&&art.isConnected){for(const canvas of art.querySelectorAll('canvas'))canvas.width=canvas.height=0;art.textContent=t('Art unavailable','圖案無法載入');}}
   }};
   if(queue.length){void load();void load();}
   controls();
  }
  function render(){
   context.textContent=data.bossName+' · '+t('Artist: ','作者：')+(data.artistName||t('Unrecorded','未記錄'))+' · '+(data.active?t('On map','場上') : t('Not on map','尚未生成'))+(data.featured?' · '+t('Featured BOSS','當期 BOSS'):'')+' · #'+String(data.bossId||id).slice(-8);
   featuredStatus.textContent=t('Currently announced BOSS: ','目前公告的 BOSS：')+(data.featuredBossName||t('None','無'))+(data.featured?'':t(' (different from this BOSS)','（與正在設定的 BOSS 不同）'));
   if(!data.featureEligible)feature.checked=false;
   const effective=data.options.filter(o=>data.effectiveIds?.includes(o.id));
   current.textContent=t('Current reward: ','目前實際掉落：')+(data.selection?(effective.find(o=>o.id===data.selection.id)?.name||t('Unavailable — BOSS scroll','原作已失效，掉落 BOSS 繪卷')):(effective.length?t('Automatic (','自動（')+effective.length+t(' artworks)',' 件原作）'):t('BOSS drawing scroll','BOSS 繪卷')));
   selection=data.selection||null;category.value=selection?.kind||'auto';
   page=Math.max(0,Math.floor(list().findIndex(v=>v.id===selection?.id)/PAGE));renderCards();
  }
  category.onchange=()=>{selection=null;page=0;renderCards();};
  prev.onclick=()=>{if(page>0){page--;renderCards();}};next.onclick=()=>{if(page+1<Math.ceil(list().length/PAGE)){page++;renderCards();}};
  body.onsubmit=async e=>{
   e.preventDefault();if(!valid()||busy||save.disabled)return;
   const desired=category.value==='auto'?null:selection;
   const shouldFeature=feature.checked&&!feature.disabled;
   busy=true;controls();status.textContent=t('Saving…','儲存中…');
   try{
    const result=await network.request('/api/gm/boss-reward',{method:'POST',body:{bossId:id,selection:desired,expectedRevision:data.rewardRevision,feature:shouldFeature},timeoutMs:15000});
    if(!valid())return;
    if(!same(result.selection,desired)||shouldFeature&&!result.featured||desired&&(!Array.isArray(result.effectiveIds)||result.effectiveIds.length!==1||result.effectiveIds[0]!==desired.id))throw Error(t('Server did not confirm this reward. Reopen the settings.','伺服器未確認這項掉落物，請重新開啟設定。'));
    data=result;busy=false;render();status.textContent=shouldFeature?t('Verified saved — announcement and next defeat use this reward','已確認儲存，當期公告與下一次擊敗均已更新'):t('Verified saved — next defeat uses this reward','已確認儲存，下一次擊敗立即生效');
   }catch(error){if(valid()){busy=false;controls();status.textContent=error.message;}}
  };
  dialog.addEventListener('close',()=>{releaseArt();if(active===dialog)active=null;dialog.remove();},{once:true});
  document.body.append(dialog);dialog.showModal();controls();
  void network.request('/api/gm/boss-reward?id='+encodeURIComponent(id),{timeoutMs:10000}).then(r=>{if(valid()){data=r;busy=false;render();}}).catch(e=>{if(valid())status.textContent=e.message;});
 }
 ui.addEventListener('gm-boss-reward-open',e=>open(e.detail?.id));return {open};
}
