import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium,webkit} from 'playwright';
import {monsterDrawingReviewsApi} from '../cloudflare/entry-settings.js';
const root=new URL('../',import.meta.url),origin='http://review.test';
const safari=process.env.REVIEW_ENGINE==='webkit';
const browser=safari?await webkit.launch({headless:true}):await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
let world={profiles:{gm:{admin:true},regular:{admin:false}}},posted=[];
const room={readWorld:()=>world,world:()=>world,consumeRate:()=>true,save:w=>{world=JSON.parse(JSON.stringify(w));}};
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fidelity-ui.css"><body><aside id="panel"><main id="panel-content"></main></aside><script type="module">
import {bindEntrySettings} from '/src/entry-presentation.js';import {setUiLanguage} from '/src/ui-language.js';
setUiLanguage('zh-Hant');window.admin=true;const ui=new EventTarget();Object.assign(ui,{content:document.querySelector('#panel-content'),panelName:'monster-drawing-reviews-gm',self:{},isGM(){return window.admin;},openPanel(name){this.panelName=name;if(name==='monster-drawing-reviews-gm')this.dispatchEvent(new Event('monster-drawing-reviews-gm-open'));else this.content.replaceChildren();}});
const network={async request(path,{method='GET',body}={}){const r=await fetch(path,{method,headers:{'Content-Type':'application/json',Authorization:window.admin?'Bearer gm':'Bearer regular'},...(method==='POST'?{body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw Error(d.error);return d;}};
bindEntrySettings(ui,network);window.openReviews=()=>ui.openPanel('monster-drawing-reviews-gm');window.leaveReviews=()=>ui.openPanel('gm');window.openReviews();window.ready=true;</script>`;
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route(origin+'/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:html});
  if(path==='/api/gm/monster-drawing-reviews'){
   const method=req.method(),body=req.postData();if(method==='POST')posted.push(JSON.parse(body));
   const r=await monsterDrawingReviewsApi(room,new Request(req.url(),{method,...(method==='POST'?{body}:{})}),{profile_key:req.headers().authorization?.endsWith('gm')?'gm':'regular'});
   return route.fulfill({status:r.status,contentType:'application/json',body:await r.text()});
  }
  if(!path.startsWith('/src/')&&!path.endsWith('.css'))return route.abort();
  try{return route.fulfill({contentType:path.endsWith('.css')?'text/css':'application/javascript',body:await readFile(new URL(path.slice(1),root),'utf8')});}catch{return route.abort();}
 });
 await page.goto(origin+'/');await page.waitForFunction(()=>window.ready===true);
 const form=page.locator('[data-monster-review-form]'),tier=form.locator('select[name=tier]'),zh=form.locator('[name=zh]'),en=form.locator('[name=en]'),add=form.locator('[type=submit]'),status=form.locator('[data-review-status]');
 await page.waitForFunction(()=>document.querySelector('[data-monster-review-form] [type=submit]')?.disabled===false);
 const level=page.locator('[data-drawing-max-level]'),saveLevel=page.locator('[data-level-save]');
 assert.equal(await level.inputValue(),'100');await level.fill('250');await saveLevel.tap();
 await page.waitForFunction(()=>document.querySelector('[data-level-status]')?.textContent==='已儲存等級上限：250');
 assert.equal(world.monsterDrawingLevelCap,250);assert.deepEqual(posted.shift(),{action:'set-level-cap',maxLevel:250});
 await page.evaluate(()=>{leaveReviews();openReviews();});await page.waitForFunction(()=>document.querySelector('[data-level-save]')?.disabled===false);
 assert.equal(await level.inputValue(),'250');
 assert.equal(await tier.locator('option').count(),5);await tier.selectOption('20-39');
 await zh.fill('<b>真的很弱。</b>');await en.fill('<img src=x onerror=alert(1)> An unfinished sketch.');
 await add.tap();await page.waitForFunction(()=>document.querySelector('[data-review-status]')?.textContent==='已新增全服評語');
 assert.deepEqual(posted[0],{action:'add',tier:'20-39',zh:'<b>真的很弱。</b>',en:'<img src=x onerror=alert(1)> An unfinished sketch.'});
 assert.equal(await form.locator('[data-review-list] img').count(),0);assert.equal(await form.locator('[data-review-list] b').count(),0);
 assert.match(await form.locator('[data-review-list]').innerText(),/<b>真的很弱。<\/b>/);
 await page.evaluate(()=>{leaveReviews();openReviews();});await page.waitForFunction(()=>document.querySelector('[data-review-list]')?.textContent.includes('真的很弱'));
 await form.getByRole('button',{name:'移除（不影響已評分怪物）'}).tap();
 await page.waitForFunction(()=>document.querySelector('[data-review-status]')?.textContent==='已移除評語');
 assert.equal(world.monsterDrawingReviews.length,0);
 await page.evaluate(()=>{leaveReviews();admin=false;openReviews();});
 assert.equal(await form.count(),0);assert.deepEqual(errors,[]);
 console.log('V474_GM_MONSTER_REVIEWS_BROWSER_OK',safari?'webkit':'chromium');
}finally{await browser.close();}
