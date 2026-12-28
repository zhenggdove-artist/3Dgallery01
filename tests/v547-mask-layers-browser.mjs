import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/src/reletter/fonts.css"><link rel="stylesheet" href="/reletter-theme.css"><link rel="stylesheet" href="/gun.css"><link rel="stylesheet" href="/sketch-hud.css"><link rel="stylesheet" href="/fidelity-ui.css"><link rel="stylesheet" href="/wing-atelier.css"><link rel="stylesheet" href="/wall-paint.css"><link rel="stylesheet" href="/wanted-list.css"><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script><body class="panel-open panel-wing-painter"><div id="panel"><header></header><div id="panel-content"></div></div><script type="module">import {mountMaskPainter} from '/src/mask-painter.js';import {renderMaskCanvas} from '/src/reletter/painted-mask-art.js';window.renderMaskCanvas=renderMaskCanvas;import {setUiLanguage} from '/src/ui-language.js';import {createHeadgear,disposeHeadgear} from '/src/reletter/headgear-model.js';import * as T from 'three';window.fixture={open(locale){setUiLanguage(locale);window.ui={content:document.querySelector('#panel-content'),emit(event,data){if(event==='mask-save-request'){window.saved=data.mask;data.resolve({drawingScore:23,drawingComment:"quick:0",savedWing:{bonuses:{hp:.92,attack:.028}}});}}};mountMaskPainter(ui);},render(){const r=new T.WebGLRenderer();r.setSize(256,256);const scene=new T.Scene(),cam=new T.PerspectiveCamera(35,1,.01,100);cam.position.set(1.1,.15,2.8);cam.lookAt(0,.1,0);scene.add(new T.AmbientLight(0xffffff,3));const head=createHeadgear(T,{id:'test',name:saved.name,slot:'head',design:'painted-mask',color:'#fff',strokes:saved.strokes});scene.add(head);r.render(scene,cam);const gl=r.getContext(),p=new Uint8Array(256*256*4);gl.readPixels(0,0,256,256,gl.RGBA,gl.UNSIGNED_BYTE,p);let red=0;for(let i=0;i<p.length;i+=4)if(p[i]>p[i+1]*2&&p[i]>p[i+2]*2&&p[i]>70)red++;disposeHeadgear(head);r.dispose();return red;}};window.ready=true;</script>`;
const browser=await (process.argv[2]==='webkit'?webkit.launch({headless:true}):chromium.launch({headless:true,executablePath:process.env.CHROMIUM_BIN||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader']}));

try{
 for(const [locale,width,height] of [['zh-Hant',390,844],['en',1024,768],['zh-Hant',1366,768]]){
 const page=await browser.newPage({viewport:{width,height},isMobile:width<500,hasTouch:width<500});
 await page.route(base+'/v547-mask-fixture',route=>route.fulfill({contentType:'text/html',body:html}));
 await page.goto(base+'/v547-mask-fixture');await page.waitForFunction(()=>window.ready);await page.evaluate(locale=>fixture.open(locale),locale);
 const canvas=page.locator('[data-mask-canvas]'),toggle=page.locator('[data-mask-layers-toggle]'),add=page.locator('[data-mask-layer-add]'),close=page.locator('[data-mask-layers-close]');
 const rect=await canvas.boundingBox();const toolsRect=await page.locator('.wing-painter-tools').boundingBox();
 const clickAt=async(x,y)=>{const r=await canvas.boundingBox();await page.mouse.click(r.x+r.width*x,r.y+r.height*y);};
 const color=async c=>page.locator('[data-mask-color]').fill(c);
 await page.locator('[data-mask-size]').evaluate(el=>{el.value=50;el.dispatchEvent(new Event('input'));});
 await color('#ff0000');await clickAt(.5,.5);await toggle.click();await add.click();await close.click();await color('#0000ff');await clickAt(.5,.5);
 const pixel=async()=>page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d');const layers=[...document.querySelectorAll('.mask-draw-stage canvas')].sort((a,b)=>Number(a.style.zIndex)-Number(b.style.zIndex));for(const l of layers)ctx.drawImage(l,0,0);return [...ctx.getImageData(256,256,1,1).data];});
 assert.deepEqual(await pixel(),[0,0,255,255]);
 await page.locator('[data-mask-eraser]').click();await clickAt(.5,.5);assert.deepEqual(await pixel(),[255,0,0,255]);await page.locator('[data-mask-undo]').click();assert.deepEqual(await pixel(),[0,0,255,255]);
 await toggle.click();
 const row=page.locator('[data-layer-id="2"]'),handle=row.locator('.mask-layer-handle'),target=page.locator('[data-layer-id="1"]');
 const a=await handle.boundingBox(),b=await target.boundingBox();
 if(width<500&&process.argv[2]!=='webkit'){
  const cdp=await page.context().newCDPSession(page);
  const x=a.x+a.width/2,y=a.y+a.height/2,tx=b.x+b.width/2,ty=b.y+b.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=6;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(tx-x)*i/6,y:y+(ty-y)*i/6}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
 }else{await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:6});await page.mouse.up();}
 assert.equal(await page.locator('.mask-layer-row').first().getAttribute('data-layer-id'),'1');
 await target.locator('.mask-layer-select').click();
 assert.equal(await target.locator('.mask-layer-select').getAttribute('aria-pressed'),'true');
 await close.click();assert.deepEqual(await pixel(),[255,0,0,255]);
 assert.deepEqual(await canvas.boundingBox(),rect);assert.deepEqual(await page.locator('.wing-painter-tools').boundingBox(),toolsRect);
 await page.locator('[data-mask-name]').fill('Layered face');await page.locator('[data-mask-save]').click();
 assert.deepEqual(await page.evaluate(()=>saved.strokes.map(s=>s.layer)),[0,1]);
 const savedPixel=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=512;renderMaskCanvas(c,saved.strokes);return [...c.getContext('2d').getImageData(256,256,1,1).data];});assert.deepEqual(savedPixel,[255,0,0,255]);
 await page.locator('#mask-drawing-review button').click();assert.ok(await page.evaluate(()=>fixture.render())>10);
 await page.evaluate(()=>ui.disposeWingPainter());assert.equal(await page.locator('.mask-layer-plane').count(),0);assert.equal(await canvas.evaluate(c=>c.width),0);
 await page.close();
 }
 console.log('V547_MASK_LAYERS_OK: fixed canvas/tools layout, layer select, drag order, layer-local eraser, undo, saved texture and disposal');
}finally{await browser.close();}
