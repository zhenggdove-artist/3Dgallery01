import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{})});
try{
 for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
  const page=await browser.newPage({viewport,hasTouch:viewport.width<500,isMobile:viewport.width<500});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/__wing-painter-v397',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/wing-atelier.css"><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body class="panel-wing-painter"><div id="panel"><div id="panel-content"></div></div><script type="module">import {mountWingPainter} from "/src/gm-wing-painter.js";window.ui={isGM:()=>false,world:{profile:{wingDesignCredits:1}},panel:document.querySelector("#panel"),content:document.querySelector("#panel-content")};mountWingPainter(ui,{personal:true});window.ready=true;</script>'}));
  await page.goto(base+'/__wing-painter-v397');await page.waitForFunction(()=>window.ready===true);
  assert.equal(await page.locator('[data-wing-field=color]').inputValue(),'#ffff00');
  const canvas=page.locator('canvas'),guide=page.locator('[data-wing-overlap]');
  // Actual freehand input, not a pre-seeded draft.
  const slider=page.locator('[data-wing-size]');
  await slider.scrollIntoViewIfNeeded();
  const bounds=await slider.boundingBox(),y=bounds.y+bounds.height/2;
  if(viewport.width<500){
   const cdp=await page.context().newCDPSession(page);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:bounds.x+bounds.width-1,y}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:bounds.x+bounds.width*.45,y}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:bounds.x+1,y}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await cdp.detach();
  }else{
   await page.mouse.move(bounds.x+bounds.width-1,y);await page.mouse.down();
   await page.mouse.move(bounds.x+1,y,{steps:8});await page.mouse.up();
  }
  assert.equal(await slider.inputValue(),'0.5');
  await slider.fill('8');
  let r=await canvas.boundingBox();const point=(x,y)=>({x:r.x+r.width*x,y:r.y+r.height*y});
  const corners=[[.2,.2],[.7,.2],[.7,.75],[.2,.75],[.205,.2]];
  const drawFace=async()=>{
   await page.mouse.move(point(...corners[0]).x,point(...corners[0]).y);await page.mouse.down();
   for(const q of corners.slice(1))await page.mouse.move(point(...q).x,point(...q).y,{steps:4});
   await page.mouse.up();
  };
  const choice=page.locator('[data-wing-fill-closed]');
  assert.equal(await choice.isChecked(),false);
  await drawFace();
  assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.strokes[0].fillColor),undefined);
  assert.equal(await canvas.evaluate(c=>c.getContext('2d').getImageData(300,300,1,1).data[3]),0);
  await page.locator('[data-wing-undo]').click();await choice.check();
  r=await canvas.boundingBox();await drawFace();
  assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.strokes.length),1);
  assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.strokes[0].fillColor),'#ffff00');
  // At 1px, close at the middle of an earlier segment, not the pen-down point.
  const saved=await page.evaluate(()=>ui.wingPersonalDraft.strokes.length);
  await slider.fill('1');r=await canvas.boundingBox();
  const sideJoin=[[.77,.18],[.77,.80],[.95,.80],[.95,.37],[.77,.37]];
  await page.mouse.move(point(...sideJoin[0]).x,point(...sideJoin[0]).y);await page.mouse.down();
  for(const q of sideJoin.slice(1))await page.mouse.move(point(...q).x,point(...q).y,{steps:4});
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(async saved=>{
   const {normalizePaintedWing}=await import('/src/shared/custom-wings.js');
   const {paintedWingCanvas}=await import('/src/reletter/painted-wing-art.js');
   const art=normalizePaintedWing({...ui.wingPersonalDraft,name:'mid-segment join'},'join');
   const px=(c,x,y)=>c.getContext('2d').getImageData(Math.round(x*c.width),Math.round(y*c.height),1,1).data[3];
   return [art.strokes[saved].fillColor==='#ffff00',...[document.querySelector('canvas'),paintedWingCanvas(art)].map(c=>[px(c,.85,.60),px(c,.83,.27)])];
  },saved),[true,[255,0],[255,0]]);
  await page.locator('[data-wing-undo]').click();await slider.fill('8');r=await canvas.boundingBox();
  // Regression: one stroke may close several regions and continue. A second
  // stroke may close an earlier one. Erasure affects the actual outline, in
  // both the editor and normalized saved texture.
  const trace=async pts=>{
   const first=point(...pts[0]);await page.mouse.move(first.x,first.y);await page.mouse.down();
   for(const q of pts.slice(1))await page.mouse.move(point(...q).x,point(...q).y,{steps:6});
   await page.mouse.up();
  };
  const pixels=async coords=>page.evaluate(async coords=>{
   const {normalizePaintedWing}=await import('/src/shared/custom-wings.js');
   const {paintedWingCanvas}=await import('/src/reletter/painted-wing-art.js');
   const art=normalizePaintedWing({...ui.wingPersonalDraft,name:'trace test'},'trace');
   return [document.querySelector('canvas'),paintedWingCanvas(art)].map(c=>coords.map(([x,y])=>c.getContext('2d').getImageData(Math.round(x*c.width),Math.round(y*c.height),1,1).data[3]));
  },coords);
  await slider.fill('0.5');r=await canvas.boundingBox();
  await trace([[.15,.10],[.60,.10]]);
  const lineInk=()=>page.evaluate(()=>{const c=document.querySelector('canvas'),ctx=c.getContext('2d');let n=0;for(let y=61;y<68;y++)n+=ctx.getImageData(300,y,1,1).data[3];return n;});
  const half=await lineInk();
  await page.locator('[data-wing-undo]').click();await slider.fill('1');r=await canvas.boundingBox();
  await trace([[.15,.10],[.60,.10]]);
  assert.ok(half>0&&half<await lineInk(),'0.5px wing outline must be visibly finer');
  await page.locator('[data-wing-undo]').click();await slider.fill('0.5');r=await canvas.boundingBox();
  await trace([[.74,.16],[.95,.16],[.95,.48],[.74,.48],[.74,.16]]);
  assert.deepEqual(await pixels([[.84,.30],[.98,.30]]),[[255,0],[255,0]],'0.5px closed outline must fill and save identically');
  await page.locator('[data-wing-undo]').click();await slider.fill('0.5');r=await canvas.boundingBox();
  await trace([[.74,.16],[.95,.16],[.95,.48],[.74,.48],[.74,.20]]);
  assert.deepEqual(await pixels([[.84,.30]]),[[0],[0]],'half-pixel open stroke stays unfilled');
  await slider.fill('1');r=await canvas.boundingBox();
  await trace([[.74,.20],[.74,.16]]);
  assert.deepEqual(await pixels([[.84,.30]]),[[255],[255]],'ordinary stroke closes earlier half-pixel ink');
  await page.locator('[data-wing-undo]').click();await page.locator('[data-wing-undo]').click();await slider.fill('8');r=await canvas.boundingBox();
  await trace([[.75,.12],[.75,.40],[.86,.40],[.86,.18],[.75,.18],[.75,.12],[.89,.12],[.89,.40],[.97,.40],[.97,.18],[.89,.18],[.89,.12],[.99,.10]]);
  assert.deepEqual(await pixels([[.80,.30],[.93,.30],[.88,.30]]),[[255,255,0],[255,255,0]]);
  await page.locator('[data-wing-undo]').click();
  await slider.fill('1');r=await canvas.boundingBox();
  await trace([[.76,.15],[.98,.5],[.76,.5],[.98,.15],[.76,.15],[.99,.12]]);
  assert.deepEqual(await pixels([[.87,.2],[.87,.45],[.98,.32]]),[[255,255,0],[255,255,0]]);
  await page.locator('[data-wing-undo]').click();await slider.fill('8');r=await canvas.boundingBox();
  await trace([[.76,.2],[.76,.5],[.96,.5]]);
  await trace([[.96,.5],[.96,.3],[.76,.3],[.74,.25]]);
  assert.deepEqual(await pixels([[.86,.4],[.86,.25]]),[[255,0],[255,0]]);
  await page.locator('[data-wing-undo]').click();await page.locator('[data-wing-undo]').click();
  await trace([[.77,.2],[.95,.2]]);
  await page.locator('[data-wing-tool=eraser]').click();
  await trace([[.86,.15],[.86,.25]]);
  const erased=await pixels([[.86,.2],[.92,.2]]);
  assert.equal(erased[0][0],0);assert.equal(erased[1][0],0);assert.ok(erased[0][1]&&erased[1][1]);
  await page.locator('[data-wing-undo]').click();await page.locator('[data-wing-undo]').click();
  await page.locator('[data-wing-tool=brush]').click();
  // New open contours remain line-only in both the editor and saved texture.
  const open=[[.78,.22],[.92,.22],[.92,.55]];
  await page.mouse.move(point(...open[0]).x,point(...open[0]).y);await page.mouse.down();
  for(const q of open.slice(1))await page.mouse.move(point(...q).x,point(...q).y,{steps:4});
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(async()=>{
   const {normalizePaintedWing}=await import('/src/shared/custom-wings.js');
   const {paintedWingCanvas}=await import('/src/reletter/painted-wing-art.js');
   const art=normalizePaintedWing({...ui.wingPersonalDraft,name:'open contour'},'open');
   const a=document.querySelector('canvas'),b=paintedWingCanvas(art);
   const alpha=(c,x,y)=>c.getContext('2d').getImageData(Math.round(x*c.width),Math.round(y*c.height),1,1).data[3];
   return [art.strokes[1].fillColor==='#ffff00',...[a,b].map(c=>[alpha(c,.86,.22)>0,alpha(c,.89,.30),alpha(c,.85,.385),alpha(c,.45,.44)])];
  }),[true,[true,0,0,255],[true,0,0,255]]);
  await page.locator('[data-wing-undo]').click();
  await page.locator('[data-wing-tool=brush]').click();
  const pen=page.locator('[data-wing-pen]'),fill=page.locator('[data-wing-field=color]');
  // Native color events, including the commit-only path. No canvas input.
  await pen.fill('#123456');await fill.fill('#00ff77');
  await page.waitForFunction(()=>{const c=document.querySelector('canvas'),pixel=c.getContext('2d').getImageData(384,320,1,1).data;return pixel[0]===255&&pixel[1]===255&&pixel[2]===0&&pixel[3]===255;});
  await choice.uncheck();
  assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.strokes.length),1);
  // An interrupted brush gesture must be rolled back when color selection begins.
  r=await canvas.boundingBox();await page.mouse.move(point(.4,.4).x,point(.4,.4).y);await page.mouse.down();
  await pen.dispatchEvent('pointerdown',{pointerId:17,button:0,pointerType:'touch'});
  await page.mouse.up();
  assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.strokes.length),1);
  // The next intentional stroke still works and uses the selected color.
  await page.evaluate(()=>document.querySelector('.wing-painter-checker').addEventListener('pointerdown',e=>window.wingPointer=e.pointerId,{once:true}));
  await page.mouse.move(point(.28,.31).x,point(.28,.31).y);await page.mouse.down();
  // Dispatch a burst of actual pointer events without lifting; include
  // a player-state refresh in the middle of the same held gesture.
  const burst=async (from,to)=>page.evaluate(({from,to})=>{
   const c=document.querySelector('canvas'),r=c.getBoundingClientRect(),checker=c.parentElement;
   for(let i=from;i<to;i++){
    const x=.28+(i%20)*.015,y=.31+Math.floor(i/20)*.022;
    checker.dispatchEvent(new PointerEvent('pointermove',{pointerId:window.wingPointer,pointerType:'mouse',buttons:1,clientX:r.left+r.width*x,clientY:r.top+r.height*y,bubbles:true}));
   }
  },{from,to});
  await burst(0,110);
  assert.ok(await page.evaluate(()=>ui.wingPersonalDraft.strokes.at(-1).points.length>96));
  await page.evaluate(async()=>{
   const {TempleUI}=await import('/src/ui.js');
   for(const id of ['hud-name','hud-role','gm-help','wing-shop-button']){
    const node=document.createElement('span');node.id=id;document.body.append(node);
   }
   const original=document.querySelector('.wing-painter');
   Object.assign(ui,{panelName:'wing-personal-painter',syncGmTitle(){},refreshSpectatorControls(){},refreshHUD(){},layoutArtworkPrompt(){},renderPanel(){throw Error('Player state replaced the active painter');}});
   TempleUI.prototype.setSelf.call(ui,{name:'Updated',role:'fighter',profile:{}});
   if(document.querySelector('.wing-painter')!==original)throw Error('Painter remounted');
  });
  await burst(110,220);
  await page.mouse.move(point(.565,.53).x,point(.565,.53).y);await page.mouse.up();
  const ink=await page.evaluate(async()=>{
   const {normalizePaintedWing}=await import('/src/shared/custom-wings.js');
   const d=ui.wingPersonalDraft;
   return {points:d.strokes.at(-1).points.length,normalized:normalizePaintedWing({...d,name:'continuity'},'test').strokes.at(-1).points.length,colors:d.strokes.slice(1).map(s=>s.color)};
  });
  assert.ok(ink.points>200);assert.equal(ink.normalized,ink.points);assert.deepEqual(ink.colors,['#123456']);
  // A short new stroke must not replay hundreds of previous points.
  await page.evaluate(()=>{
   window.wingArcs=0;const original=CanvasRenderingContext2D.prototype.arc;
   CanvasRenderingContext2D.prototype.arc=function(...args){window.wingArcs++;return original.apply(this,args);};
  });
  await page.mouse.move(point(.4,.4).x,point(.4,.4).y);await page.mouse.down();
  await page.mouse.move(point(.41,.41).x,point(.41,.41).y);await page.mouse.up();
  const arcs=await page.evaluate(()=>window.wingArcs);
  await page.evaluate(()=>{window.wingArcs=0;});
  await page.locator('[data-wing-tool=eraser]').click();
  await page.locator('[data-wing-tool=brush]').click();
  assert.equal(await page.evaluate(()=>window.wingArcs),0,'Tool switches must not replay historical ink');
  assert.ok(arcs>0&&arcs<100,'New segment must not replay historical ink: '+arcs);
  await page.locator('[data-wing-undo]').click();
  assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.strokes.length),2);
  // Erasing and undo must produce the same pixels as the canonical renderer.
  await page.locator('[data-wing-tool=eraser]').click();
  await page.mouse.move(point(.4,.4).x,point(.4,.4).y);await page.mouse.down();
  await page.mouse.move(point(.48,.48).x,point(.48,.48).y,{steps:8});await page.mouse.up();
  const parity=await page.evaluate(async()=>{
   const {renderPaintedWing}=await import('/src/reletter/painted-wing-art.js');
   const c=document.querySelector('canvas'),ref=document.createElement('canvas');ref.width=c.width;ref.height=c.height;
   renderPaintedWing(ref,ui.wingPersonalDraft);
   const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data,b=ref.getContext('2d').getImageData(0,0,c.width,c.height).data;
   let total=0;for(let i=0;i<a.length;i++)total+=Math.abs(a[i]-b[i]);
   return total/a.length;
  });
  assert.ok(parity<.3,'Incremental artwork differs from exported renderer: '+parity);
  await page.locator('[data-wing-undo]').click();
  assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.strokes.length),2);
  await page.locator('[data-wing-tool=brush]').click();
  // Genuine browser cancellation preserves already drawn ink, unlike
  // an intentional color picker/pinch rollback.
  await page.evaluate(()=>document.querySelector('.wing-painter-checker').addEventListener('pointerdown',e=>window.wingPointer=e.pointerId,{once:true}));
  await page.mouse.move(point(.4,.4).x,point(.4,.4).y);await page.mouse.down();
  await page.mouse.move(point(.5,.5).x,point(.5,.5).y,{steps:4});
  await page.evaluate(()=>document.querySelector('.wing-painter-checker').dispatchEvent(new PointerEvent('pointercancel',{pointerId:window.wingPointer,pointerType:'mouse',bubbles:true})));
  await page.mouse.up();
  assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.strokes.length),3);
  await page.locator('[data-wing-undo]').click();
  assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.strokes.length),2);
  // Native touch stream remains independent of canceled pointer IDs.
  if(viewport.width<500){
   const count=await page.evaluate(()=>{
    const c=document.querySelector('canvas'),r=c.getBoundingClientRect();
    const touch=(x,y)=>new Touch({identifier:31,target:c,clientX:r.left+r.width*x,clientY:r.top+r.height*y});
    const send=(type,t,ended=false)=>c.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches:ended?[]:[t],changedTouches:[t],targetTouches:ended?[]:[t]}));
    send('touchstart',touch(.35,.35));
    for(let i=0;i<120;i++)send('touchmove',touch(.35+(i%12)*.018,.35+Math.floor(i/12)*.018));
    c.dispatchEvent(new PointerEvent('pointercancel',{pointerId:31,pointerType:'touch',bubbles:true}));
    for(let i=0;i<120;i++)send('touchmove',touch(.35+(i%12)*.018,.53+Math.floor(i/12)*.01));
    send('touchend',touch(.5,.63),true);
    return ui.wingPersonalDraft.strokes.at(-1).points.length;
   });
   assert.ok(count>220,'native held finger interrupted: '+count);
   await page.locator('[data-wing-undo]').click();
   assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.strokes.length),2);
  }
  await page.locator('[data-wing-tool=pan]').click();
  const guideBefore=await guide.boundingBox();r=await canvas.boundingBox();
  await page.mouse.move(point(.45,.45).x,point(.45,.45).y);await page.mouse.down();await page.mouse.move(point(.55,.55).x,point(.55,.55).y,{steps:3});await page.mouse.up();
  assert.deepEqual(await guide.boundingBox(),guideBefore);
  assert.ok(Math.abs((await canvas.boundingBox()).x-r.x)>1);
  await page.locator('[data-wing-zoom=in]').click();assert.deepEqual(await guide.boundingBox(),guideBefore);
  await page.locator('[data-wing-side=right]').click();assert.equal(await guide.getAttribute('data-side'),'right');
  assert.ok((await guide.boundingBox()).x<guideBefore.x);
  assert.equal(await page.evaluate(()=>ui.wingPersonalDraft.strokes.length),2);
  await page.evaluate(()=>ui.disposeWingPainter());assert.equal(await page.locator('.wing-painter').count(),0);
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('V397 wing painter: new base color, isolated color events, interrupted pointer recovery, fixed overlap guide, pan/zoom/mirror passed.');
}finally{await browser.close();}
