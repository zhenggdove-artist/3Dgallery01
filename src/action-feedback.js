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
