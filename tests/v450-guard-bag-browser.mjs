import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium,webkit} from 'playwright';
const root=new URL('../',import.meta.url),safari=process.env.GUARD_BAG_ENGINE==='webkit';
const browser=safari?await webkit.launch({headless:true}):await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">${['styles.css','src/reletter/fonts.css','reletter-theme.css','gun.css','sketch-hud.css','fidelity-ui.css','wing-atelier.css','wall-paint.css','wanted-list.css'].map(f=>'<link rel="stylesheet" href="/'+f+'">').join('')}<body class="panel-open"><aside id="panel" class="glass-card"><header><div data-gm-panel-drag><small id="panel-kicker">GGTEMPLE</small><h2 id="panel-title">BAG</h2></div><button id="panel-close">×</button></header><div id="panel-content"></div></aside><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><script type="module">
 import {renderOriginalBag,refreshBagGuardInspection} from '/src/bag-view.js';
 import {showMonsterGuildBook} from '/src/entry-presentation.js';
 import {setUiLanguage} from '/src/ui-language.js';window.setUiLanguage=setUiLanguage;
 const profile={inventory:[],inventoryInstances:[],equipment:{},guards:[{id:'ink',name:'Ink',artistName:'Original artist <ink>',media:'ink-a',level:7,xp:100,equipped:true,price:0},{id:'cat',name:'Cat',artistName:'Other artist',media:'cat-a',level:4,xp:50,equipped:false,price:0}]};
 window.requests=[];window.actions=[];
 window.ui={content:document.getElementById('panel-content'),world:{profile,monsters:[{id:'ink',active:true,hp:100,maxHp:470,damage:13}]},bagCategory:'monsters',emit(type,data){if(type==='guard-detail')requests.push(data);if(type==='server-action')actions.push(data);if(type==='monster-guild-book-open')showMonsterGuildBook(ui);}};
 window.render=()=>renderOriginalBag(ui,ui.world.profile);
 window.update=(p,full=false)=>{ui.world.profile=p;if(full)render();else refreshBagGuardInspection(ui,p);};
 window.stats=(r,x)=>requests[r].resolve(x);
 window.statPayload=(level,xp,skills)=>({level,xp,hp:115,maxHp:470,damage:13,defense:12,skills,drive:50,path:'direct',pace:1,drawingScore:84,drawingComment:'detail'});
 render();window.ready=true;
 </script>`;
 const configure=async target=>target.route('http://bag.test/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:html});
  if(path==='/src/item-preview.js')return route.fulfill({contentType:'application/javascript',body:'export const guardThumbnail=()=>"<span></span>",previewMarkup=()=>"",hydrateItemPreviews=async()=>{};'});
  if(path==='/assets/monster-guild-book.svg'||path==='/assets/mask-scroll-icon.svg')return route.fulfill({contentType:'image/svg+xml',body:await readFile(new URL(path.slice(1),root),'utf8')});
  if(path.endsWith('.css'))return route.fulfill({contentType:'text/css',body:await readFile(new URL(path.slice(1),root),'utf8')});
  if(!path.startsWith('/src/')&&!path.startsWith('/vendor/three/'))return route.abort();
  return route.fulfill({contentType:'application/javascript',body:await readFile(new URL(path.slice(1),root),'utf8')});
 });
 await configure(page);
 await page.goto('http://bag.test/');await page.waitForFunction(()=>window.ready===true);
 // Preserve counts and accessible names; only BOSS has a red background watermark.
 for(const locale of ['zh-Hant','en']){
  await page.evaluate(locale=>{setUiLanguage(locale);ui.bagCategory='all';Object.assign(ui.world.profile,{wingDesignCredits:2,monsterScrolls:1,bossScrolls:3,maskScrolls:4});render();},locale);
  for(const [selector,count,zh,en] of [['[data-wing-canvas]',2,'翅膀繪卷','Wing drawing scroll'],['[data-monster-scroll]',1,'怪物繪卷','Monster drawing scroll'],['[data-boss-scroll]',3,'BOSS繪卷','BOSS drawing scroll'],['[data-mask-painter]',4,'頭飾繪卷','Headwear drawing scroll']]){
   const cell=page.locator(selector);assert.equal(await cell.count(),1);
   assert.equal(await cell.getAttribute('title'),locale==='zh-Hant'?zh:en);
   assert.equal(await cell.getAttribute('aria-label'),locale==='zh-Hant'?zh:en);
   const isBoss=selector==='[data-boss-scroll]';
   assert.equal(await cell.textContent(),(isBoss?'BOSS':'')+'×'+count);
   assert.equal(await cell.locator('small').count(),0);
   assert.equal(await cell.locator('svg text').count(),isBoss?1:0);
   if(isBoss){
    const watermark=cell.locator('svg text');
    assert.equal(await watermark.textContent(),'BOSS');
    assert.equal(await watermark.getAttribute('fill'),'#ef242e');
    assert.equal(await watermark.getAttribute('fill-opacity'),'.36');
    assert.ok(await watermark.evaluate(el=>el.getBBox().width>60&&el.getBBox().height>15&&el.nextElementSibling?.tagName.toLowerCase()==='svg'));
   }
   assert.equal(await cell.evaluate(el=>getComputedStyle(el,'::before').content),'none');
   assert.ok(await cell.locator('svg path,img').count()>0);
  }
  const boss=page.locator('[data-boss-scroll]'),normal=page.locator('[data-monster-scroll]');
  assert.notEqual(await boss.evaluate(el=>getComputedStyle(el).borderColor),await normal.evaluate(el=>getComputedStyle(el).borderColor));
  if(process.env.SCROLL_SCREENSHOT)await page.locator('#bag-items').screenshot({path:process.env.SCROLL_SCREENSHOT+'-'+locale+'.png'});
 }
 // Return the original guard fixture to its untouched default-language state.
 await page.evaluate(()=>localStorage.removeItem('temple-ui-language-v1'));await page.reload();await page.waitForFunction(()=>window.ready===true);

 await page.evaluate(()=>{window.originalGuards=ui.world.profile.guards;ui.world.profile={...ui.world.profile,guards:[]};render();});
 const book=page.locator('[data-monster-guild-book]'),bookDialog=page.locator('#monster-guild-book');
 assert.equal(await book.count(),1);assert.equal(await page.locator('[data-guard-item]').count(),0);
 await page.waitForFunction(()=>document.querySelector('[data-monster-guild-book] img')?.naturalWidth>0);
 if(process.env.GUILD_ICON_SCREENSHOT)await book.screenshot({path:process.env.GUILD_ICON_SCREENSHOT});
 await book.evaluate(el=>{el.click();el.click();});await bookDialog.waitFor({state:'visible'});
 assert.match(await bookDialog.innerText(),/ATTACK|攻擊/);assert.match(await bookDialog.innerText(),/RETREAT|撤退/);assert.doesNotMatch(await bookDialog.innerText(),/\/(?:attack|back)/i);
 await page.waitForFunction(()=>Number(document.querySelector('#monster-guild-book .wanted-perimeter')?.dataset.offset)>0);
 assert.ok(await bookDialog.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1;}));
 await page.evaluate(()=>{window.bookCanvas=document.querySelector('#monster-guild-book .wanted-perimeter');});
 if(process.env.GUILD_BOOK_SCREENSHOT)await bookDialog.screenshot({path:process.env.GUILD_BOOK_SCREENSHOT});
 await bookDialog.locator('[data-monster-book-close]').tap();await bookDialog.waitFor({state:'detached'});
 assert.ok(await page.evaluate(()=>bookCanvas.width===1&&bookCanvas.height===1));
 await page.evaluate(()=>{ui.world.profile={...ui.world.profile,guards:originalGuards};render();});assert.equal(await page.evaluate(()=>actions.length),0);
 const ink=page.locator('[data-guard-item=ink]'),details=page.locator('#bag-detail'),bar=details.locator('progress');
 await ink.tap();assert.match(await details.locator('.artist-credit').innerText(),/Original artist <ink>/);assert.equal(await bar.evaluate(n=>n.value),100);
 await page.evaluate(()=>{const p=structuredClone(ui.world.profile);p.guards[0].xp=350;window.originalDetail=document.querySelector('[data-guard-stats]');update(p,true);});
 assert.equal(await bar.evaluate(n=>n.value),350);
 assert.equal(await details.locator('[data-guard-stats]').evaluate(n=>n===window.originalDetail),true);
 assert.equal(await page.evaluate(()=>requests.length),1);
 await page.evaluate(()=>stats(0,statPayload(7,100,['stomp'])));
 assert.match(await details.innerText(),/HP 100 \/ 470 · ATK 13/);
 assert.match(await details.innerText(),/技能 震地/);
 assert.ok(await details.evaluate(n=>{
  const b=n.querySelector('progress').getBoundingClientRect(),s=n.querySelector('[data-guard-stats]').getBoundingClientRect();
  const limit=Math.min(innerHeight,n.getBoundingClientRect().bottom,document.querySelector('#panel-content').getBoundingClientRect().bottom);
  return b.height>0&&b.bottom<=limit+1&&s.bottom<=limit+1;
 }),'mobile full details must be physically visible, not merely present in DOM');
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
 assert.match(await details.locator('.artist-credit').innerText(),/Other artist/);assert.match(await details.innerText(),/Cat/);assert.equal(await bar.evaluate(n=>n.value),50);
 await page.evaluate(()=>{stats(1,statPayload(8,40,['beam']));stats(2,statPayload(4,50,['venom']));});
 assert.match(await details.innerText(),/技能 毒液/);
 await page.locator('[data-guard-item=cat]').evaluate(el=>{el.click();el.click();});
 assert.ok(await page.evaluate(()=>actions.some(a=>a.action==='guard-equip'&&a.guardId==='cat')));
 assert.equal(await page.locator('[data-guard-item=cat]').getAttribute('aria-busy'),'true');
 await page.evaluate(()=>{window.originalCat=document.querySelector('[data-guard-item=cat]');window.originalOrder=[...document.querySelectorAll('[data-guard-item]')].map(n=>n.dataset.guardItem);for(let i=0;i<4;i++)originalCat.click();});
 assert.equal(await page.evaluate(()=>actions.filter(a=>a.action==='guard-equip'&&a.guardId==='cat').length),1);
 // Authoritative update may arrive during the pending receipt. No DOM move,
 // duplicate action or simulated equip state is allowed before the receipt.
 await page.evaluate(()=>{const p=structuredClone(ui.world.profile);p.guards[1].equipped=true;update(p,true);actions.find(a=>a.action==='guard-equip'&&a.guardId==='cat').complete(null);});
 assert.equal(await page.locator('[data-guard-item=cat]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('[data-guard-item=cat]').getAttribute('aria-busy'),null);
 assert.ok(await page.evaluate(()=>originalCat===document.querySelector('[data-guard-item=cat]')&&JSON.stringify(originalOrder)===JSON.stringify([...document.querySelectorAll('[data-guard-item]')].map(n=>n.dataset.guardItem))));
 await page.locator('[data-guard-item=cat]').evaluate(el=>{el.click();el.click();});
 assert.equal(await page.evaluate(()=>actions.filter(a=>a.action==='guard-stow'&&a.guardId==='cat').length),1);
 await page.evaluate(()=>actions.find(a=>a.action==='guard-stow'&&a.guardId==='cat').complete('Test server rejection'));
 assert.match(await details.innerText(),/Test server rejection/);
 assert.equal(await page.locator('[data-guard-item=cat]').getAttribute('aria-busy'),null);

 await page.locator('[data-category=comfort]').tap();assert.equal(await details.locator('progress').count(),0);

 // Reproduce the reported desktop screenshot: real CSS cascade + full
 // window chrome + 932 inventory entries + Lv15 equipped guardian.
 const desktop=await browser.newPage({viewport:{width:1366,height:768},isMobile:false,hasTouch:false});
 desktop.on('pageerror',e=>errors.push(e.message));await configure(desktop);
 await desktop.goto('http://bag.test/');await desktop.waitForFunction(()=>window.ready===true);
 await desktop.evaluate(()=>{
  const p=structuredClone(ui.world.profile);p.inventory=Array(932).fill('saber-2');
  p.inventoryInstances=p.inventory.map((itemId,i)=>({uid:'fixture-'+i,itemId,viewed:true,origin:'ground'}));
  p.guards[0]={...p.guards[0],name:'mom',level:15,xp:750};
  update(p,true);
 });
 await desktop.locator('[data-guard-item=ink]').click();
 await desktop.evaluate(()=>stats(0,statPayload(15,750,['stomp','beam','venom','freeze'])));
 const assertVisibleDetails=async(label)=>{
  const result=await desktop.evaluate(()=>{
   const rect=e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height};};
   const panel=document.querySelector('#panel'),content=document.querySelector('#panel-content'),detail=document.querySelector('#bag-detail'),grid=document.querySelector('#bag-items'),progress=detail.querySelector('progress'),stats=detail.querySelector('[data-guard-stats]');
   const bounds=[rect(panel),rect(content),rect(detail)],limit=Math.min(innerHeight,...bounds.map(x=>x.bottom));
   return {bounds,limit,progress:rect(progress),stats:rect(stats),grid:rect(grid),details:detail.innerText,inner:innerHeight,detailScroll:detail.scrollHeight,client:detail.clientHeight};
  });
  assert.match(result.details,/mom/);assert.match(result.details,/HP 100 \/ 470 · ATK 13/);
  assert.match(result.details,/技能 震地、光束、毒液、冰凍/);
  assert.ok(result.progress.height>0&&result.progress.bottom<=result.limit+1,JSON.stringify({label,...result}));
  assert.ok(result.stats.bottom<=result.limit+1,JSON.stringify({label,...result}));
  assert.ok(result.grid.height>=100,'the inventory grid must still show at least one full row: '+JSON.stringify({label,...result}));
 };
 await assertVisibleDetails('desktop 1366×768');
 if(process.env.GUARD_BAG_SCREENSHOT)await desktop.locator('#panel').screenshot({path:process.env.GUARD_BAG_SCREENSHOT});
 await desktop.setViewportSize({width:1024,height:650});await assertVisibleDetails('desktop 1024×650');
 await desktop.setViewportSize({width:1920,height:1080});await assertVisibleDetails('desktop 1920×1080');
 await desktop.close();
 assert.deepEqual(errors,[]);
 console.log('GUARD_BAG_PERSISTENT_DETAIL_OK');
}finally{await browser.close();}
