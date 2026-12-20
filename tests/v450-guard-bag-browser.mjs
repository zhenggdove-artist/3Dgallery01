import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium,webkit} from 'playwright';
const root=new URL('../',import.meta.url),safari=process.env.GUARD_BAG_ENGINE==='webkit';
const browser=safari?await webkit.launch({headless:true}):await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fidelity-ui.css"><body class="panel-open"><aside id="panel"><main id="panel-content"></main></aside><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><script type="module">
 import {renderOriginalBag,refreshBagGuardInspection} from '/src/bag-view.js';
 const profile={inventory:[],inventoryInstances:[],equipment:{},guards:[{id:'ink',name:'Ink',media:'ink-a',level:7,xp:100,equipped:true,price:0},{id:'cat',name:'Cat',media:'cat-a',level:4,xp:50,equipped:false,price:0}]};
 window.requests=[];window.actions=[];
 window.ui={content:document.getElementById('panel-content'),world:{profile,monsters:[{id:'ink',active:true,hp:100,maxHp:470,damage:13}]},bagCategory:'monsters',emit(type,data){if(type==='guard-detail')requests.push(data);if(type==='server-action')actions.push(data);}};
 window.render=()=>renderOriginalBag(ui,ui.world.profile);
 window.update=(p,full=false)=>{ui.world.profile=p;if(full)render();else refreshBagGuardInspection(ui,p);};
 window.stats=(r,x)=>requests[r].resolve(x);
 window.statPayload=(level,xp,skills)=>({level,xp,hp:115,maxHp:470,damage:13,defense:12,skills,drive:50,path:'direct',pace:1,drawingScore:84,drawingComment:'detail'});
 render();window.ready=true;
 </script>`;
 await page.route('http://bag.test/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:html});
  if(path==='/src/item-preview.js')return route.fulfill({contentType:'application/javascript',body:'export const guardThumbnail=()=>"<span></span>",previewMarkup=()=>"",hydrateItemPreviews=async()=>{};'});
  if(path==='/fidelity-ui.css')return route.fulfill({contentType:'text/css',body:await readFile(new URL(path.slice(1),root),'utf8')});
  if(!path.startsWith('/src/')&&!path.startsWith('/vendor/three/'))return route.abort();
  return route.fulfill({contentType:'application/javascript',body:await readFile(new URL(path.slice(1),root),'utf8')});
 });
 await page.goto('http://bag.test/');await page.waitForFunction(()=>window.ready===true);
 const ink=page.locator('[data-guard-item=ink]'),details=page.locator('#bag-detail'),bar=details.locator('progress');
 await ink.tap();assert.equal(await bar.evaluate(n=>n.value),100);
 await page.evaluate(()=>{const p=structuredClone(ui.world.profile);p.guards[0].xp=350;window.originalDetail=document.querySelector('[data-guard-stats]');update(p,true);});
 assert.equal(await bar.evaluate(n=>n.value),350);
 assert.equal(await details.locator('[data-guard-stats]').evaluate(n=>n===window.originalDetail),true);
 assert.equal(await page.evaluate(()=>requests.length),1);
 await page.evaluate(()=>stats(0,statPayload(7,100,['stomp'])));
 assert.match(await details.innerText(),/HP 100 \/ 470 · ATK 13/);
 assert.match(await details.innerText(),/技能 震地/);
 assert.ok(await details.evaluate(n=>parseFloat(getComputedStyle(n).maxHeight)>150),'monster panel has enough space for detailed information');
 assert.equal(await bar.evaluate(n=>n.value),350,'stale detail response must not roll back XP');
 await page.evaluate(()=>{const p=structuredClone(ui.world.profile);p.guards[0].xp=375;ui.world.monsters[0].hp=88;update(p);});
 assert.match(await details.innerText(),/HP 88 \/ 470/);assert.equal(await bar.evaluate(n=>n.value),375);assert.equal(await page.evaluate(()=>requests.length),1);
 await page.evaluate(()=>{const p=structuredClone(ui.world.profile);p.guards[0].level=8;p.guards[0].xp=40;update(p,true);});
 assert.equal(await page.evaluate(()=>requests.length),2);assert.equal(await bar.evaluate(n=>n.max),800);
 await page.evaluate(()=>stats(1,statPayload(8,40,['stomp','beam'])));
 assert.match(await details.innerText(),/技能 震地、光束/);
 // Switch selection while a request is outstanding: old callback must not
 // modify the new selection; a second tap still performs the original action.
 await page.locator('[data-guard-item=cat]').tap();
 assert.match(await details.innerText(),/Cat/);assert.equal(await bar.evaluate(n=>n.value),50);
 await page.evaluate(()=>{stats(1,statPayload(8,40,['beam']));stats(2,statPayload(4,50,['venom']));});
 assert.match(await details.innerText(),/技能 毒液/);
 await page.locator('[data-guard-item=cat]').evaluate(el=>{el.click();el.click();});
 assert.ok(await page.evaluate(()=>actions.some(a=>a.action==='guard-equip'&&a.guardId==='cat')));
 await page.locator('[data-category=comfort]').tap();assert.equal(await details.locator('progress').count(),0);
 assert.deepEqual(errors,[]);
 console.log('GUARD_BAG_PERSISTENT_DETAIL_OK');
}finally{await browser.close();}
