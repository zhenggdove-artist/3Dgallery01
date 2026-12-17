import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:640,height:480}});
 await page.route('**/__notice-stack-v393',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="stylesheet" href="/fidelity-ui.css"><link rel="stylesheet" href="/wing-atelier.css"><style>#map-cluster{position:fixed;top:12px;right:12px;width:100px;height:100px}</style><div id="hud"><div id="map-cluster"><button id="wing-gift-button" hidden></button><button id="artist-gift-button" hidden></button><button id="player-mail-new" hidden>NEW</button></div></div>'}));
 await page.goto(base+'/__notice-stack-v393');
 const result=await page.evaluate(async()=>{
  const {ControlLayout}=await import('/src/control-layout.js');
  const ids=['player-mail-new','wing-gift-button','artist-gift-button'],nodes=ids.map(id=>document.getElementById(id)),cluster=document.getElementById('map-cluster'),layout=new ControlLayout({layoutArtworkPrompt(){}});
  const cases=[];const read=()=>nodes.map(n=>n.hidden?null:Math.round(n.getBoundingClientRect().top));
  const all=(name,expected)=>{for(let mask=0;mask<8;mask++){nodes.forEach((n,i)=>n.hidden=!(mask&(1<<i)));let j=0;cases.push({name,mask,actual:read(),expected:nodes.map(n=>n.hidden?null:expected[j++])});}};
  layout.apply();all('default',[120,156,192]);
  const r=(x,y)=>({x,y,w:.1,h:.1});layout.config={controls:{mail:r(.3,.2),wingGift:r(.3,.35),artistGift:r(.3,.5)}};layout.apply();
  const custom=[90,159,227];all('custom',custom);
  cluster.setAttribute('data-notice-layout-editing','');nodes[0].hidden=true;nodes[1].hidden=false;nodes[2].hidden=false;cases.push({name:'edit',actual:read(),expected:[null,159,227]});
  cluster.removeAttribute('data-notice-layout-editing');layout.config={controls:{wingGift:r(.3,.35)}};layout.apply();all('mixed',[120,159,192]);
  layout.config=null;layout.apply();all('reset',[120,156,192]);return cases;
 });
 for(const c of result)assert.deepEqual(c.actual,c.expected,JSON.stringify(c));
 console.log('V393 notification visibility combinations passed: '+result.length);
}finally{await browser.close();}
