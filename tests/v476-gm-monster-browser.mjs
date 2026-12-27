import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
const root=new URL('../',import.meta.url),browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));let upload;
 const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/fidelity-ui.css"><body class="panel-open"><div id="hud"><button id="function-toggle"></button></div><aside id="panel"><header><h2 id="panel-title">GM</h2></header><main id="panel-content"></main></aside><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><script type="module">
 import {TempleUI} from '/src/ui.js';import {openPaperEditor,restorePaperAtlas} from '/src/paper-editor.js';import {setUiLanguage} from '/src/ui-language.js';import {bindGmBossRewards} from '/src/gm-boss-rewards.js';
 const profile={key:'gm',name:'GM',admin:true,level:1,bossHpMultiplier:3,wildMonsterSpawns:[{id:'boss-a',name:'A',boss:true,enabled:true,active:true,respawnSeconds:300,nextSpawnAt:0}]};
 window.actions=[];window.bossRequests=[];window.ui=Object.create(TempleUI.prototype);const events=new EventTarget();
 Object.assign(ui,{panel:document.querySelector('#panel'),hud:document.querySelector('#hud'),buildFloat:{},layoutArtworkPrompt(){},requestGmPresence(){},content:document.querySelector('#panel-content'),panelName:'gm',self:{key:'gm',profile},world:{revision:1,profile,monsters:[]},gmPlayerTargets:()=>[profile],refreshGmControls(){},addEventListener(...args){events.addEventListener(...args);},emit(event,data){actions.push({event,data});events.dispatchEvent(new CustomEvent(event,{detail:data}));},toast(message){throw Error(message);}});
 const bossView={bossId:'boss-a',bossName:'A',artistName:'Artist',active:false,featureEligible:true,featured:false,featurePinned:false,featuredBossId:null,featuredBossName:null,selection:null,effectiveIds:[],options:[],rewardRevision:0};
 bindGmBossRewards(ui,{base:location.origin,async request(path,opts){bossRequests.push({path,body:opts.body});if(opts.method==='POST'){bossView.featured=bossView.featurePinned=true;bossView.featuredBossId='boss-a';bossView.featuredBossName='A';}return structuredClone(bossView);}});
 ui.content.addEventListener('click',e=>ui.panelClick(e));ui.renderGm();
 window.openRig=async lang=>{
  setUiLanguage(lang);
  const c=document.createElement('canvas');c.width=1024;c.height=512;const ctx=c.getContext('2d');
  ctx.fillStyle='#fb3d12';ctx.fillRect(20,45,90,95);ctx.fillStyle='#315dc0';ctx.fillRect(256+95,60,75,122);ctx.fillStyle='#fb3d12';ctx.fillRect(256+100,60,10,80);
  const image=new Image();image.src=c.toDataURL();await image.decode();
  window.original=Array.from(restorePaperAtlas(ctx.getImageData(0,0,1024,512).data));
  openPaperEditor({ui,network:{base:location.origin,token:'fixture'},rig:{id:'boss-a',kind:'wild',name:'A',image,paper:{media:'old',quad:false,pivots:'80'.repeat(16),bounds:'0000ffff'.repeat(8)}},sendAction:async(action,data)=>{window.submission={action,data};return {ok:true,monsterAdminId:'boss-a'};}});
 };
 window.decodeAtlas=async uri=>{const i=new Image();i.src=uri;await i.decode();const c=document.createElement('canvas');c.width=1024;c.height=512;const ctx=c.getContext('2d');ctx.drawImage(i,0,0);const restored=restorePaperAtlas(ctx.getImageData(0,0,1024,512).data);return restored.every((v,i)=>v===original[i]);};
 window.ready=true;
 </script>`;
 await page.route('http://rig.test/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:html});
  if(path==='/api/media'){upload=route.request().postDataBuffer();return route.fulfill({contentType:'application/json',body:JSON.stringify({id:'new',type:'image/png'})});}
  if(!path.startsWith('/src/')&&!path.startsWith('/vendor/')&&!path.endsWith('.css'))return route.abort();
  try{return route.fulfill({contentType:path.endsWith('.css')?'text/css':path.endsWith('.json')?'application/json':'application/javascript',body:await readFile(new URL(path.slice(1),root),'utf8')});}catch{return route.abort();}
 });
 await page.goto('http://rig.test/');await page.waitForFunction(()=>window.ready);
 assert.equal(await page.locator('[data-gm-wild-list]').count(),0,'no heavy list in dashboard');
 await page.locator('[data-gm-monster-panel="gm-monster-respawn"]').tap();
 assert.match(await page.locator('#panel-title').innerText(),/GM.*(respawn|重生)/i);
 assert.equal(await page.evaluate(()=>ui.panelName),'gm-monster-respawn');
 assert.equal(await page.locator('[data-gm-monster-admin-list]').count(),0);
 await page.locator('[data-gm-wild-rig]').tap();
 assert.deepEqual(await page.evaluate(()=>actions.at(-1)),{event:'gm-monster-rig',data:{id:'boss-a',kind:'wild'}});
 await page.locator('[data-gm-wild-delete]').tap();
 assert.deepEqual(await page.evaluate(()=>actions.at(-1)),{event:'gm-monster-delete',data:{id:'boss-a',kind:'wild'}});
 // The exact reported case: enabled, awaiting respawn after a previous
 // failed GM revive. The feature dialog must not inherit that error or spawn.
 await page.evaluate(()=>{const row=ui.world.profile.wildMonsterSpawns[0];row.active=false;row.nextSpawnAt=Date.now()+300000;ui.setGmWildActionState(false,'暫無可用出生點，請稍後再試',true,'boss-a');});
 assert.match(await page.locator('[data-gm-wild-hint]').innerText(),/暫無可用出生點/);
 const beforeBoss=await page.evaluate(()=>actions.length);
 await page.locator('[data-gm-boss-loot]').tap();
 assert.deepEqual(await page.evaluate(n=>actions.slice(n),beforeBoss),[{event:'gm-boss-reward-open',data:{id:'boss-a'}}]);
 const bossDialog=page.locator('.gm-boss-reward-dialog');await bossDialog.waitFor({state:'visible'});
 assert.doesNotMatch(await page.locator('[data-gm-wild-hint]').innerText(),/暫無可用出生點/);
 assert.doesNotMatch(await bossDialog.innerText(),/暫無可用出生點/);
 const toggle=bossDialog.locator('input[type=checkbox]');await toggle.check();
 await bossDialog.locator('button').filter({hasText:/Save featured BOSS|儲存當期 BOSS 設定/}).tap();
 await page.waitForFunction(()=>bossRequests.length===2);
 assert.deepEqual(await page.evaluate(()=>bossRequests),[{path:'/api/gm/boss-reward?id=boss-a',body:undefined},{path:'/api/gm/boss-reward',body:{bossId:'boss-a',action:'feature',featured:true,expectedFeaturedId:null}}]);
 await page.waitForFunction(()=>document.querySelector('.gm-boss-reward-dialog')?.textContent.match(/Featured BOSS saved|已指定為當期 BOSS/));
 await bossDialog.locator('header button').tap();await bossDialog.waitFor({state:'detached'});
 assert.equal(await page.evaluate(()=>ui.world.profile.wildMonsterSpawns[0].active),false);
 await page.locator('[data-gm-monster-panel="gm-monster-list"]').tap();
 assert.equal(await page.evaluate(()=>ui.panelName),'gm-monster-list');
 assert.deepEqual(await page.evaluate(()=>actions.at(-1)),{event:'gm-monster-admin-list',data:{q:'',page:0}});
 assert.equal(await page.locator('[data-gm-wild-list]').count(),0);
 await page.locator('[data-gm-monster-search]').fill('PN');
 await page.locator('[data-gm-monster-search-submit]').tap();
 assert.deepEqual(await page.evaluate(()=>actions.at(-1)),{event:'gm-monster-admin-list',data:{q:'PN',page:0}});
 await page.evaluate(()=>{ui.gmMonsterAdminData={page:0,total:1,more:false,items:[{id:'stored-a',kind:'guard',name:'PN guardian',ownerName:'PN',level:7,active:false,media:'old'}]};ui.refreshGmWildMonsters();});
 await page.locator('[data-monster-admin-id="stored-a"] [data-gm-monster-rig]').tap();
 assert.deepEqual(await page.evaluate(()=>actions.at(-1)),{event:'gm-monster-rig',data:{id:'stored-a',kind:'guard'}});
 await page.locator('[data-gm-monster-panel="gm"]').tap();
 assert.equal(await page.locator('.gm-admin').count(),1);
 assert.equal(await page.locator('[data-gm-monster-admin-list]').count(),0);
 for(const lang of ['zh-Hant','en']){
  await page.evaluate(lang=>openRig(lang),lang);
  const modal=page.locator('#paper-editor');
  assert.equal(await modal.locator('[data-tab="0"]').isVisible(),false);
  assert.equal(await modal.locator('[data-tab="2"]').isVisible(),true);
  assert.equal(await modal.locator('[data-name]').getAttribute('readonly'),'');
  await modal.locator('[data-type]').selectOption({index:2});
  // Drag a real joint, not an artificial form override.
  const c=modal.locator('[data-sheet]'),rect=await c.boundingBox();
  const x=rect.x+214/256*rect.width,y=rect.y+130/256*rect.height;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-18,y+8,{steps:4});await page.mouse.up();
  await modal.locator('[data-save]').tap();
  await modal.waitFor({state:'detached'});
  const payload=await page.evaluate(()=>window.submission);
  assert.equal(payload.action,'gm-drawn-monster-rig');assert.equal(payload.data.expectedMedia,'old');
  assert.ok(payload.data.paper.worm&&payload.data.paper.quad);assert.equal(payload.data.paper.bones.length,64);
  assert.notEqual(payload.data.paper.pivots.slice(4,8),'d682','joint changed');
  assert.equal(payload.data.paper.evaluation,undefined);
  assert.equal(upload.slice(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.ok(await page.evaluate(uri=>decodeAtlas(uri),'data:image/png;base64,'+upload.toString('base64')),'repartitioned atlas merges back to identical source pixels');
 }
 assert.deepEqual(errors,[]);
 console.log('GM_MONSTER_ADMIN_BROWSER_OK: wild/stored controls, bilingual skeleton-only modal, actual joint drag and pixel-identical PNG repartition');
}finally{await browser.close();}
