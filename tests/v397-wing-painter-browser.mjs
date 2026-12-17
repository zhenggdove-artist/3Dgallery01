import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const browser=await chromium.launch({headless:true});
try{
 for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
  const page=await browser.newPage({viewport,hasTouch:viewport.width<500,isMobile:viewport.width<500});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/__wing-painter-v397',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/wing-atelier.css"><body class="panel-wing-painter"><div id="panel"><div id="panel-content"></div></div><script type="module">import {mountWingPainter} from "/src/gm-wing-painter.js";window.ui={isGM:()=>false,world:{profile:{wingDesignCredits:1}},panel:document.querySelector("#panel"),content:document.querySelector("#panel-content")};mountWingPainter(ui,{personal:true});window.ready=true;</script>'}));
  await page.goto(base+'/__wing-painter-v397');await page.waitForFunction(()=>window.ready===true);
  assert.equal(await page.locator('[data-wing-field=color]').inputValue(),'#ffff00');
  const canvas=page.locator('canvas'),guide=page.locator('[data-wing-overlap]');
  // Actual freehand input, not a pre-seeded draft.
  let r=await canvas.boundingBox();const point=(x,y)=>({x:r.x+r.width*x,y:r.y+r.height*y});
  const corners=[[.2,.2],[.7,.2],[.7,.75],[.2,.75],[.2,.2]];
  await page.mouse.move(point(...corners[0]).x,point(...corners[0]).y);await page.mouse.down();
  for(const q of corners.slice(1))await page.mouse.move(point(...q).x,point(...q).y,{steps:4});
  await page.mouse.up();
  assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.contours.length),1);
  await page.locator('[data-wing-tool=brush]').click();
  const pen=page.locator('[data-wing-pen]'),fill=page.locator('[data-wing-field=color]');
  // Native color events, including the commit-only path. No canvas input.
  await pen.fill('#123456');await fill.fill('#00ff77');
  await page.waitForFunction(()=>{const c=document.querySelector('canvas'),pixel=c.getContext('2d').getImageData(384,320,1,1).data;return pixel[0]===0&&pixel[1]===255&&pixel[2]===119&&pixel[3]===255;});
  assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.strokes.length),0);
  // An interrupted brush gesture must be rolled back when color selection begins.
  r=await canvas.boundingBox();await page.mouse.move(point(.4,.4).x,point(.4,.4).y);await page.mouse.down();
  await pen.dispatchEvent('pointerdown',{pointerId:17,button:0,pointerType:'touch'});
  await page.mouse.up();
  assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.strokes.length),0);
  // The next intentional stroke still works and uses the selected color.
  await page.mouse.move(point(.4,.4).x,point(.4,.4).y);await page.mouse.down();await page.mouse.move(point(.5,.5).x,point(.5,.5).y,{steps:3});await page.mouse.up();
  assert.deepEqual(await page.evaluate(()=>ui.wingPersonalDraft.strokes.map(s=>s.color)),['#123456']);
  await page.locator('[data-wing-tool=pan]').click();
  const guideBefore=await guide.boundingBox();r=await canvas.boundingBox();
  await page.mouse.move(point(.45,.45).x,point(.45,.45).y);await page.mouse.down();await page.mouse.move(point(.55,.55).x,point(.55,.55).y,{steps:3});await page.mouse.up();
  assert.deepEqual(await guide.boundingBox(),guideBefore);
  assert.ok(Math.abs((await canvas.boundingBox()).x-r.x)>1);
  await page.locator('[data-wing-zoom=in]').click();assert.deepEqual(await guide.boundingBox(),guideBefore);
  await page.locator('[data-wing-side=right]').click();assert.equal(await guide.getAttribute('data-side'),'right');
  assert.ok((await guide.boundingBox()).x<guideBefore.x);
  assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.strokes.length),1);
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('V397 wing painter: new base color, isolated color events, interrupted pointer recovery, fixed overlap guide, pan/zoom/mirror passed.');
}finally{await browser.close();}
