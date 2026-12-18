import {SHOP_ITEMS} from './shared/catalog.js';
import {isDelisted} from './shared/shop-retirement.js';
import {previewMarkup,hydrateItemPreviews,releaseInventoryPreviews} from './item-preview.js';
import {uploadEncodedMedia} from './media-ui.js';

const human=[[128,88,128,155],[128,72,128,30],[109,64,145,64],[91,88,45,143],[165,88,211,143],[109,162,87,237],[147,162,169,237],[0,0,0,0]];
const animal=[[85,114,165,114],[182,89,214,58],[193,91,236,98],[153,139,148,219],[177,139,199,219],[70,139,52,219],[94,139,105,219],[62,107,20,61]];
const labels=['軀幹','頭','下顎','左臂／前腳','右臂／前腳','左腿／後腳','右腿／後腳','尾巴'];
const colors=['#ffd33f','#67d6ff','#fe7891','#4ae384','#ac88ff','#ff8a36','#26ddd5','#eb64e5'];
const hex=n=>Math.round(n).toString(16).padStart(2,'0');
function layer(width=256,height=256){
 const c=document.createElement('canvas');c.width=width;c.height=height;return c.getContext('2d');
}
// Bind once, never in the frame loop. Overlap the cut by two pixels to
// keep neighbouring pieces joined, and crop empty space from each quad.
export function bake(ctx,bones,quad){
 const source=ctx.getImageData(0,0,256,256).data;
 const atlas=layer(1024,512),image=atlas.createImageData(1024,512);
 const limits=bones.map(()=>[255,255,0,0]),dist=new Float64Array(8);
 let used=false;
 for(let i=0;i<65536;i++){
  if(!source[i*4+3])continue;
  used=true;
  const x=i%256,y=i>>8;
  let best=Infinity;
  for(let j=0;j<(quad?8:7);j++){
   const [a,b,c,d]=bones[j],dx=c-a,dy=d-b;
   const u=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
   dist[j]=(a+dx*u-x)**2+(b+dy*u-y)**2;best=Math.min(best,dist[j]);
  }
  const threshold=(Math.sqrt(best)+2)**2;
  for(let j=0;j<(quad?8:7);j++)if(dist[j]<=threshold){
   const out=4*((y+(j>>2)*256)*1024+x+(j%4)*256);
   for(let k=0;k<4;k++)image.data[out+k]=source[i*4+k];
   const r=limits[j];r[0]=Math.min(r[0],x);r[1]=Math.min(r[1],y);r[2]=Math.max(r[2],x);r[3]=Math.max(r[3],y);
  }
 }
 if(!used)throw Error('請先畫出底面');
 atlas.putImageData(image,0,0);
 return {canvas:atlas.canvas,bounds:limits.flatMap(r=>r[0]>r[2]?[0,0,0,0]:r).map(hex).join(''),
  pivots:bones.flatMap(b=>b.slice(0,2)).map(hex).join('')};
}

export function openPaperEditor({network,sendAction,ui}){
 if(document.getElementById('paper-editor'))return;
 const dlg=document.createElement('dialog');dlg.id='paper-editor';
 dlg.innerHTML=`<style>
 #paper-editor{width:min(660px,94vw);max-height:90dvh;padding:10px;background:#ccc;color:#111;font:14px system-ui;overflow:auto;overscroll-behavior:contain}
 #paper-editor::backdrop{background:#15172d99}
 #paper-editor header,#paper-editor footer,#paper-editor nav{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0}
 #paper-editor button,#paper-editor select{color:#111;background:#eee;padding:5px;border:2px outset #ddd;font:inherit}
 #paper-editor [aria-pressed=true],#paper-editor [data-save]{background:#122a84;color:white}
 #paper-editor canvas{display:block;width:min(100%,44dvh);margin:auto;aspect-ratio:1;touch-action:none;background:repeating-conic-gradient(#dedede 0 25%,#fff 0 50%) 0/24px 24px}
 #paper-editor [data-items]{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:4px}
 #paper-editor article{background:white;padding:5px;font-size:12px}
 #paper-editor article img,#paper-editor article span{display:block;width:54px;height:54px;object-fit:contain;margin:auto}
 #paper-editor input{width:auto;vertical-align:middle}#paper-editor label{display:inline-block;padding:3px}
 </style>
 <header><b>GM ／ 紙片敵人</b><select data-type><option>雙足</option><option>四足＋尾巴</option></select>
 <label>Lv <input data-level type=number min=1 max=999 value=1></label><button data-close style="margin-left:auto">關閉</button></header>
 <nav><button data-tab=0>1 底面</button><button data-tab=1>2 紋理</button><button data-tab=2>3 骨架</button>
 <input data-color type=color value="#413a85" aria-label="顏色"><input type=range min=1 max=60 value=18 data-size aria-label="筆寬">
 <button data-erase>橡皮擦</button><button data-undo>復原</button></nav>
 <canvas width=256 height=256></canvas><p data-help></p>
 <b>Art Master</b><div data-art></div>
 <details><summary>武器技能</summary><nav><button data-prev>上一頁</button><output></output><button data-next>下一頁</button></nav><div data-items></div></details>
 <footer><button data-save>在目前位置生成</button><strong data-status role=status></strong></footer>`;
 document.body.append(dlg);
 const $=sel=>dlg.querySelector(sel),canvas=$('canvas'),view=canvas.getContext('2d'),layers=[layer(),layer()],flat=layer();
 const history=[],chosen=new Set(['swipe','stomp']),items=$('[data-items]');
 let quad=false,bones=structuredClone(human),tab=0,erase=false,drag=null,page=0,cached=null,busy=false;
 const point=e=>{
  const r=canvas.getBoundingClientRect(),clip=v=>Math.min(255,Math.max(0,Math.round(v)));
  return [clip((e.clientX-r.left)*256/r.width),clip((e.clientY-r.top)*256/r.height)];
 };
 function render(){
  flat.clearRect(0,0,256,256);flat.drawImage(layers[0].canvas,0,0);
  flat.globalCompositeOperation='source-atop';flat.drawImage(layers[1].canvas,0,0);flat.globalCompositeOperation='source-over';
  view.clearRect(0,0,256,256);view.drawImage(flat.canvas,0,0);
  if(tab===2)bones.slice(0,quad?8:7).forEach(([x,y,u,v],i)=>{
   view.strokeStyle='#222';view.lineWidth=4;view.beginPath();view.moveTo(x,y);view.lineTo(u,v);view.stroke();
   view.strokeStyle=view.fillStyle=colors[i];view.lineWidth=2;view.stroke();
   view.beginPath();view.arc(x,y,6,0,Math.PI*2);view.fill();view.strokeStyle='#111';view.stroke();
   view.fillRect(u-4,v-4,8,8);view.strokeRect(u-4,v-4,8,8);
  });
 }
 function tools(){
  for(const b of dlg.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',+b.dataset.tab===tab);
  $('[data-erase]').setAttribute('aria-pressed',erase);
  $('[data-help]').innerHTML=tab===2?'拖曳圓點定位關節，方點對準末端。鄰近筆畫會跟著骨頭動。<br>'+labels.slice(0,quad?8:7).map((s,i)=>'<b style="background:'+colors[i]+'">'+s+'</b>').join(' '):tab?'紋理只顯示在底面內。':'畫出完整剪影，手腳、下顎與尾巴留出間隙。可切換骨架查看位置。';
  render();
 }
 function stroke(e){
  if(!drag||drag.id!==e.pointerId)return;
  const [x,y]=point(e);cached=null;
  if(tab===2){bones[drag.i][drag.j]=x;bones[drag.i][drag.j+1]=y;}
  else{
   const c=layers[tab];c.globalCompositeOperation=erase?'destination-out':'source-over';
   c.strokeStyle=$('[data-color]').value;c.lineWidth=+$('[data-size]').value;c.lineCap='round';
   c.beginPath();c.moveTo(drag.x,drag.y);c.lineTo(x===drag.x&&y===drag.y?x+.01:x,y);c.stroke();
   drag.x=x;drag.y=y;
  }
  render();
 }
 canvas.onpointerdown=e=>{
  if(drag||busy)return;
  const [x,y]=point(e);let i=0,j=0,best=22;
  if(tab===2){
   bones.slice(0,quad?8:7).forEach((b,k)=>{for(const t of [0,2]){
    const d=Math.hypot(x-b[t],y-b[t+1]);if(d<best){best=d;i=k;j=t;}
   }});
   if(best===22)return;
  }
  history.push({tab,data:tab===2?structuredClone(bones):layers[tab].getImageData(0,0,256,256)});
  if(history.length>12)history.shift();
  drag={id:e.pointerId,x,y,i,j};canvas.setPointerCapture(e.pointerId);stroke(e);
 };
 canvas.onpointermove=stroke;
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null;};
 dlg.onclick=e=>{
  if(busy||drag)return;
  const b=e.target.dataset;
  if(b.tab)tab=+b.tab;
  else if('erase'in b)erase=!erase;
  else if('undo'in b&&history.length){
   const h=history.pop();tab=h.tab;cached=null;
   if(tab===2)bones=h.data;else layers[tab].putImageData(h.data,0,0);
  }else return;
  tools();
 };
 $('[data-type]').onchange=e=>{quad=!!e.target.selectedIndex;bones=structuredClone(quad?animal:human);history.length=0;cached=null;tools();};
 const check=(key,text)=>`<label><input type=checkbox data-skill="${key}" ${chosen.has(key)?'checked':''}>${text}</label>`;
 $('[data-art]').innerHTML=[['swipe','揮拳／咬擊'],['stomp','跳躍震地'],['beam','光束'],['freeze','冰凍'],['venom','毒液']].map(a=>check(...a)).join('');
 dlg.onchange=e=>{const k=e.target.dataset.skill;if(k)chosen[e.target.checked?'add':'delete'](k);};
 const weapons=SHOP_ITEMS.filter(w=>w.slot==='weapon'&&!isDelisted(ui.world,w.id));
 function show(n){
  releaseInventoryPreviews(items);items.replaceChildren();
  if(!$('details').open)return;
  const pages=Math.max(1,Math.ceil(weapons.length/8));page=(n+pages)%pages;
  $('output').textContent=(page+1)+' / '+pages;
  items.innerHTML=weapons.slice(page*8,page*8+8).map(w=>'<article>'+previewMarkup(w,{defer:true})+w.name+'<br>'+
   (w.id==='black-cat'?check(w.id,'狙擊'):check('basic:'+w.id,'普通')+check(w.id,'蓄力'))+'</article>').join('');
  void hydrateItemPreviews(items);
 }
 $('details').ontoggle=()=>show(page);$('[data-prev]').onclick=()=>show(page-1);$('[data-next]').onclick=()=>show(page+1);
 $('[data-close]').onclick=()=>dlg.close();
 dlg.oncancel=e=>{if(busy)e.preventDefault();};
 dlg.onkeydown=e=>e.stopPropagation();
 dlg.onclose=()=>{releaseInventoryPreviews(items);history.length=0;
  for(const c of [view,flat,...layers])c.canvas.width=c.canvas.height=0;
  dlg.remove();};
 $('[data-save]').onclick=async()=>{
  if(busy||drag)return;
  const status=$('[data-status]'),level=$('[data-level]').valueAsNumber;
  if(!Number.isInteger(level)||level<1||level>999||!chosen.size){status.textContent='設定等級 1–999 並至少勾選一項技能';return;}
  busy=true;dlg.inert=true;status.textContent='生成中…';
  try{
   if(!cached){
    const {canvas:atlas,pivots,bounds}=bake(flat,bones,quad);
    const blob=await new Promise(resolve=>atlas.toBlob(resolve,'image/webp',.9));
    atlas.width=atlas.height=0;
    if(!blob)throw Error('無法輸出圖像');
    const media=await uploadEncodedMedia(network,blob);
    cached={media,pivots,bounds};
   }
   const {media,pivots,bounds}=cached;
   const result=await sendAction('gm-enemy-spawn',{paper:{quad,pivots,bounds,skills:[...chosen],level},media},{throwOnError:true});
   if(!result)throw Error('請重新連線');
   dlg.close();ui.closePanel();
  }catch(error){status.textContent=error.message;}
  finally{busy=false;dlg.inert=false;}
 };
 dlg.showModal();tools();
}
