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
