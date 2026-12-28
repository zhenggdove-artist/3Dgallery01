import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const safari=process.argv[2]==='webkit',base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const browser=await (safari?webkit.launch({headless:true}):chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:['--no-sandbox']}));
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/wing-atelier.css"><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body class="panel-wing-painter"><div id="panel"><div id="panel-content"></div></div><script type="module">import {mountWingPainter} from '/src/gm-wing-painter.js';window.ui={isGM:()=>false,world:{profile:{wingDesignCredits:1}},panel:document.querySelector('#panel'),content:document.querySelector('#panel-content')};mountWingPainter(ui,{personal:true});window.ready=true;</script>`;
try{
 for(const viewport of [{width:390,height:844},{width:1280,height:800}]){
  const page=await browser.newPage({viewport,hasTouch:viewport.width<500,isMobile:viewport.width<500});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(base+'/v548',r=>r.fulfill({contentType:'text/html',body:html}));await page.goto(base+'/v548');await page.waitForFunction(()=>window.ready);
  const canvas=page.locator('canvas'),color=page.locator('[data-wing-pen]'),width=page.locator('[data-wing-size]'),clip=page.locator('[data-wing-clip]');
  const box=await canvas.boundingBox();
  const draw=async (a,b)=>{const r=await canvas.boundingBox();await page.mouse.move(r.x+a[0]*r.width,r.y+a[1]*r.height);await page.mouse.down();await page.mouse.move(r.x+b[0]*r.width,r.y+b[1]*r.height,{steps:10});await page.mouse.up();};
  const pixels=async pts=>page.evaluate(async pts=>{
   const {renderPaintedWing}=await import('/src/reletter/painted-wing-art.js');const {normalizePaintedWing}=await import('/src/shared/custom-wings.js');
   const c=document.querySelector('canvas'),ref=document.createElement('canvas');ref.width=c.width;ref.height=c.height;renderPaintedWing(ref,normalizePaintedWing({...ui.wingPersonalDraft,name:'Wing Layers'},'test'));
   const pixel=(a,x,y)=>[...a.getContext('2d').getImageData(Math.round(x*a.width),Math.round(y*a.height),1,1).data];
   return [c,ref].map(a=>pts.map(([x,y])=>pixel(a,x,y)));
  },pts);
  const assertPixels=async (pts,expected)=>assert.deepEqual(await pixels(pts),[expected,expected]);
  const open=()=>page.locator('[data-draw-layers-toggle]').click(),close=()=>page.locator('[data-draw-layer-close]').click(),add=()=>page.locator('[data-draw-layer-add]').click();
  const select=id=>page.locator('[data-draw-layer-id="'+id+'"] .drawing-layer-select').click();
  const red=[255,0,0,255],green=[0,255,0,255],blue=[0,0,255,255],purple=[170,0,255,255],empty=[0,0,0,0];
  assert.equal(await page.locator('[data-wing-tool=outline]').count(),0);
  await color.fill('#ff0000');await width.fill('90');await draw([.25,.35],[.75,.35]);
  await open();await add();await close();assert.deepEqual(await canvas.boundingBox(),box);
  await color.fill('#00ff00');await draw([.25,.55],[.75,.55]);
  await open();await add();await close();await color.fill('#0000ff');await draw([.25,.75],[.75,.75]);
  await open();await select(1);await close();await color.fill('#aa00ff');await clip.check();await draw([.5,.15],[.5,.85]);
  await assertPixels([[.5,.35],[.5,.55],[.5,.75],[.5,.45],[.5,.15]],[purple,purple,blue,empty,empty]);
  await clip.uncheck();await draw([.1,.15],[.1,.85]);await assertPixels([[.1,.45]],[purple]);
  await page.locator('[data-wing-undo]').click();await assertPixels([[.1,.45]],[empty]);
  // Move lower red layer above purple using actual pointer/touch drag.
  await open();const handle=page.locator('[data-draw-layer-id="0"] .drawing-layer-handle'),target=page.locator('[data-draw-layer-id="1"]');
  await handle.scrollIntoViewIfNeeded();const a=await handle.boundingBox(),b=await target.boundingBox(),x=a.x+a.width/2,y=a.y+a.height/2,tx=b.x+b.width/2,ty=b.y+b.height/2;
  if(viewport.width<500&&!safari){const cdp=await page.context().newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=6;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(tx-x)*i/6,y:y+(ty-y)*i/6}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
  else{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(tx,ty,{steps:6});await page.mouse.up();}
  assert.deepEqual(await page.evaluate(()=>ui.wingPersonalDraft.layers),[1,0,2]);await close();
  await assertPixels([[.5,.35],[.5,.55],[.5,.75]],[red,purple,blue]);
  await page.locator('[data-wing-undo]').click();await assertPixels([[.5,.35],[.5,.55]],[purple,purple]);
  await open();await select(0);await close();await page.locator('[data-wing-clear-outline]').click();
  await assertPixels([[.5,.35],[.3,.35],[.5,.55]],[purple,empty,purple]); // clipped pixels are baked at stroke time
  await page.locator('[data-wing-undo]').click();await assertPixels([[.3,.35]],[red]);
  await open();await select(1);await close();await page.locator('[data-wing-tool=eraser]').click();await draw([.5,.3],[.5,.4]);
  await assertPixels([[.5,.35],[.5,.55]],[red,purple]);await page.locator('[data-wing-undo]').click();await assertPixels([[.5,.35]],[purple]);
  await page.evaluate(()=>ui.disposeWingPainter());assert.equal(await page.locator('.wing-painter').count(),0);assert.deepEqual(errors,[]);await page.close();
 }
 console.log('V548_WING_LAYERS_OK: selected/lower clipping, upper exclusion, toggle, drag, clear, local eraser, undo and normalized export parity');
}finally{await browser.close();}
