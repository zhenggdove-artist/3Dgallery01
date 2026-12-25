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
  assert.equal(await buttons.count(),4);
  const labels=await page.locator('.comfort-quick-effect').allTextContents();
  assert.deepEqual(labels,['HP 50%','HP 100%','MP 50%','MP 100%']);
  assert.deepEqual(await page.locator('.comfort-quick-count').allTextContents(),['×50','×50','×50','×50']);
  const boxes=await buttons.evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];}));
  for(const [x,y,right,bottom] of boxes)assert.ok(x>=0&&y>=0&&right<=viewport.width+.1&&bottom<=viewport.height+.1&&right>x&&bottom>y,JSON.stringify({viewport,boxes}));
  for(let i=1;i<boxes.length;i++)assert.ok(boxes[i][0]>=boxes[i-1][2],JSON.stringify(boxes));
  await page.close();
 }
 console.log('WELCOME_RESTORATIVES_4_SLOT_HUD_OK');
}finally{await browser.close();}
