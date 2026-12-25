import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {validateReviewImage} from '../cloudflare/ai-art-review.js';
const base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/wing-atelier.css"><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body class="panel-wing-painter"><div id="panel"><div id="panel-content"></div></div><script type="module">
import {mountWingPainter} from '/src/gm-wing-painter.js';import {mountMaskPainter} from '/src/mask-painter.js';import {openPaperEditor} from '/src/paper-editor.js';import {setUiLanguage} from '/src/ui-language.js';
window.uploads=0;window.actions=[];window.emits=[];window.reviews=[];
window.fixture={
 open(kind,locale){setUiLanguage(locale);window.ui={isGM:()=>false,world:{profile:{wingDesignCredits:1,key:'drawing-validation'}},panel:document.querySelector('#panel'),content:document.querySelector('#panel-content'),emit(...args){emits.push(args[0]);},closePanel(){},toast(){}};
  if(kind==='wing')mountWingPainter(ui,{personal:true});
  else if(kind==='mask')mountMaskPainter(ui);
  else openPaperEditor({ui,network:{request:async(path,options)=>{reviews.push({path,...options});return {source:'local',reason:'disabled'};}},redeem:true,boss:kind==='boss',sendAction:async(action,data)=>{actions.push({action,data});return {level:1};}});
 },
 closePanel(){ui.disposeWingPainter?.();ui.content.innerHTML='';}
};window.ready=true;</script>`;
try{
 for(const locale of ['zh-Hant','en']){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(base+'/drawing-validation-fixture',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:html}));
  await page.route(base+'/src/media-ui.js',route=>route.fulfill({contentType:'application/javascript',body:'export async function uploadEncodedMedia(_network,blob){window.uploads++;return {type:blob.type,id:"00000000-0000-4000-8000-000000000010"};}'}));
  // Isolated test fixtures use the real editor code and native canvas, with the media transport stubbed.
  await page.route(base+'/src/bag-view.js',route=>route.fulfill({contentType:'application/javascript',body:'export const monsterIcon="MONSTER";'}));
  await page.goto(base+'/drawing-validation-fixture');await page.waitForFunction(()=>window.ready);
  const validate=async(name,save)=>{
   const field=page.locator(name);
   await field.fill('  ');await page.locator(save).click();
   assert.equal(await field.getAttribute('aria-invalid'),'true');
   assert.equal(await field.evaluate(el=>document.activeElement===el),true);
   assert.equal(await field.evaluate(el=>getComputedStyle(el).animationName),'drawing-name-required');
   assert.equal(await field.evaluate(el=>getComputedStyle(el).animationIterationCount),'3');
   await field.fill(' Moon moth ');
   assert.equal(await field.getAttribute('aria-invalid'),null);
   assert.equal(await field.evaluate(el=>el.classList.contains('drawing-name-flash')),false);
   assert.equal(await page.evaluate(()=>uploads+actions.length+reviews.length+emits.filter(e=>e==='wing-publish-request'||e==='mask-save-request').length),0);
  };
  for(const [kind,name,save] of [['wing','[data-wing-field=name]','[data-wing-publish]'],['mask','[data-mask-name]','[data-mask-save]'],['boss','[data-name]','[data-save]'],['guardian','[data-name]','[data-save]']]){
   await page.evaluate(args=>fixture.open(...args),[kind,locale]);
   await validate(name,save);
   assert.equal(await page.locator('[data-ai-review-consent]').count(),0);
   assert.equal(await page.locator('[data-review-disclosure]').count(),1);
   assert.match(await page.locator('[data-review-disclosure]').textContent(),locale==='en'?/Cloudflare/:/外部雲端服務/);
   if(kind==='boss'||kind==='guardian'){
    const close=page.locator('#paper-editor [data-close]');
    assert.equal(await close.textContent(),'×');assert.equal(await close.getAttribute('aria-label'),locale==='en'?'Close':'關閉');
    assert.ok(await close.evaluate(b=>{const r=b.getBoundingClientRect(),title=b.closest('[data-titlebar]').getBoundingClientRect(),scroll=document.querySelector('#paper-editor [data-scroll]').getBoundingClientRect();return title.right-r.right<=2&&r.top>=title.top&&r.bottom<=scroll.top&&r.width===28&&r.height===28;}),'X is top-right and outside scrolling content');
   }
   if(kind==='wing'||kind==='mask')await page.evaluate(()=>fixture.closePanel());
   else if(kind==='boss'){assert.equal(await page.locator('[data-wild]').count(),0);await page.locator('[data-close]').click();await page.locator('#paper-editor').waitFor({state:'detached'});}
  }
  const canvas=page.locator('#paper-editor canvas[data-sheet]');
  await canvas.evaluate(c=>{
   c.setPointerCapture=()=>{};const r=c.getBoundingClientRect();
   const emit=(type,x,y)=>c.dispatchEvent(new PointerEvent(type,{pointerId:1,pointerType:'pen',bubbles:true,clientX:r.left+x*r.width,clientY:r.top+y*r.height}));
   emit('pointerdown',.22,.22);for(let i=0;i<=30;i++)emit('pointermove',.22+i*.018,.22+i*.018);emit('pointerup',.76,.76);
  });
  await page.evaluate(()=>new Promise(requestAnimationFrame));
  const hash=()=>canvas.evaluate(c=>Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data).reduce((n,v)=>Math.imul(n^v,16777619),2166136261));
  const before=await hash();
  await page.locator('[data-wild]').check();await page.locator('[data-save]').click();
  const confirmation=page.locator('#wild-monster-release-confirm');
  assert.equal(await confirmation.isVisible(),true);
  assert.match(await confirmation.textContent(),locale==='en'?/will not enter your bag/:/不會作為守護怪物進入你的背包/);
  assert.equal(await page.evaluate(()=>uploads+actions.length+reviews.length+emits.filter(e=>e==='wing-publish-request'||e==='mask-save-request').length),0);
  await confirmation.locator('[data-wild-release-cancel]').click();
  await confirmation.waitFor({state:'detached'});
  assert.equal(await page.locator('[data-wild]').isChecked(),true);
  assert.equal(await hash(),before);assert.equal(await page.evaluate(()=>uploads+actions.length+reviews.length+emits.filter(e=>e==='wing-publish-request'||e==='mask-save-request').length),0);
  // Repeat with Escape, then final explicit accept.
  await page.locator('[data-save]').click();await page.keyboard.press('Escape');await confirmation.waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>uploads+actions.length+reviews.length+emits.filter(e=>e==='wing-publish-request'||e==='mask-save-request').length),0);
  await page.locator('[data-save]').click();
  await confirmation.locator('[data-wild-release-confirm]').click();
  await page.waitForFunction(()=>actions.length===1);
  assert.equal(await page.evaluate(()=>actions[0].action),'redeem-monster-scroll');
  assert.equal(await page.evaluate(()=>actions[0].data.paper.wild),true);
  assert.equal(await page.evaluate(()=>actions[0].data.paper.name),'Moon moth');
  assert.equal(await page.evaluate(()=>uploads),1);
  const review=await page.evaluate(()=>reviews);
  assert.equal(review.length,1);assert.equal(review[0].path,'/api/drawing-review');assert.equal(review[0].body.kind,'monster');
  assert.equal(review[0].body.consent,true);assert.ok(validateReviewImage(review[0].body.image));
  assert.equal(review[0].body.requestId,await page.evaluate(()=>actions[0].data.requestId));
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('DRAWING_SUBMISSION_VALIDATION_BROWSER_OK');
}finally{await browser.close();}
