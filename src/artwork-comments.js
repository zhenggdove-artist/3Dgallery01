import * as THREE from 'three';
import {mountWantedFrame,stopWantedFrame} from './wanted-list.js';
import {viewWidth,viewHeight,viewScale,previewLocalRect} from './gm-mobile-preview.js';
import {uiLanguage} from './ui-language.js';
// One window per client; fetch only when opened, paged or manually refreshed.
// All comment contents are plain text, never interpreted as HTML.
export function bindArtworkComments({canvas,camera,arena,ui,network,canPick}){
 const panel=document.createElement('aside');panel.className='art-comment-window';panel.hidden=true;
 panel.innerHTML='<header><strong>COMMENTS</strong><button type="button" data-min aria-label="Minimize">−</button><button type="button" data-close aria-label="Close">×</button></header><div class="art-comment-body"><div class="art-comment-list"></div><div><button type="button" data-prev>Previous</button> <button type="button" data-next>Next</button> <button type="button" data-refresh>Refresh</button></div><form><textarea maxlength="500" rows="2" required placeholder="Leave a comment"></textarea><button type="submit">POST</button><small role="status"></small></form></div>';
 document.body.append(panel);const header=panel.querySelector('header'),body=panel.querySelector('.art-comment-body'),list=panel.querySelector('.art-comment-list'),form=panel.querySelector('form'),field=form.querySelector('textarea'),status=form.querySelector('small'),prev=panel.querySelector('[data-prev]'),next=panel.querySelector('[data-next]');
 const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();let press=null,drag=null,id='',kind='artwork',page=0,epoch=0,selection=0,busy=false,style=null,submission=null;
 const path=()=>kind==='monster'?'/api/monster-comments':'/api/artwork-comments';
 const post=form.querySelector('button');
 const clamp=()=>{const r=previewLocalRect(panel.getBoundingClientRect());panel.style.left=Math.max(8,Math.min(r.left,viewWidth()-panel.offsetWidth-8))+'px';panel.style.top=Math.max(8,Math.min(r.top,viewHeight()-panel.offsetHeight-8))+'px';};
 const close=()=>{epoch++;selection++;id='';busy=false;submission=null;post.disabled=false;panel.hidden=true;stopWantedFrame(panel);list.replaceChildren();field.value='';};
 const refresh=async()=>{if(!id||panel.hidden)return;const version=++epoch,selected=id,p=page,mode=kind;status.textContent='Loading…';try{
  const data=await network.request(path()+'?id='+encodeURIComponent(selected)+'&page='+p,{timeoutMs:10000});
  if(version!==epoch||selected!==id)return;
  list.replaceChildren();for(const c of data.comments||[]){const item=document.createElement('article'),name=document.createElement('b'),time=document.createElement('small'),text=document.createElement('div');name.textContent=c.author;time.textContent=new Date(c.createdAt).toLocaleString();text.textContent=c.text;item.append(name,time,text);list.append(item);}if(!list.children.length)list.textContent='No comments yet.';
  prev.disabled=p===0;next.disabled=!data.more;
  status.textContent=mode==='monster'&&Number.isSafeInteger(data.count)?(uiLanguage()==='zh-Hant'?'評論 ':'COMMENTS ')+data.count+' · +'+(data.count*10).toLocaleString()+(uiLanguage()==='zh-Hant'?' 基礎生命':' BASE HP'):Number.isSafeInteger(data.credit)?'CREDIT · '+data.credit+' · +'+(data.credit*5000).toLocaleString()+' VALUE':'';
 }catch(error){if(version===epoch)status.textContent=error.message;}};
 const open=(record,mode='artwork')=>{if(id!==record.id||kind!==mode){epoch++;selection++;id=record.id;kind=mode;page=0;busy=false;submission=null;post.disabled=false;field.value='';list.replaceChildren();}panel.querySelector('strong').textContent='COMMENTS · '+record.title;panel.hidden=false;body.hidden=false;panel.querySelector('[data-min]').textContent='−';if(!panel.style.left){panel.style.left='8px';panel.style.top='72px';}clamp();style=ui.world?.wantedSettings?.zalgo;mountWantedFrame(panel,style);void refresh();};
 panel.querySelector('[data-close]').onclick=close;panel.querySelector('[data-min]').onclick=e=>{body.hidden=!body.hidden;e.currentTarget.textContent=body.hidden?'+':'−';clamp();if(!body.hidden)void refresh();};
 prev.onclick=()=>{if(page>0){page--;void refresh();}};next.onclick=()=>{page++;void refresh();};panel.querySelector('[data-refresh]').onclick=refresh;
 field.addEventListener('input',()=>{if(submission?.text!==field.value.trim())submission=null;});
 form.onsubmit=async e=>{
  e.preventDefault();if(busy||!id||!field.value.trim())return;
  busy=true;const selected=id,mode=kind,serial=selection,text=field.value.trim();post.disabled=true;
  if(mode==='monster'&&(!submission||submission.text!==text))submission={text,requestId:crypto.randomUUID()};
  try{
   await network.request(path()+'?id='+encodeURIComponent(selected),{method:'POST',body:{text,...(mode==='monster'?{requestId:submission.requestId}:{})},timeoutMs:10000});
   if(serial===selection){field.value='';submission=null;page=0;await refresh();}
  }catch(error){if(serial===selection)status.textContent=error.message;}
  finally{if(serial===selection){busy=false;post.disabled=false;}}
 };
 ui.addEventListener('monster-comments-open',e=>{const record=e.detail;if(record?.id)open(record,'monster');});

 header.onpointerdown=e=>{if(e.button!==0||e.target.closest('button'))return;e.preventDefault();const r=previewLocalRect(panel.getBoundingClientRect());drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top};header.setPointerCapture(e.pointerId);};
 header.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;panel.style.left=drag.left+(e.clientX-drag.x)/viewScale()+'px';panel.style.top=drag.top+(e.clientY-drag.y)/viewScale()+'px';clamp();};
 header.onpointerup=header.onpointercancel=header.onlostpointercapture=()=>{drag=null;};
 window.addEventListener('resize',()=>{if(!panel.hidden)clamp();});window.visualViewport?.addEventListener('resize',()=>{if(!panel.hidden)clamp();});
 canvas.addEventListener('pointerdown',e=>{press=canPick()&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;});
 canvas.addEventListener('pointermove',e=>{if(press?.id===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>6)press=null;});
 canvas.addEventListener('pointercancel',()=>{press=null;});
 canvas.addEventListener('pointerup',e=>{
  const p=press;press=null;if(e.templePlayerPicked||!p||p.id!==e.pointerId||Math.hypot(e.clientX-p.x,e.clientY-p.y)>6||!canPick())return;
  const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;pointer.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);ray.setFromCamera(pointer,camera);
  const records=new Map((ui.world?.customArtworks||[]).map(a=>[a.id,a]));
  const surfaces=[],models=[];for(const root of arena.artworks.values()){if(!root.visible)continue;const parts=root.userData.depthParts;if(parts)for(const mesh of [parts.front,parts.back,parts.side]){if(mesh.visible)surfaces.push(mesh);}else if(root.userData.model&&root.children[0]?.visible)models.push(root.children[0]);}
  const flat=ray.intersectObjects(surfaces,false)[0],model=ray.intersectObjects(models,true)[0];const hit=!flat?model:!model?flat:flat.distance<=model.distance?flat:model;if(!hit)return;let root=hit.object;while(root&&!root.userData.platformId)root=root.parent;
  const key=root?.userData.platformId,record=records.get(key)||(root?.userData.record?{...root.userData.record,id:key}:null);if(record&&record.owner!==ui.self?.key&&['image','video','model'].includes(record.type))open(record);
 });
 ui.addEventListener('panel',e=>{if(e.detail.open&&!panel.hidden)close();});
 return {close,sync(world){if(!id)return;if(kind==='monster'?!world.monsters?.some(m=>m.id===id&&m.active&&m.drawn&&!m.wild):!world.artworks?.[id]||(world.removedArtworkIds||[]).includes(id)){close();return;}const nextStyle=world.wantedSettings?.zalgo;if(nextStyle!==style){const changed=JSON.stringify(nextStyle)!==JSON.stringify(style);style=nextStyle;if(changed)mountWantedFrame(panel,style);}}};
}
