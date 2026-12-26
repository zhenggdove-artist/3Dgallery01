import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
const root=new URL('../',import.meta.url),browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const viewport of [{width:390,height:844},{width:1280,height:800}]){
 const page=await browser.newPage({viewport});const errors=[],mediaRequests=[];page.on('pageerror',e=>errors.push(e.message));
 const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/wanted-list.css"><body class="panel-open"><aside id="panel" class="wanted-window collect-window"><header><h2>Collect</h2></header><main id="panel-content"></main></aside><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><script type="module">
 import {bindCollect} from '/src/collect.js';import {setUiLanguage} from '/src/ui-language.js';
 setUiLanguage('en');
 const ui=new EventTarget();ui.panelName='collect';ui.isGM=()=>true;ui.openPanel=name=>{ui.panelName=name;ui.dispatchEvent(new CustomEvent('collect-open',{detail:{admin:name==='gm-monster-catalogue'}}));ui.dispatchEvent(new CustomEvent('panel',{detail:{open:true,name}}));};ui.content=document.querySelector('#panel-content');window.ui=ui;
 window.calls=[];const entries=['guardian','wild','boss'].map((kind,i)=>({kind,media:'00000000-0000-4000-8000-00000000000'+i,artistName:'Artist',name:'Monster '+i}));
 const c=document.createElement('canvas');c.width=1024;c.height=512;const ctx=c.getContext('2d');ctx.fillStyle='red';ctx.fillRect(20,40,100,100);window.atlas=c.toDataURL().split(',')[1];
 const hidden=new Set();bindCollect(ui,{base:location.origin,request:async(path,options)=>{calls.push({path,method:options.method||'GET'});if(path==='/api/gm/monster-catalogue'&&options.method==='POST'){const {action,media}=options.body;if(action==='remove')hidden.add(media);else hidden.delete(media);return {ok:true,hidden:action==='remove'};}if(path.startsWith('/api/gm/monster-catalogue'))return {entries:entries.map(e=>({...e,hidden:hidden.has(e.media)})),page:0,more:false,total:3};if(path.startsWith('/api/monster-catalogue'))return {entries:entries.filter(e=>!hidden.has(e.media)),page:0,more:false,total:3-hidden.size};return {entries:[],comments:0,sales:0,rewarded:false,more:false};}},null);
 ui.dispatchEvent(new Event('collect-open'));window.ready=true;
 </script>`;
 await page.route('http://catalog.test/**',async route=>{
 const path=new URL(route.request().url()).pathname;
 if(path==='/')return route.fulfill({contentType:'text/html',body:html});
 if(path.startsWith('/api/media/')){mediaRequests.push(path);return route.fulfill({contentType:'image/png',body:Buffer.from(await page.evaluate(()=>atlas),'base64')});}
 if(!path.startsWith('/src/')&&!path.startsWith('/vendor/')&&!path.startsWith('/art/')&&!path.endsWith('.css'))return route.abort();
 try{return route.fulfill({contentType:path.endsWith('.css')?'text/css':path.endsWith('.jpg')?'image/jpeg':path.endsWith('.svg')?'image/svg+xml':path.endsWith('.json')?'application/json':'application/javascript',body:await readFile(new URL(path.slice(1),root))});}catch{return route.abort();}
 });
 await page.goto('http://catalog.test/');await page.waitForFunction(()=>window.ready);
 await page.getByText('No collected artworks yet.').waitFor();assert.deepEqual(await page.evaluate(()=>calls),[{path:'/api/collect?page=0',method:'POST'}]);assert.equal(mediaRequests.length,0);
 await page.getByRole('button',{name:'Monsters',exact:true}).click();
 await page.locator('.collect-monster-card').first().waitFor();
 await page.waitForFunction(()=>document.querySelector('.collect-monster-card canvas')?.width===256&&document.querySelector('.collect-monster-fallback')?.hidden);
 assert.equal(await page.locator('.collect-monster-card').count(),3);
 assert.ok(await page.evaluate(()=>{const c=document.querySelector('.collect-monster-card canvas'),d=c.getContext('2d').getImageData(0,0,256,256).data;return d.some((v,i)=>i%4===3&&v>0);}));
 const thumb=await page.locator('.collect-monster-stage').first().boundingBox();
 await page.locator('.collect-monster-card').first().click();
 await page.waitForFunction(()=>document.querySelector('.collect-monster-detail canvas')?.width===256&&document.querySelector('.collect-monster-fallback')?.hidden);
 const detail=await page.locator('.collect-monster-detail .collect-monster-stage').boundingBox();
 assert.ok(detail.width>thumb.width);
 assert.ok(await page.evaluate(()=>{const stage=document.querySelector('.collect-monster-detail .collect-monster-stage'),c=stage.querySelector('canvas'),a=stage.getBoundingClientRect(),b=c.getBoundingClientRect();return getComputedStyle(stage).backgroundSize==='contain'&&b.x>a.x&&b.y>a.y&&b.right<a.right&&b.bottom<a.bottom;}));
 const close=page.getByRole('button',{name:'Close monster preview'});
 assert.equal(await close.textContent(),'×');
 assert.equal(await page.getByRole('button',{name:'← Back'}).count(),0);
 assert.ok(await page.evaluate(()=>{const b=document.querySelector('.collect-detail-close'),r=b.getBoundingClientRect(),tabs=b.parentElement.getBoundingClientRect(),stage=document.querySelector('.collect-monster-stage').getBoundingClientRect();return tabs.right-r.right<=2&&r.top>=tabs.top&&r.bottom<=stage.top&&r.width>=26&&r.height>=26;}),'close sits at top-right, above the image');
 await close.press('Enter');
 assert.ok(await page.locator('.collect-monster-card').first().evaluate(b=>document.activeElement===b),'keyboard focus restored');
 assert.equal(await page.locator('.collect-monster-card').count(),3);
 assert.equal((await page.evaluate(()=>calls)).length,2);
 await page.evaluate(()=>ui.openPanel('gm-monster-catalogue'));
 await page.waitForFunction(()=>document.querySelector('.collect-gm-card canvas')?.width===256&&document.querySelector('.collect-gm-card .collect-monster-fallback')?.hidden);
 assert.equal(await page.locator('.collect-gm-card').count(),3);
 page.once('dialog',d=>d.accept());await page.locator('.collect-gm-remove').first().click();
 await page.getByRole('button',{name:'Restore',exact:true}).waitFor();
 await page.evaluate(()=>ui.openPanel('collect'));await page.getByRole('button',{name:'Monsters',exact:true}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.collect-monster-card').length===2);
 assert.equal(await page.locator('.collect-gm-remove').count(),0);
 await page.evaluate(()=>ui.openPanel('gm-monster-catalogue'));await page.getByRole('button',{name:'Restore',exact:true}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.collect-gm-remove[data-catalogue-hidden="false"]').length===3);

 await page.evaluate(()=>{ui.panelName='';ui.dispatchEvent(new CustomEvent('panel',{detail:{open:false}}));});
 assert.equal(await page.locator('.collect-monster-stage').count(),0);
 assert.deepEqual(errors,[]);await page.close();
 }
 console.log('MONSTER_CATALOGUE_BROWSER_OK: Collect entry, tab fetch, actual atlas idle image, complete backdrop, zoom, cleanup');
}finally{await browser.close();}
