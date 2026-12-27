import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const shared=await read('src/shared/wanted-style.js');
const source=(await read('src/wanted-list.js')).replace('./shared/wanted-style.js','data:text/javascript;base64,'+Buffer.from(shared).toString('base64'));
const html=await read('index.html'),menu=html.match(/<nav id="dock"[\s\S]*?<\/nav>/)[0];
const sheets=['styles.css','reletter-theme.css','gun.css','sketch-hud.css','fidelity-ui.css','wing-atelier.css','wall-paint.css','wanted-list.css'];
const css=(await Promise.all(sheets.map(read))).join('\n');
const engine=process.argv[2]||'chromium';
const browser=await (engine==='webkit'?webkit:chromium).launch(engine==='webkit'?{}:process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox']}:{channel:'chrome'});
try{
 for(const viewport of [{width:375,height:620},{width:390,height:664},{width:430,height:820},{width:844,height:390},{width:768,height:1024},{width:1024,height:768},{width:1280,height:800}]){
  const page=await browser.newPage({viewport,hasTouch:viewport.width<1100});
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><div id="hud" class="functions-open">'+menu+'</div><section id="panel" class="wanted-window"><header><div><h2 id="panel-title">Wanted List</h2></div><button id="panel-close">×</button></header><div id="panel-content"></div></section>');
  const result=await page.evaluate(async source=>{
   const {syncWantedButton,bindWantedList}=await import('data:text/javascript;charset=utf-8,'+encodeURIComponent(source));
   let settings={label:'SAVAGE\nDEBRIS\nWanted List',fontSize:13,color:'#ff00ff',align:'center',revision:1};
   const ui=new EventTarget();ui.panelName='wanted-gm';ui.content=document.getElementById('panel-content');ui.world={profile:{name:'Artist'}};ui.toast=console.error;
   const network={base:'https://example.com',request:async()=>({settings,self:{name:'Artist'},entries:[],total:0,pages:1,page:0})};
   syncWantedButton(settings,network.base);bindWantedList(ui,network,()=>{},()=>{});
   ui.dispatchEvent(new CustomEvent('wanted-open',{detail:{admin:true}}));
   await new Promise(r=>setTimeout(r,80));
   const hud=document.getElementById('hud'),live=document.getElementById('wanted-button'),sample=ui.content.querySelector('.wanted-button-preview'),form=sample.closest('form');
   const settle=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const bounds=button=>{const br=button.getBoundingClientRect(),span=button.querySelector('span'),range=document.createRange();range.selectNodeContents(span);const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);return {font:getComputedStyle(span).fontSize,w:br.width,h:br.height,count:rects.length,contained:rects.length>0&&rects.every(r=>r.top>=br.top+.5&&r.bottom<=br.bottom-.5&&r.left>=br.left-.5&&r.right<=br.right+.5),text:span.textContent};};
   const output=[];
   for(const [label,size] of [[settings.label,13],['SAVAGE\n  DEBRIS\nWanted List',18],['極長藝術家名單\n一二三四五六七八\nABCD EFGHIJK\n第四行\n第五行\n第六行',30],['Wanted',18]]){
    settings={...settings,label,fontSize:size,revision:settings.revision+1};
    form.elements.label.value=label;form.elements.fontSize.value=size;form.dispatchEvent(new Event('input',{bubbles:true}));syncWantedButton(settings,network.base);
    await settle();
    output.push({live:bounds(live),preview:bounds(sample)});
   }
   hud.classList.remove('functions-open');await settle();
   settings={...settings,label:'SAVAGE\nDEBRIS\nWanted List',fontSize:25,revision:settings.revision+1};syncWantedButton(settings,network.base);
   hud.classList.add('functions-open');await settle();
   return {output,reopened:bounds(live)};
  },source);
  for(const {live,preview} of result.output){assert.ok(live.contained&&preview.contained,JSON.stringify({engine,viewport,live,preview}));assert.deepEqual(live,preview,JSON.stringify({engine,viewport,live,preview}));}
  assert.ok(result.reopened.contained,JSON.stringify({engine,viewport,reopened:result.reopened}));
  console.log(engine,viewport, result.output.map(x=>x.live.font).join(', '),'unclipped and GM parity');
  await page.close();
 }
}finally{await browser.close();}
