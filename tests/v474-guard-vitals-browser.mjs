import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {chromium,webkit} from 'playwright';
const root=new URL('../',import.meta.url),origin='http://guardian-vitals.test';
const index=await readFile(new URL('index.html',root),'utf8');
// Actual HUD markup and stylesheet cascade, without starting a second game.
const hud=index.slice(index.indexOf('<section id="hud"'),index.indexOf('<!-- Purchase status must be outside #hud:')).replace('<section id="hud" hidden>','<section id="hud">');
const styles=['styles.css','src/reletter/fonts.css','reletter-theme.css','gun.css','sketch-hud.css','fidelity-ui.css','wing-atelier.css','wall-paint.css','wanted-list.css'];
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${styles.map(path=>'<link rel="stylesheet" href="/'+path+'">').join('')}${hud}<script type="module">
 import {renderSummonedGuardVitals,bindGuardianCommands} from '/src/guard-vitals.js';
 const root=document.getElementById('monster-hud'),hud=document.getElementById('hud'),toggle=document.getElementById('function-toggle');
 toggle.onclick=()=>{const open=hud.classList.toggle('functions-open');toggle.setAttribute('aria-expanded',String(open));};
 const guard=(id,opts={})=>({id,name:id,equipped:true,...opts});
 const monster=(id,opts={})=>({id,active:true,hp:200,maxHp:400,...opts});
 window.profile={guards:[guard('stored',{equipped:false}),guard('dead'),guard('long',{name:'<strong>12345678我的非常非常長的名字</strong>'}),guard('ink'),guard('xyz123',{name:'未命名 xyz12',unnamed:true}),guard('fourth')]};
 window.monsters=[monster('other-player'),monster('wild'),monster('stored'),monster('dead',{hp:0}),monster('long'),monster('ink',{hp:80}),monster('xyz123'),monster('fourth')];
 window.commands=[];bindGuardianCommands(root,{send:action=>commands.push(action)});
 window.paint=(language='en')=>renderSummonedGuardVitals(root,profile,monsters,language);
 paint();
 // Active right-side notifications must not be obscured by the new readout.
 for(const id of ['monster-gift-button','wing-gift-button','artist-gift-button','mask-gift-button'])document.getElementById(id).hidden=false;
 document.getElementById('comfort-hotbar').hidden=false;
 window.ready=true;
 </script>`;
export async function verifyGuardianVitals(browser){
 assert.match(await readFile(new URL('src/ui.js',root),'utf8'),/renderSummonedGuardVitals\(\$\('monster-hud'\),profile,this\.world\?\.monsters,uiLanguage\(\)\)/);
 const profiles=[
  {name:'desktop',viewport:{width:1280,height:720}},
  {name:'tablet-landscape',viewport:{width:1180,height:820},hasTouch:true,isMobile:true},
  {name:'tablet-portrait',viewport:{width:820,height:1180},hasTouch:true,isMobile:true},
  {name:'phone',viewport:{width:390,height:844},hasTouch:true,isMobile:true},
  {name:'iPhone-mini',viewport:{width:375,height:628},hasTouch:true,isMobile:true},
  {name:'small-phone',viewport:{width:320,height:568},hasTouch:true,isMobile:true},
  {name:'phone-landscape',viewport:{width:844,height:390},hasTouch:true,isMobile:true},
  {name:'short-landscape',viewport:{width:568,height:320},hasTouch:true,isMobile:true}
 ];
 const touches=async(page,state,label)=>{
  const bad=await page.evaluate(()=>{
   const p=document.querySelector('#monster-hud'),r=p.getBoundingClientRect();
   const intersects=(a,b)=>a.left<b.right-0.5&&a.right>b.left+0.5&&a.top<b.bottom-0.5&&a.bottom>b.top+0.5;
   const out=[];
   if(r.top<0||r.left<0||r.right>innerWidth+1||r.bottom>innerHeight+1||r.width<=0)out.push(['viewport',{x:r.x,y:r.y,w:r.width,h:r.height},innerWidth,innerHeight]);
   const nodes=document.querySelectorAll('#dock button,#map-cluster button,#minimap,#vitals,#chat-hud,#comfort-hotbar,#mobile-stick');
   for(const e of nodes){
    const t=getComputedStyle(e),b=e.getBoundingClientRect();
    if(e.hidden||t.display==='none'||t.visibility==='hidden'||!b.width||!b.height||b.right<=0||b.bottom<=0||b.left>=innerWidth||b.top>=innerHeight)continue;
    if(intersects(r,b))out.push([e.id||e.dataset.panel||e.dataset.action,{x:r.x,y:r.y,w:r.width,h:r.height},{x:b.x,y:b.y,w:b.width,h:b.height}]);
   }
   return out;
  });
  assert.deepEqual(bad,[],label+' '+state+' guard-vitals overlap: '+JSON.stringify(bad));
 };
 for(const {name,...device} of profiles){
  const page=await browser.newPage(device);
  try{
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route(origin+'/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/')return route.fulfill({contentType:'text/html',body:html});
    const type=path.endsWith('.css')?'text/css':path.endsWith('.js')?'application/javascript':null;
    if(type)try{return route.fulfill({contentType:type,body:await readFile(new URL(path.slice(1),root),'utf8')});}catch{}
    return route.abort();
   });
   await page.goto(origin+'/');await page.waitForFunction(()=>window.ready===true);
   const panel=page.locator('#monster-hud');
   assert.equal(await panel.isVisible(),true,name);
   assert.equal(await panel.locator('[data-guard-vital]').count(),3);
   assert.equal(await panel.locator('.guardian-vital-name').first().textContent(),'<strong>12345678我的非常非常長的名字</strong>');
   assert.equal(await panel.locator('.guardian-vital-name strong').count(),0,'authored name must stay text');
   assert.equal(await panel.locator('[data-guard-vital=xyz123] .guardian-vital-name').textContent(),'Unnamed xyz12');
   assert.equal(await panel.locator('[data-guard-vital=ink] progress').evaluate(n=>n.value),80);
   assert.equal(await panel.locator('[data-guard-vital=ink] progress').evaluate(n=>n.max),400);
   await touches(page,'closed',name);
   const attack=panel.locator('[data-guardian-command="guard-command-attack"]'),retreat=panel.locator('[data-guardian-command="guard-command-back"]');
   assert.equal(await panel.locator('[data-guardian-command]').count(),2);
   const last=await panel.locator('[data-guard-vital]').last().boundingBox(),a=await attack.boundingBox(),b=await retreat.boundingBox();
   assert.ok(last.y+last.height<=a.y+1&&a.y===b.y,'Both controls must be below all health bars');
   if(device.hasTouch){await attack.tap();await retreat.tap();}else{await attack.click();await retreat.click();}
   assert.deepEqual(await page.evaluate(()=>commands),['guard-command-attack','guard-command-back']);
   if(process.env.GUARD_VITAL_SCREENSHOT_DIR)await page.screenshot({path:process.env.GUARD_VITAL_SCREENSHOT_DIR+'/'+name+'-closed.png'});
   await page.locator('#function-toggle').click();
   await touches(page,'expanded',name);
   if(process.env.GUARD_VITAL_SCREENSHOT_DIR)await page.screenshot({path:process.env.GUARD_VITAL_SCREENSHOT_DIR+'/'+name+'-expanded.png'});
   await page.locator('#function-toggle').click();
   if(name==='phone'){
    await page.evaluate(()=>{
     window.savedRows=[...document.querySelector('#monster-hud').children];window.observed=0;
     window.observer=new MutationObserver(rows=>{observed+=rows.length;});
     observer.observe(document.querySelector('#monster-hud'),{subtree:true,childList:true,attributes:true,characterData:true});
     for(let i=0;i<30;i++)paint();
    });
    assert.equal(await page.evaluate(()=>observed),0,'unchanged packets never write DOM');
    await page.evaluate(()=>{monsters.find(m=>m.id==='ink').hp=300;monsters.find(m=>m.id==='ink').maxHp=450;paint('zh-Hant');});
    assert.equal(await panel.locator('[data-guard-vital=ink] progress').evaluate(n=>n.value),300);
    assert.equal(await panel.locator('[data-guard-vital=ink] progress').evaluate(n=>n.max),450);
    assert.equal(await panel.locator('[data-guard-vital=ink] .guardian-vital-score').textContent(),'300 / 450');
    assert.equal(await panel.locator('[data-guard-vital=xyz123] .guardian-vital-name').textContent(),'未命名 xyz12');
    assert.equal(await attack.textContent(),'攻擊');assert.equal(await retreat.textContent(),'撤退');
    assert.equal(await panel.evaluate(n=>[...n.children].every((row,i)=>row===savedRows[i])),true);
    await page.evaluate(()=>{monsters.find(m=>m.id==='long').hp=0;profile.guards.find(g=>g.id==='fourth').equipped=false;paint('zh-Hant');});
    assert.equal(await panel.locator('[data-guard-vital]').count(),2,'death immediately hides the guard');
    assert.equal(await panel.locator('[data-guard-vital=ink]').evaluate(n=>n===savedRows[1]),true);
    await page.evaluate(()=>{profile.guards.find(g=>g.id==='ink').equipped=false;paint('zh-Hant');});
    assert.equal(await panel.locator('[data-guard-vital]').count(),1,'stow immediately hides the guard');
    await page.evaluate(()=>{document.body.classList.add('photo-mode');});
    assert.equal(await panel.isVisible(),false,'photo mode hides the HUD');
    await page.evaluate(()=>{document.body.classList.remove('photo-mode');document.body.classList.add('panel-open');});
    assert.equal(await panel.isVisible(),false,'panels hide the HUD');
    await page.evaluate(()=>{document.body.classList.remove('panel-open');document.body.classList.add('sniper-scoped');});
    assert.equal(await panel.isVisible(),false,'scope remains clear');
    await page.evaluate(()=>{document.body.classList.remove('sniper-scoped');monsters=[];paint();});
    assert.equal(await panel.isVisible(),false,'missing/disconnected guards clear the rail');
    await attack.evaluate(b=>b.click());assert.deepEqual(await page.evaluate(()=>commands),['guard-command-attack','guard-command-back']);
   }
   assert.deepEqual(errors,[]);
  }finally{await page.close();}
 }
 console.log('V474_GUARD_VITALS_OK: eight viewport layouts, both locales, no mutation on unchanged packets, authoritative HP/death/stow, function-button exclusion and existing HUD modes.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const safari=process.env.GUARD_VITAL_ENGINE==='webkit';
 const browser=safari?await webkit.launch({headless:true}):await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{await verifyGuardianVitals(browser);}finally{await browser.close();}
}
