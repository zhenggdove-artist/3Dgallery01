import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/__chat-keyboard-v398',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/sketch-hud.css"><link rel="stylesheet" href="/fidelity-ui.css"><div id="hud"><section id="chat-hud"><header id="chat-resize"><button id="chat-toggle">−</button><span>CHAT</span></header><div id="chat-messages"></div><form id="chat-form"><input id="chat-input"></form></section><div id="comfort-hotbar"><button class="comfort-quick-slot">1</button></div></div><script type="module">import {bindChatLayout} from "/src/chat-layout.js";const vv=new EventTarget();Object.assign(vv,{width:390,height:844,offsetLeft:0,offsetTop:0});Object.defineProperty(window,"visualViewport",{configurable:true,value:vv});window.viewport=(height,top=0)=>{vv.height=height;vv.offsetTop=top;vv.dispatchEvent(new Event("resize"));vv.dispatchEvent(new Event("scroll"));};window.layout=bindChatLayout();layout.applyDefault({x:.45,y:.75,revision:1});const input=document.querySelector("#chat-input");input.addEventListener("focus",()=>layout.setTyping(true));input.addEventListener("blur",()=>layout.setTyping(false));window.ready=true;</script>'}));
 await page.goto(base+'/__chat-keyboard-v398');await page.waitForFunction(()=>window.ready===true);
 const chat=page.locator('#chat-hud'),hotbar=page.locator('#comfort-hotbar'),input=page.locator('#chat-input');
 await page.waitForFunction(()=>document.getElementById('chat-hud').style.top!=='');
 const original=await chat.boundingBox();
 await input.focus();assert.equal(await hotbar.isVisible(),false);
 await page.evaluate(()=>viewport(400,90));
 await page.waitForFunction(()=>document.querySelector('#chat-hud').getBoundingClientRect().bottom<=482);
 await input.blur();
 await page.waitForTimeout(200);
 assert.equal(await hotbar.isVisible(),false,'blur must not expose hotbar during the keyboard animation');
 await page.evaluate(()=>viewport(844,90));
 await page.waitForTimeout(200);
 assert.equal(await hotbar.isVisible(),false,'height restored but viewport still panned');
 await page.evaluate(()=>viewport(844,0));
 await page.waitForFunction(()=>!document.body.classList.contains('chat-typing'));
 assert.equal(await hotbar.isVisible(),true);
 assert.deepEqual(await chat.boundingBox(),original,'saved anchor restored exactly');
 // A second session closes the native keyboard without a blur event.
 await input.focus();await page.evaluate(()=>viewport(420,70));
 await page.waitForFunction(()=>document.querySelector('#chat-hud').getBoundingClientRect().bottom<=482);
 await page.evaluate(()=>viewport(844,0));
 await page.waitForFunction(()=>!document.body.classList.contains('chat-typing'));
 assert.equal(await input.evaluate(n=>n===document.activeElement),false);
 assert.deepEqual(await chat.boundingBox(),original);
 assert.equal(await hotbar.isVisible(),true);
 // Safari can stop sending viewport events after blur with both a stale
 // offset and a stale keyboard height. Recovery must not need another tap.
 await input.focus();await page.evaluate(()=>viewport(395,100));
 await page.waitForFunction(()=>document.querySelector('#chat-hud').getBoundingClientRect().bottom<=487);
 const pinned=await page.evaluate(()=>{
  const r=document.querySelector('#hud').getBoundingClientRect();
  return [r.top-visualViewport.offsetTop,r.height];
 });
 assert.deepEqual(pinned,[0,844],'HUD must stay pinned to the original visible origin and layout size');
 await input.blur();await page.waitForTimeout(1850);
 assert.equal(await hotbar.isVisible(),true,'stale visual viewport must not leave typing active');
 assert.deepEqual(await chat.boundingBox(),original,'stale metrics cannot replace the anchor');
 await page.evaluate(()=>viewport(844,0));
 // WebViews that also shrink innerHeight must not constantly resize WebGL.
 await input.focus();
 const heights=await page.evaluate(async()=>{
  const originalHeight=Object.getOwnPropertyDescriptor(window,'innerHeight');const {viewHeight}=await import('/src/gm-mobile-preview.js'),out=[];
  for(const h of [745,600,409,470,720,844]){
   Object.defineProperty(window,'innerHeight',{value:h,configurable:true});
   viewport(h);window.dispatchEvent(new Event('resize'));
   await new Promise(requestAnimationFrame);out.push(viewHeight());
  }
  Object.defineProperty(window,'innerHeight',originalHeight);return out;
 });
 assert.deepEqual(heights,Array(6).fill(844));
 await page.waitForFunction(()=>!document.body.classList.contains('chat-typing'));
 assert.deepEqual(await chat.boundingBox(),original);

 // Reopening while a delayed blur is settling must cancel its cleanup.
 await input.focus();await page.evaluate(()=>viewport(450));await input.blur();await input.focus();
 await page.waitForTimeout(220);assert.equal(await hotbar.isVisible(),false);
 await input.blur();await page.evaluate(()=>viewport(844));
 await page.waitForFunction(()=>!document.body.classList.contains('chat-typing'));
 assert.deepEqual(await chat.boundingBox(),original);
 // Visual viewport and innerHeight can both remain stale beyond blur.
 await input.focus();
 await page.evaluate(()=>{
  window.savedHeight=Object.getOwnPropertyDescriptor(window,'innerHeight');
  Object.defineProperty(window,'innerHeight',{value:395,configurable:true});
  window.globalResizes=0;
  window.addEventListener('resize',()=>window.globalResizes++,{once:true});
  viewport(395,100);
 });
 await input.blur();
 await page.waitForFunction(()=>!document.body.classList.contains('chat-typing'));
 assert.equal(await page.evaluate(()=>window.globalResizes),0,'blur dispatched a global resize at keyboard height');
 assert.equal(await page.evaluate(async()=>{
  window.dispatchEvent(new Event('resize'));
  return (await import('/src/gm-mobile-preview.js')).viewHeight();
 }),844,'late native resize must not shrink the drawing buffer');
 await page.evaluate(()=>{
  Object.defineProperty(window,'innerHeight',window.savedHeight);
  viewport(844);window.dispatchEvent(new Event('resize'));
 });
 // Force an overlap outside typing; chat must own hit-testing in all sizes.
 await page.evaluate(()=>{
  const c=document.querySelector('#chat-hud'),h=document.querySelector('#comfort-hotbar'),r=c.getBoundingClientRect();
  Object.assign(h.style,{left:(r.left+10)+'px',top:(r.top+10)+'px',right:'auto',bottom:'auto'});
 });
 assert.equal(await page.evaluate(()=>{
  const r=document.querySelector('#comfort-hotbar').getBoundingClientRect();
  return !!document.elementFromPoint(r.left+10,r.top+10)?.closest('#chat-hud');
 }),true,'chat must win the overlap even without focus');
 await page.evaluate(()=>document.querySelector('#comfort-hotbar').removeAttribute('style'));
 // Exercise native TouchList routing without depending on synthetic clicks.
 await page.evaluate(async()=>{
  const {bindHudMultitouch}=await import('/src/hud-multitouch.js');
  const hud=document.querySelector('#hud');
  hud.insertAdjacentHTML('beforeend','<div id="mobile-stick" style="position:fixed;display:block;left:5px;top:5px;width:50px;height:50px;pointer-events:auto"><i></i></div><div id="dock" style="position:fixed;display:block;left:5px;top:65px;width:50px;height:50px;pointer-events:auto"><button data-action="jump">J</button></div><div id="map-cluster" style="position:fixed;left:100px;top:5px;right:auto;bottom:auto;width:150px;height:140px;pointer-events:auto"><button id="graphics-button" style="position:absolute;left:0;top:0;width:40px;height:40px;pointer-events:auto">G</button><button id="photo-button" style="position:absolute;left:65px;top:0;width:40px;height:40px;pointer-events:auto">P</button></div>');
  window.hudCounts={graphics:0,photo:0};
  for(const key of ['graphics','photo'])document.getElementById(key+'-button').onclick=()=>hudCounts[key]++;
  bindHudMultitouch(hud);
  const make=(id,el,dx=0)=>{const r=el.getBoundingClientRect();return new Touch({identifier:id,target:el,clientX:r.left+r.width/2+dx,clientY:r.top+r.height/2});};
  const send=(type,el,touches,changedTouches)=>el.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches,changedTouches,targetTouches:changedTouches}));
  const stick=document.querySelector('#mobile-stick'),jump=document.querySelector('[data-action=jump]'),g=document.querySelector('#graphics-button'),p=document.querySelector('#photo-button');
  const held=make(1,stick),j=make(2,jump),gt=make(3,g),pt=make(4,p);
  send('touchstart',stick,[held],[held]);
  send('touchstart',g,[held,gt],[gt]);send('touchend',g,[held],[gt]);
  send('touchstart',jump,[held,j],[j]);
  send('touchstart',p,[held,j,pt],[pt]);send('touchend',p,[held,j],[pt]);
  // Cancellation and drag-away must not activate; keyboard and mouse clicks
  // still go through the original click handler.
  send('touchstart',g,[held,gt],[gt]);send('touchcancel',g,[held],[gt]);
  send('touchstart',g,[held,gt],[gt]);const moved=make(3,g,35);
  send('touchmove',g,[held,moved],[moved]);send('touchend',g,[held],[gt]);
  g.click();
 });
 assert.deepEqual(await page.evaluate(()=>hudCounts),{graphics:2,photo:1});
 assert.deepEqual(errors,[]);
 console.log('V398 chat keyboard lifecycle, delayed viewport pan, hotbar isolation and anchor restoration passed.');
}finally{await browser.close();}
