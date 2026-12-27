import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const origin='http://boss-reward.test',root=new URL('../',import.meta.url);
const html=`<!doctype html><html lang="en"><meta name=viewport content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/wing-atelier.css"><link rel="stylesheet" href="/fidelity-ui.css"><link rel="stylesheet" href="/wanted-list.css"><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><script type=module>
import * as THREE from 'three';
import {AdventureView} from '/src/adventure-view.js';
import {bindGmBossRewards} from '/src/gm-boss-rewards.js';
import {initUiLanguage,setUiLanguage} from '/src/ui-language.js';
initUiLanguage();setUiLanguage('en');
const ui=new EventTarget();ui.isGM=()=>true;ui.world={customWings:[{id:'h',design:'painted-mask',strokes:[{tool:'brush',color:'#ff0033',size:40,opacity:1,points:[[.2,.2],[.8,.8]]}]}]};window.posts=[];
window.data={bossName:'Tod',artistName:'Original Artist',selection:null,rewardRevision:0,active:true,featureEligible:true,featured:false,featurePinned:false,featuredBossId:'dream-id',featuredBossName:'dream',effectiveIds:['w','h'],options:[{kind:'monster',id:'m',media:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',name:'Original creature',artistName:'Original Artist'},{kind:'wing',id:'w',name:'Original wing',artistName:'Original Artist'},{kind:'headwear',id:'h',name:'Original mask',artistName:'Original Artist'}]};
const network={base:location.origin,async request(path,opts){if(opts.method==='POST'){posts.push(opts.body);if(opts.body.action==='feature'){data.featured=opts.body.featured;data.featurePinned=data.featured;data.featuredBossId=data.featured?'boss-id':null;data.featuredBossName=data.featured?'Tod':null;}else{data.selection=opts.body.selection;data.rewardRevision++;data.effectiveIds=data.selection?[data.selection.id]:['w','h'];}}if(path.includes('&art=w'))return {art:{id:'w',design:'painted-wing',color:'#00eeaa',outline:[[0,0],[1,0],[1,1],[0,0]],strokes:[]}};return structuredClone(data)}};
const atlas=document.createElement('canvas');atlas.width=1024;atlas.height=512;const ctx=atlas.getContext('2d');ctx.fillStyle='#ff1122';ctx.fillRect(65,65,125,125);
const blob=await new Promise(resolve=>atlas.toBlob(resolve));atlas.width=atlas.height=0;
const originalFetch=window.fetch;window.fetch=(url,opts)=>String(url).includes('/api/media/')?Promise.resolve(new Response(blob)):originalFetch(url,opts);
window.lootScene=new THREE.Scene();window.lootView=new AdventureView(lootScene);
window.testLoot=()=>lootView.syncLoot({groundDrops:[{id:'drop',kind:'artist-boss-monster-reward',rewardMedia:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',name:'Original creature',position:[1,0,1]}]});
window.clearLoot=()=>lootView.syncLoot({groundDrops:[]});
window.openReward=()=>ui.dispatchEvent(new CustomEvent('gm-boss-reward-open',{detail:{id:'boss-id'}}));bindGmBossRewards(ui,network);window.ready=true;
</script>`;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const viewport of [{width:375,height:628},{width:1280,height:800}]){
  const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(origin+'/**',async r=>{const p=new URL(r.request().url()).pathname;if(p==='/')return r.fulfill({contentType:'text/html',body:html});
   try{return r.fulfill({body:await readFile(new URL(decodeURIComponent(p.slice(1)),root)),contentType:p.endsWith('.css')?'text/css':p.endsWith('.ttf')?'font/ttf':'application/javascript'});}catch{return r.abort();}});
  await page.goto(origin);await page.waitForFunction(()=>window.ready);
  await page.evaluate(()=>testLoot());await page.waitForFunction(()=>lootScene.children[0]?.children[0]?.material.map.image.getContext('2d').getImageData(80,80,1,1).data[0]===255);
  assert.equal(await page.evaluate(()=>lootScene.children[0].children[0].isSprite),true);
  await page.evaluate(()=>clearLoot());assert.equal(await page.evaluate(()=>lootScene.children.length),0);
  await page.evaluate(()=>openReward());
  const dlg=page.locator('.gm-boss-reward-dialog');await dlg.waitFor({state:'visible'});const category=dlg.locator('select'),grid=dlg.locator('.gm-boss-reward-grid'),save=dlg.locator('button[type=submit]');
  const choose=async(kind,id)=>{await category.selectOption(kind);assert.equal(await save.isDisabled(),true);await grid.locator('[data-reward-id="'+id+'"]').click();assert.equal(await save.isDisabled(),false);};
  assert.match(await dlg.textContent(),/Currently announced BOSS: dream/);assert.equal(await dlg.locator('input[type=checkbox]').isChecked(),false);
  await choose('monster','m');
  assert.match(await grid.textContent(),/Original creature.*Original Artist/);assert.doesNotMatch(await grid.textContent(),/Original wing|Original mask/);
  await page.waitForFunction(()=>document.querySelector('.gm-boss-reward-art canvas')?.getContext('2d').getImageData(80,80,1,1).data[0]===255);
  if(process.env.BOSS_REWARD_SCREENSHOT_DIR)await page.screenshot({path:process.env.BOSS_REWARD_SCREENSHOT_DIR+'/gm-'+viewport.width+'.png'});
  await save.click();await page.waitForFunction(()=>posts.length===1);assert.deepEqual(await page.evaluate(()=>posts[0]),{bossId:'boss-id',selection:{kind:'monster',id:'m'},expectedRevision:0});await page.waitForFunction(()=>document.querySelector('.gm-boss-reward-dialog')?.textContent.includes('Currently announced BOSS: dream'));
  const toggle=dlg.locator('input[type=checkbox]'),featureSave=dlg.getByRole('button',{name:'Save featured BOSS'});await toggle.check();await featureSave.click();await page.waitForFunction(()=>posts.length===2);assert.deepEqual(await page.evaluate(()=>posts[1]),{bossId:'boss-id',action:'feature',featured:true,expectedFeaturedId:'dream-id'});await page.waitForFunction(()=>document.querySelector('.gm-boss-reward-dialog')?.textContent.includes('Currently announced BOSS: Tod'));
  await dlg.locator('header button').click();await page.evaluate(()=>openReward());await dlg.waitFor({state:'visible'});await page.waitForFunction(()=>document.querySelector('.gm-boss-reward-dialog select')?.value==='monster');assert.equal(await grid.locator('[data-reward-id=m]').getAttribute('aria-pressed'),'true');
  await choose('wing','w');await grid.locator('canvas[role=img]').waitFor();assert.equal(await grid.locator('canvas[role=img]').getAttribute('aria-label'),'Original wing');await page.waitForFunction(()=>{const c=document.querySelector('.gm-boss-reward-art canvas');if(!c)return false;const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;for(let i=0;i<d.length;i+=4)if(d[i+3]>210&&d[i]<64&&d[i+1]>180&&d[i+2]>110)return true;return false;});await save.click();await page.waitForFunction(()=>posts.length===3);
  await choose('headwear','h');await page.waitForFunction(()=>document.querySelector('.gm-boss-reward-art canvas')?.getContext('2d').getImageData(128,128,1,1).data[0]===255);await save.click();await page.waitForFunction(()=>posts.length===4);
  await category.selectOption('auto');assert.equal(await grid.locator('[data-reward-id]').count(),0);await save.click();await page.waitForFunction(()=>posts.length===5);assert.deepEqual(await page.evaluate(()=>posts.filter(p=>p.action!=='feature').map(p=>p.selection)),[{kind:'monster',id:'m'},{kind:'wing',id:'w'},{kind:'headwear',id:'h'},null]);await toggle.uncheck();await featureSave.click();await page.waitForFunction(()=>posts.length===6);assert.deepEqual(await page.evaluate(()=>posts[5]),{bossId:'boss-id',action:'feature',featured:false,expectedFeaturedId:'boss-id'});await page.waitForFunction(()=>document.querySelector('.gm-boss-reward-dialog')?.textContent.includes('Currently announced BOSS: None'));assert.deepEqual(errors,[]);await page.close();
 }
 console.log('V498_BOSS_REWARD_BROWSER_OK: original thumbnails, category, exact original artwork, author credit, persistent selection, change and reset');
}finally{await browser.close();}
