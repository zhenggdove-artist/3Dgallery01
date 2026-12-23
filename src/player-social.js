import * as THREE from 'three';
import {setHealthBar} from './health-bars.js';
import {itemById,shopWeaponVariant} from './shared/catalog.js';
import {weaponPresentation} from './shared/weapon-presentation.js';
import {equipmentStatRows,levelXpRequired} from './shared/player-stats.js';
import {mountWantedFrame,stopWantedFrame} from './wanted-list.js';
import {viewWidth,viewHeight,viewScale} from './gm-mobile-preview.js';
import {renderDrawnMonsterProgress,artistCredit} from './artist-market-ui.js';

export function bindPlayerSocial({canvas,camera,roots,arena,ui,network,previewMarkup=()=>'',hydrateItemPreviews=()=>{},canPick}){
 const panel=document.createElement('aside');panel.className='player-social-window';panel.hidden=true;
 panel.innerHTML='<header><strong>SOCIAL</strong><button type="button" data-min aria-label="Minimize">−</button><button type="button" data-close aria-label="Close">×</button></header><div class="player-social-body"><div class="player-social-content"></div><small class="player-social-status" role="status"></small></div><button type="button" class="player-social-resize" aria-label="Resize">↘</button>';
 const invite=document.createElement('aside');invite.className='player-team-invite';invite.hidden=true;invite.setAttribute('role','dialog');invite.setAttribute('aria-label','Team invitation');
 invite.innerHTML='<header><span>TEAM INVITE</span><button type="button" data-reject aria-label="Reject invitation">×</button></header><p></p><footer><button type="button" data-accept>Accept</button><button type="button" data-reject>Decline</button></footer>';
 const monsterInfo=document.createElement('aside');monsterInfo.hidden=true;monsterInfo.setAttribute('aria-label','怪物資訊');
 monsterInfo.style.cssText='position:fixed;left:50%;bottom:max(90px,calc(env(safe-area-inset-bottom) + 72px));transform:translateX(-50%);width:min(255px,80vw);padding:6px 10px;color:#fff;background:rgba(16,18,29,.62);border:1px solid #68708d;box-sizing:border-box;z-index:90;pointer-events:none';
 const monsterTitle=document.createElement('strong'),monsterProgress=document.createElement('div'),monsterArtist=document.createElement('small');
 monsterArtist.setAttribute('data-i18n-ignore','');monsterArtist.className='artist-credit';monsterArtist.hidden=true;
 monsterInfo.append(monsterTitle,monsterArtist,monsterProgress);
 let inspectedMonsterId=null,monsterInfoTimer=null;
 function hideMonsterInfo(){monsterInfo.hidden=true;inspectedMonsterId=null;if(monsterInfoTimer!==null){clearTimeout(monsterInfoTimer);monsterInfoTimer=null;}}
 function renderMonsterInfo(m){
  const name=(m.boss?'BOSS · ':'')+(m.name||'未命名怪物');if(monsterTitle.textContent!==name)monsterTitle.textContent=name;
  const credit=artistCredit(m);if(monsterArtist.textContent!==credit)monsterArtist.textContent=credit;if(monsterArtist.hidden===!!credit)monsterArtist.hidden=!credit;
  monsterProgress.hidden=m.wild===true&&!m.boss;
  if(m.boss){const label='Lv '+m.level+' · HP '+Math.ceil(m.hp)+' / '+m.maxHp;if(monsterProgress.textContent!==label)monsterProgress.textContent=label;}
  else if(!monsterProgress.hidden)renderDrawnMonsterProgress(monsterProgress,m);
 }
 function showMonsterInfo(m){
  inspectedMonsterId=m.id;monsterInfo.hidden=false;renderMonsterInfo(m);
  if(monsterInfoTimer!==null)clearTimeout(monsterInfoTimer);monsterInfoTimer=setTimeout(hideMonsterInfo,4500);
 }
 document.body.append(panel,invite,monsterInfo);
 const envelope=document.createElement('button');envelope.id='player-mail-new';envelope.type='button';envelope.hidden=true;envelope.setAttribute('aria-label','New messages');envelope.title='New messages';envelope.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1"/><path d="m3 6 9 7 9-7"/></svg><span>NEW</span>';document.getElementById('map-cluster').append(envelope);
 const header=panel.querySelector('header'),body=panel.querySelector('.player-social-body'),content=panel.querySelector('.player-social-content'),status=panel.querySelector('.player-social-status'),resize=panel.querySelector('.player-social-resize'),min=panel.querySelector('[data-min]');
 const equip=document.createElement('section');equip.className='social-readonly-equip';equip.hidden=true;body.insertBefore(equip,status);
 let equipSignature='',teamSignature='',observedEquip='',refreshing=false,refreshPending=false;
 const ray=new THREE.Raycaster(),pointer=new THREE.Vector2(),box=new THREE.Box3(),hitPoint=new THREE.Vector3();
 let selected='',tab='friends',data=null,press=null,drag=null,layout=null,collapsed=false,busy=false,seq=0,incoming=null,deadline=0,timer=null,outgoingTimer=null,style=null;
 const button=(label,handler,disabled=false)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=disabled;b.onclick=handler;return b;};
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const error=e=>{status.textContent=e.message||'Social request failed';ui.toast(status.textContent);};
 let mailView='list',mailPeer=null,mailDraft='',mailRequestId='',mailRows=[],mailNext=null,mailCursor=null,mailUnreadOnly=false,mailLoading=false,mailBusy=false,mailEpoch=0,mailSerial=0,mailDetail=null,mailDirty=false;
 const mailActive=()=>!panel.hidden&&!collapsed&&!selected&&tab==='message';
 const mailApi='/api/player-social?mail=';
 const setUnread=value=>{const hidden=!value;if(envelope.hidden!==hidden)envelope.hidden=hidden;};
 function resetMail(){mailView='list';mailPeer=null;mailDraft='';mailRequestId='';mailDetail=null;mailRows=[];mailNext=null;mailCursor=null;mailUnreadOnly=false;mailDirty=false;}
 function mailTabs(fragment){const tabs=node('div',undefined,'player-social-tabs');for(const [key,label] of [['friends','FRIENDS'],['team','TEAM'],['message','MESSAGE']]){const b=button(label,()=>{if(key==='message'){showMail();return;}tab=key;render();void refresh();});b.setAttribute('aria-pressed',String(tab===key));tabs.append(b);}fragment.append(tabs);}
 function showMail(unreadOnly=false){if(mailBusy)return;selected='';tab='message';resetMail();mailUnreadOnly=unreadOnly;show();status.textContent='';render();void loadMail();}
 function composeMail(key,name){if(mailBusy)return;selected='';tab='message';resetMail();mailView='compose';mailPeer={key,name};show();status.textContent='';render();}
 async function syncMail(){if(!network.token)return;if(mailActive()&&mailView==='list'){if(mailLoading){mailDirty=true;return;}return loadMail(mailCursor);}const epoch=mailEpoch,serial=++mailSerial;try{const result=await network.request(mailApi+'unread',{timeoutMs:8000});if(epoch===mailEpoch&&serial===mailSerial)setUnread(result.unread);}catch{}}
 async function loadMail(cursor=null){
  if(!network.token||!mailActive()||mailView!=='list')return;
  if(mailLoading){mailDirty=true;mailCursor=cursor;return;}
  mailLoading=true;mailCursor=cursor;const epoch=mailEpoch,serial=++mailSerial,unreadOnly=mailUnreadOnly;
  try{const result=await network.request(mailApi+'list'+(unreadOnly?'&unread=1':'')+(cursor?'&before='+cursor:''),{timeoutMs:8000});if(epoch!==mailEpoch)return;if(serial===mailSerial)setUnread(result.unread);if(mailActive()&&mailView==='list'&&mailUnreadOnly===unreadOnly&&mailCursor===cursor){mailRows=result.messages;mailNext=result.next;status.textContent='';}}
  catch(e){if(epoch===mailEpoch&&mailActive())error(e);}
  finally{if(epoch===mailEpoch){mailLoading=false;if(mailActive()&&mailView==='list'){render();if(mailDirty){mailDirty=false;void loadMail(mailCursor);}}}}
 }
 async function openMail(m){if(mailBusy)return;mailView='detail';mailDetail=m;mailBusy=m.recipient===ui.self?.key&&!m.read;render();if(!mailBusy)return;const epoch=mailEpoch,serial=++mailSerial;try{const r=await network.request(mailApi+'write',{method:'POST',body:{action:'read',id:m.id},timeoutMs:8000});if(epoch!==mailEpoch)return;if(serial===mailSerial)setUnread(r.unread);m.read=true;}catch(e){if(epoch===mailEpoch)error(e);}finally{if(epoch===mailEpoch){mailBusy=false;if(mailActive()&&mailView==='detail'&&mailDetail===m)render();else if(mailActive()&&mailView==='compose')render();}}}
 async function sendMail(){if(mailBusy||!mailPeer||!mailDraft.trim())return;mailBusy=true;const epoch=mailEpoch,peer=mailPeer,body=mailDraft.trim();mailRequestId||=crypto.randomUUID();const requestId=mailRequestId,serial=++mailSerial;render();try{const r=await network.request(mailApi+'write',{method:'POST',body:{action:'send',target:peer.key,body,requestId},timeoutMs:8000});if(epoch!==mailEpoch)return;if(serial===mailSerial)setUnread(r.unread);ui.toast('Message sent');if(mailActive()&&mailView==='compose'&&mailPeer===peer){resetMail();mailBusy=false;render();void loadMail();}}catch(e){if(epoch===mailEpoch)error(e);}finally{if(epoch===mailEpoch){mailBusy=false;if(mailActive()&&mailView==='compose')render();}}}
 function mailContent(fragment){
  const wrap=node('section',undefined,'player-mail-content');
  if(mailView==='compose'){
   const to=node('b','To: '+mailPeer.name);to.setAttribute('data-i18n-ignore','');const input=node('textarea');input.maxLength=500;input.rows=4;input.placeholder='Write a message';input.value=mailDraft;input.disabled=mailBusy;input.oninput=()=>{mailDraft=input.value;mailRequestId='';};wrap.append(to,input,button('SEND',()=>void sendMail(),mailBusy),button('BACK',()=>showMail(),mailBusy));
  }else if(mailView==='detail'&&mailDetail){
   const m=mailDetail,received=m.recipient===ui.self?.key,peer=received?{key:m.sender,name:m.senderName}:{key:m.recipient,name:m.recipientName},name=node('b',(received?'From: ':'To: ')+peer.name);name.setAttribute('data-i18n-ignore','');const message=node('p',m.body,'player-mail-text');message.setAttribute('data-i18n-ignore','');wrap.append(name,node('small',new Date(m.createdAt).toLocaleString()),...(m.gm?[node('small','Sent by GM')]:[]),message,button('REPLY',()=>composeMail(peer.key,peer.name),mailBusy),button('BACK',()=>{mailView='list';mailDetail=null;render();void loadMail(mailCursor);},mailBusy));
  }else{
   wrap.append(button(mailUnreadOnly?'All messages':'Unread messages',()=>showMail(!mailUnreadOnly)),button('LATEST',()=>void loadMail(),mailLoading));
   if(!mailRows.length)wrap.append(node('p',mailLoading?'Loading messages…':'No messages'));
   for(const m of mailRows){const received=m.recipient===ui.self?.key,row=node('div',undefined,'player-social-row'),label=node('span',(received&&!m.read?'NEW · ':'')+(received?'← ':'→ ')+(received?m.senderName:m.recipientName)+' · '+new Date(m.createdAt).toLocaleDateString());label.setAttribute('data-i18n-ignore','');row.append(label,button('OPEN',()=>void openMail(m),mailBusy));wrap.append(row);}
   if(mailNext)wrap.append(button('OLDER',()=>void loadMail(mailNext),mailLoading));
  }
  fragment.append(wrap);
 }
 envelope.onclick=()=>{if(!ui.photoMode)showMail(true);};
 ui.addEventListener('gm-player-mail',async e=>{if(!ui.isGM()||ui.gmMailPending)return;const p=e.detail,epoch=mailEpoch;ui.gmMailPending=true;const field=ui.content.querySelector('[data-gm-mail-body]'),send=ui.content.querySelectorAll('[data-gm-action="player-mail-send"],[data-gm-action="player-mail-artists"]');for(const button of send)button.disabled=true;try{const result=await network.request(mailApi+'write',{method:'POST',body:p.broadcast?{action:'send-artists',body:p.body,requestId:p.requestId}:{action:'send',sender:p.sender,target:p.target,body:p.body,requestId:p.requestId},timeoutMs:8000});if(epoch!==mailEpoch)return;if(field?.value.trim()===p.body)field.value='';ui.gmMailRequest=null;ui.toast(p.broadcast?'已寄送給 '+result.delivered+' 位藝術家':'訊息已寄送');}catch(err){if(epoch===mailEpoch)ui.toast(err.message);}finally{ui.gmMailPending=false;if(ui.panelName==='gm')ui.refreshGmPlayerTargets();}});

 function fit(){
  const w=Math.max(1,viewWidth()-16),h=Math.max(1,viewHeight()-16);
  layout??={x:8,y:72,w:Math.min(300,w),h:Math.min(310,h)};
  layout.w=Math.min(w,Math.max(Math.min(190,w),layout.w));layout.h=Math.min(h,Math.max(Math.min(155,h),layout.h));
  layout.x=Math.max(8,Math.min(layout.x,viewWidth()-layout.w-8));layout.y=Math.max(8,Math.min(layout.y,viewHeight()-(collapsed?34:layout.h)-8));
  Object.assign(panel.style,{left:layout.x+'px',top:layout.y+'px',width:layout.w+'px',height:(collapsed?38:layout.h)+'px'});
 }
 function clearEquip(){equip.hidden=true;equipSignature='';equip.replaceChildren();}
 function updateTeam(){const team=data?.team||null,keys=new Set((team?.members||[]).map(p=>p.key)),leader=team?.members?.find(p=>p.key===team.leaderKey);const next=JSON.stringify([team?.id,leader?.key,leader?.color,[...keys]]);if(next===teamSignature)return;teamSignature=next;ui.teamKeys=keys;ui.teamColor=leader?.color||null;for(const [key,root] of roots){root.userData.isTeammate=keys.has(key)&&key!==ui.self?.key;const bar=root.userData.healthBar;if(bar)setHealthBar(root,bar.userData.healthRatio,1,bar.position.y);}ui.renderRoster?.();}
 function renderEquip(p){if(!p?.equip){clearEquip();return;}const v=p.equip,sig=JSON.stringify([p.key,v]);if(sig===equipSignature&&!equip.hidden)return;const old=equip.querySelector('canvas');equipSignature=sig;equip.hidden=false;const heading=node('b','EQUIP');const layoutNode=node('div',undefined,'equipment-layout');const col=slots=>{const c=node('div',undefined,'equip-column');for(const slot of slots){const base=itemById(v.equipment?.[slot]),record=base&&v.fusion?.[base.id],item=base?.slot==='weapon'&&(base.exotic||Number.isInteger(record?.shopTier))?(shopWeaponVariant(base,record?.shopTier??base.tier)||base):base,cell=node('div',undefined,'equip-position'),icon=node('div',undefined,'bag-cell'+(item?' equipped':''));cell.append(node('b',slot.toUpperCase()),icon);if(item)icon.innerHTML=previewMarkup(item);cell.append(node('span',item?weaponPresentation(item,record).title:'Empty'));const credit=artistCredit(item);if(credit){const author=node('small',credit,'artist-credit');author.setAttribute('data-i18n-ignore','');cell.append(author);}c.append(cell);}return c;};const frame=node('div',undefined,'social-equip-portrait-frame'),portrait=old&&old.dataset.characterKey===p.key&&!old.dataset.portraitRetired?old:document.createElement('canvas');portrait.dataset.characterKey=p.key;portrait.setAttribute('aria-label','Equipped character');frame.append(portrait);layoutNode.append(col(['head','outfit','weapon']),frame,col(['wings','shield']));const stats=node('section',undefined,'equip-stat-summary');stats.append(node('small','XP '+Math.floor(v.xp||0)+' / '+levelXpRequired(v.level)));for(const s of equipmentStatRows(v))stats.append(node('div',s.label+' '+s.total+(['ATK','DEF','SPD','JUMP'].includes(s.label)?'%':'')+' ('+s.base+' + '+s.level+' + '+s.gear+')'));equip.replaceChildren(heading,layoutNode,stats);void hydrateItemPreviews(equip);}
 function close(){clearEquip();observedEquip='';panel.hidden=true;stopWantedFrame(panel);selected='';status.textContent='';content.replaceChildren();}
 function show(){panel.hidden=false;collapsed=false;body.hidden=false;resize.hidden=false;min.textContent='−';fit();style=ui.world?.wantedSettings?.zalgo;mountWantedFrame(panel,style);}
 function showProfile(key){if(!key||key===ui.self?.key)return;observedEquip='';selected=key;show();render();void refresh();}
 function showList(){if(tab==='message'){showMail();return;}selected='';show();render();void refresh();}
 function actionButton(text,action,target,disabled=false){return button(text,()=>void mutate({action,target}),disabled||busy);}
 function render(){
  if(panel.hidden||collapsed)return;
  const fragment=document.createDocumentFragment();
  if(selected){
   header.querySelector('strong').textContent='CHARACTER';
   const p=data?.character?.key===selected?data.character:[...(data?.friends||[]),...(data?.team?.members||[])].find(v=>v.key===selected);
   if(!p){clearEquip();fragment.append(node('p','Loading character…'));content.replaceChildren(fragment);return;}
   const w=p.wanted;
   if(w?.avatar){const img=node('img',undefined,'player-social-avatar');img.src=network.base+'/api/wanted/media/'+encodeURIComponent(w.avatar);img.alt='';img.style.objectPosition=(Number(w.crop?.x??50))+'% '+(Number(w.crop?.y??50))+'%';fragment.append(img);}
   const info=node('div',undefined,'player-social-info');info.append(node('b',w?.name||p.name),node('div',(w&&w.name!==p.name?p.name+' · ':'')+'LV '+p.level+' · K '+p.kills+' · D '+p.deaths),node('small',p.online?'Online':'Offline'));
   if(w?.quote)info.append(node('p',w.quote));if(w?.website){try{const url=new URL(w.website);if(['http:','https:'].includes(url.protocol)){const link=node('a',w.website);link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';info.append(link);}}catch{}}
   fragment.append(info);
   const actions=node('div',undefined,'player-social-actions'),friend=data?.friends?.some(v=>v.key===p.key),same=data?.team?.members?.some(v=>v.key===p.key),pending=data?.outgoing?.some(v=>v.target?.key===p.key);
   actions.append(actionButton(friend?'FRIEND ✓':'+ FRIEND','friend-add',p.key,friend),actionButton(same?'TEAM ✓':pending?'INVITED':'TEAM UP','team-invite',p.key,same||pending||!p.online),button('SOCIAL',showList),button('MESSAGE',()=>composeMail(p.key,w?.name||p.name)));
   fragment.append(actions);renderEquip(p);
  }else{
   clearEquip();
   header.querySelector('strong').textContent='SOCIAL';
   mailTabs(fragment);
   if(tab==='message'){mailContent(fragment);content.replaceChildren(fragment);return;}
   const items=tab==='friends'?data?.friends||[]:data?.team?.members||[];
   if(!items.length)fragment.append(node('p',tab==='friends'?'No friends yet. Select a character to add.':'No team. Select a character to invite.'));
   for(const p of items){const row=node('div',undefined,'player-social-row'),label=node('span',(p.wanted?.name||p.name)+' · '+(p.online?'Online':'Offline'));
    row.append(label);if(p.key!==ui.self?.key)row.append(button('INFO',()=>showProfile(p.key)));
    if(tab==='friends')row.append(actionButton('−','friend-remove',p.key));
    fragment.append(row);}
   if(tab==='team'){for(const v of data?.outgoing||[])fragment.append(node('small','Invited: '+(v.target?.name||'Player')));if(data?.team)fragment.append(actionButton('LEAVE TEAM','team-leave',''));}
  }
  content.replaceChildren(fragment);
 }
 function scheduleOutgoing(){if(outgoingTimer!==null){clearTimeout(outgoingTimer);outgoingTimer=null;}const pending=data?.outgoing||[];if(!pending.length)return;const delay=Math.max(0,Math.min(...pending.map(v=>v.expiresAt))-(data.serverNow||Date.now()));outgoingTimer=setTimeout(()=>{outgoingTimer=null;void refresh();},delay+100);}
 function hideInvite(){if(timer!==null){clearInterval(timer);timer=null;}incoming=null;invite.hidden=true;}
 function updateInvite(value,serverNow){
  if(!value||!value.sender){hideInvite();return;}
  if(incoming?.id===value.id){incoming=value;return;}
  hideInvite();incoming=value;deadline=performance.now()+Math.max(0,value.expiresAt-serverNow);invite.hidden=false;
  const update=()=>{if(!incoming)return;const remaining=Math.max(0,Math.ceil((deadline-performance.now())/1000));if(!remaining){hideInvite();return;}invite.querySelector('p').textContent=(incoming.sender.wanted?.name||incoming.sender.name)+' invites you to a team. '+remaining+'s';};
  update();if(incoming)timer=setInterval(update,250);
 }
 async function refresh(){
  if(!network.token)return;if(refreshing||busy){refreshPending=true;return;}refreshing=true;refreshPending=false;
  const serial=++seq,key=selected;
  try{const result=await network.request('/api/player-social'+(key?'?key='+encodeURIComponent(key):''),{timeoutMs:8000});
   if(serial!==seq||!network.token)return;if(key!==selected){refreshPending=true;return;}data=result;updateTeam();scheduleOutgoing();updateInvite(result.incoming,result.serverNow);if(!mailActive())render();
  }catch(e){if(serial===seq&&!panel.hidden)error(e);}
  finally{refreshing=false;if(refreshPending&&!busy){refreshPending=false;void refresh();}}
 }
 async function mutate(payload){
  if(busy)return;busy=true;++seq;status.textContent='';render();
  try{const result=await network.request('/api/player-social',{method:'POST',body:payload,timeoutMs:8000});data=result;updateTeam();scheduleOutgoing();updateInvite(result.incoming,result.serverNow);status.textContent=payload.action==='team-invite'?'Invitation sent · 15s':'';}
  catch(e){refreshPending=true;error(e);}
  finally{busy=false;render();if(refreshPending||selected&&data?.character?.key!==selected){refreshPending=false;void refresh();}}
 }
 async function answer(accept){
  if(!incoming||busy)return;const id=incoming.id;hideInvite();busy=true;++seq;
  try{const result=await network.request('/api/player-social',{method:'POST',body:{action:accept?'team-accept':'team-reject',id},timeoutMs:8000});data=result;updateTeam();scheduleOutgoing();updateInvite(result.incoming,result.serverNow);if(accept)ui.toast('TEAM JOINED');}
  catch(e){refreshPending=true;ui.toast(e.message);}
  finally{busy=false;render();if(refreshPending||selected&&data?.character?.key!==selected){refreshPending=false;void refresh();}}
 }
 invite.querySelector('[data-accept]').onclick=()=>void answer(true);for(const b of invite.querySelectorAll('[data-reject]'))b.onclick=()=>void answer(false);
 panel.querySelector('[data-close]').onclick=close;min.onclick=()=>{collapsed=!collapsed;body.hidden=collapsed;resize.hidden=collapsed;min.textContent=collapsed?'+':'−';min.setAttribute('aria-expanded',String(!collapsed));fit();if(!collapsed){render();if(tab==='message'&&!selected&&mailView==='list')void loadMail(mailCursor);else if(tab!=='message'||selected)void refresh();}};
 function begin(e,kind){if(e.button!==0||drag||kind==='move'&&e.target.closest('button'))return;e.preventDefault();e.stopPropagation();drag={kind,id:e.pointerId,x:e.clientX,y:e.clientY,layout:{...layout}};e.currentTarget.setPointerCapture(e.pointerId);}
 function move(e){if(!drag||e.pointerId!==drag.id)return;const dx=(e.clientX-drag.x)/viewScale(),dy=(e.clientY-drag.y)/viewScale(),l=drag.layout;layout=drag.kind==='move'?{...l,x:l.x+dx,y:l.y+dy}:{...l,w:l.w+dx,h:l.h+dy};fit();}
 for(const [handle,kind] of [[header,'move'],[resize,'resize']]){handle.onpointerdown=e=>begin(e,kind);handle.onpointermove=move;handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=()=>{drag=null;};}
 const onResize=()=>{if(!panel.hidden)fit();};window.addEventListener('resize',onResize);window.visualViewport?.addEventListener('resize',onResize);
 let petTap=null;
 // Only click/tap, no additional work in the render loop. Bounds reject most
 // characters before exact mesh raycast. Preserve all gameplay input events.
 canvas.addEventListener('pointerdown',e=>{press=canPick()&&e.button===0&&e.isPrimary!==false?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;},{capture:true});
 canvas.addEventListener('pointermove',e=>{if(press?.id===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>5)press=null;},{capture:true});
 canvas.addEventListener('pointercancel',()=>{press=null;},{capture:true});
 canvas.addEventListener('pointerup',e=>{
  const start=press;press=null;if(!start||start.id!==e.pointerId||Math.hypot(e.clientX-start.x,e.clientY-start.y)>5||!canPick())return;
  const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;pointer.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);ray.setFromCamera(pointer,camera);
  let best=null,distance=Infinity;
  for(const [key,root] of roots){if(key===ui.self?.key||root.userData.ambientNpc||!root.visible)continue;root.updateWorldMatrix(true,true);box.setFromObject(root);if(!ray.ray.intersectBox(box,hitPoint))continue;
   const hits=ray.intersectObject(root,true).filter(h=>{let o=h.object;while(o&&o!==root){if(!o.visible)return false;o=o.parent;}return true;});if(hits[0]?.distance<distance){best=key;distance=hits[0].distance;}}
  let drawnMonster=null;
  for(const {root,state} of arena.islandEnemies?.extraLive||[]){
   if(!state.drawn||!state.active||!root.visible)continue;
   const mesh=root.userData.paperMesh;if(!mesh?.isMesh)continue;
   mesh.updateWorldMatrix(true,false);
   const hit=ray.intersectObject(mesh,false)[0];
   if(hit&&hit.distance<distance){drawnMonster=state;distance=hit.distance;}
  }
  if(!best&&!drawnMonster){petTap=null;hideMonsterInfo();return;}
  // Do not select a character through a foreground artwork.
  const foreground=[];for(const root of arena.artworks.values()){if(!root.visible)continue;const p=root.userData.depthParts;if(p)for(const mesh of [p.front,p.back,p.side])if(mesh?.visible)foreground.push(mesh);}
  if((ray.intersectObjects(foreground,false)[0]?.distance??Infinity)<distance)return;
  e.templePlayerPicked=true;
  if(drawnMonster){
   const guardId=drawnMonster.id;
   showMonsterInfo(drawnMonster);
   const own=ui.world?.profile?.guards?.some(g=>g.equipped&&g.id===guardId);
   if(!own&&drawnMonster.wild){petTap=null;return;}
   const now=performance.now();
   if(petTap?.id===guardId&&now-petTap.time<450){
    petTap=null;
    if(own)ui.emit('server-action',{action:'guard-pet',guardId});
    else ui.emit('monster-comments-open',{id:guardId,title:drawnMonster.name||'Monster'});
   }else petTap={id:guardId,time:now};
   return;
  }
  petTap=null;hideMonsterInfo();showProfile(best);
 },{capture:true});
 ui.addEventListener('player-social-open',()=>{ui.hud.classList.remove('functions-open');document.getElementById('function-toggle').setAttribute('aria-expanded','false');showList();});
 network.addEventListener('player-social-changed',()=>void refresh());
 network.addEventListener('welcome',()=>{void refresh();void syncMail();});
 network.addEventListener('player-mail-changed',()=>void syncMail());
 network.addEventListener('players',e=>{if(!data||panel.hidden||collapsed||mailActive())return;const active=new Set((e.detail||[]).map(p=>p.key));const target=(e.detail||[]).find(p=>p.key===selected);const signature=JSON.stringify([selected,target?.profile?.equipment,target?.profile?.level]);if(selected&&observedEquip&&signature!==observedEquip)void refresh();observedEquip=selected?signature:'';let changed=false;for(const p of [...(data.friends||[]),...(data.team?.members||[]),...(data.character?[data.character]:[])]){const next=active.has(p.key);if(p.online!==next){p.online=next;changed=true;}}if(changed)render();});
 network.addEventListener('connection',e=>{if(!e.detail.connected){++mailEpoch;++mailSerial;mailLoading=false;mailBusy=false;resetMail();setUnread(false);if(tab==='message'&&!selected)render();++seq;refreshPending=false;data=null;updateTeam();clearEquip();hideInvite();if(outgoingTimer!==null){clearTimeout(outgoingTimer);outgoingTimer=null;}}});
 return {portrait(){if(panel.hidden||collapsed||equip.hidden)return null;const canvas=equip.querySelector('canvas');return canvas?{canvas,key:canvas.dataset.characterKey}:null;},sync(world){if(inspectedMonsterId){
  const m=world.monsters?.find(v=>v.active&&v.drawn&&v.id===inspectedMonsterId);
  if(m&&!ui.photoMode)renderMonsterInfo(m);else hideMonsterInfo();
 }if(panel.hidden)return;const next=world.wantedSettings?.zalgo;if(next!==style&&JSON.stringify(next)!==JSON.stringify(style)){style=next;mountWantedFrame(panel,style);}}};
}
