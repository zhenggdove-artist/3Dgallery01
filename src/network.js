import {applyWorldPatch,mergeWingCatalog} from './shared/world-patch.js';
import {CITY_LAYOUT_SIGNATURE} from './shared/city-layout.js';
import {SHOP_CATALOG_REVISION} from './shared/catalog.js';
import {isRealtimeAction} from './shared/realtime-actions.js';

export function requestStaffChannelStop(startAcknowledged,pendingStart,sendStop){
 void sendStop();
 // A late channel-start can land after the first stop. Retry only while its
 // acknowledgement is still outstanding, not for an already active beam.
 if(!startAcknowledged)return Promise.resolve(pendingStart).then(result=>{
  if(result?.channeling)return sendStop();
 });
}

const WING_PUBLICATION_ACTIONS=new Set(['gm-wing-publish','gm-wing-update','redeem-wing-design']);

export class TempleNetwork extends EventTarget{
  constructor(config=window.TEMPLE_CONFIG){
    super();this.config=config;this.base=String(config.backendUrl||'').replace(/\/$/,'');this.token='';this.socket=null;this.joinData=null;this.reconnectTimer=0;this.reconnectAttempt=0;this.closedByUser=false;this.lastStateAt=0;
    this.stateSequence=0;this.settledStateSequence=0;this.lastWireAt=0;this.lastAcceptedSequence=0;this.lastCorrectedSequence=0;this.lastAuthorityAt=0;
    this.spawnConfirmed=false;this.motionRefreshPending=false;this.presentedWorldRevision=-1;
    this.sentStates=new Map();this.rejectionCounts={};this.motionDiagnostics=[];this.actionTimings=[];this.combatPending=new Map();this.combatSocketActions=false;this.fastActionsV087=false;this.fastCastV089=false;this.contactFastV093=false;this.artworkFastV457=false;this.guardFastV474=false;
  }
  setBackend(url){this.base=String(url||'').trim().replace(/\/$/,'');localStorage.setItem('temple-backend-url',this.base);}
  ensureConfigured(){if(!/^https?:\/\//.test(this.base)||this.base.includes('REPLACE_WITH_ACCOUNT'))throw new Error('Temple backend URL has not been deployed yet');}
  // The Firebase JWT is used ONLY on the HTTPS join request. WebSocket and
  // gameplay continue to use the short random Temple session token.
  async join({name,color='#43b59a',firebaseIdToken='',mode='firebase',previewGmKey=''}) {
    this.ensureConfigured();
    const health=await this.request('/health',{auth:false,timeoutMs:6000});
    if(health?.service==='Temple'&&(health.features?.wearableCatalog!==SHOP_CATALOG_REVISION||health.cityLayoutSignature!==CITY_LAYOUT_SIGNATURE))throw Error('Temple server is updating. Client/server city and shop versions must match.');
    if(health?.service==='Temple'&&health.features?.starterWeaponChoiceV361!==true)throw Error('Starter selection is updating on the server. Retry your connection.');
    if(mode==='guest'&&firebaseIdToken)throw Error('Cannot use guest mode after Google authentication');
    if(this.config.preview){
      if(new URL(this.base).origin!==location.origin)throw Error('Preview backend origin mismatch');
      const room=await this.request('/api/social-capabilities',{auth:false,timeoutMs:8000});
      if(room.preview!==true||room.commit!==this.config.previewSha||room.previewGmAuthRevision!==2)throw Error('Preview backend is still updating. Refresh when the deployment verification passes.');
    }
    const data=await this.request('/api/join',{
      method:'POST',body:{name,color,chooseStarterAfterEntry:true,sessionCredentialsV527:true,...(mode==='guest'?{mode:'guest'}:{}),...(this.config.preview&&previewGmKey?{previewGmKey}:{})},auth:false,identityToken:firebaseIdToken,timeoutMs:20_000
    });
    // The actual authenticated room, not a potentially stale edge health reply,
    // confirms the paint protocol. The same capability is refreshed on welcome.
    this.paintOwnershipV115=data.paintOwnershipV115===true;this.paintArchiveV118=data.paintArchiveV118===true;
    this.token=data.token;this.joinData=data;this.closedByUser=false;this.spawnConfirmed=false;this.motionRefreshPending=false;this.presentedWorldRevision=Number(data.world?.revision) || 0;this.wireWorld=null;
    sessionStorage.setItem('temple-session-token',this.token);
    // Gameplay entry never blocks on websocket establishment.
    void this.connect().catch(error=>console.warn('Realtime socket pending',error));
    return data;
  }
  async firebaseConfig(){
    this.ensureConfigured();
    return this.request('/api/firebase/config',{auth:false});
  }
  async firebaseProfile(firebaseIdToken){
    this.ensureConfigured();
    return this.request('/api/firebase/profile',{
      method:'POST',body:{},auth:false,identityToken:firebaseIdToken,timeoutMs:15000
    });
  }
  async connect(){
    if(!this.token)throw new Error('Join Temple first');if(this.socket){this.rejectCombatSocket(this.socket);this.socket.onclose=null;this.socket.close();}
    this.settledStateSequence=this.stateSequence;this.sentStates.clear();this.lastStateAt=0;this.lastWireAt=performance.now();
    this.compactCombat=false;this.combatSocketActions=false;this.fastActionsV087=false;this.fastCastV089=false;this.contactFastV093=false;this.artworkFastV457=false;this.guardFastV474=false;
    const url=new URL(this.base);url.protocol=url.protocol==='https:'?'wss:':'ws:';url.pathname='/api/socket';url.searchParams.set('token',this.token);url.searchParams.set('patch','2');url.searchParams.set('surfaceDelta','1');url.searchParams.set('paintDelta','1');url.searchParams.set('monsterDelta','1');url.searchParams.set('stateReceipt','1');this.ambientCapable=url.protocol==='wss:'||new URLSearchParams(window.location?.search||'').get('ambientNpcs')==='1';if(this.ambientCapable)url.searchParams.set('ambientNpcs','1');
    await new Promise((resolve,reject)=>{const socket=new WebSocket(url);this.socket=socket;const timer=setTimeout(()=>{socket.close();reject(new Error('Realtime connection timed out'));},10_000);socket.onopen=()=>{clearTimeout(timer);this.reconnectAttempt=0;this.dispatch('connection',{connected:true});resolve();};socket.onerror=()=>{clearTimeout(timer);reject(new Error('Realtime connection failed'));};socket.onmessage=event=>{if(socket!==this.socket)return;this.lastWireAt=performance.now();if(event.data==='pong')return;try{const message=JSON.parse(event.data);
      if(message.type==='gm-kicked'){this.handleGmKick(socket);return;}
      if(message.type==='session-renewal'){this.handleSessionRenewal(socket);return;}
      if(message.type==='combat-result'){this.resolveCombatSocket(socket,message.data);return;}
      if(message.type==='state-ack')this.acknowledgeState(message.data);
      if(message.type==='state-skipped'){this.settleState(message.data?.seq);return;}
      if(message.type==='state-rejected')this.rejectedState(message.data);
      if(message.type==='world'||message.type==='world-patch')this.noteWorldWire();
      if(message.type==='welcome'){this.paintOwnershipV115=message.data.paintOwnershipV115===true;this.paintArchiveV118=message.data.paintArchiveV118===true;this.wireWorld=message.data.world;this.compactCombat=message.data.compactCombat===true;this.combatSocketActions=message.data.combatSocketActions===true;this.fastActionsV087=message.data.fastActionsV087===true;this.fastCastV089=message.data.fastCastV089===true;this.contactFastV093=message.data.contactFastV093===true;this.artworkFastV457=message.data.artworkFastV457===true;this.guardFastV474=message.data.guardFastV474===true;}
      if(message.type==='world'){const wings=mergeWingCatalog(this.wireWorld?.customWings||[],message.data.customWings||[]);this.wireWorld={...message.data,customWings:wings};message.data=this.wireWorld;}
      if(message.type==='wing-catalog'&&this.wireWorld){this.wireWorld={...this.wireWorld,customWings:mergeWingCatalog(this.wireWorld.customWings||[],message.data?.wings||[])};}
      if(message.type==='world-patch'){
       const next=applyWorldPatch(this.wireWorld,message.data);
       if(next){this.wireWorld=next;this.dispatch('world',next);}
       else if(socket===this.socket&&message.data.revision>(this.wireWorld?.revision??-1))socket.close(4002,'World baseline changed');
       return;
      }
      this.dispatch(message.type,message.data);
      if(message.type==='state-rejected')this.settleState(message.data?.seq);
     }catch(error){console.warn('Temple socket message',error);}};socket.onclose=event=>{this.rejectCombatSocket(socket);clearTimeout(timer);if(socket!==this.socket)return;if(event.code===4003){this.handleGmKick(socket);return;}if(event.code===4004||event.code===4001){this.handleSessionRenewal(socket);return;}this.dispatch('connection',{connected:false,code:event.code});if(!this.closedByUser)this.scheduleReconnect();};});
  }
  handleGmKick(socket){
    if(socket!==this.socket||this.closedByUser)return;
    this.token='';this.joinData=null;
    try{sessionStorage.removeItem('temple-session-token');sessionStorage.setItem('temple-removed-by-gm','1');}catch{}
    this.close(4003,'Removed by GM'); // Explicit client close completes the transport handshake.
    this.dispatch('gm-kicked',{});
  }
  handleSessionRenewal(socket){
    if(socket!==this.socket||this.closedByUser||!this.token)return;
    this.token='';this.joinData=null;
    try{sessionStorage.removeItem('temple-session-token');sessionStorage.setItem('temple-renew-sign-in','1');}catch{}
    this.close(4004,'Sign-in renewal required');this.dispatch('session-renewal',{});
  }
  scheduleReconnect(){
    clearTimeout(this.reconnectTimer);
    if(this.closedByUser||!this.token)return;
    const delay=Math.min(12_000,600*2**this.reconnectAttempt++);
    this.reconnectTimer=setTimeout(()=>this.connect().catch(async()=>{
      // Browsers cannot read a rejected WS handshake status. A cheap auth
      // check only after reconnect failure avoids an endless retry on revoked sessions.
      if(this.closedByUser||!this.token)return;
      try{await this.request('/api/session-status',{timeoutMs:3000});}catch{}
      if(!this.closedByUser)this.scheduleReconnect();
    }),delay);
  }
  sendAmbientReady(){if(this.ambientCapable&&this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify({type:'ambient-ready'}));}
  sendState(state){
    const now=performance.now();
    if(now-this.lastStateAt<90||this.socket?.readyState!==WebSocket.OPEN)return;
    // Position is replaceable: never queue more stale poses behind a congested socket.
    if(this.socket.bufferedAmount>1024)return;
    // bufferedAmount observes the local socket, not the server's event queue.
    // Maintain the exact 90ms healthy cadence, but do not keep queuing obsolete
    // pose updates when authoritative replies stop. One sparse fresh probe
    // allows recovery if the Worker dropped intermediate state packets.
    const outstanding=this.stateSequence-this.settledStateSequence;
    if(outstanding>=8){
     this.markNetwork('net-state-backpressure',outstanding,Math.round(now-this.lastWireAt));
     if(now-this.lastWireAt>=10000&&!this.combatPending.size){
      this.socket.close(4002,'Authoritative stream stalled');return;
     }
     if(now-this.lastStateAt<1500)return;
    }
    const seq=++this.stateSequence;
    this.lastStateAt=now;
    this.sentStates.set(seq,{position:[...state.position],sentAt:now});
    // The history is bounded and records the exact state the Worker saw,
    // allowing delayed rejection replies to be rebased rather than snapping
    // the local player back to a previous animation frame.
    while(this.sentStates.size>64)this.sentStates.delete(this.sentStates.keys().next().value);
    this.socket.send(JSON.stringify({type:'state',data:{...state,seq}}));
  }
  refreshMotionSample(){
    this.motionRefreshPending=true;
    this.lastCorrectedSequence=Math.max(this.lastCorrectedSequence,this.stateSequence);
    this.settledStateSequence=this.stateSequence;this.sentStates.clear();this.lastStateAt=0;
  }
  settleState(seq){
    if(!Number.isSafeInteger(seq)||seq<=0||seq>this.stateSequence)return;
    this.settledStateSequence=Math.max(this.settledStateSequence,seq);
    for(const key of this.sentStates.keys())if(key<=seq)this.sentStates.delete(key);
  }
  markNetwork(stage,...values){
    const diag=globalThis.window?.templeIphoneDiag;if(!diag)return;
    const now=performance.now();this.networkMarks??={};
    if(now-(this.networkMarks[stage]??-Infinity)<2000)return;
    this.networkMarks[stage]=now;diag.mark(stage,...values);
  }
  noteWorldWire(){
    if(!globalThis.window?.templeIphoneDiag)return;
    const now=performance.now(),gap=now-(this.lastWorldWireAt||now);this.lastWorldWireAt=now;
    if(gap>=1500)this.markNetwork('net-world-gap',Math.round(gap),this.stateSequence-this.settledStateSequence);
  }
  acknowledgeState(data){
    const seq=Number(data?.seq)||0;
    if(!seq)return;
    const sent=this.sentStates.get(seq),elapsed=sent?performance.now()-sent.sentAt:0;
    if(elapsed>=300)this.markNetwork('net-state-ack',Math.round(elapsed),this.stateSequence-this.settledStateSequence);
    // Match an authoritative correction to the submitted sample, not the current frame.
    if(data&&this.sentStates.has(seq))data.submitted=[...this.sentStates.get(seq).position];
    if(data?.corrected)this.noteMotionError({kind:'corrected-ack',seq,serverTime:data.serverTime,
      distance:Array.isArray(data.position)&&Array.isArray(data.submitted)?
       Math.hypot(...data.position.map((v,i)=>v-data.submitted[i])):null});
    this.lastAcceptedSequence=Math.max(this.lastAcceptedSequence,seq);
    this.lastAuthorityAt=performance.now();
    this.settleState(seq);
  }
  noteMotionError(entry){
    this.motionDiagnostics.push({...entry,receivedAt:Date.now()});
    if(this.motionDiagnostics.length>12)this.motionDiagnostics.shift();
  }
  rejectedState(data){
    const sample=this.sentStates.get(Number(data?.seq)||0);
    this.noteMotionError({kind:'rejected',seq:Number(data?.seq)||0,
      error:String(data?.error||'Unknown'),serverTime:data?.serverTime,
      distance:sample&&Array.isArray(data?.state?.position)?
       Math.hypot(...sample.position.map((v,i)=>v-data.state.position[i])):null});
    const label=String(data?.error||'Unknown');
    this.rejectionCounts[label]=(this.rejectionCounts[label]||0)+1;
  }
  combatSocketRequest(socket,body){
   return new Promise((resolve,reject)=>{
    const id=body.requestId;
    const timer=setTimeout(()=>{this.combatPending.delete(id);reject(Error('Attack acknowledgement timed out'));},8000);
    this.combatPending.set(id,{socket,resolve,reject,timer});
    try{socket.send(JSON.stringify({type:'combat-action',data:body}));}
    catch(error){clearTimeout(timer);this.combatPending.delete(id);reject(Error('Cannot send attack to the Temple server'));}
   });
  }
  resolveCombatSocket(socket,message){
   const pending=this.combatPending.get(message?.requestId);
   if(!pending||pending.socket!==socket)return;
   clearTimeout(pending.timer);this.combatPending.delete(message.requestId);
   if(message.status>=200&&message.status<300)pending.resolve(message.result);
   else pending.reject(Error(message.result?.error||'Temple server '+message.status));
  }
  rejectCombatSocket(socket){
   for(const [id,pending] of this.combatPending){if(pending.socket!==socket)continue;clearTimeout(pending.timer);this.combatPending.delete(id);pending.reject(Error('Combat connection interrupted'));}
  }
  spacePaintRaster(id){
   this.rasterRequests??=new Map();this.rasterQueue??=[];this.rasterActive??=0;
   const existing=this.rasterRequests.get(id);if(existing)return existing;
   const task=new Promise((resolve,reject)=>this.rasterQueue.push({id,resolve,reject,base:this.base,token:this.token}));
   this.rasterRequests.set(id,task);this.drainSpacePaintRasters();return task;
  }
  drainSpacePaintRasters(){
   while(this.rasterActive<4&&this.rasterQueue.length){
    const job=this.rasterQueue.shift();this.rasterActive++;
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
    fetch(job.base+'/api/space-paint-raster/'+encodeURIComponent(job.id),{headers:{Authorization:'Bearer '+job.token},signal:controller.signal})
     .then(response=>{if(!response.ok)throw Error('3D surface checkpoint unavailable');return response.arrayBuffer();})
     .then(bytes=>job.resolve(new Uint8Array(bytes)),job.reject).finally(()=>{clearTimeout(timeout);this.rasterRequests.delete(job.id);this.rasterActive--;this.drainSpacePaintRasters();});
   }
  }
  notePresentedWorld(world){
   if(Number.isFinite(world?.revision))this.presentedWorldRevision=Math.max(this.presentedWorldRevision??-1,world.revision);
  }
  knownWorldRevision(){return Math.max(this.wireWorld?.revision??-1,this.presentedWorldRevision??-1);}
  scheduleWorldRecovery(revision){
   if(this.closedByUser||!Number.isFinite(revision)||revision<=this.knownWorldRevision())return;
   this.pendingCombatRevision=Math.max(revision,this.pendingCombatRevision||0);
   if(this.combatSyncTimer||this.combatRecoveryPending)return;
   this.combatSyncTimer=setTimeout(()=>{
    this.combatSyncTimer=0;
    const needed=this.pendingCombatRevision;this.pendingCombatRevision=0;
    if(this.closedByUser||needed<=this.knownWorldRevision())return;
    const token=this.token,base=this.base;
    this.combatRecoveryPending=true;
    void this.world().then(data=>{
     if(this.closedByUser||this.token!==token||this.base!==base)return;
     if(data.world?.revision>this.knownWorldRevision()){this.notePresentedWorld(data.world);this.dispatch('world',data.world);}
    }).catch(()=>{}).finally(()=>{
     if(this.token!==token||this.base!==base||this.closedByUser)return;
     this.combatRecoveryPending=false;
     const next=this.pendingCombatRevision;this.pendingCombatRevision=0;
     if(next>this.knownWorldRevision())this.scheduleWorldRecovery(next);
    });
   },850);
  }
  async action(action,data={},options={}){
   if(!this.paintOwnershipV115&&(['gm-erase-3d','gm-edit-3d','paint-space-surface'].includes(action)||(['paint-building','paint-disc'].includes(action)&&data.stroke?.tool==='eraser')))throw Error('Paint server version is outdated. Refresh after the server update.');
   const compactCombat=action==='attack'&&this.compactCombat&&this.socket?.readyState===WebSocket.OPEN;
   const started=performance.now();
   const fastAction=this.fastActionsV087&&isRealtimeAction(action)&&(action!=='throw-artwork'||this.artworkFastV457)&&(!['guard-equip','guard-stow'].includes(action)||this.guardFastV474)&&this.socket?.readyState===WebSocket.OPEN;
   const paintBaseline=this.wireWorld,body={action,requestId:crypto.randomUUID(),...data,paintDeltaV118:true,...(paintBaseline?{paintGeometryRevision:paintBaseline.spacePaintRevision,paintSurfaceRevision:paintBaseline.spacePaintSurfaceRevision}:{}),...(compactCombat?{compactCombat:true}:{}),...(fastAction?{fastActionV087:true}:{})};
   // Negotiated realtime contacts use the open socket. Older rooms retain HTTP.
   const socket=!options.preferHttp&&(fastAction||(compactCombat&&this.combatSocketActions))?this.socket:null;
   // Do not replay a transmitted attack after a timeout or disconnect. The
   // server may already have committed it. A new input can use HTTP until
   // the negotiated realtime transport is ready again.
   let result;
   try{result=await (socket?this.combatSocketRequest(socket,body):this.request('/api/action',{
    method:'POST',body,
    timeoutMs:action==='attack'?8000:WING_PUBLICATION_ACTIONS.has(action)?30000:60000
   }));}catch(error){
    if(action==='attack')this.markNetwork('net-combat-failed',Math.round(performance.now()-started),Number(!!socket),this.stateSequence-this.settledStateSequence);
    throw error;
   }
   if(action==='attack')this.markNetwork('net-combat-ack',Math.round(performance.now()-started),Number(!!socket),this.stateSequence-this.settledStateSequence);
   if(result.world&&paintBaseline){if(result.world.spacePaint===undefined&&result.world.spacePaintRevision===paintBaseline.spacePaintRevision)result.world.spacePaint=paintBaseline.spacePaint;if(result.world.spacePaintSurface===undefined&&result.world.spacePaintSurfaceRevision===paintBaseline.spacePaintSurfaceRevision)result.world.spacePaintSurface=paintBaseline.spacePaintSurface;}
   this.actionTimings.push({action,phase:data.phase||null,transport:socket?'ws':'http',elapsedMs:Math.round(performance.now()-started),at:Date.now()});
   if(this.actionTimings.length>64)this.actionTimings.shift();
   this.scheduleWorldRecovery(result.worldRevision);
   return result;
  }
  async chat(text){return this.request('/api/chat',{method:'POST',body:{text}});}
  async gmChatHistory(cursor){const params=new URLSearchParams();if(cursor){params.set('beforeTime',String(cursor.time));params.set('beforeId',cursor.id);}return this.request('/api/gm/chat'+(cursor?'?'+params:''));}
  async createSaveCode(){return this.request('/api/save-code',{method:'POST',body:{}});}
  async gmPresence(){return this.request('/api/gm/presence');}
  async gmKick(targetKey,targetSessionId,gmIdentityToken=''){return this.request('/api/gm/kick',{method:'POST',body:{targetKey,targetSessionId,gmIdentityToken},timeoutMs:15000});}
  async changeRole(role){const body=typeof role==='string'?{role}:role;return this.request('/api/role',{method:'POST',body});}
  world(){
   // Recovery can be requested by several actions while one HTTP snapshot
   // is already in flight. Share only the read, scoped to the current session.
   const key=this.base+'|'+this.token;
   if(this.worldRead?.key===key)return this.worldRead.promise;
   this.worldRead?.controller.abort();
   const read={key,promise:null,controller:new AbortController()};
   read.promise=this.request('/api/world',{timeoutMs:20000,abortController:read.controller}).finally(()=>{if(this.worldRead===read)this.worldRead=null;});
   this.worldRead=read;return read.promise;
  }
  async request(path,{method='GET',body,auth=true,identityToken='',timeoutMs=0,abortController=null}={}){
    if(auth&&this.closedByUser)throw new Error('Temple session is closed');
    const headers={'Content-Type':'application/json'};if(identityToken)headers.Authorization=`Bearer ${identityToken}`;else if(auth&&this.token)headers.Authorization=`Bearer ${this.token}`;
    const controller=abortController||(timeoutMs>0?new AbortController():null);
    const timer=controller&&timeoutMs>0?setTimeout(()=>controller.abort(),timeoutMs):null;
    let response,data={};
    try{response=await fetch(this.base+path,{
      method,headers,body:body===undefined?undefined:JSON.stringify(body),...((path==='/health'||path.startsWith('/api/wanted'))?{cache:'no-store'}:{}),
      ...(controller?{signal:controller.signal}:{})
    });
    try{data=await response.json();}catch(error){if(controller?.signal.aborted)throw error;}
    }
    catch(error){
      if(error?.name==='AbortError'||controller?.signal.aborted)throw new Error(path==='/api/world'?'World recovery request interrupted or timed out':path==='/api/join'?'Sign-in timed out. Retry your connection.':WING_PUBLICATION_ACTIONS.has(body?.action)?'伺服器上架回覆逾時；請確認上架清單後重試':method==='POST'?'伺服器回覆逾時，請先確認操作結果':'伺服器回覆逾時');
      throw new Error('Cannot reach the Temple server');
    }finally{if(timer!==null)clearTimeout(timer);}
    if(!response.ok){if(auth&&response.status===401&&data?.reauthRequired===true)this.handleSessionRenewal(this.socket);const legacyPaintLimit=path==='/api/action'&&['gm-paint-3d','gm-edit-3d'].includes(body?.action)&&/^3D paint archive full/i.test(data.error||'');throw new Error(legacyPaintLimit?'3D Paint server is still on the old archive version. No existing strokes need to be erased.':data.error||`Temple server ${response.status}`);}return data;
  }
  dispatch(type,data){this.dispatchEvent(new CustomEvent(type,{detail:data}));}
  close(code=1000,reason='Leaving Temple'){
    this.closedByUser=true;this.worldRead?.controller.abort();this.worldRead=null;clearTimeout(this.reconnectTimer);clearTimeout(this.combatSyncTimer);this.combatSyncTimer=0;this.pendingCombatRevision=0;this.combatRecoveryPending=false;this.presentedWorldRevision=-1;if(this.socket)this.rejectCombatSocket(this.socket);if(this.socket?.readyState<2)try{this.socket.close(code,reason);}catch{}this.socket=null;
    if(!this.token||!this.base)return;
    // No credentials in HTTP URLs. Closed socket expiration is the fallback
    // if a cross-origin unload keepalive cannot finish.
    fetch(this.base+'/api/disconnect',{method:'POST',headers:{Authorization:'Bearer '+this.token,'Content-Type':'application/json'},body:'{}',keepalive:true}).catch(()=>{});
  }
}
