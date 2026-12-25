import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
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
const publicMf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'public-entry-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:productionBundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',bindings:{FIREBASE_PROJECT_ID:project,FIREBASE_GM_UID:'gm-uid',SPACE_PAINT_SUSPENDED:'true'},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
try{
 const base=await publicMf.ready;
 const call=(path,body,token)=>fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 const checked=async r=>{const res=await r,data=await res.json();assert.equal(res.status,200,JSON.stringify(data));return data;};
 const initial=await checked(call('/api/entry-settings'));assert.equal(initial.guestLoginEnabled,false);
 const guestBody={mode:'guest',name:'Visitor',color:'#abcdee',chooseStarterAfterEntry:true};
 assert.equal((await call('/api/join',guestBody)).status,403);
 assert.equal((await call('/api/join',guestBody,jwt('anonymous','anonymous'))).status,401);
 assert.equal((await call('/api/join',{...guestBody,previewGmKey:'bypass'})).status,403);
 assert.equal((await call('/api/gm/entry-settings',{guestLoginEnabled:true})).status,401);
 const gm=await checked(call('/api/join',{name:'Ely',color:'#43b59a'},jwt('gm-uid')));assert.equal(gm.self.profile.admin,true);
 const google=await checked(call('/api/join',{name:'Google visitor',color:'#abcdee'},jwt('player-uid')));assert.equal(google.authMode,'firebase');assert.equal(google.self.profile.admin,false);
 assert.equal((await call('/api/gm/entry-settings',{guestLoginEnabled:true},google.token)).status,403);
 assert.equal((await call('/api/gm/entry-settings',{guestLoginEnabled:'true'},gm.token)).status,400);
 const on=await checked(call('/api/gm/entry-settings',{guestLoginEnabled:true},gm.token));assert.equal(on.guestLoginEnabled,true);assert.equal(on.guide,initial.guide);assert.equal(on.revision,initial.revision+1);
 assert.equal((await checked(call('/api/entry-settings'))).guestLoginEnabled,true);
 const guest=await checked(call('/api/join',guestBody));assert.equal(guest.authMode,'guest');assert.equal(guest.self.profile.admin,false);
 assert.equal((await call('/api/join',guestBody,jwt('anonymous','anonymous'))).status,401);
 const off=await checked(call('/api/gm/entry-settings',{guestLoginEnabled:false},gm.token));assert.equal(off.guestLoginEnabled,false);assert.equal(off.revision,on.revision+1);
 assert.equal((await checked(call('/api/entry-settings'))).guestLoginEnabled,false);
 assert.equal((await call('/api/join',guestBody)).status,403);
 assert.equal((await call('/api/join',guestBody,guest.token)).status,401);
 assert.equal((await call('/api/world',undefined,guest.token)).status,200);
 const continued=await checked(call('/api/join',{name:'Google visitor',color:'#abcdee'},jwt('player-uid')));assert.equal(continued.authMode,'firebase');assert.equal(continued.self.profile.admin,false);
 console.log('Production-mode guest gate: off, signed Google GM on, guest entry, off, existing session continuity, Google entry and anonymous-token denial verified.');
}finally{await publicMf.dispose();}
