import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium,webkit} from 'playwright';
const root=new URL('../',import.meta.url),origin='http://paper-entry.test';
const safari=process.env.PAPER_ENGINE==='webkit';
const browser=safari?await webkit.launch({headless:true}):await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
const release='fixture-v475';
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><aside id="panel"><div id="panel-content"></div></aside>
<script type="importmap">${JSON.stringify({imports:{three:'/vendor/three/build/three.module.js','three/addons/':'/vendor/three/examples/jsm/','/src/paper-editor-entry.js':'/src/paper-editor-entry.js?temple-release='+release,'/src/paper-editor.js':'/src/paper-editor.js?temple-release='+release}})}</script>
<script type="module">
import {TempleUI} from '/src/ui.js';
import {renderOriginalBag} from '/src/bag-view.js';
import {bindPaperEditorEntry} from '/src/paper-editor-entry.js';
import {setUiLanguage,uiLanguage} from '/src/ui-language.js';
setUiLanguage('zh-Hant');
window.marks=[];window.focus=[];window.messages=[];window.purchases=[];
const profile={key:'test-player',inventory:[],inventoryInstances:[],equipment:{},guards:[],monsterScrolls:2,bossScrolls:1};
const ui=new EventTarget();
Object.assign(ui,{world:{profile},self:{key:profile.key},content:document.getElementById('panel-content'),bagCategory:'all',panelName:'bag',isGM:()=>false,
 emit:TempleUI.prototype.emit,closePanel(){this.panelName=null;},toast(m){messages.push(m);}});
ui.addEventListener('paper-editor-focus',e=>focus.push(e.detail.open));
ui.content.addEventListener('click',event=>TempleUI.prototype.panelClick.call(ui,event));
bindPaperEditorEntry(ui,{canOpen:({boss,redeem})=>!!(redeem&&profile[boss?'bossScrolls':'monsterScrolls']),options:()=>({ui,sendAction(...x){purchases.push(x);throw Error('No transaction allowed in entry test');}}),language:uiLanguage,mark:(...m)=>marks.push(m)});
renderOriginalBag(ui,profile);
window.ui=ui;window.realGetContext=HTMLCanvasElement.prototype.getContext;window.ready=true;
</script>`;
async function exercise(mode){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route(origin+'/**',async route=>{
  const url=new URL(route.request().url()),path=url.pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:html});
  if(path==='/src/paper-editor.js'){
   requests.push(url.search);
   if(mode==='import'&&requests.length===1)return route.fulfill({status:503,contentType:'text/plain',body:'temporary module fetch failure'});
  }
  if(!path.startsWith('/src/')&&!path.startsWith('/vendor/')&&!path.startsWith('/assets/'))return route.abort();
  try{return route.fulfill({contentType:path.endsWith('.js')?'application/javascript':path.endsWith('.svg')?'image/svg+xml':'application/octet-stream',body:await readFile(new URL(path.slice(1),root))});}catch{return route.abort();}
 });
 await page.goto(origin+'/');await page.waitForFunction(()=>window.ready);
 const scroll=page.locator('[data-monster-scroll]'),boss=page.locator('[data-boss-scroll]'),dlg=page.locator('#paper-editor');
 assert.equal(await scroll.count(),1);assert.equal(await boss.count(),1);
 if(mode==='canvas'){
  // Allow two real surfaces, then simulate the actual canvas pressure result:
  // a new Canvas2D context request returns null. This uses the same real
  // editor and stock Bag click event; no fake rendering or spend occurs.
  await page.evaluate(()=>{
   window.openCanvases=[];let count=0;
   HTMLCanvasElement.prototype.getContext=function(type,...args){
    if(ui.paperEditorActive&&type==='2d'&&this.width===256&&this.height===256){
     openCanvases.push(this);if(++count===3)return null;
    }
    return realGetContext.call(this,type,...args);
   };
  });
  await scroll.tap();
  await page.waitForFunction(()=>marks.some(m=>m[0]==='paper-entry-failed'));
  assert.equal(await dlg.count(),0,'failed initialization must not leave a stale invisible modal');
  assert.deepEqual(await page.evaluate(()=>focus),[true,false],'foreground suspension must recover');
  assert.equal(await page.evaluate(()=>ui.paperEditorActive),false);
  assert.ok(await page.evaluate(()=>openCanvases.length===3&&openCanvases.every(c=>!c.width&&!c.height)),'every partial Canvas2D backing store released');
  assert.match(await page.evaluate(()=>messages.at(-1)),/資源暫時不足/);
  await page.evaluate(()=>{HTMLCanvasElement.prototype.getContext=realGetContext;});
 }
 await scroll.tap();await dlg.waitFor({state:'visible'});
 if(mode==='import'){
  assert.deepEqual(requests,['?temple-release='+release,'?temple-release='+release+'&paper-retry=1']);
  assert.ok(await page.evaluate(()=>marks.some(m=>m[0]==='paper-module-failed'&&m[1]===0)));
 }
 assert.ok(await page.evaluate(()=>ui.paperEditorActive&&marks.some(m=>m[0]==='paper-editor-ready')));
 // A real stroke through the editor's actual event handlers and compositor.
 await dlg.locator('[data-tab="3"]').tap();
 await page.evaluate(()=>{
  const c=document.querySelector('#paper-editor [data-sheet]'),r=c.getBoundingClientRect();
  const event=(type,x,y)=>c.dispatchEvent(new PointerEvent(type,{pointerId:7,pointerType:'pen',clientX:r.left+r.width*x/256,clientY:r.top+r.height*y/256,bubbles:true}));
  event('pointerdown',40,40);event('pointermove',180,180);event('pointerup',180,180);
 });
 await page.waitForFunction(()=>document.querySelector('#paper-editor [data-sheet]').getContext('2d').getImageData(100,100,1,1).data[3]>0);
 await dlg.locator('[data-close]').tap();await dlg.waitFor({state:'detached'});
 assert.equal(await page.evaluate(()=>ui.paperEditorActive),false);
 await boss.tap();await dlg.waitFor({state:'visible'});
 assert.match(await dlg.locator('[data-save]').innerText(),/BOSS/);
 await dlg.locator('[data-close]').tap();await dlg.waitFor({state:'detached'});
 await scroll.tap();await dlg.waitFor({state:'visible'});
 assert.ok(await page.evaluate(()=>document.querySelector('#paper-editor [data-sheet]').getContext('2d').getImageData(100,100,1,1).data[3]>0),'draft remains after BOSS editor and reopening');
 // A close during WebKit resource pressure can fail to read the draft. It
 // must still unlock the foreground and not remove a real scroll.
 await page.evaluate(()=>{
  window.savedRead=CanvasRenderingContext2D.prototype.getImageData;
  document.querySelector('#paper-editor [data-name]').dispatchEvent(new Event('input',{bubbles:true}));
  CanvasRenderingContext2D.prototype.getImageData=function(){throw Error('simulated readback failure');};
 });
 await dlg.locator('[data-close]').tap();await dlg.waitFor({state:'detached'});
 assert.equal(await page.evaluate(()=>ui.paperEditorActive),false);
 await page.evaluate(()=>{CanvasRenderingContext2D.prototype.getImageData=savedRead;});
 await scroll.tap();await dlg.waitFor({state:'visible'});await dlg.locator('[data-close]').tap();await dlg.waitFor({state:'detached'});
 assert.deepEqual(await page.evaluate(()=>purchases),[],'only opening editor must never spend a scroll');
 assert.equal(await page.evaluate(()=>ui.world.profile.monsterScrolls),2);
 assert.equal(await page.evaluate(()=>ui.world.profile.bossScrolls),1);
 assert.deepEqual(errors,[]);
 assert.equal(requests.length,mode==='import'?2:1,'loaded editor reused across every mode and reopening');
 await page.close();console.log('V475_PAPER_ENTRY_BROWSER_OK',safari?'webkit':'chromium',mode);
}
try{await exercise('import');await exercise('canvas');}finally{await browser.close();}
