import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium,webkit} from 'playwright';
const engine=process.argv[2]||'chromium',origin='http://rating.test',root=new URL('../',import.meta.url);
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/fidelity-ui.css"><link rel="stylesheet" href="/wing-atelier.css"><link rel="stylesheet" href="/wanted-list.css"><script type="module">
import {showDrawingReview} from '/src/paper-editor.js';
import {showMaskDrawingReview} from '/src/mask-painter.js';
import {showWingAiReview} from '/src/ai-art-review-client.js';
import {setUiLanguage} from '/src/ui-language.js';
const result={drawingScore:23,level:3,drawingComment:{source:'ai',zh:'測試評語',en:'Test critique'},savedWing:{bonuses:{hp:.92}}};
window.show=(kind,lang,source)=>{setUiLanguage(lang);({monster:showDrawingReview,boss:showDrawingReview,mask:showMaskDrawingReview,wing:showWingAiReview})[kind](source==='ai'?result:{...result,drawingComment:'plain'});};window.ready=true;
</script>`;
try{
 for(const [width,height,locale] of [[390,844,'zh-Hant'],[844,390,'en'],[1280,720,'en']]){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:2});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(origin+'/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/')return route.fulfill({contentType:'text/html',body:html});
   if(path==='/src/bag-view.js')return route.fulfill({contentType:'application/javascript',body:'export const monsterIcon="MONSTER";'});
   if(path==='/src/media-ui.js')return route.fulfill({contentType:'application/javascript',body:'export async function uploadEncodedMedia(){}'});
   try{return route.fulfill({contentType:path.endsWith('.css')?'text/css':'application/javascript',body:await readFile(new URL(path.slice(1),root),'utf8')});}catch{return route.abort();}
  });
  await page.goto(origin);await page.waitForFunction(()=>window.ready);
  for(const kind of ['monster','boss','mask','wing'])for(const source of ['ai','local']){
   await page.evaluate(([kind,locale,source])=>show(kind,locale,source),[kind,locale,source]);
   const dialog=page.locator('dialog.drawing-review-window[open]'),canvas=dialog.locator('canvas.wanted-perimeter');
   await canvas.waitFor();await page.waitForFunction(()=>Number(document.querySelector('dialog[open] canvas')?.dataset.offset)>2);
   const result=await canvas.evaluate(c=>{
    window.closedCanvas=c;const d=c.parentElement,b=d.getBoundingClientRect(),s=getComputedStyle(d),px=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const e=Math.round(parseFloat(s.getPropertyValue('--wanted-edge'))*c.width/d.clientWidth),count=(x1,y1,x2,y2)=>{let n=0;for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++)if(px[(y*c.width+x)*4+3])n++;return n;};
    return {blue:s.backgroundColor,offset:Number(c.dataset.offset),corners:[count(0,0,e,e),count(c.width-e,0,c.width,e),count(0,c.height-e,e,c.height),count(c.width-e,c.height-e,c.width,c.height)],inside:count(e+2,e+2,c.width-e-2,c.height-e-2),fits:b.left>=0&&b.top>=0&&b.right<=innerWidth+.1&&b.bottom<=innerHeight+.1,glyphs:Number(c.dataset.glyphs),pointer:getComputedStyle(c).pointerEvents};
   });
   assert.equal(result.blue,'rgb(0, 0, 128)');assert.ok(result.corners.every(n=>n>0),JSON.stringify(result));assert.equal(result.inside,0);assert.equal(result.fits,true);assert.equal(result.pointer,'none');assert.ok(result.glyphs>0);
   assert.match(await dialog.innerText(),/23 \/ 100/);
   await page.waitForFunction(previous=>Number(document.querySelector('dialog[open] canvas')?.dataset.offset)>previous,result.offset);
   if(kind==='boss')await page.keyboard.press('Escape');else await dialog.locator('button').click();
   await dialog.waitFor({state:'detached'});await page.waitForFunction(()=>closedCanvas.width===1&&closedCanvas.height===1&&!closedCanvas.isConnected);
   const offset=await page.evaluate(()=>closedCanvas.dataset.offset);await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>closedCanvas.dataset.offset),offset);
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('V531_REVIEW_FRAME_BROWSER_OK',engine);
}finally{await browser.close();}
