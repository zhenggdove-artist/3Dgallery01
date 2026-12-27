import {normalizeZalgo,ZALGO_FIELDS,ZALGO_DEFAULTS,normalizeWantedLabel,normalizeWantedAlign,roundedPerimeter} from './shared/wanted-style.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url=(base,id)=>base+'/api/wanted/media/'+encodeURIComponent(id);
const clampPercent=v=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(100,v)):50;
const cropPosition=c=>clampPercent(c?.x)+'% '+clampPercent(c?.y)+'%';
// The button's !important background shorthand resets its computed position.
// The actual image layer must use the crop variable directly, never inherit it.
export function applyWantedCrop(el,crop){
 const position=cropPosition(crop);
 el.style.setProperty('--wanted-origin',position);
 el.style.backgroundPosition=position;
}
// CSS cover positions are percentages of the *overflow*, not frame dimensions.
const zoomValue=v=>Number.isFinite(Number(v))?Math.max(1,Math.min(3,Number(v))):1;
export function dragBackgroundCrop(start,dx,dy,w,h,iw,ih,zoom=1){
 if(!(w>0&&h>0&&iw>0&&ih>0))return {x:clampPercent(start?.x),y:clampPercent(start?.y)};
 const scale=Math.max(w/iw,h/ih)*zoomValue(zoom),ox=iw*scale-w,oy=ih*scale-h;
 return {x:clampPercent(clampPercent(start?.x)-(ox>.01?dx*100/ox:0)),y:clampPercent(clampPercent(start?.y)-(oy>.01?dy*100/oy:0))};
}
// Fit only on settings changes or a real button-size/visibility change.
 // Keep the full label and its explicit line breaks, never resize its container.
 const wantedFitTargets=new WeakMap();
 let wantedFitObserver=null, wantedFitPreview=null;
 function fitWantedLabel(el){
  const label=el.querySelector('span'),requested=wantedFitTargets.get(el);
  if(!label||!requested||!el.clientWidth||!el.clientHeight)return;
  const style=getComputedStyle(el);
  const height=el.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom)-2;
  const width=el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
  if(height<=0||width<=0)return;
  const fits=size=>{label.style.setProperty('--wanted-fit-size',size+'px');return label.getBoundingClientRect().height<=height+.01&&label.scrollWidth<=width+.5;};
  let result=requested;
  if(!fits(requested)){
   let low=1,high=requested;
   for(let i=0;i<8;i++){const mid=(low+high)/2;if(fits(mid))low=mid;else high=mid;}
   result=Math.max(1,Math.floor(low*4)/4);fits(result);
  }
  const hint=el.closest('[data-wanted-settings]')?.querySelector('[data-wanted-text-fit]');
  if(hint)hint.textContent=result<requested?'依目前裝置尺寸自動縮小文字，完整保留換行。':'';
 }
 function updateWantedFit(el,size){
  wantedFitTargets.set(el,size);
  if(typeof ResizeObserver==='function'){
   wantedFitObserver??=new ResizeObserver(entries=>{for(const {target} of entries){if(target.isConnected)fitWantedLabel(target);else wantedFitObserver.unobserve(target);}});
   if(el.classList.contains('wanted-button-preview')&&wantedFitPreview!==el){
    if(wantedFitPreview)wantedFitObserver.unobserve(wantedFitPreview);
    wantedFitPreview=el;
   }
   wantedFitObserver.observe(el);
  }
  fitWantedLabel(el);
 }
function applyWantedStyle(el,s,source){
 el.style.setProperty('--wanted-align',normalizeWantedAlign(s.align));el.style.setProperty('--wanted-color',s.color||'#422943');el.style.setProperty('--wanted-size',(Number(s.fontSize)||13)+'px');
 el.style.setProperty('--wanted-flash-color',s.flash?.color||'#ffffff');el.style.setProperty('--wanted-flash-period',(1/Math.max(.25,Math.min(2,Number(s.flash?.hz)||1)))+'s');el.classList.toggle('wanted-flashing',s.flash?.enabled===true);
 el.style.setProperty('--wanted-zoom',String(zoomValue(s.backgroundZoom)));applyWantedCrop(el,s.backgroundCrop);
 const image=source?'url("'+source+'")':'none';if(el.style.getPropertyValue('--wanted-bg')!==image){el.style.setProperty('--wanted-bg',image);el.style.backgroundImage=image;}
 updateWantedFit(el,Math.max(1,Math.min(30,Number(s.fontSize)||13)));
}
// One canvas, one continuous clockwise stream. Glyphs mutate independently;
// cached glyph sprites keep per-frame work to compositing, not text shaping.
const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#%&@!?+≠∴∷⌘†‡░▒▓';
const marks=['\u0300','\u0301','\u0302','\u0304','\u0307','\u0308','\u030b','\u030f','\u0313','\u0315','\u031b','\u0323','\u0324','\u0327','\u0329','\u032f','\u0330','\u0331','\u0334','\u0336','\u0338','\u0342','\u0346','\u0350','\u035a','\u0361'];
const frames=new WeakMap();
// Immutable glyph sprites are shared by windows with identical style.
const glyphAtlases=new Map();
// Retain exactly one small, immutable warm atlas across window reopenings.
// No per-window cache, timers, or additional canvases. Very large custom
// styles are released immediately; backgrounding clears the idle reserve.
const MAX_IDLE_ATLAS_BYTES=5*1024*1024;
let idleGlyphAtlas=null;
function destroyGlyphAtlas(atlas){glyphAtlases.delete(atlas.key);atlas.tile.width=atlas.tile.height=1;}
export function clearIdleWantedAtlas(){
 if(!idleGlyphAtlas)return;
 const atlas=idleGlyphAtlas;idleGlyphAtlas=null;destroyGlyphAtlas(atlas);
}
function releaseGlyphAtlas(atlas){
 if(!atlas||--atlas.users>0)return;
 if(globalThis.document?.hidden||atlas.tile.width*atlas.tile.height*4>MAX_IDLE_ATLAS_BYTES){destroyGlyphAtlas(atlas);return;}
 if(idleGlyphAtlas&&idleGlyphAtlas!==atlas)clearIdleWantedAtlas();
 idleGlyphAtlas=atlas;
}
function makeGlyph(s){let t=letters[Math.floor(Math.random()*letters.length)];for(let i=0;i<s.marks;i++)t+=marks[Math.floor(Math.random()*marks.length)];return t;}
function createFrame(panel){
 const drawingGuide=panel.classList.contains('entry-drawing-guide-window'),drawingReview=panel.classList.contains('drawing-review-window');
 const canvas=document.createElement('canvas');canvas.className='wanted-perimeter';canvas.setAttribute('aria-hidden','true');panel.append(canvas);
 canvas.width=canvas.height=1;const ctx=canvas.getContext('2d');let atlas=null,spritePending=true,style=normalizeZalgo(),sprites=[],slots=[],offset=0,last=0,raf=0,lastPaint=0,w=0,h=0,dpr=1,edge=18,path=null,active=false,mutations=0;
 // Separate reusable points: the three glyph probes must not alias each other.
 const position={x:0,y:0,angle:0,corner:false,bend:0},leftPoint={...position},rightPoint={...position},stripPoint={...position};
 const sameAngle=(a,b)=>Math.abs(Math.sin((a-b)/2))<.001;
 const reduced=(drawingGuide&&panel.hasAttribute('data-drawing-guide-preview'))||typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 function buildSprites(){
  const key=JSON.stringify([style.size,style.marks,style.color]);
  if(atlas?.key===key)return;
  releaseGlyphAtlas(atlas);atlas=null;sprites=[];
  const shared=glyphAtlases.get(key);if(shared){atlas=shared;if(idleGlyphAtlas===shared)idleGlyphAtlas=null;atlas.users++;sprites=atlas.sprites;return;}
  // Retire a different idle style before allocating the replacement.
  clearIdleWantedAtlas();
  // One backing store instead of 96 independent WebKit Canvas2D contexts.
  // Preserve each original 2x raster and transparent tile margin exactly.
  const n=Math.ceil(style.size*4),pixels=n*2,stride=pixels+2,columns=12,rows=8;
  const tile=document.createElement('canvas');tile.width=columns*stride;tile.height=rows*stride;
  const c=tile.getContext('2d');if(!c){tile.width=tile.height=1;return;}
  c.font='bold '+style.size+'px monospace';c.textAlign='center';c.textBaseline='middle';
  sprites=Array.from({length:96},(_,i)=>{
   const sx=(i%columns)*stride+1,sy=Math.floor(i/columns)*stride+1,glyph=makeGlyph(style);
   c.save();c.beginPath();c.rect(sx,sy,pixels,pixels);c.clip();c.translate(sx,sy);c.scale(2,2);
   c.fillStyle='#f5a4c9';c.fillText(glyph,n/2+1,n/2);c.fillStyle='#74b9ff';c.fillText(glyph,n/2-1,n/2);c.fillStyle=style.color;c.fillText(glyph,n/2,n/2);c.restore();
   return {tile,n,glyph,sx,sy};
  });atlas={key,tile,sprites,users:1};glyphAtlases.set(key,atlas);
 }
 function layout(){const width=panel.clientWidth,height=panel.clientHeight,pixelRatio=Math.min(drawingGuide||drawingReview?1.25:2,window.devicePixelRatio||1),band=parseFloat(getComputedStyle(panel).getPropertyValue('--wanted-edge'))||18;if(!width||!height)return false;
  if(width!==w||height!==h||dpr!==pixelRatio||band!==edge||!path){w=width;h=height;dpr=pixelRatio;edge=band;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);path=roundedPerimeter(w,h,edge/2,style.radius);const count=Math.max(1,Math.min(420,Math.round(path.total/style.spacing)));slots=Array.from({length:count},()=>({id:Math.floor(Math.random()*sprites.length),next:Math.random()}));}
  return true;}
 function draw(now){if(!active||!panel.isConnected||panel.hidden||!(drawingGuide||drawingReview&&panel.open||panel.classList.contains('wanted-window')||panel.classList.contains('drawing-scroll-window')||panel.classList.contains('art-comment-window')||panel.classList.contains('player-social-window')||panel.classList.contains('entry-zalgo-window')&&!panel.closest('#entry')?.hidden&&document.body.classList.contains('ready'))){stop();return;}raf=0;
  if(!document.hidden&&ctx&&(now-lastPaint>=32||!lastPaint)){if(spritePending){spritePending=false;buildSprites();}if(sprites.length&&layout()){const dt=last?Math.min(.12,(now-last)/1000):0;last=now;lastPaint=now;if(!reduced)offset=(offset+dt*style.speed)%path.total;
   ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
   // Paint only the continuous border; keep controls and artwork list legible.
   const contentTop=(drawingGuide||drawingReview||panel.classList.contains('drawing-scroll-window')||panel.classList.contains('entry-zalgo-window'))?edge:34;
   ctx.save();ctx.beginPath();ctx.rect(0,0,w,h);ctx.rect(edge,contentTop,Math.max(0,w-2*edge),Math.max(0,h-contentTop-edge));ctx.clip('evenodd');
   const spacing=path.total/slots.length;
   for(let i=0;i<slots.length;i++){const slot=slots[i];if(!reduced&&style.mutation>0){slot.next-=dt*style.mutation;if(slot.next<=0){let next=Math.floor(Math.random()*sprites.length);if(next===slot.id)next=(next+1)%sprites.length;slot.id=next;slot.next=.5+Math.random();mutations++;}}
    const distance=offset+i*spacing,pos=path.at(distance,position),sprite=sprites[slot.id];if(!sprite)continue;
    const half=sprite.n/2,left=path.at(distance-half,leftPoint),right=path.at(distance+half,rightPoint);
    if(!pos.corner&&!left.corner&&!right.corner&&sameAngle(left.angle,pos.angle)&&sameAngle(right.angle,pos.angle)){ctx.save();ctx.translate(pos.x,pos.y);ctx.rotate(pos.angle);ctx.drawImage(sprite.tile,sprite.sx,sprite.sy,sprite.n*2,sprite.n*2,-half,-half,sprite.n,sprite.n);ctx.restore();}
    else{
     // Bend the glyph itself, not just its bounding box: sample successive
     // narrow sprite strips along the curved baseline and compress at corners.
     const strips=8,sw=sprite.n/strips,compression=pos.corner?1-style.squeeze/100*(pos.bend||0):1;
     for(let j=0;j<strips;j++){const local=-half+(j+.5)*sw,pt=path.at(distance+local*compression,stripPoint);ctx.save();ctx.translate(pt.x,pt.y);ctx.rotate(pt.angle);ctx.drawImage(sprite.tile,sprite.sx+j*sw*2,sprite.sy,sw*2,sprite.n*2,-sw*compression/2-.25,-half,sw*compression+.5,sprite.n);ctx.restore();}
    }}
   ctx.restore();canvas.dataset.mutations=String(mutations);canvas.dataset.glyphs=String(slots.length);canvas.dataset.offset=String(offset);
  }}
  if(active&&!reduced)raf=requestAnimationFrame(draw);
 }
 function stop(){active=false;if(raf)cancelAnimationFrame(raf);raf=0;last=0;lastPaint=0;releaseGlyphAtlas(atlas);atlas=null;spritePending=true;sprites=[];slots=[];path=null;if(canvas.width!==1||canvas.height!==1)canvas.width=canvas.height=1;}
 function set(value){const next=normalizeZalgo(value),changed=JSON.stringify(next)!==JSON.stringify(style);if(changed||!active){const rebuild=!active||next.size!==style.size||next.marks!==style.marks||next.color!==style.color;const relayout=next.radius!==style.radius||next.spacing!==style.spacing;style=next;if(rebuild){releaseGlyphAtlas(atlas);atlas=null;sprites=[];spritePending=true;}if(relayout)path=null;canvas.dataset.settings=JSON.stringify(style);}
  if(!active){active=true;raf=requestAnimationFrame(draw);}else if(reduced){lastPaint=0;draw(performance.now());}
 }
 return {set,stop};
}
export function mountWantedFrame(panel,settings){if(!panel)return;let frame=frames.get(panel);if(!frame){frame=createFrame(panel);frames.set(panel,frame);}frame.set(settings);}
export function stopWantedFrame(panel){frames.get(panel)?.stop();}
let buttonSignature='',buttonRevision=-1;
const PAGE_SIZE=6;
export function syncWantedButton(settings,base){
 const b=document.getElementById('wanted-button');if(!b)return;const s=settings||{label:'Wanted List'},revision=Number(s.revision)||0,key=JSON.stringify([s,base]);if(revision<buttonRevision||key===buttonSignature)return;buttonRevision=revision;buttonSignature=key;b.querySelector('span').textContent=s.label||'Wanted List';applyWantedStyle(b,s,s.background?url(base,s.background):'');b.classList.toggle('wanted-custom',!!s.background);const panel=document.getElementById('panel');if(panel?.classList.contains('wanted-window')&&!panel.classList.contains('collect-window')&&!panel.hidden&&panel.dataset.wantedMode==='public')mountWantedFrame(panel,s.zalgo);
}
// The same bounded adjacent swap serves both pointer controls without network work.
export function moveWantedArtwork(draft,index,direction){
 if(!Array.isArray(draft)||!Number.isInteger(index)||![-1,1].includes(direction))return false;
 const next=index+direction;
 if(index<0||index>=draft.length||next<0||next>=draft.length)return false;
 [draft[index],draft[next]]=[draft[next],draft[index]];return true;
}
// Keep the selection controls and dot nodes stable. Arrow presses and jump
// confirmation update only the changed marker, title, and disabled state.
const pickerViews=new WeakMap();
export function updateWantedPicker(node,ids,target,current,title,busy){
 let view=pickerViews.get(node);
 if(!view){
  node.innerHTML='<button type="button" data-wanted-step="-1" aria-label="Previous artwork">&lt;</button><div class="wanted-art-dots" role="group" aria-label="Artwork selection"></div><button type="button" data-wanted-step="1" aria-label="Next artwork">&gt;</button><small class="wanted-art-target-title" data-i18n-ignore aria-live="polite"></small><small class="wanted-art-index" aria-live="polite"></small>';
  view={dots:node.querySelector('.wanted-art-dots'),previous:node.querySelector('[data-wanted-step="-1"]'),next:node.querySelector('[data-wanted-step="1"]'),title:node.querySelector('.wanted-art-target-title'),index:node.querySelector('.wanted-art-index'),ids:[],markers:[]};
  pickerViews.set(node,view);
 }
 const changed=view.ids.length!==ids.length||ids.some((id,i)=>id!==view.ids[i]);
 if(changed){
  const fragment=document.createDocumentFragment(),markers=[];
  for(const id of ids){const dot=document.createElement('span');dot.className='wanted-art-dot';fragment.append(dot);markers.push(dot);}
  view.dots.replaceChildren(fragment);view.ids=ids.slice();view.markers=markers;view.target=undefined;view.current=undefined;
 }
 const index=ids.indexOf(target);
 if(changed||view.target!==target||view.current!==current){
  const affected=changed?ids.map((_,i)=>i):new Set([ids.indexOf(view.target),ids.indexOf(view.current),index,ids.indexOf(current)]);
  for(const i of affected){if(i<0)continue;const dot=view.markers[i],isCurrent=ids[i]===current,isTarget=ids[i]===target;
   dot.classList.toggle('is-current',isCurrent);dot.classList.toggle('is-target',isTarget);
   dot.setAttribute('aria-label','Artwork '+(i+1)+(isCurrent?' · current':'')+(isTarget?' · selected':''));
  }
  view.target=target;view.current=current;
 }
 const disabled=ids.length<2||!!busy;
 if(view.previous.disabled!==disabled)view.previous.disabled=disabled;
 if(view.next.disabled!==disabled)view.next.disabled=disabled;
 if(view.title.textContent!==title)view.title.textContent=title;
 const count=(index<0?'0':index+1)+' / '+ids.length;
 if(view.index.textContent!==count)view.index.textContent=count;
}
export function bindWantedList(ui,network,jump,action){
 let page=0,requestId=0,data=null,edit=false,admin=false,objectURL=null,crop={x:50,y:50},artPage=0,previewCount=0,previewPage=0,backgroundPreview=null,backgroundCrop={x:50,y:50},backgroundZoom=1,listSeed=0,saving=false,jumping=false,selection=null,lastArtwork=null,lastJumpAt=-Infinity,orderDraft=null,orderBusy=false;
 const active=()=>ui.panelName===(admin?'wanted-gm':'wanted');
 const revoke=()=>{if(objectURL)URL.revokeObjectURL(objectURL);objectURL=null;};
 const api=body=>network.request('/api/wanted',{method:'POST',body,timeoutMs:20000});
 const image=(id,c)=>id?'<img decoding="async" loading="lazy" src="'+esc(url(network.base,id))+'" style="object-position:'+Number(c?.x??50)+'% '+Number(c?.y??50)+'%" alt="">':'<span>?</span>';
 async function load(next=page){const id=++requestId;try{const result=await network.request('/api/wanted?page='+next+'&seed='+listSeed,{timeoutMs:15000});if(id!==requestId||!active())return;data=result;page=result.page;syncWantedButton(result.settings,network.base);render();ui.dispatchEvent(new CustomEvent('wanted-memory-stage',{detail:{stage:'list-rendered',name:'wanted'}}));}catch(e){if(id===requestId&&active())ui.content.textContent=e.message;}}
 function render(){
  if(!active()||!data)return;
  selection=null;
  const p=data.self||{},simulated=admin&&previewCount>0,shownPage=simulated?previewPage:page,pages=simulated?Math.ceil(previewCount/PAGE_SIZE):data.pages,total=simulated?previewCount:data.total;
  const entries=ui.wantedFromBuild?[]:simulated?Array.from({length:Math.min(PAGE_SIZE,previewCount-previewPage*PAGE_SIZE)},(_,i)=>({key:'preview-'+i,name:'Artist '+String(previewPage*PAGE_SIZE+i+1).padStart(2,'0'),website:'https://artist.example',quote:'An exhibition statement.',level:10,kills:12,deaths:4,hasArtwork:true})):data.entries;
  ui.content.innerHTML='<section class="wanted-app"><header class="wanted-title">'+esc(admin?'Wanted List · GM':data.settings.label)+'.exe</header>'+
   '<div class="wanted-toolbar"><button type="button" data-wanted-edit '+(simulated?'disabled':'')+'>'+ (p.name?'Edit my profile':'Create my profile')+'</button>'+(!simulated&&!edit&&!ui.wantedFromBuild&&data.selfArtworks?.length>1?'<button type="button" data-wanted-order-toggle aria-expanded="'+String(!!orderDraft)+'" '+(orderBusy?'disabled':'')+'>'+(orderDraft?'Cancel order':'My artwork order')+'</button>':'')+'<span>'+total+' artists'+(simulated?' · PREVIEW':'')+'</span></div>'+
   (orderDraft&&!edit&&!simulated&&!ui.wantedFromBuild?'<div data-wanted-order-list>'+orderMarkup()+'</div>':'')+
   (admin&&!simulated?'<form data-wanted-settings><label>Button label<textarea name="label" maxlength="96" rows="4" required>'+esc(data.settings.label)+'</textarea></label><small>Enter 強制換行，空白鍵保留空格（最多 6 行）。</small><small data-wanted-text-fit role="status"></small><label>Text alignment<select name="align">'+['left','center','right'].map(a=>'<option value="'+a+'" '+(normalizeWantedAlign(data.settings.align)===a?'selected':'')+'>'+a+'</option>').join('')+'</select></label><div class="wanted-style-fields"><label>Text color<input name="color" type="color" value="'+esc(data.settings.color||'#422943')+'"></label><label>Text size (px)<input name="fontSize" type="number" min="8" max="30" step="1" required value="'+(data.settings.fontSize||13)+'"></label></div><label class="wanted-check"><input name="flashEnabled" type="checkbox" '+(data.settings.flash?.enabled?'checked':'')+'>Blink text</label><div class="wanted-style-fields"><label>Flash color<input name="flashColor" type="color" value="'+esc(data.settings.flash?.color||'#ffffff')+'"></label><label>Frequency (Hz)<input name="flashHz" type="number" min="0.25" max="2" step="0.25" required value="'+(data.settings.flash?.hz||1)+'"></label></div><label>Background image / GIF<input name="background" type="file" accept="image/*,.gif"></label><small>建議 432 × 192 px（9:4）；按鈕實際 108 × 48 px。PNG / JPEG / WebP / GIF，最多 5 MB。</small><button type="button" class="wanted-button-preview" aria-label="Drag to reposition background image"><span></span></button><small>在預覽框直接拖曳圖片，調整裁切位置（支援滑鼠與觸控）。</small><label>Background zoom <output data-wanted-zoom-value>100%</output><input name="backgroundZoom" type="range" min="1" max="3" step="0.01" value="'+zoomValue(data.settings.backgroundZoom)+'"></label><div class="wanted-style-fields"><button type="button" data-wanted-center>置中圖片</button><button type="button" data-wanted-zoom-reset>Reset zoom</button></div><label><input type="checkbox" name="clear">Remove background</label><fieldset class="wanted-zalgo-controls"><legend>Zalgo 邊框 · 即時預覽</legend>'+ZALGO_FIELDS.map(([key,label,min,max,step])=>'<label><span>'+label+'</span><input name="zalgo_'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+normalizeZalgo(data.settings.zalgo)[key]+'"><output>'+normalizeZalgo(data.settings.zalgo)[key]+'</output></label>').join('')+'<label>亂碼顏色<input name="zalgo_color" type="color" value="'+normalizeZalgo(data.settings.zalgo).color+'"></label><button type="button" data-zalgo-reset>恢復亂碼預設</button></fieldset><button type="submit" data-wanted-save-button>Save button</button><small data-wanted-save-status role="status"></small></form><div class="wanted-hidden">'+(data.hidden||[]).map(v=>'<button type="button" data-wanted-show="'+esc(v.key)+'">Restore '+esc(v.name)+'</button>').join('')+'</div><button type="button" data-wanted-artworks>Manage artworks</button>':'')+(admin?'<div class="wanted-preview-controls"><label>Preview artist count <input type="number" data-wanted-count min="1" max="999" value="'+(previewCount||6)+'"></label><button type="button" data-wanted-preview>Preview</button><button type="button" data-wanted-preview-reset>Real list</button></div>':'')+
   (edit?'<form data-wanted-profile><div class="wanted-crop" tabindex="0" aria-label="Drag to position avatar">'+image(p.avatar,p.crop)+'</div><label>Avatar<input name="avatar" type="file" accept="image/*,.gif,.bmp,.avif"></label><small>Recommended 512 × 512 px · 5 MB max · PNG, JPEG, WebP, GIF, AVIF, BMP. Drag image to adjust crop.</small><label>Artist name<input name="name" maxlength="24" required value="'+esc(p.name||ui.world?.profile?.name||'')+'"></label><label class="wanted-check"><input type="checkbox" name="useName" '+(p.useName?'checked':'')+'>Use artist name as character name</label><label>Website<input name="website" type="url" maxlength="300" value="'+esc(p.website)+'" placeholder="https://"></label><label>One sentence<input name="quote" maxlength="160" value="'+esc(p.quote)+'"></label><button>Save profile</button><button type="button" data-wanted-cancel>Cancel</button></form>':'')+
   '<div class="wanted-grid">'+entries.map(v=>'<article class="wanted-card"><div class="wanted-avatar">'+image(v.avatar,v.crop)+'</div><div class="wanted-info"><strong>'+esc(v.name)+'</strong>'+(v.website?'<a title="'+esc(v.website)+'" href="'+esc(v.website)+'" target="_blank" rel="noopener noreferrer">'+esc(v.website)+'</a>':'')+'<p title="'+esc(v.quote)+'">'+esc(v.quote)+'</p><button type="button" data-wanted-jump="'+esc(v.key)+'" '+(v.artworkIds?.length&&!simulated?'':'disabled')+'>Go to artwork</button><details><summary>Stats</summary>LV '+v.level+' · K '+v.kills+' · D '+v.deaths+'</details>'+(admin&&!simulated?'<button type="button" data-wanted-hide="'+esc(v.key)+'">Hide profile</button>':'')+'</div></article>').join('')+'</div><footer><button type="button" data-wanted-page="'+(shownPage-1)+'" '+(shownPage===0?'disabled':'')+'>Previous</button><span>'+(shownPage+1)+' / '+pages+'</span><button type="button" data-wanted-page="'+(shownPage+1)+'" '+(shownPage+1>=pages?'disabled':'')+'>Next</button></footer><small data-wanted-status role="status"></small></section>';
  if(ui.wantedFromBuild){for(const el of ui.content.querySelectorAll('.wanted-toolbar,.wanted-grid,footer,[data-wanted-status]'))el.remove();}
  mountWantedFrame(ui.content.closest('#panel'),data.settings.zalgo);
  if(admin&&!simulated){
   const form=ui.content.querySelector('[data-wanted-settings]'),sample=form.querySelector('.wanted-button-preview'),v=form.elements;
   backgroundCrop={x:clampPercent(data.settings.backgroundCrop?.x),y:clampPercent(data.settings.backgroundCrop?.y)};backgroundZoom=zoomValue(data.settings.backgroundZoom);
   // A re-render creates a new file field; don't show a stale unpublished file.
   if(backgroundPreview){URL.revokeObjectURL(backgroundPreview);backgroundPreview=null;}
   let source='',size=null,drag=null;
   const update=()=>{
    sample.querySelector('span').textContent=normalizeWantedLabel(v.label.value);backgroundZoom=zoomValue(v.backgroundZoom.value);form.querySelector('[data-wanted-zoom-value]').textContent=Math.round(backgroundZoom*100)+'%';
    const next=v.clear.checked?'':backgroundPreview||(data.settings.background?url(network.base,data.settings.background):'');
    if(source!==next){source=next;size=null;drag=null;sample.classList.toggle('has-background',!!source);
     if(source){const img=new Image(),expected=source;img.onload=()=>{if(source===expected)size={width:img.naturalWidth,height:img.naturalHeight};};img.src=source;if(img.complete&&img.naturalWidth)size={width:img.naturalWidth,height:img.naturalHeight};}
    }
    applyWantedStyle(sample,{align:v.align.value,color:v.color.value,fontSize:Math.max(8,Math.min(30,Number(v.fontSize.value)||13)),flash:{enabled:v.flashEnabled.checked,color:v.flashColor.value,hz:Number(v.flashHz.value)},backgroundCrop,backgroundZoom},source);
   };
   const readZalgo=()=>normalizeZalgo(Object.fromEntries([...ZALGO_FIELDS.map(([key])=>[key,Number(v['zalgo_'+key].value)]),['color',v.zalgo_color.value]]));
   const previewZalgo=()=>{const z=readZalgo();for(const [key] of ZALGO_FIELDS)v['zalgo_'+key].nextElementSibling.textContent=z[key];mountWantedFrame(ui.content.closest('#panel'),z);};
   form.addEventListener('input',event=>{if(event.target.name?.startsWith('zalgo_'))previewZalgo();else update();});
   form.querySelector('[data-zalgo-reset]').onclick=()=>{for(const [key] of ZALGO_FIELDS)v['zalgo_'+key].value=ZALGO_DEFAULTS[key];v.zalgo_color.value=ZALGO_DEFAULTS.color;previewZalgo();};
   v.background.onchange=()=>{if(backgroundPreview)URL.revokeObjectURL(backgroundPreview);backgroundPreview=v.background.files[0]?URL.createObjectURL(v.background.files[0]):null;backgroundCrop=backgroundPreview?{x:50,y:50}:{x:clampPercent(data.settings.backgroundCrop?.x),y:clampPercent(data.settings.backgroundCrop?.y)};if(backgroundPreview){v.clear.checked=false;v.backgroundZoom.value='1';}else v.backgroundZoom.value=String(zoomValue(data.settings.backgroundZoom));update();};
   sample.addEventListener('pointerdown',event=>{if(event.button!==0||!source||!size||drag)return;event.preventDefault();event.stopPropagation();drag={id:event.pointerId,startX:event.clientX,startY:event.clientY,crop:{...backgroundCrop},w:sample.clientWidth,h:sample.clientHeight,iw:size.width,ih:size.height,zoom:backgroundZoom};try{sample.setPointerCapture(event.pointerId);}catch{}sample.classList.add('is-dragging');});
   sample.addEventListener('pointermove',event=>{if(!drag||drag.id!==event.pointerId)return;event.preventDefault();event.stopPropagation();backgroundCrop=dragBackgroundCrop(drag.crop,event.clientX-drag.startX,event.clientY-drag.startY,drag.w,drag.h,drag.iw,drag.ih,drag.zoom);applyWantedCrop(sample,backgroundCrop);});
   const finish=event=>{if(drag?.id!==event.pointerId)return;drag=null;sample.classList.remove('is-dragging');try{if(sample.hasPointerCapture(event.pointerId))sample.releasePointerCapture(event.pointerId);}catch{}};
   for(const type of ['pointerup','pointercancel','lostpointercapture'])sample.addEventListener(type,finish);
   sample.addEventListener('keydown',event=>{const directions={ArrowLeft:[-5,0],ArrowRight:[5,0],ArrowUp:[0,-5],ArrowDown:[0,5]};if(!source||!size||!directions[event.key])return;event.preventDefault();event.stopPropagation();const [dx,dy]=directions[event.key];backgroundCrop=dragBackgroundCrop(backgroundCrop,dx,dy,sample.clientWidth,sample.clientHeight,size.width,size.height,backgroundZoom);applyWantedCrop(sample,backgroundCrop);});
   form.querySelector('[data-wanted-center]').onclick=()=>{backgroundCrop={x:50,y:50};update();};form.querySelector('[data-wanted-zoom-reset]').onclick=()=>{v.backgroundZoom.value='1';update();};
   update();
  }
  if(edit){crop={x:p.crop?.x??50,y:p.crop?.y??50};const form=ui.content.querySelector('[data-wanted-profile]'),frame=form.querySelector('.wanted-crop');let drag=null;
   form.avatar.onchange=()=>{revoke();const file=form.avatar.files[0];if(!file)return;objectURL=URL.createObjectURL(file);frame.replaceChildren();const img=document.createElement('img');img.src=objectURL;frame.append(img);crop={x:50,y:50};img.style.objectPosition='50% 50%';};
   frame.onpointerdown=e=>{if(!frame.querySelector('img'))return;e.preventDefault();frame.setPointerCapture(e.pointerId);drag={startX:e.clientX,startY:e.clientY,x:crop.x,y:crop.y};};
   frame.onpointermove=e=>{if(!drag)return;crop={x:Math.max(0,Math.min(100,drag.x-(e.clientX-drag.startX)*100/frame.clientWidth)),y:Math.max(0,Math.min(100,drag.y-(e.clientY-drag.startY)*100/frame.clientHeight))};frame.querySelector('img').style.objectPosition=crop.x+'% '+crop.y+'%';};
   frame.onpointerup=frame.onpointercancel=()=>{drag=null;};
  }
 }
 // One open picker and one in-flight jump for the whole Wanted List.
 function orderMarkup(){
   const draft=orderDraft||[],original=data?.selfArtworks||[],changed=draft.some((a,i)=>a.id!==original[i]?.id)||draft.length!==original.length;
   return draft.map((a,i)=>'<div class="wanted-art-row"><span><b>'+ (i+1)+'. '+esc(a.title)+'</b></span>'+'<button type="button" data-wanted-order-up="'+i+'" aria-label="Move '+esc(a.title)+' up" '+(orderBusy||i===0?'disabled':'')+'>↑</button><button type="button" data-wanted-order-down="'+i+'" aria-label="Move '+esc(a.title)+' down" '+(orderBusy||i===draft.length-1?'disabled':'')+'>↓</button>'+'</div>').join('')+'<button type="button" data-wanted-order-save '+(!changed||orderBusy?'disabled':'')+'>'+(orderBusy?'Saving…':'Save order')+'</button>';
  }
  function paintOrder(){const node=ui.content.querySelector('[data-wanted-order-list]');if(node)node.innerHTML=orderMarkup();const toggle=ui.content.querySelector('[data-wanted-order-toggle]');if(toggle)toggle.disabled=orderBusy;}
  async function saveOrder(){
   if(orderBusy||!orderDraft)return;
   const draft=orderDraft,source=data,ids=draft.map(a=>a.id);orderBusy=true;paintOrder();
   try{
    const saved=await api({action:'artwork-order',ids});
    if(saved?.ok!==true||!Array.isArray(saved.selfArtworks)||saved.selfArtworks.length!==ids.length||saved.selfArtworks.some((a,i)=>a.id!==ids[i]))throw Error('Artwork order save was not confirmed');
    if(data===source){data.selfArtworks=saved.selfArtworks;const own=data.entries.find(v=>v.key===ui.self?.key);if(own)own.artworkIds=ids;}
    if(active()&&orderDraft===draft){orderDraft=null;orderBusy=false;render();ui.toast('Artwork order saved');}
   }finally{orderBusy=false;if(active())paintOrder();}
  }
  // The GET already has all artwork IDs: arrows are local, never API calls.
 const artistIds=key=>{
  const removed=ui.world?.removedArtworkIds||[];
  return (data?.entries?.find(v=>v.key===key)?.artworkIds||[]).filter(id=>!removed.includes(id));
 };
 function clearSelection(){selection?.node.remove();selection=null;}
 function paintSelection(s){
  const ids=artistIds(s.key);
  s.ids=ids;
  if(!ids.includes(s.target))s.target=ids[0]||null;
  // Use the selected ID, never the blue/current marker. Titles travel with
  // the existing list response; live layout edits take precedence.
  const id=s.target,world=ui.world;
  const title=id?(world?.artworkLayout?.[id]?.title||world?.customArtworks?.find(a=>a.id===id)?.title||data?.entries?.find(v=>v.key===s.key)?.artworkSummaries?.find(a=>a.id===id)?.title||id):'';
  updateWantedPicker(s.node,ids,s.target,lastArtwork,title,jumping);
 }
 function openSelection(button,key){
  clearSelection();
  const ids=artistIds(key);if(!ids.length){ui.toast('No artwork available');return;}
  const node=document.createElement('div');node.className='wanted-art-picker';button.after(node);
  const previous=ids.indexOf(lastArtwork);
  selection={key,node,ids,target:ids[previous<0?0:(previous+1)%ids.length],openedAt:performance.now()};
  ui.dispatchEvent(new CustomEvent('wanted-memory-stage',{detail:{stage:'picker-open',name:'wanted'}}));paintSelection(selection);
 }
 async function confirmSelection(button,key,event){
  if(jumping)return;
  if(selection?.key!==key||!selection.node.isConnected){openSelection(button,key);return;}
  const s=selection;
  // A rapid double tap on the opener is not an intentional confirmation.
  if(event.detail>1||performance.now()-s.openedAt<300)return;
  const target=s.target;
  if(!artistIds(key).includes(target)){paintSelection(s);ui.toast('Artwork list changed. Select again.');return;}
  const sentAt=performance.now();if(sentAt-lastJumpAt<5000){ui.toast('Wait 5 seconds between jumps');return;}
  jumping=true;button.disabled=true;paintSelection(s);ui.dispatchEvent(new CustomEvent('wanted-memory-stage',{detail:{stage:'jump-request',name:'wanted'}}));let arrived=false;
  try{
   const result=await api({action:'jump',key,id:target});
   if(result.destination?.id!==target)throw Error('Selected artwork destination was not confirmed');
   lastJumpAt=sentAt;await jump(result.destination);lastArtwork=target;arrived=true;
   if(active()&&!admin&&selection===s)wantedPanel?.classList.add('wanted-dimmed');
  }finally{
   jumping=false;button.disabled=false;
   if(selection===s&&s.node.isConnected){
    const ids=artistIds(key),index=ids.indexOf(lastArtwork);
    if(arrived&&index>=0)s.target=ids[(index+1)%ids.length];
    paintSelection(s);
   }
  }
 }
 function renderArtworks(){if(!admin||!active())return;const list=ui.world?.customArtworks||[],pages=Math.max(1,Math.ceil(list.length/12));artPage=Math.max(0,Math.min(artPage,pages-1));ui.content.innerHTML='<section class="wanted-app"><header class="wanted-title">Uploaded artworks.exe</header><div class="wanted-toolbar"><button type="button" data-wanted-back>Back</button><span>'+list.length+' works</span></div>'+list.slice(artPage*12,(artPage+1)*12).map(a=>'<div class="wanted-art-row"><span><b>'+esc(a.title)+'</b><small>'+esc(a.author||'')+' · '+esc(a.type)+'</small></span><button type="button" data-wanted-art-edit="'+esc(a.id)+'">Edit</button><button type="button" data-wanted-art-delete="'+esc(a.id)+'">Delete</button></div>').join('')+'<footer><button type="button" data-wanted-art-page="'+(artPage-1)+'" '+(artPage===0?'disabled':'')+'>Previous</button><span>'+(artPage+1)+' / '+pages+'</span><button type="button" data-wanted-art-page="'+(artPage+1)+'" '+(artPage+1>=pages?'disabled':'')+'>Next</button></footer></section>';}
 async function upload(file){if(!file)return null;let blob=file;const ext=file.name.split('.').pop().toLowerCase();const type=file.type||({gif:'image/gif',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',avif:'image/avif',bmp:'image/bmp'}[ext]||'');if(!['image/gif','image/webp','image/png','image/jpeg','image/avif','image/bmp'].includes(type)){const bitmap=await createImageBitmap(file);try{const c=document.createElement('canvas'),scale=Math.min(1,1024/Math.max(bitmap.width,bitmap.height));c.width=Math.round(bitmap.width*scale);c.height=Math.round(bitmap.height*scale);c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);blob=await new Promise(r=>c.toBlob(r,'image/png'));}finally{bitmap.close();}}else if(type!==file.type)blob=new Blob([file],{type});
  if(!blob||blob.size>5*1024*1024)throw Error('Image exceeds 5 MB. Export a smaller image/GIF.');
  // Read mobile file-provider bytes before starting fetch; do not send a lazy File handle.
  let bytes;try{bytes=await blob.arrayBuffer();}catch{throw Error('Cannot read the selected image. Select a local copy and retry.');}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),60000);
  try{
   let response;try{response=await fetch(network.base+'/api/wanted/media',{method:'POST',headers:{Authorization:'Bearer '+network.token,'Content-Type':blob.type},body:bytes,signal:controller.signal,cache:'no-store'});}catch(error){throw Error(error?.name==='AbortError'?'Image upload timed out. Retry on a stable connection.':'Image upload could not reach the server. Check your connection and retry.');}
   let result;try{result=await response.json();}catch{throw Error('Image upload response unavailable (HTTP '+response.status+'). Retry on a stable connection.');}
   if(!response.ok)throw Error(result?.error||'Image upload failed (HTTP '+response.status+').');
   if(typeof result?.id!=='string'||!result.id)throw Error('Image upload was not confirmed by the server. Retry.');
   return result.id;
  }finally{clearTimeout(timer);}
 }
 const wantedPanel=ui.content.closest('#panel');
 wantedPanel?.addEventListener('pointerdown',e=>{if(ui.panelName==='wanted'&&!e.target.closest('[data-wanted-jump]'))wantedPanel.classList.remove('wanted-dimmed');},{capture:true});
 ui.addEventListener('wanted-open',e=>{orderDraft=null;clearSelection();wantedPanel?.classList.remove('wanted-dimmed');admin=e.detail.admin;const panel=ui.content.closest('#panel');if(panel)panel.dataset.wantedMode=admin?'gm':'public';mountWantedFrame(panel,ui.world?.wantedSettings?.zalgo??data?.settings?.zalgo);listSeed=(Math.random()*4294967296)>>>0;edit=!!ui.wantedFromBuild;previewCount=0;previewPage=0;if(backgroundPreview)URL.revokeObjectURL(backgroundPreview);backgroundPreview=null;revoke();ui.content.textContent='Loading artists…';void load(0);});
 ui.content.addEventListener('click',async e=>{if(!active())return;const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  try{if('wantedOrderToggle'in d){if(orderBusy||edit)return;orderDraft=orderDraft?null:[...(data.selfArtworks||[])];render();return;}if('wantedOrderUp'in d||'wantedOrderDown'in d){if(orderBusy||!orderDraft)return;const up='wantedOrderUp'in d;if(moveWantedArtwork(orderDraft,Number(up?d.wantedOrderUp:d.wantedOrderDown),up?-1:1))paintOrder();return;}if('wantedOrderSave'in d){await saveOrder();return;}if('wantedStep'in d){if(jumping||!selection||!selection.node.contains(b))return;const s=selection;paintSelection(s);const n=s.ids.length;if(n){const index=s.ids.indexOf(s.target);s.target=s.ids[(index+Number(d.wantedStep)+n)%n];s.openedAt=0;paintSelection(s);}return;}if('wantedEdit'in d){edit=true;render();}else if('wantedCancel'in d){edit=false;revoke();if(ui.wantedFromBuild)ui.openPanel('build');else render();}else if('wantedPreview'in d&&admin){previewCount=Math.max(1,Math.min(999,Math.floor(Number(ui.content.querySelector('[data-wanted-count]').value)||6)));previewPage=0;edit=false;render();}else if('wantedPreviewReset'in d&&admin){previewCount=0;previewPage=0;await load(0);}else if('wantedPage'in d){edit=false;revoke();if(admin&&previewCount){previewPage=Math.max(0,Math.min(Math.ceil(previewCount/PAGE_SIZE)-1,Number(d.wantedPage)));render();}else await load(Number(d.wantedPage));}else if('wantedArtworks'in d){artPage=0;renderArtworks();}else if('wantedArtPage'in d){artPage=Number(d.wantedArtPage);renderArtworks();}else if('wantedBack'in d){render();}else if('wantedArtDelete'in d){if(confirm('Delete this artwork?')){b.disabled=true;const result=await action('gm-remove-artworks',{ids:[d.wantedArtDelete]});if(!result||result.error)throw Error(result?.error||'Delete failed');renderArtworks();}}else if('wantedArtEdit'in d){ui.emit('gm-artwork-select',{id:d.wantedArtEdit});}else if('wantedJump'in d){await confirmSelection(b,d.wantedJump,e);}else if('wantedHide'in d||'wantedShow'in d){await api({action:'moderate',key:d.wantedHide||d.wantedShow,hidden:'wantedHide'in d});await load();}}catch(error){b.disabled=false;ui.toast(error.message);}});
 async function saveForm(form){
  if(saving||!active()||!form.reportValidity())return;saving=true;
  const values=new FormData(form),button=form.querySelector('button[type=submit],button:not([type])'),status=form.querySelector('[data-wanted-save-status]');
  const say=message=>{if(status)status.textContent=message;};
  if(button)button.disabled=true;say('Saving…');
  try{
   if(form.matches('[data-wanted-profile]')){
    const returnToBuild=ui.wantedFromBuild;const file=form.elements.avatar.files[0],avatar=file?await upload(file):data.self?.avatar;
    let saved;try{saved=await api({action:'save',name:values.get('name'),website:values.get('website'),quote:values.get('quote'),useName:values.has('useName'),avatar,crop});}catch(error){if(error.message==='Cannot reach the Temple server'||error.message.includes('伺服器上架回覆逾時'))throw Error('Profile save response unavailable. Check your profile after reconnecting.');throw error;}
    if(saved?.ok!==true||!saved.self?.name)throw Error('Profile save was not confirmed by the server. Check your profile after reconnecting.');
    data.self=saved.self;if(ui.world?.profile)ui.world.profile.wanted=saved.self;edit=false;revoke();if(returnToBuild&&active()&&ui.wantedFromBuild){ui.openPanel('build');}else if(active())await load();
   }else{
    const draftCrop={...backgroundCrop},draftZoom=zoomValue(Number(values.get('backgroundZoom'))),flash={enabled:values.has('flashEnabled'),color:values.get('flashColor'),hz:Number(values.get('flashHz'))},old=data.settings,file=form.elements.background.files[0];
    const background=values.has('clear')?'':file?await upload(file):old.background;
    const draft={action:'settings',label:normalizeWantedLabel(String(values.get('label'))),align:normalizeWantedAlign(values.get('align')),zalgo:normalizeZalgo(Object.fromEntries([...ZALGO_FIELDS.map(([key])=>[key,Number(values.get('zalgo_'+key))]),['color',values.get('zalgo_color')]])),color:values.get('color'),fontSize:Number(values.get('fontSize')),background,backgroundCrop:draftCrop,backgroundZoom:background?draftZoom:1,flash};
    const result=await api(draft),saved=result.settings,expectedCrop=background?draftCrop:{x:50,y:50};
    if(!result.ok||!saved||saved.label!==draft.label||saved.align!==draft.align||JSON.stringify(saved.zalgo)!==JSON.stringify(draft.zalgo)||saved.color!==draft.color||saved.fontSize!==draft.fontSize||saved.background!==(background||null)||saved.backgroundZoom!==draft.backgroundZoom||saved.flash?.enabled!==flash.enabled||saved.flash?.color!==flash.color||saved.flash?.hz!==flash.hz||Number(saved.revision)<=Number(old.revision||0)||Math.abs((saved.backgroundCrop?.x??NaN)-expectedCrop.x)>.001||Math.abs((saved.backgroundCrop?.y??NaN)-expectedCrop.y)>.001)throw Error('Button save not confirmed by server');
    // Apply the receipt immediately. A delayed world snapshot cannot undo it.
    syncWantedButton(saved,network.base);data.settings=saved;
    if(ui.world)ui.world.wantedSettings=saved;
    const check=await network.request('/api/wanted?page='+page+'&seed='+listSeed,{timeoutMs:15000});
    if(!check.settings||Number(check.settings.revision)<saved.revision||(check.settings.revision===saved.revision&&JSON.stringify(check.settings)!==JSON.stringify(saved)))throw Error('Saved, but server readback is not current');
    syncWantedButton(check.settings,network.base);data=check;page=check.page;
    if(backgroundPreview)URL.revokeObjectURL(backgroundPreview);backgroundPreview=null;
    if(active()){render();const receipt=ui.content.querySelector('[data-wanted-save-status]');if(receipt)receipt.textContent='Saved · synced to all players';}
    ui.toast('WANTED BUTTON SAVED');
   }
  }catch(error){say(error.message);ui.toast(error.message);}finally{saving=false;if(button)button.disabled=false;}
 }
 // Explicitly own the save click; native submit remains available for keyboard.
 ui.content.addEventListener('click',e=>{const button=e.target.closest('[data-wanted-save-button]');if(!button||!active())return;e.preventDefault();void saveForm(button.form);},true);
 ui.content.addEventListener('submit',e=>{if(!active()||!e.target.matches('[data-wanted-profile],[data-wanted-settings]'))return;e.preventDefault();void saveForm(e.target);});
 ui.addEventListener('panel',e=>{if(!['wanted','wanted-gm'].includes(ui.panelName)||!e.detail.open){wantedPanel?.classList.remove('wanted-dimmed');stopWantedFrame(ui.content.closest('#panel'));orderDraft=null;clearSelection();requestId++;revoke();if(backgroundPreview)URL.revokeObjectURL(backgroundPreview);backgroundPreview=null;}});
}
