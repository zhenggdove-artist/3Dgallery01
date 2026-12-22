import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/wing-atelier.css"><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body class="panel-wing-painter"><div id="panel"><div id="panel-content"></div></div><script type="module">import {mountWingPainter} from "/src/gm-wing-painter.js";import {openPaperEditor} from "/src/paper-editor.js";import {setUiLanguage,initUiLanguage,drawingUiMessage} from "/src/ui-language.js";window.fixture={openWing:(locale,gm)=>{setUiLanguage(locale);initUiLanguage();window.ui={isGM:()=>gm,world:{profile:{wingDesignCredits:1,key:"locale-test"}},panel:document.querySelector("#panel"),content:document.querySelector("#panel-content"),emit(){}};mountWingPainter(ui,{personal:!gm});},openPaper:(locale,boss)=>{setUiLanguage(locale);openPaperEditor({ui:{world:{profile:{key:"locale-test"}},closePanel(){},toast(){}},sendAction:async()=>({}),redeem:true,boss});},drawingUiMessage};window.ready=true;</script>';
export async function verifyDrawingLanguage(browser,base='http://127.0.0.1:8000'){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 try{
  await page.route(base+'/v468-language-fixture',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto(base+'/v468-language-fixture');await page.waitForFunction(()=>window.ready);
  async function language(root,locale){
   const pieces=await page.locator(root).evaluate(el=>{
    const copy=el.cloneNode(true);copy.querySelectorAll('style,script,svg,canvas').forEach(n=>n.remove());
    return [copy.textContent,...[copy,...copy.querySelectorAll('*')].flatMap(n=>['aria-label','title','placeholder'].map(a=>n.getAttribute(a)||''))].join(' ');
   });
   if(locale==='en')assert.doesNotMatch(pieces,/\p{Script=Han}/u);
   else assert.doesNotMatch(pieces.replace(/\b(?:AI|GM|BOSS|LV|MB|px)\b|(?<=\d)px\b/gi,''),/[A-Za-z]{2,}/);
  }
  for(const locale of ['en','zh-Hant']){
   for(const gm of [false,true]){
    await page.evaluate(([locale,gm])=>fixture.openWing(locale,gm),[locale,gm]);
    await language('.wing-painter',locale);
    await page.locator('[data-wing-side="right"]').click();
    await language('.wing-painter',locale);
    await page.locator('[data-wing-publish]').click();
    await language('.wing-painter',locale);
    assert.match(await page.locator('[data-wing-status]').textContent(),locale==='en'?/Name your wings/:/請先命名/);
    await page.evaluate(()=>ui.disposeWingPainter());
   }
   for(const boss of [false,true]){
    await page.evaluate(([locale,boss])=>fixture.openPaper(locale,boss),[locale,boss]);
    await language('#paper-editor',locale);
    await page.locator('[data-type]').selectOption({index:1});
    for(const tab of [2,4,3,1,0]){
     await page.locator('[data-tab="'+tab+'"]').click();
     await language('#paper-editor',locale);
    }
    if(!boss){
     await page.locator('[data-wild]').check();await language('#paper-editor',locale);
     assert.match(await page.locator('[data-save]').textContent(),locale==='en'?/wild monster/:/野生怪物/);
    }
    await page.locator('[data-save]').click();
    assert.match(await page.locator('[data-status]').textContent(),locale==='en'?/Name your monster/:/請先為怪物取名/);
    await language('#paper-editor',locale);
    await page.locator('[data-close]').click();
    await page.locator('#paper-editor').waitFor({state:'detached'});
   }
   const error=await page.evaluate(()=>fixture.drawingUiMessage('No monster scroll available'));
   assert.equal(error,locale==='en'?'No monster scroll available':'沒有可用的怪物繪製卷');
  }
  console.log('V468_DRAWING_LANGUAGE_OK: both locales, wing/GM wing/guardian/BOSS, dynamic sections, name validation and error receipts.');
 }finally{await page.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{await verifyDrawingLanguage(browser,process.env.TEMPLE_SITE||'http://127.0.0.1:8000');}finally{await browser.close();}
}
