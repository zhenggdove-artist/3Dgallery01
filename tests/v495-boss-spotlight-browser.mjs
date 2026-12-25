import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
const origin='http://boss-spotlight.test',root=new URL('../',import.meta.url);
const html=`<!doctype html><html lang="en"><meta name=viewport content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/sketch-hud.css"><link rel="stylesheet" href="/fidelity-ui.css"><link rel="stylesheet" href="/wanted-list.css"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}#game{position:fixed;inset:0;width:100%;height:100%;touch-action:none}#hud{position:fixed;inset:0}#entry-drawing-guide{z-index:10500}#attack-button{position:fixed;right:8px;bottom:8px}</style>
<canvas id="game"></canvas><div id="gm-fixture" hidden style="position:fixed;inset:0;overflow:auto;z-index:20000;background:white"></div><div id="hud" class="functions-open"><button id="function-toggle">MENU</button><div id="map-cluster"><button id="monster-gift-button">M</button><button id="wing-gift-button">W</button></div><nav id="dock"><button id="paint-button">Paint</button><button id="shop-button" data-panel="shop">Shop</button><button id="player-social-button">Social</button><button data-panel="wanted" id="wanted-button"><span>Wanted List</span></button><button data-panel="boss-spotlight" id="boss-spotlight-button"><span>bosssssss</span></button><button data-panel="collect" id="collect-button">Collect</button><button id="attack-button">A</button></nav></div>
<script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
<script type=module>
import {bindBossSpotlight} from '/src/boss-spotlight.js';
import {bindEntryDrawingGuide} from '/src/starter-weapon-window.js';
import {bindEntrySettings} from '/src/entry-presentation.js';
import {normalizeEntrySettings,updateEntrySettings} from '/src/shared/entry-settings.js';
import {initUiLanguage,setUiLanguage} from '/src/ui-language.js';
initUiLanguage();setUiLanguage(innerWidth===390?'zh-Hant':'en');
window.actions=[];window.requests=0;window.locks=[];
let active=false;const profile={key:'fixture',entryDrawingGuide:{dismissed:false}};
const boss={id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',name:'Tod',media:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',artist:{name:'Test artist',quote:'Profile text. I’m a Velociraptor named Pigeon. People used a stick and some ice cream, turning me into a dinosaur.',website:'https://www.instagram.com/gg_dove/'},reward:{id:'test-face',name:'Test mask',kind:'headwear',count:1}};
const world={customWings:[{id:'test-face',design:'painted-mask',strokes:[{tool:'brush',size:10,opacity:1,color:'#ff0033',points:[[.2,.2],[.8,.8]]}]}]};
const ui=new EventTarget();ui.hud=document.getElementById('hud');ui.content=document.getElementById('gm-fixture');ui.isGM=()=>true;ui.world=world;world.entrySettings=normalizeEntrySettings();
document.getElementById('attack-button').addEventListener('click',()=>actions.push('attack'));
document.getElementById('boss-spotlight-button').onclick=()=>ui.dispatchEvent(new Event('boss-spotlight-open'));
const network={base:location.origin,async request(path,options){if(path==='/api/gm/entry-settings'){world.entrySettings=updateEntrySettings(world.entrySettings,options.body);return world.entrySettings;}requests++;return {boss:{...boss,artistTitle:world.entrySettings.bossArtistTitle,foil:world.entrySettings.bossFoil}};}};
bindEntrySettings(ui,network);
const spot=bindBossSpotlight({ui,network,world:()=>world,ready:()=>active,canOpen:()=>document.getElementById('entry-drawing-guide')?.hidden===true,lock:v=>locks.push(v)});
const guide=bindEntryDrawingGuide({profile:()=>profile,active:()=>active,send:async kind=>{profile.entryDrawingGuide.dismissed=true;return {drawingGuideAcknowledged:kind}},onDismiss:()=>spot.sync()});
let originalFetch=window.fetch;
const atlas=document.createElement('canvas');atlas.width=1024;atlas.height=512;const ctx=atlas.getContext('2d');ctx.fillStyle='#ff1122';ctx.fillRect(65,65,125,125);
const blob=await new Promise(resolve=>atlas.toBlob(resolve));atlas.width=atlas.height=0;
window.fetch=(url,opts)=>String(url).includes('/api/media/')?Promise.resolve(new Response(blob)):originalFetch(url,opts);
window.fixture={openGM(){ui.panelName='entry-settings';ui.content.hidden=false;ui.dispatchEvent(new Event('entry-settings-open'))},closeGM(){ui.panelName=null;ui.content.hidden=true;ui.dispatchEvent(new CustomEvent('panel',{detail:{open:false}}))},begin(){active=true;guide.sync();spot.sync()},end(){active=false;guide.sync();spot.sync()},sync(){spot.sync()},menu(){ui.hud.classList.add('functions-open')},guide,spot};window.ready=true;
</script>`;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const viewport of [{width:320,height:568},{width:375,height:628},{width:390,height:844},{width:390,height:654},{width:844,height:390},{width:1280,height:800}]){
  const page=await browser.newPage({viewport,hasTouch:true,isMobile:viewport.width<900});const errors=[];let backgroundLoads=0;page.on('pageerror',e=>errors.push(e.message));
  await page.route(origin+'/**',async r=>{const p=new URL(r.request().url()).pathname;if(p==='/')return r.fulfill({contentType:'text/html',body:html});
   if(p==='/art/boss-spotlight-background.jpg'){
    const body=await readFile(new URL(p.slice(1),root));assert.equal(createHash('sha256').update(body).digest('hex'),'87b931a9ef3b8b92bade2a26ef9573954718efd41cc243327fcdc23b569667ed');backgroundLoads++;
    return r.fulfill({contentType:'image/jpeg',body});
   }
   if(!/^\/(?:src|vendor)\/|^\/[^/]+\.css$/.test(p))return r.abort();
   try{return r.fulfill({body:await readFile(new URL(decodeURIComponent(p.slice(1)),root)),contentType:p.endsWith('.css')?'text/css':p.endsWith('.ttf')?'font/ttf':'application/javascript'});}catch{return r.abort();}
  });
  await page.goto(origin);await page.waitForFunction(()=>window.ready);
  await page.evaluate(()=>fixture.begin());
  assert.equal(await page.evaluate(()=>requests),0);assert.equal(backgroundLoads,0,'art must not load before the spotlight');assert.equal(await page.locator('#entry-drawing-guide').isVisible(),true);
  await page.touchscreen.tap(28,viewport.height-28);
  const dlg=page.locator('#boss-spotlight-dialog');await dlg.waitFor({state:'visible'});
  assert.equal(await page.locator('#entry-drawing-guide').isVisible(),false);
  await page.waitForFunction(()=>document.querySelector('.boss-original-art canvas')?.getContext('2d').getImageData(80,80,1,1).data[0]===255);
  await page.waitForFunction(()=>{const img=document.querySelector('.boss-original-backdrop');return img?.complete&&img.naturalWidth===1536&&img.naturalHeight===1151});
  assert.ok(backgroundLoads>0);
  const art=await page.locator('.boss-original-art').evaluate(e=>{const i=e.querySelector('img'),c=e.querySelector('canvas'),b=i.getBoundingClientRect(),d=c.getBoundingClientRect();return {ratio:b.width/b.height,expected:i.naturalWidth/i.naturalHeight,fit:getComputedStyle(i).objectFit,frameW:e.clientWidth,frameH:e.clientHeight,w:b.width,h:b.height,canvasW:d.width,canvasH:d.height,dx:Math.abs((b.left+b.right-d.left-d.right)/2),dy:Math.abs((b.top+b.bottom-d.top-d.bottom)/2)};});
  assert.ok(Math.abs(art.ratio-art.expected)<.005,JSON.stringify(art));assert.equal(art.fit,'contain');assert.ok(Math.abs(art.frameW-art.w)<=1&&Math.abs(art.frameH-art.h)<=1,JSON.stringify(art));assert.ok(art.canvasW<=art.w*.85&&art.canvasH<=art.h*.85&&art.dx<1&&art.dy<1,JSON.stringify(art));
  const foil=await dlg.locator('.boss-original-art.boss-foil-stage').evaluate(e=>{const s=getComputedStyle(e,'::before');return {animation:s.animationName,blend:s.mixBlendMode,opacity:s.opacity,canvasZ:getComputedStyle(e.querySelector('canvas')).zIndex};});
  assert.deepEqual(foil,{animation:'boss-foil-slide',blend:'color',opacity:'0.78',canvasZ:'2'});
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await dlg.locator('.boss-original-art.boss-foil-stage').evaluate(e=>getComputedStyle(e,'::before').animationName),'none');await page.emulateMedia({reducedMotion:'no-preference'});
  assert.equal(await page.locator('.boss-headline').textContent(),'The Boss');
  assert.equal(await page.locator('.boss-kicker').textContent(),viewport.width===390?'怪物製造者':'MONSTER MAKER');
  assert.equal(await dlg.getAttribute('aria-label'),viewport.width===390?'怪物製造者':'Monster maker');
  // The actual boss stays a separate transparent canvas above the original background.
  assert.equal(await page.locator('.boss-original-art canvas').evaluate(c=>c.getContext('2d').getImageData(0,0,1,1).data[3]),0);
  assert.match(await dlg.textContent(),/Test artist.*Profile text.*Tod.*Test mask/s);
  await page.waitForFunction(()=>Number(document.querySelector('.boss-spotlight-window .wanted-perimeter')?.dataset.offset)>0);
  const pos=await page.locator('.boss-spotlight-window').boundingBox();assert.ok(pos.x>=0&&pos.y>=0&&pos.y+pos.height<=viewport.height+1);const reward=await page.locator('.boss-reward-row').boundingBox(),content=await page.locator('.boss-spotlight-content').boundingBox();assert.ok(reward.y+reward.height<=content.y+content.height+1,JSON.stringify({reward,content}));
  await page.screenshot({path:'/tmp/boss502-'+viewport.width+'x'+viewport.height+'.png'});
  await page.touchscreen.tap(viewport.width-12,viewport.height-12);await dlg.waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>actions),[]);
  assert.deepEqual(await page.evaluate(()=>locks),[true,false]);
  assert.equal(await page.locator('.boss-spotlight-window .wanted-perimeter').evaluate(c=>c.width),1);
  await page.evaluate(()=>{for(let i=0;i<10;i++)fixture.sync();fixture.menu()});assert.equal(await page.evaluate(()=>requests),1);
  const wanted=await page.locator('#wanted-button').boundingBox(),boss=await page.locator('#boss-spotlight-button').boundingBox(),collect=await page.locator('#collect-button').boundingBox();
  assert.ok(wanted&&boss&&collect&&wanted.y+wanted.height<=boss.y+1&&boss.y+boss.height<=collect.y+1&&collect.y+collect.height<=viewport.height+1,JSON.stringify({wanted,boss,collect}));
  await page.evaluate(()=>fixture.openGM());
  const zh=page.locator('[name=bossArtistTitleZh]'),en=page.locator('[name=bossArtistTitleEn]');
  assert.equal(await zh.inputValue(),'怪物製造者');assert.equal(await en.inputValue(),'MONSTER MAKER');
  await zh.fill('創造怪物的人');await en.fill('CREATURE CREATOR');await page.locator('[data-save-boss-artist-title]').click();
  await page.waitForFunction(()=>/已儲存|Title saved/.test(document.querySelector('[data-boss-artist-title-status]').textContent));
  await page.locator('[name=bossFoilHue]').fill('123');await page.locator('[name=bossFoilIntensity]').fill('64');
  const gp=page.locator('[data-boss-foil-preview]');assert.equal(await gp.evaluate(e=>e.style.getPropertyValue('--boss-foil-hue')),'123deg');
  await page.locator('[data-save-boss-foil]').click();await page.waitForFunction(()=>document.querySelector('[data-boss-foil-status]').textContent.includes('已儲存'));
  await page.evaluate(()=>{fixture.closeGM();fixture.openGM()});assert.equal(await zh.inputValue(),'創造怪物的人');assert.equal(await en.inputValue(),'CREATURE CREATOR');
  assert.equal(await page.locator('[name=bossFoilHue]').inputValue(),'123');assert.equal(await page.locator('[name=bossFoilIntensity]').inputValue(),'64');await page.evaluate(()=>fixture.closeGM());
  await page.locator('#boss-spotlight-button').tap();await dlg.waitFor({state:'visible'});await page.waitForFunction(()=>document.querySelector('.boss-kicker')?.textContent==='創造怪物的人'||document.querySelector('.boss-kicker')?.textContent==='CREATURE CREATOR');assert.equal(await page.locator('.boss-kicker').textContent(),viewport.width===390?'創造怪物的人':'CREATURE CREATOR');assert.equal(await page.evaluate(()=>requests),2);
  assert.equal(await dlg.locator('.boss-original-art.boss-foil-stage').evaluate(e=>e.style.getPropertyValue('--boss-foil-hue')),'123deg');
  assert.equal(await dlg.locator('.boss-original-art.boss-foil-stage').evaluate(e=>getComputedStyle(e,'::before').opacity),'0.64');
  await dlg.press('Escape');await dlg.waitFor({state:'hidden'});assert.deepEqual(errors,[]);await page.close();
 }
 console.log('V495_BOSS_SPOTLIGHT_BROWSER_OK: guided entry, exact drawn pixels, live curved border, modal fade, no click-through, reopen, idle cleanup, mobile and desktop');
}finally{await browser.close();}
