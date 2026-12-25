import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/reletter-theme.css"><link rel="stylesheet" href="/sketch-hud.css"><link rel="stylesheet" href="/fidelity-ui.css"><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body><div id="hud"><div id="comfort-hotbar"></div><div id="chat-hud"></div><div id="monster-hud"></div></div><script type="module">import {TempleUI} from '/src/ui.js';import {WELCOME_RESTORATIVES} from '/src/shared/catalog.js';const ui=Object.create(TempleUI.prototype);ui.self={role:'fighter'};ui.renderQuickBar({quickSlots:WELCOME_RESTORATIVES,inventory:WELCOME_RESTORATIVES.flatMap(id=>Array(50).fill(id))});window.ready=true;</script>`;
try{
 for(const viewport of [{width:1280,height:800},{width:390,height:844},{width:320,height:640},{width:740,height:360}]){
  const mobile=viewport.width<800;
  const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile});
  await page.route(base+'/welcome-restoratives-fixture',r=>r.fulfill({contentType:'text/html',body:html}));
  await page.goto(base+'/welcome-restoratives-fixture');await page.waitForFunction(()=>window.ready);
  const buttons=page.locator('#comfort-hotbar button');
  assert.equal(await buttons.count(),3);
  assert.equal(await page.locator('.comfort-quick-effect').count(),0,'no dark effect strip on banknote art');
  const labels=await buttons.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')));
  assert.match(labels[0],/HP 50%/);assert.match(labels[1],/HP 100%/);assert.match(labels[2],/MP 50%/);
  const colors=await buttons.evaluateAll(nodes=>nodes.map(n=>[...n.querySelectorAll('svg rect')].map(r=>r.getAttribute('fill'))));
  assert.ok(colors[0].includes('#a4e38e')&&colors[1].includes('#ff9d99')&&colors[2].includes('#8ad0ff'),'real green, red and blue banknote artwork');
  assert.equal(await page.locator('#comfort-hotbar svg').count(),3);
  assert.deepEqual(await page.locator('.comfort-quick-count').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).backgroundColor)),Array(3).fill('rgba(0, 0, 0, 0)'));
  assert.deepEqual(await page.locator('.comfort-quick-count').allTextContents(),['×50','×50','×50']);
  // Decode actual browser screenshots, not just the SVG source. Require
  // visible banknote-colored pixels on each button, even the smallest HUD.
  for(let i=0;i<3;i++){
   const png=(await buttons.nth(i).screenshot()).toString('base64');
   const colorPixels=await page.evaluate(async({png,i})=>{
    const pic=new Image();pic.src='data:image/png;base64,'+png;await pic.decode();
    const canvas=document.createElement('canvas');canvas.width=pic.naturalWidth;canvas.height=pic.naturalHeight;
    const c=canvas.getContext('2d');c.drawImage(pic,0,0);const rgba=c.getImageData(0,0,canvas.width,canvas.height).data;
    let n=0;for(let j=0;j<rgba.length;j+=4){
     const [r,g,b]=rgba.subarray(j,j+3);
     if(i===0&&g-r>14&&g-b>18||i===1&&r-g>24&&r-b>20||i===2&&b-r>24&&g-r>14)n++;
    }return n;
   },{png,i});
   assert.ok(colorPixels>10,'visible green/red/blue banknote pixels: '+JSON.stringify({viewport,i,colorPixels}));
  }
  assert.ok(await page.locator('.comfort-quick-count').evaluateAll(nodes=>nodes.every(n=>{const r=n.getBoundingClientRect(),p=n.parentElement.getBoundingClientRect();return r.width>0&&r.height>0&&r.top>=p.top&&r.bottom<=p.bottom&&r.right<=p.right&&r.left>=p.left;})),'count remains readable inside each slot');
  const boxes=await buttons.evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];}));
  for(const [x,y,right,bottom] of boxes)assert.ok(x>=0&&y>=0&&right<=viewport.width+.1&&bottom<=viewport.height+.1&&right>x&&bottom>y,JSON.stringify({viewport,boxes}));
  for(let i=1;i<boxes.length;i++)assert.ok(boxes[i][0]>=boxes[i-1][2],JSON.stringify(boxes));
  await page.close();
 }
 console.log('WELCOME_RESTORATIVES_3_SLOT_HUD_OK');
}finally{await browser.close();}
