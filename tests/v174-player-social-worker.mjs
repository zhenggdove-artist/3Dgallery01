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
 const added=await act(a,'friend-add',{target:b.self.key});assert.equal(added.friends[0].key,b.self.key);assert.equal((await get(b)).friends.length,0);
 await act(a,'friend-add',{target:b.self.key});assert.equal((await get(a)).friends.length,1);const inspected=(await get(a,b.self.key)).character;assert.equal(inspected.name,'Bob');assert.ok(inspected.equip.equipment);assert.ok(inspected.equip.stats);assert.equal(inspected.equip.inventory,undefined);
 const url=new URL('/api/socket',base);url.protocol='ws:';url.searchParams.set('token',b.token);url.searchParams.set('patch','2');
 const ws=new WebSocket(url);sockets.push(ws);let notified=false;ws.on('message',raw=>{if(JSON.parse(String(raw)).type==='player-social-changed')notified=true;});
 await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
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
 console.log('V174 social Worker verified: single-way friends, targeted realtime invitations, consent, 15s expiry, group join/leave and unauthorized release rejection.');
}finally{for(const ws of sockets)ws.terminate();await mf.dispose();}
