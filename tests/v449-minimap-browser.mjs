import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const root=new URL('../',import.meta.url);
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/sketch-hud.css"><link rel="stylesheet" href="/fidelity-ui.css"><svg id="minimap" viewBox="-250 -250 500 500"><circle r="244" fill="#ede3e6" fill-opacity=".7" stroke="#947285"/><g id="map-static"></g><g id="map-dynamic"></g></svg><script type=module>import {Minimap} from "/src/minimap.js";window.map=new Minimap();window.roots=new Map([["me",{position:{x:0,z:0},rotation:{y:0}}]]);window.monsters=[{id:"boss-near",active:true,boss:true,position:[25,0,18]},{id:"boss-far",active:true,boss:true,position:[-120,0,-65]},{id:"wild",active:true,position:[-21,0,16]}];window.tick=t=>map.update(t,roots,"me",{active:true,position:[32,0,-12]},monsters,null,null,null,new Map(),{});tick(1);window.ready=true;</script>';
 await page.route('http://map.test/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:html});
  if(!path.startsWith('/src/')&&!['/sketch-hud.css','/fidelity-ui.css'].includes(path))return route.abort();
  return route.fulfill({contentType:path.endsWith('.css')?'text/css':'application/javascript',body:await readFile(new URL(path.slice(1),root),'utf8')});
 });
 await page.goto('http://map.test/');await page.waitForFunction(()=>window.ready===true);
 const markers=page.locator('[data-map-kind=boss]'),map=page.locator('#minimap');
 assert.equal(await markers.count(),2);
 assert.equal(await markers.nth(0).locator('path').count(),2);
 const box=await map.boundingBox();assert.ok(box.width>=80&&box.width<100);
 // The head must be recognizable rather than a subpixel dot on the 80px map.
 const visual=await markers.nth(0).evaluate(el=>{
  const p=el.lastElementChild,m=p.getScreenCTM();
  return {red:p.getAttribute('stroke')||el.getAttribute('stroke'),width:Number(p.getAttribute('stroke-width'))*Math.hypot(m.a,m.b),head:p.getBoundingClientRect().width};
 });
 assert.equal(visual.red,'#ff160b');assert.ok(visual.width>=.8&&visual.head>9,JSON.stringify(visual));
 assert.equal(await markers.nth(1).getAttribute('data-map-offscreen'),'true');
 await map.screenshot({path:process.env.MAP_SCREENSHOT||'/tmp/v449-minimap.png'});
 const before=await markers.nth(0).evaluate(el=>{window.originalMarker=el;return Number(el.getAttribute('x'));});
 await page.evaluate(()=>{monsters[0].position=[27,0,18];tick(2);});
 assert.equal(await markers.nth(0).evaluate(el=>el===window.originalMarker),true);
 assert.equal(Number(await markers.nth(0).getAttribute('x')),before+2);
 await page.evaluate(()=>{monsters[1].active=false;tick(3);});assert.equal(await markers.count(),1);
 assert.deepEqual(errors,[]);
 console.log('BOSS_MINIMAP_OK',JSON.stringify({mobileMap:box.width,visual,edgeMarker:true,identityReuse:true}));
}finally{await browser.close();}
