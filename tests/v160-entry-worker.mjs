import assert from 'node:assert/strict';
import WebSocket from 'ws';
import {once} from 'node:events';
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join as joinPath} from 'node:path';
import {fileURLToPath} from 'node:url';
import {PLAYER_SPAWNS} from '../src/shared/arena.js';
import {TempleNetwork} from '../src/network.js';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
const bundle=await build({entryPoints:[fileURLToPath(new URL('../cloudflare/worker.js',import.meta.url))],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error'});
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'v160-entry-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',bindings:{TEMPLE_ADMIN_KEY:'local-fixture-only',SPACE_PAINT_SUSPENDED:'true'},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
try{
 const base=await mf.ready;
 const call=(path,body,token,type='application/json')=>fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{'Content-Type':type,...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:type==='application/json'?JSON.stringify(body):body,signal:AbortSignal.timeout(15000)});
 const checked=async r=>{const res=await r,data=await res.json();assert.equal(res.status,200,JSON.stringify(data));return data;};
 const initial=await checked(call('/api/entry-settings'));assert.equal(initial.loadingOpacity,100);assert.equal(initial.loginOpacity,100);
 const gm=await checked(call('/api/join',{name:'Ely',color:'#43b59a',memoryCode:'local-fixture-only'}));assert.equal(gm.self.profile.admin,true);
 const guest=await checked(call('/api/join',{mode:'guest',name:'Visitor',color:'#abcdee'}));assert.equal(guest.self.profile.admin,false);
 const welcomeIds=['comfort-health-50','comfort-dollar-100','comfort-dollar-50','comfort-mana-100'],welcome=welcomeIds.flatMap(id=>Array(50).fill(id));
 for(const itemId of ['tide-2','white-cat','black-cat']){
  const joined=await checked(call('/api/join',{mode:'guest',name:'Starter',color:'#abcdee',chooseStarterAfterEntry:true}));
  assert.equal(joined.world.profile.starterChoicePending,true);assert.deepEqual(joined.world.profile.inventory,welcome);assert.deepEqual(joined.world.profile.quickSlots,welcomeIds.slice(0,3));
  const initialUids=joined.world.profile.inventoryInstances.map(x=>x.uid);assert.equal(new Set(initialUids).size,200);
  const act=(itemId)=>call('/api/action',{action:'choose-starter',itemId,requestId:crypto.randomUUID()},joined.token);
  assert.equal((await act('saber-5')).status,400);
  assert.equal((await act('keep-current')).status,400);
  const chosen=await checked(act(itemId)),p=chosen.world.profile;
  assert.equal(p.starterChoicePending,false);assert.equal(p.starterWeaponId,itemId);assert.equal(p.equipment.weapon,itemId);assert.deepEqual(p.inventory,[...welcome,itemId]);assert.deepEqual(p.quickSlots,welcomeIds.slice(0,3));assert.deepEqual(p.inventoryInstances.slice(0,200).map(x=>x.uid),initialUids);
  const retry=await checked(act(itemId));assert.deepEqual(retry.world.profile.inventory,[...welcome,itemId]);assert.deepEqual(retry.world.profile.inventoryInstances.map(x=>x.uid),p.inventoryInstances.map(x=>x.uid));
  assert.equal((await act(itemId==='black-cat'?'tide-2':'black-cat')).status,400);
  await checked(call('/api/action',{action:'assign-consumable',slot:2,itemId:null,requestId:crypto.randomUUID()},joined.token));
  const {code}=await checked(call('/api/save-code',{},joined.token));
  const restored=await checked(call('/api/join',{name:'Starter',color:'#abcdee',memoryCode:code,chooseStarterAfterEntry:true}));
  assert.equal(restored.world.profile.starterChoicePending,false);
  assert.deepEqual(restored.world.profile.inventory,[...welcome,itemId]);
  assert.deepEqual(restored.world.profile.inventoryInstances.map(x=>x.uid),p.inventoryInstances.map(x=>x.uid));
  assert.deepEqual(restored.world.profile.quickSlots,[...welcomeIds.slice(0,2),null]);
 }
 const gmChoice=await checked(call('/api/join',{name:'Ely',color:'#43b59a',memoryCode:'local-fixture-only',chooseStarterAfterEntry:true}));
 assert.equal(gmChoice.world.profile.starterChoicePending,true);
 const gmBefore=gmChoice.world.profile.inventoryInstances.map(x=>x.uid);
 const gmSelected=await checked(call('/api/action',{action:'choose-starter',itemId:'black-cat',requestId:crypto.randomUUID()},gmChoice.token));
 assert.deepEqual(gmSelected.world.profile.inventoryInstances.map(x=>x.uid),gmBefore);
 const patch={guide:'中文操作說明\n<純文字>',guideEn:'New instructions\n<plain text>',loadingSize:{desktop:{width:620,height:210},mobile:{width:280,height:0}},loadingOpacity:52,loginOpacity:76};
 assert.equal((await call('/api/gm/entry-settings',patch)).status,401);
 assert.equal((await call('/api/gm/entry-settings',patch,guest.token)).status,403);
 const saved=await checked(call('/api/gm/entry-settings',patch,gm.token));assert.equal(saved.guide,patch.guide);assert.equal(saved.guideEn,patch.guideEn);assert.deepEqual(saved.loadingSize,patch.loadingSize);assert.equal(saved.loadingOpacity,52);assert.equal(saved.loginOpacity,76);
 const {guideEn,...legacy}=patch;const legacySaved=await checked(call('/api/gm/entry-settings',legacy,gm.token));assert.equal(legacySaved.guideEn,guideEn);assert.equal((await call('/api/gm/entry-settings',{...patch,guideEn:''},gm.token)).status,400);
 const large=await checked(call('/api/gm/entry-settings',{...patch,guide:'中'.repeat(4000),guideEn:'英'.repeat(4000)},gm.token));assert.equal(large.guideEn.length,4000);await checked(call('/api/gm/entry-settings',patch,gm.token));
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII=','base64');
 assert.equal((await call('/api/gm/entry-background?device=mobile',png,guest.token,'image/png')).status,403);
 assert.equal((await call('/api/gm/entry-background?device=mobile',Buffer.alloc(20),gm.token,'image/png')).status,400);
 const desktop=await checked(call('/api/gm/entry-background?device=desktop',png,gm.token,'image/png')),desktopId=desktop.loadingBackground.desktop;
 const mobile=await checked(call('/api/gm/entry-background?device=mobile',png,gm.token,'image/png')),mobileId=mobile.loadingBackground.mobile;
 assert.equal(mobile.loadingBackground.desktop,desktopId);assert.notEqual(mobileId,desktopId);
 const media=await call('/api/entry-background/'+mobileId);assert.equal(media.status,200);assert.equal(media.headers.get('content-type'),'image/png');assert.deepEqual(Buffer.from(await media.arrayBuffer()),png);
 const changed=await checked(call('/api/gm/entry-background?device=desktop',png,gm.token,'image/png'));assert.notEqual(changed.loadingBackground.desktop,desktopId);assert.equal(changed.loadingBackground.mobile,mobileId);assert.equal((await call('/api/entry-background/'+desktopId)).status,404);
 await checked(call('/api/wanted',{action:'settings',label:'Wanted List',zalgo:{speed:91,marks:7,color:'#aabbcc'}},gm.token));
 const live=await checked(call('/api/entry-settings'));assert.equal(live.zalgo.speed,91);assert.equal(live.zalgo.marks,7);assert.equal(live.zalgo.color,'#aabbcc');assert.equal(live.guide,patch.guide);assert.equal(live.guideEn,patch.guideEn);
 const world=await checked(call('/api/world',undefined,guest.token));assert.equal(world.world.entrySettings.guide,patch.guide);assert.equal(world.world.entrySettings.guideEn,patch.guideEn);assert.equal(world.world.entrySettings.loadingBackground.mobile,mobileId);
 const cleared=await checked(call('/api/gm/entry-background?device=mobile&clear=1',{},gm.token));assert.equal(cleared.loadingBackground.mobile,null);assert.equal(cleared.loadingBackground.desktop,changed.loadingBackground.desktop);assert.equal((await call('/api/entry-background/'+mobileId)).status,404);
 const approved={hue:0,saturation:100,intensity:78,speed:7},disabled={hue:359,saturation:0,intensity:0,speed:3};
 let foil=await checked(call('/api/gm/entry-settings',{guestLoginEnabled:true},gm.token));assert.ok(foil.revision<=14);
 while(foil.revision<14)foil=await checked(call('/api/gm/entry-settings',{bossFoil:approved},gm.token));
 const persisted=await checked(call('/api/gm/entry-settings',{bossFoil:disabled},gm.token));assert.equal(persisted.revision,15);assert.deepEqual(persisted.bossFoil,disabled);
 const repaired=await checked(call('/api/entry-settings'));assert.equal(repaired.revision,16);assert.deepEqual(repaired.bossFoil,approved);assert.equal(repaired.guide,patch.guide);assert.deepEqual(repaired.loadingBackground,cleared.loadingBackground);assert.equal(repaired.guestLoginEnabled,true);
 assert.deepEqual((await checked(call('/api/entry-settings'))).bossFoil,approved);assert.equal((await checked(call('/api/world',undefined,guest.token))).world.entrySettings.revision,16);
 const intentional=await checked(call('/api/gm/entry-settings',{bossFoil:disabled},gm.token));assert.equal(intentional.revision,17);assert.deepEqual((await checked(call('/api/entry-settings'))).bossFoil,disabled);
 console.log('V160 isolated Worker verified: GM writes, guest denial, public metadata, independent image upload/replace/clear, guide sync and shared Wanted parameters.');
}finally{await mf.dispose();}

// Production-mode login gate: actual Worker join, signed Firebase JWTs and
// real verification logic; only the external Google signing-key fetch is mocked.
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...publicKey.export({format:'jwk'}),kid:'fixture-key',alg:'RS256'};
const keyset=JSON.stringify({keys:[jwk]});
const project='fixture-project';
const jwt=(uid,provider='google.com')=>{
 const b64=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url');
 const now=Math.floor(Date.now()/1000),parts=b64({alg:'RS256',kid:jwk.kid})+'.'+b64({aud:project,iss:'https://securetoken.google.com/'+project,sub:uid,exp:now+3600,iat:now,auth_time:now,firebase:{sign_in_provider:provider}});
 return parts+'.'+sign('RSA-SHA256',Buffer.from(parts),privateKey).toString('base64url');
};
const productionBundle=await build({entryPoints:[fileURLToPath(new URL('../cloudflare/worker.js',import.meta.url))],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error',plugins:[{name:'fixture-google-keys',setup(b){b.onLoad({filter:/firebase-auth\.js$/},async args=>{
 const original=await readFile(args.path,'utf8'),needle='const response=await fetch(CERT_URL);';assert.ok(original.includes(needle));
 return {contents:original.replace(needle,'const response=new Response('+JSON.stringify(keyset)+');'),loader:'js'};
});}}]});
let productionFailure=null;
const publicMf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'public-entry-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:productionBundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',bindings:{FIREBASE_PROJECT_ID:project,FIREBASE_GM_UID:'gm-uid',SPACE_PAINT_SUSPENDED:'true'},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
try{
 const base=await publicMf.ready;
 const call=(path,body,token)=>fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(path==='/api/join'?{sessionCredentialsV527:true,...body}:body),signal:AbortSignal.timeout(20000)});
 const checked=async r=>{const res=await r,data=await res.json();assert.equal(res.status,200,JSON.stringify(data));return data;};
 const initial=await checked(call('/api/entry-settings'));assert.equal(initial.guestLoginEnabled,false);
 assert.equal((await call('/api/join',{mode:'guest',name:'Old client',color:'#abcdee',sessionCredentialsV527:false})).status,409);
 const guestBody={mode:'guest',name:'Visitor',color:'#abcdee',chooseStarterAfterEntry:true};
 assert.equal((await call('/api/join',guestBody)).status,403);
 assert.equal((await call('/api/join',guestBody,jwt('anonymous','anonymous'))).status,401);
 assert.equal((await call('/api/join',{...guestBody,previewGmKey:'bypass'})).status,403);
 assert.equal((await call('/api/gm/entry-settings',{guestLoginEnabled:true})).status,401);
 const gm=await checked(call('/api/join',{name:'Ely',color:'#43b59a'},jwt('gm-uid')));assert.equal(gm.self.profile.admin,true);
 const google=await checked(call('/api/join',{name:'Google visitor',color:'#abcdee'},jwt('player-uid')));assert.equal(google.authMode,'firebase');assert.equal(google.self.profile.admin,false);
 assert.match(gm.token,/^[0-9a-f]{64}$/);assert.notEqual(gm.token,gm.self.id);assert.notEqual(google.token,google.self.id);
 const ordinary=await checked(call('/api/world',undefined,google.token));assert.ok(ordinary.players.some(p=>p.id===gm.self.id));assert.ok(!JSON.stringify(ordinary).includes(gm.token));assert.ok(!JSON.stringify(ordinary).includes(google.token));
 assert.equal((await call('/api/world',undefined,gm.self.id)).status,401);
 assert.equal((await call('/api/gm/entry-settings',{guestLoginEnabled:true},gm.self.id)).status,401);
 assert.equal((await fetch(new URL('/api/world?token='+google.token,base))).status,401);
 assert.equal((await call('/api/session-status',undefined,google.token)).status,200);
 const invalidSocketUrl=new URL('/api/socket',base);invalidSocketUrl.protocol='ws:';invalidSocketUrl.searchParams.set('token',gm.self.id);
 const rejectedSocket=new WebSocket(invalidSocketUrl);const invalidStatus=await new Promise(resolve=>{rejectedSocket.on('unexpected-response',(_req,res)=>{res.resume();resolve(res.statusCode);});rejectedSocket.on('error',()=>resolve(401));});assert.equal(invalidStatus,401);rejectedSocket.terminate();

 assert.equal((await call('/api/gm/entry-settings',{guestLoginEnabled:true},google.token)).status,403);
 assert.equal((await call('/api/gm/entry-settings',{guestLoginEnabled:'true'},gm.token)).status,400);
 const on=await checked(call('/api/gm/entry-settings',{guestLoginEnabled:true},gm.token));assert.equal(on.guestLoginEnabled,true);assert.equal(on.guide,initial.guide);assert.equal(on.revision,initial.revision+1);
 assert.equal((await checked(call('/api/entry-settings'))).guestLoginEnabled,true);
 const guest=await checked(call('/api/join',guestBody));assert.equal(guest.authMode,'guest');assert.equal(guest.self.profile.admin,false);
 assert.equal((await call('/api/join',guestBody,jwt('anonymous','anonymous'))).status,401);
 // Exact-session moderation test: duplicate names, real socket close frame,
 // no other player's session changes, and Google persistent profile survives.
 const duplicate=await checked(call('/api/join',guestBody));
 const target={targetKey:duplicate.self.key,targetSessionId:duplicate.self.id,gmIdentityToken:jwt('gm-uid')};
 assert.equal((await call('/api/gm/kick',target)).status,401);
 assert.equal((await call('/api/gm/kick',target,guest.token)).status,403);
 assert.equal((await call('/api/gm/kick',{...target,gmIdentityToken:undefined},gm.token)).status,403);
 assert.equal((await call('/api/gm/kick',{...target,gmIdentityToken:jwt('player-uid')},gm.token)).status,403);
 assert.equal((await call('/api/gm/kick',{...target,targetKey:guest.self.key},gm.token)).status,409);
 assert.equal((await call('/api/gm/kick',{...target,targetKey:gm.self.key,targetSessionId:gm.self.id},gm.token)).status,403);
 // Miniflare's own WebSocket client avoids the Node HTTP-proxy close
 // handshake ambiguity; this remains a real Durable Object transport.
 const socketUrl=new URL('/api/socket',base);socketUrl.searchParams.set('token',duplicate.token);
 const upgrade=await publicMf.dispatchFetch(socketUrl.toString(),{headers:{Upgrade:'websocket'}});
 assert.equal(upgrade.status,101);const socket=upgrade.webSocket;assert.ok(socket);
 const kickedClient=new TempleNetwork({backendUrl:base.toString()});kickedClient.socket=socket;kickedClient.token=duplicate.token;kickedClient.joinData=duplicate;
 let kickPacket=false,kickEvents=0,closeCode=null,staleStateAck=false,resolveKickPacket;const kickReceived=new Promise(resolve=>resolveKickPacket=resolve);kickedClient.addEventListener('gm-kicked',()=>kickEvents++);
 const welcome=new Promise(resolve=>socket.addEventListener('message',event=>{try{const msg=JSON.parse(String(event.data));if(msg.type==='welcome')resolve(msg.data.self.id);if(msg.type==='gm-kicked'){kickPacket=true;kickedClient.handleGmKick(socket);resolveKickPacket();}if(msg.type==='state-ack'&&msg.data.seq===999999)staleStateAck=true;}catch{}}));
 socket.addEventListener('close',event=>{closeCode=event.code;},{once:true});
 const bounded=(promise,label)=>Promise.race([promise,new Promise((_,reject)=>{const id=setTimeout(()=>reject(Error(label+'; packet='+kickPacket+'; socketState='+socket.readyState)),7000);id.unref();})]);
 socket.accept();
 try{
  assert.equal(await bounded(welcome,'Kicked target welcome missing'),duplicate.self.id);
  const removal=await checked(call('/api/gm/kick',target,gm.token));assert.equal(removal.name,guestBody.name);assert.equal(removal.socketsClosed,1,'authoritative exact target transport close requested');
  // The Miniflare bridge can remain in CLOSING even after both peers
  // request closure. Verify the actual application outcome, rather than
  // claim the transport finished its RFC close handshake.
  await bounded(kickReceived,'Authoritative kick packet missing');
  assert.equal(kickPacket,true);assert.ok(socket.readyState===2||socket.readyState===3,'real socket entered CLOSING or CLOSED');
  assert.equal(kickEvents,1);assert.equal(kickedClient.closedByUser,true);assert.equal(kickedClient.token,'');assert.equal(kickedClient.socket,null);
  // A client attempting to use the old transport cannot register a fresh
  // state after revocation. Some clients reject send() while closing; others
  // discard it. Neither path may acknowledge or resurrect the actor.
  try{socket.send(JSON.stringify({type:'state',data:{position:PLAYER_SPAWNS[0],rotation:0,animation:'idle',visible:true,seq:999999}}));}catch{}
  const roster=await checked(call('/api/world',undefined,guest.token));
  assert.ok(!roster.players.some(p=>p.id===duplicate.self.id));assert.equal(staleStateAck,false);
  if(closeCode!==null)assert.equal(closeCode,4003);
  console.log('Real Miniflare client kick: packet received; application disconnected; transport state='+socket.readyState+'; close event='+String(closeCode));
 }finally{if(socket.readyState<2)socket.close();}
 assert.equal((await call('/api/world',undefined,duplicate.token)).status,401);
 assert.equal((await call('/api/world',undefined,guest.token)).status,200);
 assert.equal((await call('/api/gm/kick',target,gm.token)).status,409);
 const beforeGoogle=(await checked(call('/api/world',undefined,google.token))).world.profile;
 const googleTarget={targetKey:google.self.key,targetSessionId:google.self.id,gmIdentityToken:jwt('gm-uid')};
 await checked(call('/api/gm/kick',googleTarget,gm.token));
 const googleBack=await checked(call('/api/join',{name:'Google visitor',color:'#abcdee'},jwt('player-uid')));
 assert.notEqual(googleBack.token,google.token);assert.equal(googleBack.self.key,google.self.key);
 assert.deepEqual(googleBack.world.profile.inventory,beforeGoogle.inventory);assert.equal(googleBack.world.profile.level,beforeGoogle.level);
 assert.equal((await call('/api/gm/kick',googleTarget,gm.token)).status,409);
 assert.equal((await call('/api/world',undefined,googleBack.token)).status,200);
 const off=await checked(call('/api/gm/entry-settings',{guestLoginEnabled:false},gm.token));assert.equal(off.guestLoginEnabled,false);assert.equal(off.revision,on.revision+1);
 assert.equal((await checked(call('/api/entry-settings'))).guestLoginEnabled,false);
 assert.equal((await call('/api/join',guestBody)).status,403);
 assert.equal((await call('/api/join',guestBody,guest.token)).status,401);
 assert.equal((await call('/api/world',undefined,guest.token)).status,200);
 const continued=await checked(call('/api/join',{name:'Google visitor',color:'#abcdee'},jwt('player-uid')));assert.equal(continued.authMode,'firebase');assert.equal(continued.self.profile.admin,false);
 console.log('Production-mode guest gate: off, signed Google GM on, guest entry, off, existing session continuity, Google entry and anonymous-token denial verified.');
}catch(error){productionFailure=error;console.error('Production-mode authorization/kick fixture failed:',error);}finally{await publicMf.dispose();}

// Simulate the physical pre-migration SQLite schema and public bearer on
// isolated persistent storage; the fixture-only route is not production code.
const buildMigrationFixture=allowDowngrade=>build({entryPoints:[fileURLToPath(new URL('../cloudflare/worker.js',import.meta.url))],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error',plugins:[{name:'migration-fixture',setup(b){
 b.onLoad({filter:/firebase-auth\.js$/},async args=>{
  const original=await readFile(args.path,'utf8'),needle='const response=await fetch(CERT_URL);';assert.ok(original.includes(needle));
  return {contents:original.replace(needle,'const response=new Response('+JSON.stringify(keyset)+');'),loader:'js'};
 });
 b.onLoad({filter:/cloudflare[\\/]worker\.js$/},async args=>{
  const original=await readFile(args.path,'utf8'),needle="      if(path==='/api/session-status'&&request.method==='GET')",authMarker='      const token=this.token(request,url),session=await this.authSession(token);';
  assert.ok(original.includes(needle)&&original.includes(authMarker));
  // The read-only schema probe exists only in this isolated fixture and
  // deliberately sits before auth so it also works after dropping the column.
  let contents=original.replace(authMarker,`      if(path==='/api/test/schema-state'&&request.method==='GET'){
   const columns=this.sql.exec('PRAGMA table_info(sessions)').toArray(),indexes=this.sql.exec('PRAGMA index_list(sessions)').toArray();
   return json({hasHash:columns.some(c=>c.name==='auth_token_hash'),hasUniqueHashIndex:indexes.some(i=>i.name==='sessions_auth_token_hash_idx'&&Number(i.unique)===1)});
  }
`+authMarker);
  if(allowDowngrade)contents=contents.replace(needle,`      if(path==='/api/test/legacy-schema'&&request.method==='POST'){
   if(this.readWorld().profiles?.[session.profile_key]?.admin!==true)return json({error:'GM only'},403);
   this.sql.exec('DROP INDEX sessions_auth_token_hash_idx');
   this.sql.exec('ALTER TABLE sessions DROP COLUMN auth_token_hash');
   return json({ok:true});
  }
`+needle);
  return {contents,loader:'js'};
 });
}}]});
const legacySeedBundle=await buildMigrationFixture(true),migratedBundle=await buildMigrationFixture(false);
const migrationDir=await mkdtemp(joinPath(tmpdir(),'temple-bearer-migration-'));
const migrationOptions=contents=>convertV4MiniflareOptions({workers:[{name:'migration-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents}],compatibilityDate:'2026-10-13',bindings:{FIREBASE_PROJECT_ID:project,FIREBASE_GM_UID:'gm-uid',SPACE_PAINT_SUSPENDED:'true'},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],resourcePersistencePath:migrationDir,host:'127.0.0.1',port:0});
let migrationMf=new Miniflare(migrationOptions(legacySeedBundle.outputFiles[0].text));
try{
 let base=await migrationMf.ready;
 const call=(path,body,token)=>fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(path==='/api/join'?{sessionCredentialsV527:true,...body}:body),signal:AbortSignal.timeout(20000)});
 const checked=async r=>{const res=await r,data=await res.json();assert.equal(res.status,200,JSON.stringify(data));return data;};
 const player=await checked(call('/api/join',{name:'Persisted player',color:'#abcdee'},jwt('migration-player')));
 const gm=await checked(call('/api/join',{name:'Ely',color:'#43b59a'},jwt('gm-uid')));
 // Real artwork publish before simulated migration, with the same socket
 // initialization and upload path as backend-smoke.mjs.
 const socketUrl=new URL('/api/socket',base);socketUrl.protocol='ws:';socketUrl.searchParams.set('patch','2');socketUrl.searchParams.set('token',player.token);
 const playerSocket=new WebSocket(socketUrl),wire=[];
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9kAAAAASUVORK5CYII=','base64');
 playerSocket.on('message',raw=>{try{wire.push(JSON.parse(raw.toString()));}catch{}});
 try{
  await once(playerSocket,'open');
  playerSocket.send(JSON.stringify({type:'state',data:{position:PLAYER_SPAWNS[0],rotation:0,animation:'idle',visible:true,seq:1}}));
  for(let i=0;i<250&&!wire.some(m=>m.type==='state-ack'&&m.data.seq===1);i++)await new Promise(r=>setTimeout(r,20));
  assert.ok(wire.some(m=>m.type==='state-ack'&&m.data.seq===1));
  await checked(call('/api/wanted',{action:'save',name:'Migration Artist',useName:true},player.token));
  const uploaded=await checked(fetch(new URL('/api/art-media',base),{method:'POST',headers:{Authorization:'Bearer '+player.token,'Content-Type':'image/png'},body:png,signal:AbortSignal.timeout(20000)}));
  const published=await checked(call('/api/action',{action:'publish-art-bomb',requestId:crypto.randomUUID(),artwork:{title:'Persisted migration artwork',mediaId:uploaded.id,position:[10,1.5,0],appearance:{depth:.1}},size:1.5},player.token));
  assert.equal(published.artwork.owner,player.self.key);
  var publishedArtId=published.artwork.id;
 }finally{playerSocket.close();}
 await checked(call('/api/action',{action:'gm-gift-coins',targetKey:player.self.key,amount:54321,requestId:crypto.randomUUID()},gm.token));
 const before=await checked(call('/api/world',undefined,player.token));
 assert.ok(before.world.profile.inventory.length>0);assert.equal(before.self.name,'Migration Artist');assert.ok(before.world.profile.wallet>=54321);
 assert.deepEqual(await checked(call('/api/test/schema-state')),{hasHash:true,hasUniqueHashIndex:true});
 const priorArtwork=before.world.customArtworks.find(a=>a.id===publishedArtId);assert.equal(priorArtwork.owner,player.self.key);
 assert.ok(!JSON.stringify(before).includes('auth_token_hash'));assert.ok(!JSON.stringify(before).includes(player.token));
 const legacyPublicBearer=gm.self.id,legacyPlayerBearer=player.self.id;
 // Restart the same durable SQLite storage after converting it to the old
 // physical table shape. Existing public IDs are precisely the old credentials.
 await checked(call('/api/test/legacy-schema',{},gm.token));
 assert.deepEqual(await checked(call('/api/test/schema-state')),{hasHash:false,hasUniqueHashIndex:false});
 // Miniflare's supported setOptions reload preserves the same resource
 // storage; resourcePersistencePath is the V4 persistence option.
 await migrationMf.setOptions(migrationOptions(migratedBundle.outputFiles[0].text));base=await migrationMf.ready;
 assert.deepEqual(await checked(call('/api/test/schema-state')),{hasHash:true,hasUniqueHashIndex:true});
 // These are public, unauthenticated reads, before any fresh player join.
 // They must find the exact old artwork and original media, never a seeded
 // substitute or a coincidentally identical default profile.
 const manifest=await checked(call('/api/gallery-media-manifest?prepare=1'));
 const manifestArt=manifest.artworks.find(a=>a.id===publishedArtId);assert.ok(manifestArt,'actual persisted artwork is visible immediately after schema migration');
 assert.equal(manifestArt.mediaId,priorArtwork.mediaId);assert.equal(manifestArt.title,priorArtwork.title);
 const media=await fetch(new URL('/api/art-media/'+priorArtwork.mediaId,base));assert.equal(media.status,200);assert.deepEqual(Buffer.from(await media.arrayBuffer()),png);
 const account=await checked(call('/api/firebase/profile',{},jwt('migration-player')));assert.equal(account.existing,true);assert.equal(account.profile.name,'Migration Artist');
 assert.equal((await call('/api/world',undefined,legacyPublicBearer)).status,401);
 assert.equal((await call('/api/gm/entry-settings',{guestLoginEnabled:true},legacyPublicBearer)).status,401);
 assert.equal((await call('/api/world',undefined,legacyPlayerBearer)).status,401);
 // Even fixture secrets from the pre-migration table can never be accepted.
 assert.equal((await call('/api/world',undefined,gm.token)).status,401);
 const restored=await checked(call('/api/join',{name:'Persisted player',color:'#abcdee'},jwt('migration-player')));
 assert.equal(restored.self.key,player.self.key);assert.notEqual(restored.self.id,player.self.id);assert.notEqual(restored.token,restored.self.id);
 assert.deepEqual(restored.world.profile.inventory,before.world.profile.inventory);assert.equal(restored.world.profile.level,before.world.profile.level);assert.equal(restored.world.profile.wallet,before.world.profile.wallet);assert.equal(restored.self.name,before.self.name);
 const recovered=restored.world.customArtworks.find(a=>a.id===publishedArtId);assert.equal(recovered.owner,player.self.key);assert.equal(recovered.mediaId,priorArtwork.mediaId);assert.equal(recovered.title,priorArtwork.title);assert.deepEqual(restored.world.artworkLayout[publishedArtId],before.world.artworkLayout[publishedArtId]);
 assert.ok(!JSON.stringify(restored.world).includes('auth_token_hash'));assert.ok(!JSON.stringify(restored.world).includes(restored.token));
 assert.equal((await call('/api/world',undefined,restored.token)).status,200);
 console.log('Bearer migration verified: legacy schema/auth rejected; signed Google re-login preserves profile and inventory.');
}finally{await migrationMf.dispose();await rm(migrationDir,{recursive:true,force:true});}

if(productionFailure)throw productionFailure;
