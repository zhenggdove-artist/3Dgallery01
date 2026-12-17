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
 assert.deepEqual(errors,[]);
 console.log('V398 chat keyboard lifecycle, delayed viewport pan, hotbar isolation and anchor restoration passed.');
}finally{await browser.close();}
