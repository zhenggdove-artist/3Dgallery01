import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const html=`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/fidelity-ui.css"><link rel="stylesheet" href="/wanted-list.css"><style>
html,body{margin:0;width:100%;height:100%;overflow:hidden}#game{position:fixed;inset:0;width:100%;height:100%;touch-action:none}#entry{position:fixed;inset:auto;top:40px;left:40px}#hud{position:fixed;inset:0;pointer-events:none}#map-cluster{position:fixed;top:0;right:0;pointer-events:auto}#map-cluster button{position:fixed!important;width:44px!important;height:44px!important;top:8px!important;left:auto!important;bottom:auto!important;pointer-events:auto!important}#map-cluster #wing-gift-button{right:8px!important}#map-cluster #monster-gift-button{right:60px!important}#attack-button,#mobile-stick{position:fixed;pointer-events:auto;bottom:8px;width:48px;height:48px}#attack-button{right:8px}#mobile-stick{left:8px}
</style><canvas id="game"></canvas><div id="entry"><button id="entry-language-toggle"><span>CH</span><span>EN</span></button><h2>Play as Guest</h2></div><div id="hud"><div id="map-cluster"><button id="monster-gift-button">M</button><button id="wing-gift-button">W</button></div><button id="attack-button">A</button><button id="mobile-stick">Move</button></div>
<script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><script type="module">
import {bindEntryDrawingGuide} from '/src/starter-weapon-window.js';
import {uiLanguage,initUiLanguage,setUiLanguage} from '/src/ui-language.js';
initUiLanguage();window.log=[];window.actions=[];let profile=null,active=false;
const guide=bindEntryDrawingGuide({profile:()=>profile,active:()=>active,send:async kind=>{log.push(kind);profile.entryDrawingGuide[{dismiss:'dismissed',wing:'wingClicked',monster:'monsterClicked'}[kind]]=true;return {drawingGuideAcknowledged:kind};}});
for(const id of ['game','attack-button','mobile-stick','wing-gift-button','monster-gift-button']){
 const target=document.getElementById(id);for(const type of ['pointerdown','touchstart','click'])target.addEventListener(type,()=>actions.push(id+':'+type));
}
window.fixture={get language(){return uiLanguage()},setUiLanguage,
 begin(key,done=false){document.getElementById('entry').hidden=true;profile={key,entryDrawingGuide:{dismissed:done,wingClicked:false,monsterClicked:false}};active=true;guide.sync()},
 end(){active=false;guide.sync()}};window.ready=true;
</script></html>`;
const root=new URL('../',import.meta.url),origin='http://entry-guide.test';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const viewport of [{width:390,height:844},{width:844,height:390}]){
  const page=await browser.newPage({viewport,hasTouch:true,isMobile:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(origin+'/**',async route=>{
   const p=new URL(route.request().url()).pathname;
   if(p==='/')return route.fulfill({contentType:'text/html',body:html});
   if(!/^\/(?:src|vendor)\/|^\/[^/]+\.css$/.test(p))return route.abort();
   try{return route.fulfill({body:await readFile(new URL(p.slice(1),root)),contentType:p.endsWith('.css')?'text/css':p.endsWith('.json')?'application/json':'application/javascript'});}catch{return route.abort();}
  });
  await page.goto(origin);await page.waitForFunction(()=>window.ready);
  assert.equal(await page.evaluate(()=>[fixture.language,document.documentElement.lang,localStorage.getItem('temple-ui-language-v1')].join('/')),'zh-Hant/zh-Hant/');
  assert.equal(await page.locator('#entry h2').textContent(),'以訪客身分遊玩');
  await page.evaluate(()=>fixture.setUiLanguage('en'));await page.reload();await page.waitForFunction(()=>window.ready);
  assert.equal(await page.evaluate(()=>fixture.language),'en');assert.equal(await page.locator('#entry h2').textContent(),'Play as Guest');
  await page.evaluate(()=>fixture.setUiLanguage('zh-Hant'));await page.reload();await page.waitForFunction(()=>window.ready);
  assert.equal(await page.evaluate(()=>fixture.language),'zh-Hant');assert.equal(await page.locator('#entry h2').textContent(),'以訪客身分遊玩');
  const guide=page.locator('#entry-drawing-guide'),shield=page.locator('#entry-drawing-guide-dismiss');
  for(const [idx,[x,y]] of [[viewport.width-26,viewport.height-26],[26,viewport.height-26],[viewport.width-26,26],[viewport.width/2,viewport.height/2]].entries()){
   await page.evaluate(idx=>{log.length=0;actions.length=0;fixture.begin('new-'+idx)},idx);
   await guide.waitFor({state:'visible'});
   assert.match(await guide.locator('p').textContent(),/點選綠色禮物盒/);
   assert.equal(await shield.isVisible(),true);
   assert.ok(await page.evaluate(([x,y])=>{const target=document.elementFromPoint(x,y);return target?.id==='entry-drawing-guide-dismiss'||!!target?.closest('#entry-drawing-guide')},[x,y]));
   await page.touchscreen.tap(x,y);
   await guide.waitFor({state:'hidden'});
   assert.equal(await shield.isVisible(),false);
   assert.deepEqual(await page.evaluate(()=>log),['dismiss']);
   assert.deepEqual(await page.evaluate(()=>actions),[],'tutorial dismissal must not activate covered gameplay');
   assert.equal(await page.locator('#wing-gift-button').evaluate(el=>el.classList.contains('entry-drawing-gift-arrow')),true);
   assert.equal(await page.locator('#monster-gift-button').evaluate(el=>el.classList.contains('entry-drawing-gift-arrow')),true);
   await page.locator('#wing-gift-button').tap();
   assert.deepEqual(await page.evaluate(()=>log),['dismiss','wing']);
   assert.ok(await page.evaluate(()=>actions.includes('wing-gift-button:click')));
   assert.equal(await page.locator('#wing-gift-button').evaluate(el=>el.classList.contains('entry-drawing-gift-arrow')),false);
   assert.equal(await page.locator('#monster-gift-button').evaluate(el=>el.classList.contains('entry-drawing-gift-arrow')),false);
  }
  await page.evaluate(()=>fixture.begin('returning',true));assert.equal(await guide.isVisible(),false);assert.equal(await shield.isVisible(),false);
  await page.evaluate(()=>fixture.begin('keyboard'));await guide.press('Escape');await guide.waitFor({state:'hidden'});
  assert.equal(await shield.isVisible(),false);assert.deepEqual(errors,[]);await page.close();
 }
 console.log('V483_ENTRY_GUIDE_BROWSER_OK: real mobile taps inside/outside guide, suppress covered controls, one-shot gift arrows, stored CH/EN choices, keyboard dismissal; portrait and landscape');
}finally{await browser.close();}
