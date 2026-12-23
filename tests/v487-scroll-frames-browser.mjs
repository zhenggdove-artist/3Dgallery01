import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const base='http://scroll-frames.test',root=new URL('../',import.meta.url);
const launch={headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox','--disable-dev-shm-usage']}:{channel:'chrome'})};
const browser=await chromium.launch(launch);
const html=`<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/reletter-theme.css"><link rel="stylesheet" href="/gun.css"><link rel="stylesheet" href="/sketch-hud.css"><link rel="stylesheet" href="/fidelity-ui.css"><link rel="stylesheet" href="/wing-atelier.css"><link rel="stylesheet" href="/wanted-list.css"><style>#map-cluster{position:fixed;top:12px;right:12px;width:100px;height:100px}</style>
<body><div id="hud"><div id="map-cluster"><button id="monster-gift-button"></button><button id="wing-gift-button"></button><button id="artist-gift-button" hidden></button><button id="mask-gift-button"></button><button id="player-mail-new" hidden></button><button id="function-toggle"></button></div></div>
<aside id="panel" hidden><header><div><small id="panel-kicker">GGTEMPLE</small><h2 id="panel-title"></h2></div><button id="panel-close">×</button></header><div id="panel-content"></div></aside>
<script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><script type="module">
import {showCentralArtworkNotice} from '/src/action-feedback.js';import {TempleUI} from '/src/ui.js';import {bindEntryDrawingGuide} from '/src/starter-weapon-window.js';import {setUiLanguage} from '/src/ui-language.js';
const ui=Object.create(TempleUI.prototype);Object.assign(ui,{hud:document.getElementById('hud'),panel:document.getElementById('panel'),content:document.getElementById('panel-content'),self:{role:'fighter'},world:{profile:{key:'test',wingDesignCredits:1,maskScrolls:1}},panelName:'',buildFloat:{},isGM:()=>false,emit(){},layoutArtworkPrompt(){}});
let profile=null,active=false;const log=[];
const guide=bindEntryDrawingGuide({profile:()=>profile,active:()=>active,send:async kind=>{log.push(kind);profile.entryDrawingGuide[{dismiss:'dismissed',wing:'wingClicked',monster:'monsterClicked',mask:'maskClicked'}[kind]]=true;return {drawingGuideAcknowledged:kind};}});
window.fixture={begin(mask){profile={key:'test'+mask,entryDrawingGuide:{dismissed:true}};active=true;guide.sync()},end(){active=false;guide.sync()},show(){profile={key:'new',entryDrawingGuide:{dismissed:false}};active=true;guide.sync()},ui,setUiLanguage,log,guide,showCentralArtworkNotice};window.ready=true;
</script></body></html>`;
try{
 for(const viewport of [{width:1280,height:800},{width:390,height:844},{width:844,height:390}]){
  const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(base+'/**',async route=>{
   const p=new URL(route.request().url()).pathname;if(p==='/')return route.fulfill({contentType:'text/html',body:html});
   if(!/^\/(?:src|vendor|assets)\/|^\/[^/]+\.css$/.test(p))return route.abort();
   try{return route.fulfill({body:await readFile(new URL(p.slice(1),root)),contentType:p.endsWith('.css')?'text/css':p.endsWith('.svg')?'image/svg+xml':'application/javascript'});}catch{return route.abort();}
  });
  await page.goto(base);await page.waitForFunction(()=>window.ready);
  for(const locale of ['zh-Hant','en']){
   await page.evaluate(l=>fixture.setUiLanguage(l),locale);
   for(const [name,zh,en,selector] of [['wing-personal-painter','翅膀繪卷','Wing drawing scroll','.wing-canvas-note svg'],['mask-painter','頭飾繪卷','Headwear drawing scroll','img.drawing-scroll-icon']]){
    await page.evaluate(name=>fixture.ui.openPanel(name),name);
    const panel=page.locator('#panel'),frame=panel.locator('canvas.wanted-perimeter');
    await frame.waitFor({state:'visible'});assert.equal(await panel.locator('#panel-title > span:last-child').textContent(),locale==='en'?en:zh);assert.equal(await panel.locator('#panel-title '+selector).count(),1);
    await page.waitForFunction(()=>Number(document.querySelector('#panel canvas.wanted-perimeter')?.dataset.offset)>0);
    const prior=await frame.getAttribute('data-offset');await page.waitForFunction(prior=>document.querySelector('#panel canvas.wanted-perimeter')?.dataset.offset!==prior,prior);
    const geom=await panel.evaluate(el=>{const r=el.getBoundingClientRect(),content=el.querySelector('#panel-content').getBoundingClientRect(),header=el.querySelector('header').getBoundingClientRect(),c=el.querySelector('.wing-painter canvas').getBoundingClientRect();return {gap:Math.min(content.left-r.left,r.right-content.right,header.top-r.top,r.bottom-content.bottom),canvas:[c.width,c.height],pointer:getComputedStyle(el.querySelector('.wanted-perimeter')).pointerEvents,frameCount:el.querySelectorAll('.wanted-perimeter').length}});
    assert.ok(geom.gap>=16,JSON.stringify(geom));assert.ok(geom.canvas.every(x=>x>50),JSON.stringify(geom));assert.equal(geom.pointer,'none');assert.equal(geom.frameCount,1);
    await page.evaluate(()=>fixture.ui.closePanel());assert.equal(await panel.isVisible(),false);assert.equal(await frame.evaluate(el=>el.width),1);
   }
  }
  await page.evaluate(()=>{fixture.setUiLanguage('zh-Hant');fixture.show()});assert.match(await page.locator('#entry-drawing-guide p').textContent(),/頭飾面具/);
  await page.locator('#entry-drawing-guide-dismiss').click({position:{x:5,y:5}});
  const masks=await page.evaluate(()=>{const ids=['player-mail-new','monster-gift-button','wing-gift-button','artist-gift-button','mask-gift-button'];const nodes=ids.map(id=>document.getElementById(id));const has=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
   const cases=[];for(let mask=1;mask<32;mask++){nodes.forEach((el,i)=>{el.hidden=!(mask&(1<<i));});fixture.begin(mask);
    const visible=nodes.filter(el=>!el.hidden);const arrows=visible.filter(el=>el.classList.contains('entry-drawing-gift-arrow')).map(el=>{const r=el.getBoundingClientRect(),x=(r.left+r.right)/2+parseFloat(el.style.getPropertyValue('--guide-arrow-x')),y=(r.top+r.bottom)/2+parseFloat(el.style.getPropertyValue('--guide-arrow-y')),deg=parseFloat(el.style.getPropertyValue('--guide-arrow-rotate'));let b;if(deg===0)b={left:x-12,right:x+12,top:y-19,bottom:y+22};else if(deg===90)b={left:x-22,right:x+19,top:y-12,bottom:y+12};else if(deg===180)b={left:x-12,right:x+12,top:y-22,bottom:y+19};else b={left:x-19,right:x+22,top:y-12,bottom:y+12};return {el,b,deg};});
    cases.push({mask,arrows:arrows.map(a=>a.el.id),valid:arrows.every(a=>visible.every(o=>o===a.el||!has(a.b,o.getBoundingClientRect()))&&arrows.every(o=>o===a||!has(a.b,o.b)))});
   }return cases;});
  for(const c of masks){assert.ok(c.valid,JSON.stringify(c));if(c.mask&16)assert.ok(c.arrows.includes('mask-gift-button'),JSON.stringify(c));}
  await page.evaluate(()=>{fixture.end();fixture.begin(99)});await page.locator('#mask-gift-button').click();
  assert.ok(await page.evaluate(()=>fixture.log.includes('mask')));assert.equal(await page.locator('.entry-drawing-gift-arrow').count(),0);
  // The V488 central placement warning is a real modal; outside taps must
  // dismiss it without activating the game or requiring the tiny close button.
  for(const locale of ['zh-Hant','en']){
   await page.evaluate(locale=>fixture.showCentralArtworkNotice(locale),locale);
   const warning=page.locator('#central-artwork-notice');await warning.waitFor({state:'visible'});
   assert.match(await warning.textContent(),locale==='en'?/respawn area/:/玩家重生/);
   await page.mouse.click(3,3);assert.equal(await warning.isVisible(),false);
   await page.evaluate(locale=>fixture.showCentralArtworkNotice(locale),locale);
   await warning.locator('p').click();assert.equal(await warning.isVisible(),false);
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('V487_SCROLL_FRAMES_OK animated shared frame, bilingual icons, close disposal, all 31 gift combinations, blue gift acknowledgement, central artwork warning inside/outside close');
}finally{await browser.close();}
