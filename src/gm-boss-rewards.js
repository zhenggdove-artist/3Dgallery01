import {uiLanguage} from './ui-language.js';
const t=(en,zh)=>uiLanguage()==='zh-Hant'?zh:en;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
export function bindGmBossRewards(ui,network){
 let generation=0,active=null;
 function open(id){
  if(!ui.isGM()||ui.self?.gmSpectatorPreview)return;
  if(active){const previous=active;active=null;previous.close();previous.remove();}const ticket=++generation,dialog=el('dialog',undefined,'artist-market-dialog gm-boss-reward-dialog');active=dialog;
  const header=el('header'),title=el('strong',t('BOSS reward settings','BOSS 掉落物設定')),x=el('button','×');x.type='button';x.onclick=()=>dialog.close();header.append(title,x);
  const body=el('form',undefined,'entry-settings-form'),context=el('p',t('Loading…','載入中…')),category=el('select'),item=el('select'),save=el('button',t('Save reward','儲存掉落物')),status=el('small');status.setAttribute('role','status');
  const categories=[['auto',t('Automatic (original wings/headwear)','自動（原作者的翅膀／頭飾）')],['monster',t('Monster','怪物')],['wing',t('Wing','翅膀')],['headwear',t('Headwear','頭飾')]];
  for(const [value,label] of categories){const option=el('option',label);option.value=value;category.append(option);}
  const label=(text,control)=>{const n=el('label',text);n.append(control);return n;};
  const hint=el('small',t('Only original drawings by this BOSS artist are eligible. A removed selection falls back to a BOSS drawing scroll.','只能指定此 BOSS 原作者繪製的物件；已失效的指定獎勵會改發 BOSS 繪卷。'));
  body.append(context,label(t('1. Category','1. 選擇分類'),category),label(t('2. Specific artwork','2. 選擇特定物件'),item),hint,save,status);save.type='submit';dialog.append(header,body);
  let data=null,busy=true;
  const valid=()=>active===dialog&&dialog.open&&ticket===generation&&ui.isGM();
  function setItems(selected=''){
   item.replaceChildren();const automatic=category.value==='auto',list=data?.options?.filter(v=>v.kind===category.value)||[];
   const blank=el('option',automatic?t('Automatic','自動'):t('Select an original artwork','請選擇原作'));blank.value='';item.append(blank);
   for(const v of list){const option=el('option',v.name+' · '+t('Artist: ','作者：')+(v.artistName||data.artistName||t('Unrecorded','未記錄')));option.value=v.id;item.append(option);}
   if(selected&&!list.some(v=>v.id===selected)){const stale=el('option',t('Removed or unavailable','已失效／已移除'));stale.value=selected;stale.disabled=true;item.append(stale);}
   item.value=selected||'';category.disabled=busy;item.disabled=busy||automatic;save.disabled=busy||(!automatic&&!list.some(v=>v.id===item.value));
  }
  function render(){
   context.textContent=data.bossName+' · '+t('Artist: ','作者：')+(data.artistName||t('Unrecorded','未記錄'));
   category.value=data.selection?.kind||'auto';setItems(data.selection?.id||'');
  }
  category.onchange=()=>setItems();item.onchange=()=>setItems(item.value);
  body.onsubmit=async e=>{e.preventDefault();if(!valid()||busy||save.disabled)return;const selection=category.value==='auto'?null:{kind:category.value,id:item.value};
   busy=true;setItems(item.value);status.textContent=t('Saving…','儲存中…');
   try{const result=await network.request('/api/gm/boss-reward',{method:'POST',body:{bossId:id,selection},timeoutMs:10000});if(valid()){data=result;busy=false;render();status.textContent=t('Saved successfully','已儲存掉落設定');}}
   catch(error){if(valid()){busy=false;setItems(item.value);status.textContent=error.message;}}
  };
  dialog.addEventListener('close',()=>{if(active===dialog)active=null;dialog.remove();},{once:true});
  document.body.append(dialog);dialog.showModal();setItems();
  void network.request('/api/gm/boss-reward?id='+encodeURIComponent(id),{timeoutMs:10000}).then(r=>{if(valid()){data=r;busy=false;render();}}).catch(e=>{if(valid())status.textContent=e.message;});
 }
 ui.addEventListener('gm-boss-reward-open',e=>open(e.detail?.id));
 return {open};
}
