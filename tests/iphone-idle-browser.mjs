import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const engine=process.env.IDLE_ENGINE||'chromium',base='http://127.0.0.1:8000',wait=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<120;i++){try{if((await fetch(base)).ok&&(await fetch('http://127.0.0.1:8787/api/social-capabilities')).ok)break;}catch{}await wait(500);}
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage','--enable-webgl']});
try{
 const page=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const errors=[],crashes=[],navigations=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('crash',()=>crashes.push('crash'));
 page.on('framenavigated',f=>{if(f===page.mainFrame())navigations.push(f.url());});
 await page.addInitScript(()=>{Object.defineProperty(navigator,'platform',{value:'MacIntel'});Object.defineProperty(navigator,'maxTouchPoints',{value:5});localStorage.setItem('temple-backend-url','http://127.0.0.1:8787');window.idleContextEvents=[];for(const name of ['webglcontextlost','webglcontextrestored'])document.addEventListener(name,e=>{if(e.target?.id==='game')idleContextEvents.push(name);},true);});
 const started=Date.now();await page.goto(base+'/?iphoneDiag=1',{waitUntil:'domcontentloaded',timeout:120000});
 const snapshot=async(label)=>{const result=await page.evaluate(()=>({events:JSON.parse(window.templeIphoneDiag.snapshot('current')).session.events,ready:document.body.classList.contains('ready'),contexts:window.idleContextEvents,submission:window.templeRenderDiagnostics?.runtime().lastSuccessfulSubmissionAt||0}));console.log(engine+' '+label+' '+JSON.stringify(result));assert.deepEqual(crashes,[]);assert.deepEqual(errors,[]);assert.deepEqual(result.contexts,[]);assert.equal(navigations.length,1,'unexpected navigation/reload');return result;};
 await wait(Math.max(0,90000-(Date.now()-started)));await snapshot('navigation-90s');
 await page.waitForFunction(()=>document.body.classList.contains('ready')&&!!window.templeTest,null,{timeout:180000});
 await wait(90000);assert.equal((await snapshot('ready-90s')).ready,true);
 const gallery=()=>page.evaluate(()=>[templeTest.arena.artworks.size,templeTest.arena.pendingEntryImages.length]);
 // Current boot contract: all 13 built-in artworks are prepared before READY.
 assert.deepEqual(await gallery(),[13,0],'READY missing prepared built-in gallery');
 const locale=page.locator('#entry-language-toggle');
 assert.equal(await locale.evaluate(b=>{
  const card=b.closest('#entry .entry-zalgo-window'),r=b.getBoundingClientRect(),outer=card.getBoundingClientRect();
  const edge=parseFloat(getComputedStyle(card).getPropertyValue('--wanted-edge'))||18;
  const left=b.firstElementChild.getBoundingClientRect().left-r.left,right=r.right-b.lastElementChild.getBoundingClientRect().right;
  return b.parentElement.matches('.temple-win98-titlebar')&&r.height<=24&&r.top>=outer.top+edge-1&&r.right<=outer.right-edge+1
    &&r.width>=32&&r.width<=54&&left>=3&&right>=3&&left<=7&&right<=7&&Math.abs(left-right)<=1;
 }),true,'compact language selector must fit inside the frame, outside Zalgo bands');
 await page.waitForFunction(()=>document.getElementById('entry').lang==='zh-Hant'&&document.querySelector('#guest-form h2').textContent==='以訪客身分遊玩');
 assert.equal(await page.evaluate(()=>localStorage.getItem('temple-ui-language-v1')),null);
 assert.equal(await page.locator('.temple-entry-privacy [lang=zh-Hant]').isVisible(),true);
 assert.equal(await page.locator('.temple-entry-privacy [lang=en]').isVisible(),false);
 await locale.click();
 await page.waitForFunction(()=>document.getElementById('entry').lang==='en'&&document.querySelector('#guest-form h2').textContent==='Play as Guest');
 assert.equal(await page.evaluate(()=>localStorage.getItem('temple-ui-language-v1')),'en');
 assert.equal(await page.locator('.temple-entry-privacy [lang=en]').isVisible(),true);
 assert.equal(await page.locator('.temple-entry-privacy [lang=zh-Hant]').isVisible(),false);
 const tutorialLocale=engine==='webkit'?'zh-Hant':'en';
 if(tutorialLocale==='zh-Hant'){await locale.click();assert.equal(await page.evaluate(()=>localStorage.getItem('temple-ui-language-v1')),'zh-Hant');}
 await page.evaluate(()=>templeTest.ui.emit('join',{name:'IdleCI',color:'#43b59a',backendUrl:'http://127.0.0.1:8787'}));
 await page.locator('#starter-weapon-dialog [data-starter-weapon="tide-2"]').click({timeout:180000});
 await page.locator('#starter-weapon-confirm').click();
 await page.locator('#starter-weapon-dialog').waitFor({state:'hidden',timeout:30000});
 await page.waitForFunction(()=>window.templeRenderDiagnostics?.runtime().lastSuccessfulSubmissionAt>0&&templeTest.controller()?.enabled,null,{timeout:180000});
 assert.deepEqual(await gallery(),[13,0],'room missing gallery at first frame');
 // Leave the actual tutorial open for the 90-second stability test. Prove
 // the shared Wanted renderer advances while the world remains live.
 const guide=page.locator('#entry-drawing-guide'),edge=guide.locator('canvas.wanted-perimeter');
 await guide.waitFor({state:'visible',timeout:15000});
 assert.equal(await guide.getAttribute('lang'),tutorialLocale);
 assert.match(await guide.locator('p').textContent(),tutorialLocale==='en'?/Tap the green gift box/:/點選綠色禮物盒/);
 assert.ok((await guide.locator('p').textContent()).includes('\n'));
 const firstOffset=await edge.getAttribute('data-offset');
 await page.waitForFunction(prior=>{const c=document.querySelector('#entry-drawing-guide canvas.wanted-perimeter');return Number(c?.dataset.offset)>0&&c.dataset.offset!==prior;},firstOffset,{timeout:10000});
 const first=await snapshot('first-world-frame');await wait(90000);const last=await snapshot('room-90s');
 assert.ok(last.submission>first.submission+60000,'world submissions stopped advancing');
 await page.touchscreen.tap(8,8);
 await guide.waitFor({state:'hidden'});
 assert.deepEqual(await edge.evaluate(c=>[c.width,c.height]),[1,1],'dismissed guide retained its canvas backing store');
}finally{await browser.close();}
