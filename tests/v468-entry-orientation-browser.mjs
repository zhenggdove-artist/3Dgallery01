import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const desktop='72b70c79-909f-48be-9459-11d94c2cf592',mobile='e6dbe66d-cede-4c13-80ec-8b24a99e09af';
const custom='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const html='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/fidelity-ui.css"><div id="loading"><section class="loading-window"></section></div><div id="entry"></div><script type="module">import {applyEntryPresentation} from "/src/entry-presentation.js";window.fixture=(desktop,mobile,revision)=>applyEntryPresentation({revision,loadingBackground:{desktop,mobile},loadingSize:{desktop:{width:480,height:0},mobile:{width:300,height:0}}},location.origin);window.ready=true;</script>';
export async function verifyEntryOrientation(browser,base='http://127.0.0.1:8000'){
 async function make(touch,w,h){
  const page=await browser.newPage({viewport:{width:w,height:h},isMobile:touch,hasTouch:touch});
  await page.route(base+'/v468-entry-fixture',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto(base+'/v468-entry-fixture');await page.waitForFunction(()=>window.ready);
  await page.evaluate(([d,m])=>window.fixture(d,m,1),[desktop,mobile]);
  return page;
 }
 async function check(page,kind,size,windowWidth){
  const result=await page.evaluate(()=>({coarse:matchMedia('(pointer:coarse)').matches,styles:['loading','entry'].map(id=>{const s=getComputedStyle(document.getElementById(id));return [s.backgroundImage,s.backgroundSize];}),width:getComputedStyle(document.querySelector('#loading .loading-window')).width}));
  for(const [url,fit] of result.styles){
   assert.ok(url.includes(kind),JSON.stringify(result));
   assert.equal(fit,size);
  }
  if(windowWidth)assert.equal(result.width,windowWidth+'px');
 }
 const tablet=await make(true,1180,820);
 try{
  assert.equal(await tablet.evaluate(()=>matchMedia('(pointer:coarse)').matches),true);
  await check(tablet,'savage-debris-loading-desktop-20270301.jpg','contain',300);
  await tablet.setViewportSize({width:820,height:1180});
  await check(tablet,'savage-debris-loading-mobile-20270301.jpg','contain',300);
  await tablet.setViewportSize({width:1180,height:820});
  await check(tablet,'savage-debris-loading-desktop-20270301.jpg','contain',300);
  await tablet.evaluate(([d,m])=>window.fixture(d,m,2),[custom,mobile]);
  await check(tablet,custom,'cover',300);
  await tablet.setViewportSize({width:820,height:1180});
  await check(tablet,'savage-debris-loading-mobile-20270301.jpg','contain',300);
 }finally{await tablet.close();}
 const phone=await make(true,390,844);
 try{await check(phone,'savage-debris-loading-mobile-20270301.jpg','contain',300);
  await phone.setViewportSize({width:844,height:390});
  await check(phone,'savage-debris-loading-desktop-20270301.jpg','contain',300);
 }finally{await phone.close();}
 const computer=await make(false,1440,900);
 try{await check(computer,'savage-debris-loading-desktop-20270301.jpg','cover',480);}finally{await computer.close();}
 console.log('V468_ENTRY_ORIENTATION_OK: landscape tablet, portrait tablet, rotation, phone, computer, custom GM cover and unchanged window dimensions.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{await verifyEntryOrientation(browser,process.env.TEMPLE_SITE||'http://127.0.0.1:8000');}finally{await browser.close();}
}
