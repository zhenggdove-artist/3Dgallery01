import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const root=new URL('../',import.meta.url);
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const [lang,boss] of [['zh-Hant',false],['en',true]]){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><script>localStorage.setItem("temple-ui-language-v1",'+JSON.stringify(lang)+')</script><script type="module">import {openPaperEditor} from "/src/paper-editor.js";const ui={world:{profile:{key:"worm-test"}},closePanel(){},toast(){}};window.openDrawing=()=>openPaperEditor({ui,sendAction:async(action,data)=>{window.submission={action,data};return {guardSummoned:true,level:1};},redeem:true,boss:'+boss+'});openDrawing();window.ready=true;</script>';
  await page.route('http://worm.test/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/')return route.fulfill({contentType:'text/html',body:html});
   if(path==='/src/bag-view.js')return route.fulfill({contentType:'application/javascript',body:'export const monsterIcon="MONSTER";'});
   if(path==='/src/media-ui.js')return route.fulfill({contentType:'application/javascript',body:'export async function uploadEncodedMedia(_network,blob){return {type:blob.type,id:"00000000-0000-4000-8000-000000000010"};}'});
   if(!path.startsWith('/src/'))return route.abort();
   return route.fulfill({contentType:'application/javascript',body:await readFile(new URL(path.substring(1),root),'utf8')});
  });
  await page.goto('http://worm.test/');await page.waitForFunction(()=>window.ready);
  const dlg=page.locator('#paper-editor'),select=dlg.locator('[data-type]');
  assert.equal(await select.locator('option').count(),3);
  assert.match(await select.locator('option').nth(2).textContent(),lang==='en'?/Wriggling/:/蠕動/);
  await select.selectOption({index:2});
  await dlg.locator('[data-tab="2"]').click();
  assert.match(await dlg.locator('[data-help]').innerText(),lang==='en'?/Body 6/:/身體 6/);
  assert.match(await dlg.locator('[data-head-guide]').innerText(),lang==='en'?/right/:/右側/);
  await dlg.locator('[data-flip="x"]').click();
  assert.match(await dlg.locator('[data-head-guide]').innerText(),lang==='en'?/left/:/左側/);
  await dlg.locator('[data-tab="0"]').click();
  await dlg.locator('[data-color]').fill('#ffdb52');
  // Send a real pointer stroke through the actual canvas input path.
  await page.evaluate(async()=>{
   const c=document.querySelector('#paper-editor [data-sheet]'),r=c.getBoundingClientRect();
   c.setPointerCapture=()=>{};
   const fire=(type,x,y)=>c.dispatchEvent(new PointerEvent(type,{clientX:r.left+r.width*x/256,clientY:r.top+r.height*y/256,pointerId:3,pointerType:'pen',bubbles:true}));
   fire('pointerdown',30,130);fire('pointermove',100,130);fire('pointermove',175,135);fire('pointerup',218,130);
   await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
  });
  assert.deepEqual(await dlg.locator('[data-sheet]').evaluate(c=>[...c.getContext('2d').getImageData(100,130,1,1).data]),[255,219,82,255],'base-only paint survives without outline');
  await dlg.locator('[data-name]').fill('Crawl');
  await dlg.locator('[data-close]').click();
  await dlg.waitFor({state:'detached'});
  await page.evaluate(()=>window.openDrawing());
  assert.equal(await select.evaluate(el=>el.selectedIndex),2);
  assert.match(await dlg.locator('[data-head-guide]').innerText(),lang==='en'?/left/:/左側/);
  await dlg.locator('[data-save]').evaluate(el=>el.click());
  await page.waitForFunction(()=>window.submission!==undefined,{timeout:10000});
  const sent=await page.evaluate(()=>window.submission);
  assert.equal(sent.action,boss?'redeem-boss-scroll':'redeem-monster-scroll');
  assert.equal(sent.data.paper.worm,true);assert.equal(sent.data.paper.quad,true);
  assert.equal(sent.data.paper.pivots.length,32);assert.equal(sent.data.paper.bounds.length,64);
  assert.equal(parseInt(sent.data.paper.pivots.slice(4,6),16),41);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('verified real canvas worm skeleton draft, flip, save:',lang,boss?'BOSS':'guardian');
 }
}finally{await browser.close();}
