import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const base='http://notice-stack.test',root=new URL('../',import.meta.url);
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox']}: {})});
try{
 const page=await browser.newPage({viewport:{width:640,height:480}});
 await page.route(base+'/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path!=='/__notice-stack-v393'){
   const type=path.endsWith('.css')?'text/css':path.endsWith('.js')?'application/javascript':null;
   if(type)try{return await route.fulfill({contentType:type,body:await readFile(new URL(path.slice(1),root),'utf8')});}catch{}
   return route.abort();
  }
  return route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="stylesheet" href="/fidelity-ui.css"><link rel="stylesheet" href="/wing-atelier.css"><style>#map-cluster{position:fixed;top:12px;right:12px;width:100px;height:100px}</style><div id="hud"><div id="map-cluster"><button id="monster-gift-button" hidden></button><button id="wing-gift-button" hidden></button><button id="artist-gift-button" hidden></button><button id="mask-gift-button" hidden></button><button id="player-mail-new" hidden>NEW</button></div></div>'});
 });
 await page.goto(base+'/__notice-stack-v393');
 const result=await page.evaluate(async()=>{
  const {ControlLayout}=await import('/src/control-layout.js');
  const ids=['player-mail-new','monster-gift-button','wing-gift-button','artist-gift-button','mask-gift-button'],nodes=ids.map(id=>document.getElementById(id)),cluster=document.getElementById('map-cluster'),layout=new ControlLayout({layoutArtworkPrompt(){}});
  const cases=[];const read=()=>nodes.map(n=>n.hidden?null:Math.round(n.getBoundingClientRect().top));
  const groups=[[0],[1,2],[3],[4]];
  const all=(name,slots)=>{for(let mask=0;mask<32;mask++){
   nodes.forEach((n,i)=>n.hidden=!(mask&(1<<i)));
   const expected=[null,null,null,null,null];let j=0;
   for(const group of groups)if(group.some(i=>!nodes[i].hidden)){for(const i of group)if(!nodes[i].hidden)expected[i]=slots[j];j++;}
   const active=nodes.filter(n=>!n.hidden).map(n=>n.getBoundingClientRect());
   const noOverlap=active.every((a,i)=>active.slice(i+1).every(b=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top));
   cases.push({name,mask,actual:read(),expected,noOverlap});
  }};
  layout.apply();all('default',[120,156,192,228]);
  const r=(x,y)=>({x,y,w:.1,h:.1});layout.config={controls:{mail:r(.3,.2),wingGift:r(.3,.35),artistGift:r(.3,.5),maskGift:r(.3,.65)}};layout.apply();
  all('custom',[90,159,227,295]);
  cluster.setAttribute('data-notice-layout-editing','');nodes.forEach(n=>n.hidden=true);nodes[2].hidden=nodes[3].hidden=nodes[4].hidden=false;
  cases.push({name:'edit',actual:read(),expected:[null,null,159,227,295],noOverlap:true});
  cluster.removeAttribute('data-notice-layout-editing');layout.config={controls:{wingGift:r(.3,.35)}};layout.apply();all('mixed',[120,159,192,228]);
  layout.config=null;layout.apply();all('reset',[120,156,192,228]);return cases;
 });
 for(const c of result){assert.deepEqual(c.actual,c.expected,JSON.stringify(c));assert.equal(c.noOverlap,true,JSON.stringify(c));}
 console.log('V486 all notification visibility/layout combinations passed: '+result.length);
}finally{await browser.close();}

// V487: run the real guide and scroll windows as part of the existing HUD gate.
await import("./v487-scroll-frames-browser.mjs");
await import("./v483-entry-guide-browser.mjs");
