import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/src/reletter/fonts.css"><link rel="stylesheet" href="/reletter-theme.css"><link rel="stylesheet" href="/gun.css"><link rel="stylesheet" href="/sketch-hud.css"><link rel="stylesheet" href="/fidelity-ui.css"><link rel="stylesheet" href="/wing-atelier.css"><link rel="stylesheet" href="/wall-paint.css"><link rel="stylesheet" href="/wanted-list.css"><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script><body class="panel-open panel-wing-painter"><div id="panel"><header></header><div id="panel-content"></div></div><script type="module">import {mountMaskPainter} from '/src/mask-painter.js';import {setUiLanguage} from '/src/ui-language.js';import {createHeadgear,disposeHeadgear} from '/src/reletter/headgear-model.js';import * as T from 'three';window.fixture={open(locale){setUiLanguage(locale);window.ui={content:document.querySelector('#panel-content'),emit(event,data){if(event==='mask-save-request'){window.saved=data.mask;data.resolve({drawingScore:23,drawingComment:"quick:0",savedWing:{bonuses:{hp:.92,attack:.028}}});}}};mountMaskPainter(ui);},render(){const r=new T.WebGLRenderer();r.setSize(256,256);const scene=new T.Scene(),cam=new T.PerspectiveCamera(35,1,.01,100);cam.position.set(1.1,.15,2.8);cam.lookAt(0,.1,0);scene.add(new T.AmbientLight(0xffffff,3));const head=createHeadgear(T,{id:'test',name:saved.name,slot:'head',design:'painted-mask',color:'#fff',strokes:saved.strokes});scene.add(head);r.render(scene,cam);const gl=r.getContext(),p=new Uint8Array(256*256*4);gl.readPixels(0,0,256,256,gl.RGBA,gl.UNSIGNED_BYTE,p);let red=0;for(let i=0;i<p.length;i+=4)if(p[i]>p[i+1]*2&&p[i]>p[i+2]*2&&p[i]>70)red++;disposeHeadgear(head);r.dispose();return red;}};window.ready=true;</script>`;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_BIN||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader']});
try{
 for(const [locale,width,height] of [['zh-Hant',390,844],['en',390,844],['zh-Hant',844,390]]){
 const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
 await page.route(base+'/v477-mask-fixture',route=>route.fulfill({contentType:'text/html',body:html}));
 await page.goto(base+'/v477-mask-fixture');await page.waitForFunction(()=>window.ready);
 await page.evaluate(locale=>fixture.open(locale),locale);
 assert.equal(await page.locator('[data-mask-save]').textContent(),locale==='zh-Hant'?'儲存並裝備':'Save & equip');
 // Regress the iPhone keyboard screenshot: the help paragraph must never
 // cover the name input, even when the tool pane has to scroll.
 async function assertNameLayout(){
  const field=page.locator('[data-mask-name]'),note=page.locator('.mask-painter .wing-outline-note');
  await field.scrollIntoViewIfNeeded();
  const inputBox=await field.boundingBox(),noteBox=await note.boundingBox();
  assert.ok(inputBox.y+inputBox.height<=noteBox.y,'name and explanation must occupy separate rows');
  assert.ok(await field.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16),'avoid iOS focus zoom');
  assert.ok(await field.evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el;}),'name input is not overlapped');
 }
 await assertNameLayout();
 await page.locator('[data-mask-name]').focus();
 // Chromium has no native iOS keyboard: shrink viewport while focused to
 // approximate available screen height under the keyboard.
 await page.setViewportSize({width,height:Math.max(220,Math.round(height*.55))});
 await assertNameLayout();
 await page.locator('[data-mask-name]').fill('Keyboard test');
 assert.equal(await page.locator('[data-mask-name]').inputValue(),'Keyboard test');
 // After scrolling the tools pane, the bottom controls still accept input.
 await page.locator('[data-mask-save]').scrollIntoViewIfNeeded();
 assert.ok(await page.locator('[data-mask-save]').evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el;}),'Save is reachable while keyboard reduces space');
 await page.locator('[data-mask-name]').blur();
 await page.setViewportSize({width,height});
 await page.locator('.mask-painter .wing-painter-tools').evaluate(el=>el.scrollTop=0);

 for(const selector of ['[data-mask-color]','[data-mask-size]']){const box=await page.locator(selector).boundingBox();assert.ok(box.width>20&&box.height>=24&&box.y+box.height<=height&&box.x+box.width<=width);}
 assert.equal(await page.locator('[data-mask-size]').getAttribute('min'),'0.5');assert.equal(await page.locator('[data-mask-size]').getAttribute('max'),'50');
 const bounds=await page.locator('canvas').boundingBox();assert.ok(bounds.width>240&&bounds.y+bounds.height<=height&&Math.abs(bounds.height-bounds.width)<2);
 await page.locator('[data-mask-name]').fill('Red face');await page.locator('[data-mask-color]').fill('#ee0000');
 await page.locator('[data-mask-size]').evaluate(el=>{el.value=50;el.dispatchEvent(new Event('input'));});
 const {x,y,width:w,height:h}=bounds;
 for(const [x1,y1,x2,y2] of [[.2,.25,.8,.25],[.3,.5,.7,.5],[.4,.65,.6,.75]]){
  await page.mouse.move(x+w*x1,y+h*y1);await page.mouse.down();await page.mouse.move(x+w*x2,y+h*y2,{steps:18});await page.mouse.up();
 }
 await page.locator('[data-mask-undo]').click();await page.locator('[data-mask-redo]').click();
 await page.locator('[data-mask-save]').click();assert.equal(await page.evaluate(()=>saved.strokes.length),3);
 assert.equal(await page.evaluate(()=>saved.strokes[0].size),50);assert.ok(await page.evaluate(()=>saved.evaluation.trace.steps>0&&saved.evaluation.pixels.coverage>0));
 assert.match(await page.locator('#mask-drawing-review').textContent(),/23 \/ 100/);assert.match(await page.locator('#mask-drawing-review').textContent(),/HP \+9.2/);await page.locator('#mask-drawing-review button').click();
 const red=await page.evaluate(()=>fixture.render());assert.ok(red>60,'painted red pixels visible on curved 3D face: '+red);
 await page.close();
 }
 console.log('V477_MASK_BROWSER_OK: mobile Chinese/English, consecutive strokes, undo/redo, save and actual curved WebGL face pixels');
}finally{await browser.close();}
