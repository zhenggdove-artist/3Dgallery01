import assert from 'node:assert/strict';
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
 for(const itemId of ['tide-2','white-cat','black-cat']){
  const joined=await checked(call('/api/join',{mode:'guest',name:'Starter',color:'#abcdee',chooseStarterAfterEntry:true}));
  assert.equal(joined.world.profile.starterChoicePending,true);assert.deepEqual(joined.world.profile.inventory,[]);
  const act=(itemId)=>call('/api/action',{action:'choose-starter',itemId,requestId:crypto.randomUUID()},joined.token);
  assert.equal((await act('saber-5')).status,400);
  const chosen=await checked(act(itemId)),p=chosen.world.profile;
  assert.equal(p.starterChoicePending,false);assert.equal(p.starterWeaponId,itemId);assert.equal(p.equipment.weapon,itemId);assert.deepEqual(p.inventory,[itemId]);
  const retry=await checked(act(itemId));assert.deepEqual(retry.world.profile.inventory,[itemId]);
  assert.equal((await act(itemId==='black-cat'?'tide-2':'black-cat')).status,400);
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
 console.log('V160 isolated Worker verified: GM writes, guest denial, public metadata, independent image upload/replace/clear, guide sync and shared Wanted parameters.');
}finally{await mf.dispose();}
