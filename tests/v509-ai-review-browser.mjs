import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {validateReviewImage} from '../cloudflare/ai-art-review.js';
const site=process.env.TEMPLE_TEST_SITE||'http://127.0.0.1:8000';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try{
 for(const [width,height,language] of [[320,568,'zh-Hant'],[1280,720,'en']]){
  const page=await browser.newPage({viewport:{width,height}});
  await page.route(site+'/',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><main id="gm"></main>'}));
  await page.goto(site+'/');
  const thumb=await page.evaluate(async language=>{
   localStorage.setItem('temple-ui-language-v1',language);
   const m=await import('/src/ai-art-review-client.js');
   const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle='#df283a';ctx.fillRect(20,20,420,160);
   window.calls=[];let enabled=false;const state=()=>({enabled,available:true,used:0,limit:80});
   window.net={request:async(path,options={})=>{calls.push({path,...options});if(options.body?.action==='enable')enabled=true;if(options.body?.kind)return {...state(),source:'ai',score:91,zh:'構圖相當漂亮，明確的線條讓空間有了節奏。',en:'A compelling composition with a decisive rhythm of lines.'};return state();}};
   m.mountGmAiReview({},net,document.querySelector('#gm'),()=>true);
   window.review=m.requestDrawingReview;
   const ui={world:{profile:{key:'artist-1'}}},other={world:{profile:{key:'artist-2'}}};
   const host=document.createElement('div');host.innerHTML=m.reviewPrivacyMarkup(language==='en',ui);
   const notice=host.querySelector('[data-review-disclosure]');if(!notice||host.querySelector('input')||!notice.textContent.includes(language==='en'?'Cloudflare':'雲端服務'))throw Error('Missing privacy disclosure or unexpected checkbox');
   if(m.reviewPrivacyMarkup(language==='en',ui)==='')throw Error('Disclosure disappeared before submission');
   const thumb=m.submittedReviewThumbnail(ui,c);
   if(m.reviewPrivacyMarkup(language==='en',ui)!=='')throw Error('Disclosure should be one-time');
   if(m.reviewPrivacyMarkup(language==='en',other)==='')throw Error('Disclosure must be shown to new player');
   const expected=language==='en'?'System rating: 91 / 100':'系統評分：91 / 100';
   for(const source of ['ai','local'])if(m.reviewScoreLabel({drawingScore:91,drawingComment:{source}},language==='en')!==expected)throw Error('Ordinary player-facing system rating must not reveal scoring route');
   return thumb;
  },language);
  assert.ok(validateReviewImage(thumb),'actual browser JPEG matches server validator');
  // Legal documents remain readable/copyable, but no consent tap or
  // document control can navigate to GitHub or open another browser tab.
  const beforeUrl=page.url(),popups=[];
  page.on('popup',popup=>popups.push(popup));
  assert.equal(await page.locator('#gm a[target],#gm a[href]').count(),0);
  assert.equal(await page.locator('[data-license]').isChecked(),false);
  await page.locator('[data-license-documents] summary').click();
  assert.equal(await page.locator('[data-license]').isChecked(),false);
  assert.match(await page.locator('[data-license-url]').inputValue(),/github\.com\/meta-llama\/llama-models\/blob\/main\/models\/llama3_2\/LICENSE$/);
  assert.match(await page.locator('[data-use-policy-url]').inputValue(),/USE_POLICY\.md$/);
  for(const kind of ['license','policy']){
   await page.locator('[data-license-copy="'+kind+'"]').click();
   await page.waitForFunction(()=>!!document.querySelector('[data-license-status]').textContent);
  }
  assert.equal(page.url(),beforeUrl);
  assert.equal(popups.length,0);
  assert.equal(await page.locator('[data-license]').isChecked(),false);
  assert.equal(await page.evaluate(()=>calls.length),1,'legal document controls make no network API requests');
  const enable=page.locator('[data-ai-enable]');await enable.click();assert.equal(await page.evaluate(()=>calls.length),1,'licence must be accepted explicitly');
  await page.locator('[data-license]').check();await enable.click();await page.waitForFunction(()=>calls.length===2);
  assert.equal(await page.evaluate(()=>calls[1].body.acceptMetaLicense),true);
  await page.locator('[data-ai-file]').setInputFiles({name:'drawing.jpg',mimeType:'image/jpeg',buffer:Buffer.from(thumb.slice(23),'base64')});
  await page.locator('[data-ai-test]').click();await page.waitForFunction(()=>document.querySelector('[data-ai-result]').textContent.includes('91/100'));
  assert.ok((await page.locator('[data-ai-result]').textContent()).includes('A compelling composition'));
  assert.equal(await page.evaluate(()=>calls[2].path),'/api/gm/drawing-review');
  assert.equal(await page.evaluate(()=>calls[2].body.consent),true);
  await page.evaluate(thumb=>review(net,{kind:'mask',value:{name:'demo'},requestId:crypto.randomUUID(),image:thumb,consent:false}),thumb);
  assert.equal(await page.evaluate(()=>calls.length),3,'no consent => no review request');
  await page.evaluate(thumb=>review(net,{kind:'mask',value:{name:'demo'},requestId:crypto.randomUUID(),image:thumb,consent:true}),thumb);
  assert.equal(await page.evaluate(()=>calls[3].path),'/api/drawing-review');
  await page.close();
 }
}finally{await browser.close();}
