import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium,webkit} from 'playwright';
const root=new URL('../',import.meta.url);
const safari=process.env.GM_ENGINE==='webkit';
const browser=safari?await webkit.launch({headless:true}):await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/fidelity-ui.css"><body class="panel-open"><div id="hud"><button id="function-toggle"></button></div><aside id="panel"><header><h2 id="panel-title">GM 控制中心</h2></header><main id="panel-content"></main></aside><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><script type="module">
 import {TempleUI} from '/src/ui.js';
 const profile={key:'gm',name:'GM',admin:true,level:1,bossHpMultiplier:3,wildMonsterSpawns:[{id:'boss-a',name:'A',boss:true,enabled:true,active:true,respawnSeconds:300,nextSpawnAt:0}]};
 window.actions=[];window.ui=Object.create(TempleUI.prototype);
 Object.assign(ui,{panel:document.querySelector('#panel'),hud:document.querySelector('#hud'),buildFloat:{},layoutArtworkPrompt(){},requestGmPresence(){},content:document.querySelector('#panel-content'),panelName:'gm',self:{key:'gm',profile},world:{revision:1,profile,monsters:[]},gmPlayerTargets:()=>[profile],refreshGmControls(){},emit(event,data){if(event==='server-action'){actions.push(data);ui.setGmWildActionState(true,'正在向伺服器儲存…',false,data.id??null);}},toast(message){throw Error(message);}});
 ui.content.addEventListener('click',e=>ui.panelClick(e));ui.renderGm();
 window.receive=(controls,message,revision=2)=>{ui.gmWildControlReceipt={revision,controls};ui.setGmWildActionState(false,message);};
 window.refresh=()=>ui.refreshGmWildMonsters();window.ready=true;
 </script>`;
 await page.route('http://boss.test/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:html});
  if(!path.startsWith('/src/')&&!path.startsWith('/vendor/')&&!path.endsWith('.css'))return route.abort();
  try{return route.fulfill({contentType:path.endsWith('.css')?'text/css':path.endsWith('.json')?'application/json':'application/javascript',body:await readFile(new URL(path.slice(1),root),'utf8')});}catch{return route.abort();}
 });
 await page.goto('http://boss.test/');await page.waitForFunction(()=>window.ready===true);
 assert.equal(await page.locator('[data-gm-wild-list]').count(),0,'no heavy list in dashboard');
 await page.locator('[data-gm-monster-panel="gm-monster-respawn"]').tap();
 assert.match(await page.locator('#panel-title').innerText(),/GM.*(respawn|重生)/i);
 assert.equal(await page.evaluate(()=>ui.panelName),'gm-monster-respawn');
 assert.equal(await page.locator('[data-gm-monster-admin-list]').count(),0);
 const hp=page.locator('[data-gm-boss-hp]'),save=page.locator('[data-gm-boss-hp-save]'),status=page.locator('[data-gm-wild-action-status]'),toggle=page.locator('[data-gm-wild-enabled]'),seconds=page.locator('[data-gm-wild-seconds]'),settings=page.locator('[data-gm-wild-save]'),recall=page.locator('[data-gm-wild-recall]'),respawn=page.locator('[data-gm-wild-respawn]');
 await hp.fill('6');await save.tap();assert.equal(await save.isDisabled(),true);assert.match(await status.innerText(),/正在/);
 assert.deepEqual(await page.evaluate(()=>actions[0]),{action:'gm-boss-hp-multiplier',multiplier:6});
 await page.evaluate(()=>{const p=ui.world.profile;receive({...p,bossHpMultiplier:6},'BOSS 生命倍率已儲存');for(let i=0;i<20;i++)refresh();});
 assert.equal(await hp.inputValue(),'6');assert.match(await page.locator('[data-gm-boss-hp-current]').innerText(),/6×/);
 assert.equal(await respawn.isDisabled(),true);
 await toggle.tap();await seconds.fill('127');await page.evaluate(()=>{for(let i=0;i<20;i++)refresh();});assert.equal(await toggle.isChecked(),false);assert.equal(await seconds.inputValue(),'127');
 await settings.tap();assert.deepEqual(await page.evaluate(()=>actions[1]),{action:'gm-wild-monster-settings',id:'boss-a',enabled:false,respawnSeconds:127});
 await page.evaluate(()=>{const c=structuredClone(ui.gmWildControlReceipt.controls);Object.assign(c.wildMonsterSpawns[0],{enabled:false,respawnSeconds:127});receive(c,'已儲存',3);});assert.match(await status.innerText(),/已儲存/);assert.equal(await recall.isDisabled(),false);
 await recall.tap();assert.deepEqual(await page.evaluate(()=>actions[2]),{action:'gm-wild-monster-recall',id:'boss-a'});
 await page.evaluate(()=>{const c=structuredClone(ui.gmWildControlReceipt.controls);c.wildMonsterSpawns[0].active=false;receive(c,'已收回',4);});assert.equal(await recall.isDisabled(),true);
 await toggle.tap();await settings.tap();assert.equal(await page.evaluate(()=>actions[3].enabled),true);
 await page.evaluate(()=>{const c=structuredClone(ui.gmWildControlReceipt.controls);c.wildMonsterSpawns[0].enabled=true;receive(c,'已啟用',5);});
 await respawn.tap();assert.deepEqual(await page.evaluate(()=>actions[4]),{action:'gm-wild-monster-respawn',id:'boss-a'});
 await page.evaluate(()=>ui.setGmWildActionState(false,'伺服器拒絕：暫無安全位置',true));
 assert.match(await status.innerText(),/伺服器拒絕/);assert.equal(await respawn.isDisabled(),false);
 await page.evaluate(()=>{
  const c=structuredClone(ui.gmWildControlReceipt.controls);
  c.wildMonsterSpawns=[
   {id:'wild-default',name:'New wild',enabled:true,active:true},
   {id:'boss-default',name:'New boss',boss:true,enabled:true,active:true},
   {id:'wild-legacy',name:'Legacy wild',enabled:true,active:true,respawnSeconds:300},
   {id:'wild-custom',name:'Custom interval',enabled:true,active:true,respawnSeconds:127}
  ];
  receive(c,'已儲存',6);refresh();
 });
 for(const [id,expected] of [['wild-default','60'],['boss-default','300'],['wild-legacy','300'],['wild-custom','127']]){
  const row=page.locator('[data-gm-wild-id="'+id+'"]');
  assert.equal(await row.locator('[data-gm-wild-seconds]').inputValue(),expected);
 }
 assert.deepEqual(errors,[]);
 console.log('GM_BOSS_TOUCH_OK',safari?'webkit':'chromium');
}finally{await browser.close();}
