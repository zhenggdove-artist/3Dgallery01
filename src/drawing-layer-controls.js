// Editor-local controls, never participate in the drawing layout or world frames.
export const MAX_DRAW_LAYERS=6;
export function drawingLayersMarkup(t){return `<div class="drawing-layer-controls"><button type="button" data-draw-layers-toggle aria-expanded="false">${t('Layers','圖層')} <span data-draw-layer-count>1</span></button>
 <div class="drawing-layer-panel" data-draw-layer-panel hidden><div class="drawing-layer-title"><strong>${t('Layers','圖層')}</strong><button type="button" data-draw-layer-close aria-label="${t('Close layers','關閉圖層')}">×</button></div>
 <div data-draw-layer-list class="drawing-layer-list" role="group" aria-label="${t('Top layer first','上方圖層優先')}"></div>
 <button type="button" data-draw-layer-add>＋ ${t('New layer','新增圖層')}</button><small>${t('Drag ≡ to reorder.','拖曳 ≡ 排序。')}</small></div></div>`;}
export function bindDrawingLayers(root,t,{order,selected,select,add,reorder,locked=()=>false}){
 const $=s=>root.querySelector(s),list=$('[data-draw-layer-list]'),panel=$('[data-draw-layer-panel]'),toggle=$('[data-draw-layers-toggle]'),plus=$('[data-draw-layer-add]');
 let drag=null;
 function open(show){panel.hidden=!show;toggle.setAttribute('aria-expanded',String(show));}
 const render=()=>{
  const ids=order();$('[data-draw-layer-count]').textContent=String(ids.length);plus.disabled=ids.length>=MAX_DRAW_LAYERS||locked();
  list.replaceChildren();
  for(const id of [...ids].reverse()){
   const idx=ids.indexOf(id),row=document.createElement('div');row.className='drawing-layer-row';row.dataset.drawLayerId=String(id);
   const btn=(text,label,fn,disabled=false)=>{const b=document.createElement('button');b.type='button';b.textContent=text;if(label)b.setAttribute('aria-label',label);b.onclick=fn;b.disabled=disabled;return b;};
   const handle=btn('≡',t('Drag to reorder','拖曳排序'),null,locked());handle.className='drawing-layer-handle';
   const name=btn(t('Layer ','圖層 ')+(id+1),null,()=>{if(!locked()){select(id);render();}},locked());name.className='drawing-layer-select';name.setAttribute('aria-pressed',String(id===selected()));
   handle.onpointerdown=e=>{if(locked()||e.button!==0)return;e.preventDefault();drag={id,pointer:e.pointerId};try{handle.setPointerCapture(e.pointerId);}catch{}row.classList.add('drawing-layer-dragging');};
   const hit=e=>{const node=document.elementFromPoint(e.clientX,e.clientY)?.closest('.drawing-layer-row');return node&&list.contains(node)?node:null;};
   handle.onpointermove=e=>{if(drag?.pointer!==e.pointerId)return;const target=hit(e);for(const n of list.children)n.classList.toggle('drawing-layer-drop',n===target&&n!==row);};
   handle.onpointerup=e=>{if(drag?.pointer!==e.pointerId)return;drag=null;const target=hit(e);if(target&&!locked())reorder(id,+target.dataset.drawLayerId);render();};
   handle.onpointercancel=handle.onlostpointercapture=()=>{drag=null;row.classList.remove('drawing-layer-dragging');for(const n of list.children)n.classList.remove('drawing-layer-drop');};
   row.append(handle,name,btn('↑',t('Move up','上移'),()=>{reorder(id,ids[idx+1]);render();},idx===ids.length-1||locked()),btn('↓',t('Move down','下移'),()=>{reorder(id,ids[idx-1]);render();},idx===0||locked()));list.append(row);
  }
 };
 toggle.onclick=()=>{if(!locked())open(panel.hidden);};$('[data-draw-layer-close]').onclick=()=>open(false);
 plus.onclick=()=>{if(!locked()&&order().length<MAX_DRAW_LAYERS){add();render();}};
 render();return {render,close:()=>open(false)};
}
