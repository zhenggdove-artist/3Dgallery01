// Event-only acknowledgement. The receipt outlives panels closed on success.
const states=new WeakMap();
let receipt,hide;
export function actionFeedback(container,selector,place=false){
 const buttons=()=>selector?container?.querySelectorAll?.(selector)||[]:[container];
 for(const b of buttons()){
  if(!b?.dataset)continue;
  const state=states.get(b)||{label:b.textContent};
  clearTimeout(state.timer);states.set(b,state);
  b.dataset.commit='busy';b.setAttribute('aria-busy','true');
  b.textContent=place?'放置中…':'儲存中…';
 }
 return ok=>{
  const label=place?'✓ 已放置':'✓ 已儲存';
  for(const b of buttons()){
   if(!b?.dataset)continue;
   const state=states.get(b)||{label:b.textContent};
   b.removeAttribute('aria-busy');
   const reset=()=>{b.textContent=state.label;delete b.dataset.commit;states.delete(b);};
   if(!ok){reset();continue;}
   states.set(b,state);b.dataset.commit='done';b.textContent=label;
   state.timer=setTimeout(reset,1350);
  }
  if(!ok||typeof document==='undefined'||!document.body)return;
  if(!receipt){
   receipt=document.createElement('div');receipt.id='commit-receipt';
   receipt.setAttribute('role','status');document.body.append(receipt);
  }
  clearTimeout(hide);receipt.hidden=false;receipt.textContent=label;
  hide=setTimeout(()=>{receipt.hidden=true;},1600);
 };
}

let centralArtworkNotice;
export function showCentralArtworkNotice(language){
 const zh=language!=='en';
 if(!centralArtworkNotice){
  const dialog=document.createElement('dialog');dialog.id='central-artwork-notice';
  dialog.setAttribute('aria-labelledby','central-artwork-notice-title');
  dialog.innerHTML='<header><strong id="central-artwork-notice-title"></strong><button type="button" autofocus>×</button></header><p></p><small></small>';
  dialog.addEventListener('click',()=>dialog.close());
  document.body.append(dialog);centralArtworkNotice=dialog;
 }
 const dialog=centralArtworkNotice;dialog.lang=zh?'zh-Hant':'en';
 dialog.querySelector('strong').textContent=zh?'這裡不能放作品':'Artwork placement blocked';
 dialog.querySelector('p').textContent=zh?'中央留言區是玩家重生的地方，請把作品放到圓圈外。':'The central WRITE circle is the player respawn area. Place your artwork outside the circle.';
 dialog.querySelector('small').textContent=zh?'點任意處關閉':'Click anywhere to close';
 dialog.querySelector('button').setAttribute('aria-label',zh?'關閉':'Close');
 if(!dialog.open)dialog.showModal();
}

// Validate only at save time; no render-loop work or recurring timers.
export function bindDrawingNameValidation(field){
 const invalid='drawing-name-invalid',flash='drawing-name-flash';
 const clear=()=>{field.classList.remove(invalid,flash);field.removeAttribute('aria-invalid');};
 const edited=()=>{field.classList.remove(flash);if(field.value.trim())clear();};
 const ended=e=>{if(e.animationName==='drawing-name-required')field.classList.remove(flash);};
 field.addEventListener('input',edited);
 field.addEventListener('animationend',ended);
 return {
  value(){
   const name=field.value.trim();
   if(name){clear();return name;}
   field.setAttribute('aria-invalid','true');field.classList.add(invalid,flash);
   field.focus({preventScroll:true});field.scrollIntoView({block:'nearest',inline:'nearest'});
   return '';
  },
  dispose(){clear();field.removeEventListener('input',edited);field.removeEventListener('animationend',ended);}
 };
}

// Request explicit consent before exporting/uploading or redeeming a wild monster.
export function confirmWildMonsterRelease(english,signal){
 return new Promise(resolve=>{
  if(signal?.aborted){resolve(false);return;}
  const dialog=document.createElement('dialog');
  dialog.id='wild-monster-release-confirm';dialog.lang=english?'en':'zh-Hant';dialog.dataset.i18nIgnore='';
  dialog.setAttribute('aria-labelledby','wild-release-title');dialog.setAttribute('aria-describedby','wild-release-help');
  dialog.innerHTML='<header id="wild-release-title"></header><p id="wild-release-help"></p><footer><button type="button" data-wild-release-cancel autofocus></button><button type="button" data-wild-release-confirm></button></footer>';
  dialog.querySelector('header').textContent=english?'Release this monster into the wild?':'確定要野放這隻怪物嗎？';
  dialog.querySelector('p').textContent=english?'This monster will patrol and respawn on the public map, and will not enter your bag as a guardian. Confirming spends one monster drawing scroll.':'野放後，怪物將在公開地圖巡邏及重生，不會作為守護怪物進入你的背包。確認後將消耗一張怪物繪卷。';
  const cancel=dialog.querySelector('[data-wild-release-cancel]'),confirm=dialog.querySelector('[data-wild-release-confirm]');
  cancel.textContent=english?'Cancel':'取消';confirm.textContent=english?'Release monster':'確認野放';
  let settled=false;
  const finish=value=>{
   if(settled)return;settled=true;signal?.removeEventListener('abort',abort);
   if(dialog.open)dialog.close();dialog.remove();resolve(value);
  };
  const abort=()=>finish(false);
  cancel.addEventListener('click',abort);
  confirm.addEventListener('click',()=>finish(true));
  dialog.addEventListener('cancel',e=>{e.preventDefault();abort();});
  dialog.addEventListener('close',abort);
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  signal?.addEventListener('abort',abort,{once:true});
  try{document.body.append(dialog);dialog.showModal();}catch{abort();}
 });
}
