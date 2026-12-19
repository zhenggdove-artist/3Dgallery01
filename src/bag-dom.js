// Reconcile BAG's authored markup without detaching a live image. Attribute
// writes are conditional so an unchanged img.src never restarts decoding.
export function patchBagNode(current,next){
 if(current.isEqualNode(next))return current;
 if(current.nodeType!==next.nodeType||current.nodeName!==next.nodeName||
    current.namespaceURI!==next.namespaceURI||
    (current.nodeName==='IMG'&&((current.getAttribute('data-preview-src')!==next.getAttribute('data-preview-src'))||
      (!next.hasAttribute('data-preview-src')&&current.getAttribute('src')!==next.getAttribute('src'))||
      current.getAttribute('data-preview')!==next.getAttribute('data-preview')))){
  current.replaceWith(next);return next;
 }
 if(current.nodeType!==1){if(current.nodeValue!==next.nodeValue)current.nodeValue=next.nodeValue;return current;}
 if(current.nodeName==='CANVAS'){
  if(current.hasAttribute('data-guard-size')&&next.hasAttribute('data-guard-size')&&next.getAttribute('data-preview-src')!==current.getAttribute('data-preview-src')){current.replaceWith(next);return next;}
  return current;
 }
 for(const attr of [...current.attributes])
  if(attr.name!=='data-preview-recovery'&&!(attr.name==='src'&&current.nodeName==='IMG'&&next.hasAttribute('data-preview-src'))&&!next.hasAttribute(attr.name))current.removeAttribute(attr.name);
 for(const attr of [...next.attributes])
  if(current.getAttribute(attr.name)!==attr.value)current.setAttribute(attr.name,attr.value);
 if(current.nodeName==='IMG')return current;
 const before=[...current.childNodes],after=[...next.childNodes];
 for(let i=0;i<after.length;i++){
  if(before[i])patchBagNode(before[i],after[i]);
  else current.append(after[i]);
 }
 for(let i=after.length;i<before.length;i++)before[i].remove();
 return current;
}

// Stable representative instance UID distinguishes stacked items and copies of
// different qualities. An equip-only update does not move a single grid node.
export function reconcileBagGrid(grid,next,key=node=>node.getAttribute('data-bag-key')??(node.hasAttribute('data-wing-canvas')?'canvas-credit':'empty')){
 const buckets=new Map();
 for(const node of [...grid.children]){
  const k=key(node);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(node);
 }
 let cursor=grid.firstElementChild;
 for(const fresh of [...next.children]){
  const previous=buckets.get(key(fresh))?.shift();
  const wasCursor=previous&&previous===cursor;
  const live=previous?patchBagNode(previous,fresh):fresh;
  if(!wasCursor)grid.insertBefore(live,cursor);
  cursor=live.nextElementSibling;
 }
 for(const bucket of buckets.values())for(const node of bucket)node.remove();
}

 // Retain live product cells and their decoded image sources during selection.
 export function patchShopContent(content,markup){
  const layout=content.querySelector('.shop-layout');
  if(!layout){content.innerHTML=markup;return;}
  const template=document.createElement('template');template.innerHTML=markup;
  const fresh=template.content,nextLayout=fresh.querySelector('.shop-layout');
  // A positional header patch must never reconcile a header against a layout.
  const oldChildren=[...content.children],newChildren=[...fresh.children];
  if(!nextLayout||oldChildren.length!==newChildren.length||oldChildren.indexOf(layout)!==newChildren.indexOf(nextLayout)||oldChildren.some((node,i)=>node.nodeName!==newChildren[i].nodeName||node.className!==newChildren[i].className&&node!==layout)||content.querySelectorAll('.shop-layout').length!==1){content.replaceChildren(...fresh.childNodes);return;}
  const grid=layout.querySelector('.shop-grid'),nextGrid=nextLayout.querySelector('.shop-grid');
  const detail=layout.querySelector('.shop-detail'),nextDetail=nextLayout.querySelector('.shop-detail');
  if(!grid||!nextGrid||!detail||!nextDetail){content.innerHTML=markup;return;}
  const headers=[...fresh.children];
  for(const [i,node] of [...content.children].entries())if(node!==layout)patchBagNode(node,headers[i]);
  if(layout.className!==nextLayout.className)layout.className=nextLayout.className;
  reconcileBagGrid(grid,nextGrid,node=>node.getAttribute('data-shop-select')??'empty');
  if(!detail.isEqualNode(nextDetail))detail.replaceChildren(...nextDetail.childNodes);
 }
