import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium,webkit} from 'playwright';
const engine=process.env.BOSS_FOIL_ENGINE==='webkit'?'webkit':'chromium';
const origin='http://boss-spotlight.test',root=new URL('../',import.meta.url);
const html=`<!doctype html><html lang="en"><meta name=viewport content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/sketch-hud.css"><link rel="stylesheet" href="/fidelity-ui.css"><link rel="stylesheet" href="/wanted-list.css"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}#game{position:fixed;inset:0;width:100%;height:100%;touch-action:none}#hud{position:fixed;inset:0}#entry-drawing-guide{z-index:10500}#attack-button{position:fixed;right:8px;bottom:8px}</style>
<main id="entry" data-guest-login-disabled hidden></main><canvas id="game"></canvas><div id="gm-fixture" hidden style="position:fixed;inset:0;overflow:auto;z-index:20000;background:white"></div><div id="hud" class="functions-open"><button id="function-toggle">MENU</button><div id="map-cluster"><button id="monster-gift-button">M</button><button id="wing-gift-button">W</button></div><nav id="dock"><button id="paint-button">Paint</button><button id="shop-button" data-panel="shop">Shop</button><button id="player-social-button">Social</button><button data-panel="wanted" id="wanted-button"><span>Wanted List</span></button><button data-panel="boss-spotlight" id="boss-spotlight-button"><span>bosssssss</span></button><button data-panel="collect" id="collect-button">Collect</button><button id="attack-button">A</button></nav></div>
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
const network={base:location.origin,async request(path,options){if(path==='/api/gm/entry-settings'){world.entrySettings=updateEntrySettings(world.entrySettings,options.body);return world.entrySettings;}requests++;return {boss:{...boss,artistTitle:world.entrySettings.bossArtistTitle,foil:world.entrySettings.bossFoil,foilRevision:world.entrySettings.revision}};}};
bindEntrySettings(ui,network);
const spot=bindBossSpotlight({ui,network,world:()=>world,ready:()=>active,canOpen:()=>document.getElementById('entry-drawing-guide')?.hidden===true,lock:v=>locks.push(v)});
const guide=bindEntryDrawingGuide({profile:()=>profile,active:()=>active,send:async kind=>{profile.entryDrawingGuide.dismissed=true;return {drawingGuideAcknowledged:kind}},onDismiss:()=>spot.sync()});
let originalFetch=window.fetch;
const atlas=document.createElement('canvas');atlas.width=1024;atlas.height=512;const ctx=atlas.getContext('2d');ctx.fillStyle='#ff1122';ctx.fillRect(65,65,125,125);
const blob=await new Promise(resolve=>atlas.toBlob(resolve));atlas.width=atlas.height=0;
window.fetch=(url,opts)=>String(url).includes('/api/media/')?Promise.resolve(new Response(blob)):originalFetch(url,opts);
window.fixture={seedFoil(value){world.entrySettings=updateEntrySettings(world.entrySettings,{bossFoil:value});spot.sync()},openGM(){ui.panelName='entry-settings';ui.content.hidden=false;ui.dispatchEvent(new Event('entry-settings-open'))},closeGM(){ui.panelName=null;ui.content.hidden=true;ui.dispatchEvent(new CustomEvent('panel',{detail:{open:false}}))},begin(){active=true;guide.sync();spot.sync()},end(){active=false;guide.sync();spot.sync()},sync(){spot.sync()},menu(){ui.hud.classList.add('functions-open')},guide,spot};window.ready=true;
</script>`;
const output=new URL('../output/temple-ui-smoke/',import.meta.url);
const safariOutput=new URL('../output/temple-safari-startup/',import.meta.url);
await mkdir(output,{recursive:true});if(engine==='webkit')await mkdir(safariOutput,{recursive:true});
const saveFoilPhase=async(page,phase)=>{const name='boss-foil-ipad-'+engine+'-'+phase+'.png',bytes=await page.screenshot();await writeFile(new URL(name,output),bytes);if(engine==='webkit')await writeFile(new URL(name,safariOutput),bytes);};
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const viewport of (engine==='webkit'?[{width:390,height:844},{width:1024,height:768}]:[{width:320,height:568},{width:375,height:628},{width:390,height:844},{width:390,height:654},{width:844,height:390},{width:1024,height:768},{width:1280,height:800}])){
  const page=await browser.newPage({viewport,hasTouch:true,isMobile:viewport.width<900});const errors=[];let backgroundLoads=0,atlasBytes=null,atlasRequests=0,posterLoads=0,videoLoads=0,blockVideo=false;page.on('pageerror',e=>errors.push(e.message));
  await page.route(origin+'/**',async r=>{const p=new URL(r.request().url()).pathname;if(p==='/')return r.fulfill({contentType:'text/html',body:html});
   if(p.startsWith('/api/media/')){atlasRequests++;return atlasBytes?r.fulfill({contentType:'image/png',body:atlasBytes}):r.abort();}
   if(p==='/art/boss-foil-diamond-alt.jpg')return r.fulfill({contentType:'image/jpeg',body:await readFile(new URL(p.slice(1),root))});
   if(p==='/art/boss-foil-diamond-poster.jpg'){posterLoads++;return r.fulfill({contentType:'image/jpeg',body:await readFile(new URL(p.slice(1),root))});}
   if(p==='/art/boss-foil-diamond.mp4'){
    videoLoads++;if(blockVideo)return r.abort();
    const body=await readFile(new URL(p.slice(1),root)),range=r.request().headers()['range'],match=/^bytes=(\d*)-(\d*)$/.exec(range||'');
    if(match){const start=match[1]?Number(match[1]):Math.max(0,body.length-Number(match[2])),end=match[1]&&match[2]?Math.min(body.length-1,Number(match[2])):body.length-1;
     if(start>=body.length||end<start)return r.fulfill({status:416,headers:{'Content-Range':'bytes */'+body.length}});
     return r.fulfill({status:206,contentType:'video/mp4',headers:{'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+end+'/'+body.length,'Content-Length':String(end-start+1)},body:body.subarray(start,end+1)});
    }
    return r.fulfill({contentType:'video/mp4',headers:{'Accept-Ranges':'bytes','Content-Length':String(body.length)},body});
   }
   if(p==='/art/boss-spotlight-background.jpg'){
    const body=await readFile(new URL(p.slice(1),root));assert.equal(createHash('sha256').update(body).digest('hex'),'87b931a9ef3b8b92bade2a26ef9573954718efd41cc243327fcdc23b569667ed');backgroundLoads++;
    return r.fulfill({contentType:'image/jpeg',body});
   }
   if(!/^\/(?:src|vendor)\/|^\/[^/]+\.css$/.test(p))return r.abort();
   try{return r.fulfill({body:await readFile(new URL(decodeURIComponent(p.slice(1)),root)),contentType:p.endsWith('.css')?'text/css':p.endsWith('.ttf')?'font/ttf':'application/javascript'});}catch{return r.abort();}
  });
  await page.goto(origin);await page.waitForFunction(()=>window.ready);
  await page.evaluate(()=>fixture.begin());
  assert.equal(await page.evaluate(()=>requests),0);assert.equal(backgroundLoads,0,'art must not load before the spotlight');assert.equal(videoLoads+posterLoads,0,'foil must not load before the spotlight');assert.equal(await page.locator('#entry-drawing-guide').isVisible(),true);
  await page.touchscreen.tap(28,viewport.height-28);
  const dlg=page.locator('#boss-spotlight-dialog');await dlg.waitFor({state:'visible'});
  assert.equal(await page.locator('#entry-drawing-guide').isVisible(),false);
  await page.waitForFunction(()=>document.querySelector('.boss-original-drawing')?.naturalWidth===256);
  assert.ok(atlasRequests>0,'first original image request must fail and recover from fallback');
  atlasBytes=Buffer.from(await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=1024;c.height=512;const g=c.getContext('2d');g.fillStyle='#ff1122';g.fillRect(65,65,125,125);const b=await new Promise(r=>c.toBlob(r));c.width=c.height=0;return Array.from(new Uint8Array(await b.arrayBuffer()));}));
  await page.waitForFunction(()=>{const img=document.querySelector('.boss-original-backdrop');return img?.complete&&img.naturalWidth===1536&&img.naturalHeight===1151});
  assert.ok(backgroundLoads>0);
  const art=await page.locator('.boss-original-art').evaluate(e=>{const i=e.querySelector('.boss-original-backdrop'),c=e.querySelector('.boss-original-drawing'),b=i.getBoundingClientRect(),d=c.getBoundingClientRect();return {ratio:b.width/b.height,expected:i.naturalWidth/i.naturalHeight,fit:getComputedStyle(i).objectFit,frameW:e.clientWidth,frameH:e.clientHeight,w:b.width,h:b.height,canvasW:d.width,canvasH:d.height,dx:Math.abs((b.left+b.right-d.left-d.right)/2),dy:Math.abs((b.top+b.bottom-d.top-d.bottom)/2)};});
  assert.ok(Math.abs(art.ratio-art.expected)<.005,JSON.stringify(art));assert.equal(art.fit,'contain');assert.ok(Math.abs(art.frameW-art.w)<=1&&Math.abs(art.frameH-art.h)<=1,JSON.stringify(art));assert.ok(art.canvasW<=art.w*.85&&art.canvasH<=art.h*.85&&art.dx<1&&art.dy<1,JSON.stringify(art));
  await page.waitForFunction(()=>{const p=document.querySelector('.boss-foil-poster');return p?.complete&&p.naturalWidth>0;});
  assert.ok(posterLoads>0);
  const foil=await dlg.locator('.boss-original-art.boss-foil-stage').evaluate(e=>{const layer=e.querySelector('.boss-foil-layer'),p=e.querySelector('.boss-foil-poster'),v=e.querySelector('video');return {opacity:getComputedStyle(p).opacity,setting:e.style.getPropertyValue('--boss-foil-video-opacity'),fallback:layer.classList.contains('boss-foil-fallback'),fit:getComputedStyle(p).objectFit,canvasZ:getComputedStyle(e.querySelector('.boss-original-drawing')).zIndex,layerZ:getComputedStyle(layer).zIndex,video:v?{muted:v.muted,inline:v.playsInline,loop:v.loop,rate:v.playbackRate}:null};});
  assert.equal(foil.setting,'1');if(!foil.fallback)assert.equal(foil.opacity,'1');assert.equal(foil.fit,'contain');assert.equal(foil.canvasZ,'2');assert.equal(foil.layerZ,'0');
  if(foil.video)assert.deepEqual(foil.video,{muted:true,inline:true,loop:true,rate:1});
  await page.waitForFunction(()=>{const v=document.querySelector('.boss-foil-video');return !v||v.dataset.playing==='true';},null,{timeout:15000});
  const playing=await dlg.locator('.boss-foil-video').count()>0;
  if(engine==='chromium')assert.ok(playing,'Chromium must play the real approved MP4');
  if(!playing){await page.waitForFunction(()=>document.querySelector('.boss-foil-layer')?.classList.contains('boss-foil-fallback'));assert.ok(await dlg.locator('.boss-foil-poster').isVisible(),'unsupported decoder keeps the approved image planes');}
  else{assert.ok(videoLoads>0);await page.waitForFunction(()=>document.querySelector('.boss-foil-video')?.currentTime>.15);}
  assert.equal(await page.locator('.boss-headline').textContent(),'The Boss');
  assert.equal(await page.locator('.boss-kicker').textContent(),viewport.width===390?'怪物製造者':'MONSTER MAKER');
  assert.equal(await dlg.getAttribute('aria-label'),viewport.width===390?'怪物製造者':'Monster maker');
  // The original creature stays a separate transparent image above the etched backdrop.
  const exact=await page.locator('.boss-original-drawing').evaluate(img=>{const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.drawImage(img,0,0);const p=[...g.getImageData(80,80,1,1).data],empty=g.getImageData(0,0,1,1).data[3];c.width=c.height=0;return {p,empty};});assert.deepEqual(exact,{p:[255,17,34,255],empty:0});
  assert.equal(await page.locator('.boss-original-art canvas').count(),0,'scratch canvas promptly retired');
  const motion=dlg.locator('.boss-foil-layer');
  if(viewport.width===1024)await saveFoilPhase(page,'phase-a');
  if(playing){
   const time=await dlg.locator('.boss-foil-video').evaluate(v=>v.currentTime);
   const first=await motion.screenshot();await page.waitForTimeout(1100);const second=await motion.screenshot();
   assert.notEqual(await dlg.locator('.boss-foil-video').evaluate(v=>v.currentTime),time,'native decoder must advance');
   assert.notDeepEqual(first,second,'real video must show actual time-varying pixels');
   const brightness=await page.evaluate(async frames=>{
    const pixels=async base64=>{const img=new Image();img.src='data:image/png;base64,'+base64;await img.decode();const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const g=c.getContext('2d');g.drawImage(img,0,0);const p=g.getImageData(0,0,c.width,c.height).data;c.width=c.height=0;return p;};
    const [a,b]=await Promise.all(frames.map(pixels));let changed=0;for(let i=0;i<a.length;i+=4){const luminance=.2126*(a[i]-b[i])+.7152*(a[i+1]-b[i+1])+.0722*(a[i+2]-b[i+2]);if(Math.abs(luminance)>8)changed++;}
    return changed/(a.length/4);
   },[first.toString('base64'),second.toString('base64')]);
   assert.ok(brightness>.002,'approved foil must have actual visible luminance changes: '+brightness);
  }
  if(viewport.width===1024)await saveFoilPhase(page,'phase-b');
  await page.evaluate(()=>window.previousFoilVideo=document.querySelector('.boss-foil-video'));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>!document.querySelector('.boss-foil-video,.boss-foil-alt'));
  assert.ok(await dlg.locator('.boss-foil-poster').isVisible(),'reduced motion retains the approved poster');
  assert.ok(await page.evaluate(()=>!window.previousFoilVideo||window.previousFoilVideo.paused&&!window.previousFoilVideo.isConnected&&!window.previousFoilVideo.hasAttribute('src')),'reduced motion releases video media');
  await page.emulateMedia({reducedMotion:'no-preference'});
  if(playing)await page.waitForFunction(()=>document.querySelector('.boss-foil-video')?.dataset.playing==='true');
  await page.evaluate(()=>window.previousFoilVideo=document.querySelector('.boss-foil-video'));
  const draw=dlg.locator('.boss-original-drawing');assert.ok(await draw.isVisible());
  assert.match(await dlg.textContent(),/Test artist.*Profile text.*Tod.*Test mask/s);
  await page.waitForFunction(()=>Number(document.querySelector('.boss-spotlight-window .wanted-perimeter')?.dataset.offset)>0);
  const pos=await page.locator('.boss-spotlight-window').boundingBox();assert.ok(pos.x>=0&&pos.y>=0&&pos.y+pos.height<=viewport.height+1);const reward=await page.locator('.boss-reward-row').boundingBox(),content=await page.locator('.boss-spotlight-content').boundingBox();assert.ok(reward.y+reward.height<=content.y+content.height+1,JSON.stringify({reward,content}));
  await page.screenshot({path:'/tmp/boss502-'+viewport.width+'x'+viewport.height+'.png'});
  await page.touchscreen.tap(viewport.width-12,viewport.height-12);await dlg.waitFor({state:'hidden'});
  assert.equal(await page.locator('.boss-foil-video,.boss-foil-poster,.boss-foil-alt').count(),0);assert.ok(await page.evaluate(()=>!window.previousFoilVideo||window.previousFoilVideo.paused&&!window.previousFoilVideo.isConnected&&!window.previousFoilVideo.hasAttribute('src')));
  assert.deepEqual(await page.evaluate(()=>actions),[]);
  assert.deepEqual(await page.evaluate(()=>locks),[true,false]);
  assert.equal(await page.locator('.boss-spotlight-window .wanted-perimeter').evaluate(c=>c.width),1);
  await page.evaluate(()=>{for(let i=0;i<10;i++)fixture.sync();fixture.menu()});assert.equal(await page.evaluate(()=>requests),1);
  const wanted=await page.locator('#wanted-button').boundingBox(),boss=await page.locator('#boss-spotlight-button').boundingBox(),collect=await page.locator('#collect-button').boundingBox();
  assert.ok(wanted&&boss&&collect&&wanted.y+wanted.height<=boss.y+1&&boss.y+boss.height<=collect.y+1&&collect.y+collect.height<=viewport.height+1,JSON.stringify({wanted,boss,collect}));
  await page.evaluate(()=>fixture.openGM());
  if(viewport.width===1024){
   const guestToggle=page.locator('[name=guestLoginEnabled]'),guestSave=page.locator('[data-save-guest-login]');
   assert.equal(await guestToggle.isChecked(),false);assert.equal(await page.locator('#entry').getAttribute('data-guest-login-disabled'),'');
   await guestToggle.check();await guestSave.click();await page.waitForFunction(()=>!document.getElementById('entry').hasAttribute('data-guest-login-disabled'));
   await page.evaluate(()=>{fixture.closeGM();fixture.openGM()});assert.equal(await guestToggle.isChecked(),true);
   await guestToggle.uncheck();await guestSave.click();await page.waitForFunction(()=>document.getElementById('entry').hasAttribute('data-guest-login-disabled'));
   await page.evaluate(()=>{fixture.closeGM();fixture.openGM()});assert.equal(await guestToggle.isChecked(),false);
  }
  const zh=page.locator('[name=bossArtistTitleZh]'),en=page.locator('[name=bossArtistTitleEn]');
  assert.equal(await zh.inputValue(),'怪物製造者');assert.equal(await en.inputValue(),'MONSTER MAKER');
  await zh.fill('創造怪物的人');await en.fill('CREATURE CREATOR');await page.locator('[data-save-boss-artist-title]').click();
  await page.waitForFunction(()=>/已儲存|Title saved/.test(document.querySelector('[data-boss-artist-title-status]').textContent));
  await page.locator('[name=bossFoilHue]').fill('123');await page.locator('[name=bossFoilIntensity]').fill('64');await page.locator('[name=bossFoilSpeed]').fill('10');
  const gp=page.locator('[data-boss-foil-preview]');assert.equal(await gp.evaluate(e=>e.style.getPropertyValue('--boss-foil-hue')),'123deg');assert.equal(await gp.evaluate(e=>Number(e.style.getPropertyValue('--boss-foil-video-opacity'))),64/78);assert.ok(await gp.evaluate(e=>!e.querySelector('video')||e.querySelector('video').playbackRate===.7));
  await page.locator('[data-save-boss-foil]').click();await page.waitForFunction(()=>document.querySelector('[data-boss-foil-status]').textContent.includes('已儲存'));
  await page.evaluate(()=>{fixture.closeGM();fixture.openGM()});assert.equal(await zh.inputValue(),'創造怪物的人');assert.equal(await en.inputValue(),'CREATURE CREATOR');
  assert.equal(await page.locator('[name=bossFoilHue]').inputValue(),'123');assert.equal(await page.locator('[name=bossFoilIntensity]').inputValue(),'64');assert.equal(await page.locator('[name=bossFoilSpeed]').inputValue(),'10');await page.evaluate(()=>{window.previousFoilVideo=document.querySelector('.boss-foil-video');fixture.closeGM()});assert.equal(await page.locator('.boss-foil-video,.boss-foil-poster,.boss-foil-alt').count(),0);assert.ok(await page.evaluate(()=>!window.previousFoilVideo||window.previousFoilVideo.paused&&!window.previousFoilVideo.isConnected&&!window.previousFoilVideo.hasAttribute('src')));blockVideo=true;
  await page.locator('#boss-spotlight-button').tap();await dlg.waitFor({state:'visible'});await page.waitForFunction(()=>document.querySelector('.boss-kicker')?.textContent==='創造怪物的人'||document.querySelector('.boss-kicker')?.textContent==='CREATURE CREATOR');assert.equal(await page.locator('.boss-kicker').textContent(),viewport.width===390?'創造怪物的人':'CREATURE CREATOR');assert.equal(await page.evaluate(()=>requests),2);
  assert.equal(await dlg.locator('.boss-original-art.boss-foil-stage').evaluate(e=>e.style.getPropertyValue('--boss-foil-hue')),'123deg');
  assert.equal(await dlg.locator('.boss-original-art.boss-foil-stage').evaluate(e=>Number(e.style.getPropertyValue('--boss-foil-video-opacity'))),64/78);
  await page.waitForFunction(()=>{const p=document.querySelector('.boss-foil-poster'),alt=document.querySelector('.boss-foil-alt');return p?.complete&&p.naturalWidth>0&&alt?.complete&&alt.naturalWidth>0&&!document.querySelector('.boss-foil-video')&&document.querySelector('.boss-foil-layer')?.classList.contains('boss-foil-fallback');});assert.ok(await dlg.locator('.boss-foil-poster').isVisible(),'failed MP4 must retain exact approved image planes');
  if(viewport.width===1024){
   const fallbackLayer=dlg.locator('.boss-foil-layer'),first=await fallbackLayer.screenshot();await page.waitForTimeout(1100);const second=await fallbackLayer.screenshot();
   assert.notDeepEqual(first,second,'blocked MP4 fallback must visibly animate exact approved frames');
   await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>!document.querySelector('.boss-foil-alt,.boss-foil-video'));assert.ok(await dlg.locator('.boss-foil-poster').isVisible());
   await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForFunction(()=>document.querySelector('.boss-foil-layer')?.classList.contains('boss-foil-fallback'));
  }
  await page.waitForFunction(()=>document.querySelector('.boss-original-drawing')?.naturalWidth===256);assert.ok(atlasRequests>=2,'direct original image path exercised on reopen');
  await dlg.press('Escape');await dlg.waitFor({state:'hidden'});
  if(viewport.width===1024){
   // Simulate the exact previous saved values that disabled the foil, then
   // exercise the real GM UI and both player openings (not a forced CSS state).
   blockVideo=false;await page.evaluate(()=>{fixture.seedFoil({hue:359,saturation:0,intensity:0,speed:3});fixture.openGM()});
   assert.match(await page.locator('[data-boss-foil-effect-state]').textContent(),/強度 0%/);
   assert.equal(await page.locator('[name=bossFoilIntensity]').inputValue(),'0');
   await page.locator('[data-apply-approved-foil]').click();
   await page.waitForFunction(()=>document.querySelector('[data-boss-foil-status]').textContent.includes('已套用 C Diamond Dust'));
   assert.equal(await page.locator('[name=bossFoilHue]').inputValue(),'0');assert.equal(await page.locator('[name=bossFoilSaturation]').inputValue(),'100');assert.equal(await page.locator('[name=bossFoilIntensity]').inputValue(),'78');assert.equal(await page.locator('[name=bossFoilSpeed]').inputValue(),'7');
   await page.evaluate(()=>{fixture.closeGM();fixture.menu()});await page.locator('#boss-spotlight-button').tap();await dlg.waitFor({state:'visible'});
   const approved=()=>page.waitForFunction(()=>{const e=document.querySelector('.boss-original-art');return e?.style.getPropertyValue('--boss-foil-video-opacity')==='1'&&e.querySelector('.boss-foil-poster')?.naturalWidth>0;});
   await approved();if(engine==='chromium')await page.waitForFunction(()=>document.querySelector('.boss-foil-video')?.dataset.playing==='true');
   // The next authoritative world revision must change the visible settings
   // without restarting the decoder or waiting for another modal opening.
   await page.evaluate(()=>{window.activeApprovedVideo=document.querySelector('.boss-foil-video');fixture.seedFoil({hue:140,saturation:73,intensity:62,speed:10})});
   assert.equal(await dlg.locator('.boss-original-art').evaluate(e=>e.style.getPropertyValue('--boss-foil-hue')),'140deg');
   assert.ok(await page.evaluate(()=>window.activeApprovedVideo===document.querySelector('.boss-foil-video')));
   await page.evaluate(()=>fixture.seedFoil({hue:0,saturation:100,intensity:78,speed:7}));await approved();
   await dlg.press('Escape');await dlg.waitFor({state:'hidden'});
   await page.evaluate(()=>{fixture.end();fixture.begin()});await dlg.waitFor({state:'visible'});await approved();
   if(engine==='chromium')await page.waitForFunction(()=>document.querySelector('.boss-foil-video')?.dataset.playing==='true');
   await dlg.press('Escape');await dlg.waitFor({state:'hidden'});
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('V495_BOSS_SPOTLIGHT_BROWSER_OK: guided entry, exact drawn pixels, live curved border, modal fade, no click-through, reopen, idle cleanup, mobile and desktop');
}finally{await browser.close();}
