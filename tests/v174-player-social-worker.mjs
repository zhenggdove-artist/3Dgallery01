import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import WebSocket from 'ws';
const bundle=await build({entryPoints:[fileURLToPath(new URL('../cloudflare/worker.js',import.meta.url))],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error'});
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'v174-social-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',bindings:{TEMPLE_ADMIN_KEY:'local-fixture-only',SPACE_PAINT_SUSPENDED:'true',TEMPLE_PREVIEW:'true',PREVIEW_SHA:'fixture'},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
const sockets=[];
try{
 const base=await mf.ready;
 const call=(path,body,token)=>fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 const checked=async r=>{const res=await r,data=await res.json();assert.equal(res.status,200,JSON.stringify(data));return data;};
 const join=name=>checked(call('/api/join',{mode:'guest',name,color:'#43b59a'}));
 // Preview credentials are not legacy save codes and must not grant access
 // through any fallback. Exercise the same explicit guest form contract.
 const gmBody={mode:'guest',name:'Ely',color:'#43b59a'};
 const cap=await checked(call('/api/social-capabilities'));assert.equal(cap.previewGmAuthRevision,2);
 const notGuest=await call('/api/join',{name:'Ely',color:'#43b59a',memoryCode:'local-fixture-only'});assert.equal(notGuest.status,400);
 const missing=await call('/api/join',gmBody);assert.equal(missing.status,401);assert.match((await missing.json()).error,/Enter the Preview GM key/);
 for(const previewGmKey of ['wrong-key','ABCD']){
  const wrong=await call('/api/join',{...gmBody,previewGmKey});assert.equal(wrong.status,401);assert.equal((await wrong.json()).error,'Incorrect Preview GM key');
 }
 const wrongName=await call('/api/join',{...gmBody,name:'Alice',previewGmKey:'local-fixture-only'});assert.equal(wrongName.status,400);
 const gm=await checked(call('/api/join',{...gmBody,previewGmKey:'local-fixture-only'}));assert.equal(gm.self.profile.admin,true);
 const controls={attack:{x:.8,y:.7,w:.2,h:.15},stick:{x:.1,y:.9,w:.25,h:.25},quickbar:{x:.5,y:.5,w:.4,h:.12}};
 const layout=await checked(call('/api/action',{action:'gm-control-layout',requestId:'layout-test-1',controls},gm.token));assert.deepEqual(layout.controlLayout.controls,controls);
 assert.deepEqual((await checked(call('/api/world',undefined,gm.token))).world.controlLayout,layout.controlLayout);
 const desktop={jump:{x:.9,y:.8,w:.1,h:.1}};const split=await checked(call('/api/action',{action:'gm-control-layout',device:'desktop',requestId:'layout-test-3',controls:desktop},gm.token));assert.deepEqual(split.controlLayout.devices.desktop,desktop);assert.deepEqual(split.controlLayout.controls,controls);
 const release=await call('/api/preview-release',undefined,gm.token);assert.equal(release.status,404);
 await checked(call('/api/disconnect',{},gm.token));
 const a=await join('Alice'),b=await join('Bob'),c=await join('Carol');assert.equal(a.self.profile.admin,false);assert.deepEqual(a.world.controlLayout.controls,controls);assert.deepEqual(a.world.controlLayout.devices.desktop,desktop);const denied=await call('/api/action',{action:'gm-control-layout',requestId:'layout-test-2',controls:{}},a.token);assert.notEqual(denied.status,200);
 const social='/api/player-social',get=(p,key)=>checked(call(social+(key?'?key='+encodeURIComponent(key):''),undefined,p.token)),act=(p,action,fields={})=>checked(call(social,{action,...fields},p.token));
 assert.equal((await call(social)).status,401);assert.equal((await call('/api/preview-release',undefined,a.token)).status,404);
 const mail='/api/player-social?mail=',send=(p,fields)=>checked(call(mail+'write',{action:'send',requestId:crypto.randomUUID(),...fields},p.token)),list=(p,suffix='')=>checked(call(mail+'list'+suffix,undefined,p.token)),unread=p=>checked(call(mail+'unread',undefined,p.token));
 assert.equal((await unread(b)).unread,false);
 const requestId=crypto.randomUUID();await send(a,{target:b.self.key,body:'Hello <Bob>',requestId});await send(a,{target:b.self.key,body:'Hello <Bob>',requestId});
 assert.equal((await unread(b)).unread,true);const received=(await list(b)).messages;assert.equal(received.length,1);assert.equal(received[0].body,'Hello <Bob>');assert.equal(received[0].sender,a.self.key);assert.equal((await list(a)).messages.length,1);assert.equal((await list(c)).messages.length,0);
 assert.equal((await call(mail+'write',{action:'read',id:received[0].id},c.token)).status,404);
 assert.equal((await call(mail+'write',{action:'send',sender:b.self.key,target:c.self.key,body:'forged',requestId:crypto.randomUUID()},a.token)).status,403);
 await checked(call(mail+'write',{action:'read',id:received[0].id},b.token));assert.equal((await unread(b)).unread,false);assert.equal((await list(b)).messages[0].read,true);assert.equal((await list(b,'&unread=1')).messages.length,0);
 await send(b,{target:a.self.key,body:'Reply'});assert.equal((await list(a)).messages.length,2);assert.equal((await unread(a)).unread,true);
 const gm2=await checked(call('/api/join',{...gmBody,previewGmKey:'local-fixture-only'}));await send(gm2,{sender:a.self.key,target:c.self.key,body:'GM delivery'});const gmMessage=(await list(c)).messages[0];assert.equal(gmMessage.sender,a.self.key);assert.equal(gmMessage.gm,true);assert.equal((await list(a)).messages[0].gm,true);await checked(call('/api/disconnect',{},gm2.token));
 assert.equal((await call(mail+'write',{action:'send',target:b.self.key,body:'x'.repeat(501),requestId:crypto.randomUUID()},a.token)).status,400);
 const added=await act(a,'friend-add',{target:b.self.key});assert.equal(added.friends[0].key,b.self.key);assert.equal((await get(b)).friends.length,0);
 await act(a,'friend-add',{target:b.self.key});assert.equal((await get(a)).friends.length,1);const inspected=(await get(a,b.self.key)).character;assert.equal(inspected.name,'Bob');assert.ok(inspected.equip.equipment);assert.ok(inspected.equip.stats);assert.equal(inspected.equip.inventory,undefined);
 const url=new URL('/api/socket',base);url.protocol='ws:';url.searchParams.set('token',b.token);url.searchParams.set('patch','2');
 const ws=new WebSocket(url);sockets.push(ws);let notified=false,mailNotified=false;ws.on('message',raw=>{const type=JSON.parse(String(raw)).type;if(type==='player-social-changed')notified=true;if(type==='player-mail-changed')mailNotified=true;});
 await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
 await send(a,{target:b.self.key,body:'Online notification'});await new Promise(r=>setTimeout(r,100));assert.equal(mailNotified,true);assert.equal((await unread(b)).unread,true);
 await act(a,'team-invite',{target:b.self.key});const incoming=(await get(b)).incoming;assert.equal(incoming.sender.key,a.self.key);assert.ok(incoming.expiresAt-(await get(b)).serverNow<=15000);
 assert.equal((await call(social,{action:'team-accept',id:incoming.id},c.token)).status,409);
 await new Promise(r=>setTimeout(r,100));assert.equal(notified,true);
 await act(b,'team-reject',{id:incoming.id});assert.equal((await get(b)).team,null);assert.equal((await get(a)).outgoing.length,0);
 await act(a,'team-invite',{target:b.self.key});const invite=(await get(b)).incoming;await act(b,'team-accept',{id:invite.id});assert.equal((await get(a)).team.members.length,2);assert.equal((await get(a)).team.leaderKey,a.self.key);assert.equal((await get(b)).team.id,(await get(a)).team.id);
 await act(a,'team-invite',{target:c.self.key});await act(c,'team-accept',{id:(await get(c)).incoming.id});assert.equal((await get(a)).team.members.length,3);
 await act(c,'team-leave');assert.equal((await get(a)).team.members.length,2);await act(b,'team-leave');assert.equal((await get(a)).team,null);
 await act(a,'team-invite',{target:b.self.key});const exp=(await get(b)).incoming;await new Promise(r=>setTimeout(r,15100));
 assert.equal((await call(social,{action:'team-accept',id:exp.id},b.token)).status,409);assert.equal((await get(b)).team,null);
 await act(a,'friend-remove',{target:b.self.key});assert.equal((await get(a)).friends.length,0);
 // A disconnected guest cannot recover its previous identity, but a message to
 // a known offline profile is still persisted in the sender's history.
 await checked(call('/api/disconnect',{},c.token));await send(a,{target:c.self.key,body:'Offline delivery'});assert.equal((await list(a)).messages[0].body,'Offline delivery');
 console.log('V174 social Worker verified: single-way friends, targeted realtime invitations, consent, 15s expiry, group join/leave and unauthorized release rejection.');
}finally{for(const ws of sockets)ws.terminate();await mf.dispose();}
