import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const origin='http://boss-reward.test',root=new URL('../',import.meta.url);
const html=`<!doctype html><html lang="en"><meta name=viewport content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/wanted-list.css"><script type=module>
import {bindGmBossRewards} from '/src/gm-boss-rewards.js';
import {initUiLanguage,setUiLanguage} from '/src/ui-language.js';
initUiLanguage();setUiLanguage('en');
const ui=new EventTarget();ui.isGM=()=>true;window.posts=[];window.data={bossName:'Tod',artistName:'Original Artist',selection:null,options:[{kind:'monster',id:'m',name:'Original creature',artistName:'Original Artist'},{kind:'wing',id:'w',name:'Original wing',artistName:'Original Artist'},{kind:'headwear',id:'h',name:'Original mask',artistName:'Original Artist'}]};
const network={async request(path,opts){if(opts.method==='POST'){posts.push(opts.body);data.selection=opts.body.selection;}return structuredClone(data)}};
window.openReward=()=>ui.dispatchEvent(new CustomEvent('gm-boss-reward-open',{detail:{id:'boss-id'}}));bindGmBossRewards(ui,network);window.ready=true;
</script>`;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const viewport of [{width:375,height:628},{width:1280,height:800}]){
  const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(origin+'/**',async r=>{const p=new URL(r.request().url()).pathname;if(p==='/')return r.fulfill({contentType:'text/html',body:html});
   try{return r.fulfill({body:await readFile(new URL(decodeURIComponent(p.slice(1)),root)),contentType:p.endsWith('.css')?'text/css':'application/javascript'});}catch{return r.abort();}});
  await page.goto(origin);await page.waitForFunction(()=>window.ready);await page.evaluate(()=>openReward());
  const dlg=page.locator('.gm-boss-reward-dialog');await dlg.waitFor({state:'visible'});const category=dlg.locator('select').nth(0),item=dlg.locator('select').nth(1),save=dlg.locator('button[type=submit]');
  await category.selectOption('monster');assert.equal(await save.isDisabled(),true);
  assert.match(await item.textContent(),/Original creature.*Original Artist/);assert.doesNotMatch(await item.textContent(),/Original wing|Original mask/);
  await item.selectOption('m');await save.click();await page.waitForFunction(()=>posts.length===1);assert.deepEqual(await page.evaluate(()=>posts[0]),{bossId:'boss-id',selection:{kind:'monster',id:'m'}});
  await dlg.locator('header button').click();await page.evaluate(()=>openReward());await dlg.waitFor({state:'visible'});await page.waitForFunction(()=>document.querySelector('.gm-boss-reward-dialog select')?.value==='monster');assert.equal(await item.inputValue(),'m');
  await category.selectOption('wing');assert.equal(await item.inputValue(),'');assert.equal(await save.isDisabled(),true);await item.selectOption('w');await save.click();await page.waitForFunction(()=>posts.length===2);
  await category.selectOption('headwear');await item.selectOption('h');await save.click();await page.waitForFunction(()=>posts.length===3);
  await category.selectOption('auto');assert.equal(await item.isDisabled(),true);await save.click();await page.waitForFunction(()=>posts.length===4);assert.deepEqual(await page.evaluate(()=>posts.map(p=>p.selection)),[{kind:'monster',id:'m'},{kind:'wing',id:'w'},{kind:'headwear',id:'h'},null]);assert.deepEqual(errors,[]);await page.close();
 }
 console.log('V496_BOSS_REWARD_BROWSER_OK: category, exact original artwork, author credit, persistent selection, change and reset');
}finally{await browser.close();}
