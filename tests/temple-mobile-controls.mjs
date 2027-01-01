// Isolated Chrome mobile-touch regression against the real staging Worker.
// Covers A camera cycling, actual scoped overlay, fire-only via scope button, and
// contextual E interactions without a separate mobile E button.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {verifyEntryOrientation} from './v468-entry-orientation-browser.mjs';
import {verifyDrawingLanguage} from './v468-drawing-language-browser.mjs';
import {verifyGuardianVitals} from './v474-guard-vitals-browser.mjs';
const output='output/temple-ui-smoke';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,
 args:['--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage','--enable-webgl']});
try {
 await verifyEntryOrientation(browser);
 await verifyDrawingLanguage(browser);
 await verifyGuardianVitals(browser);
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 page.setDefaultTimeout(40000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>localStorage.setItem('temple-backend-url','http://127.0.0.1:8787'));
 await page.addInitScript(()=>localStorage.setItem('temple-ui-language-v1','en'));
 await page.goto('http://127.0.0.1:8000',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.body.classList.contains('ready')&&!!window.templeTest,
  null,{timeout:180000});
 await page.evaluate(()=>templeTest.ui.emit('join',{name:'TouchScopeCI',color:'#43b59a',backendUrl:window.TEMPLE_CONFIG.backendUrl}));
 // Use a normal tap starter for receipt checks. The separate camera fixture follows below.
 await page.locator('#starter-weapon-dialog [data-starter-weapon="tide-2"]').click({timeout:180000});
 await page.locator('#starter-weapon-confirm').click();
 await page.locator('#starter-weapon-dialog').waitFor({state:'hidden',timeout:30000});
 await page.locator('#entry-drawing-guide-dismiss').tap({position:{x:8,y:8},timeout:30000});
 await page.locator('#hud').waitFor({state:'visible'});
 await page.waitForFunction(()=>templeTest.controller()?.enabled&&
  JSON.parse(window.render_game_to_text()).connected,null,{timeout:25000});
 // Public portrait setting must be reachable from the real gear on this device.
 const beforePortrait=await page.evaluate(()=>({root:templeTest.controller().root.uuid,role:templeTest.controller().role,renderer:templeTest.renderer.domElement.id}));
 await page.locator('#graphics-button').click();
 for(const id of ['portrait-view','graphics-quality','interface-language','frame-limit','focus-mode'])assert.equal(await page.locator('#'+id).isVisible(),true,id);
 await page.locator('#portrait-view').click();
 await page.waitForFunction(()=>document.documentElement.classList.contains('gm-mobile-preview-root')&&Math.abs(templeTest.camera.aspect-9/16)<.01);
 assert.deepEqual(await page.evaluate(()=>({root:templeTest.controller().root.uuid,role:templeTest.controller().role,renderer:templeTest.renderer.domElement.id})),beforePortrait);
 await page.locator('#graphics-button').click();
 assert.equal(await page.locator('#portrait-view').isChecked(),true);
 await page.locator('#portrait-view').click();
 await page.waitForFunction(()=>!document.documentElement.classList.contains('gm-mobile-preview-root')&&!templeTest.ui.panelName);
 // V383 sight opacity must reach the actual render uniform in a regular fighter session.
 await page.waitForFunction(()=>{const t=templeTest,u=t.arena.grass?.mesh.material.uniforms.uGrassSight?.value,expected=t.ui.world?.environment?.terrain?.grassOccluderOpacity??.35;return t.controller().role==='fighter'&&u&&Math.abs(u.w-expected)<1e-6;});
 // V212: actual stationary mobile gameplay and actual GM title tap.
 // The directory response is a deterministic fixture; no production privileges
 // or server writes are involved. The real renderer keeps running.
 await page.evaluate(()=>{
  const ui=templeTest.ui;window.gmProbe={self:ui.self,emit:ui.emit,known:ui.gmKnownPlayers,data:ui.gmPresenceData,requests:0};
  ui.self={...ui.self,profile:{...ui.self.profile,admin:true}};
  ui.syncGmTitle();
  ui.emit=function(type,detail){if(type==='gm-presence-request'){gmProbe.requests++;return;}return gmProbe.emit.call(this,type,detail);};
 });
 for(let cycle=0;cycle<5;cycle++){
  await page.locator('#gm-title').tap();
  await page.locator('.gm-admin').waitFor({state:'visible'});
  if(cycle===0){
   const review=page.locator('[data-gm-action="monster-drawing-reviews"]');
   const layout=await page.evaluate(()=>{
    const content=templeTest.ui.content,button=content.querySelector('[data-gm-action="monster-drawing-reviews"]'),r=button.getBoundingClientRect(),c=content.getBoundingClientRect();
    return {groups:[...content.querySelectorAll('[data-gm-group]')].map(x=>x.dataset.gmGroup),visible:r.top>=c.top-1&&r.bottom<=c.bottom+1&&r.width<=c.width&&r.height>=44,reviewCount:content.querySelectorAll('[data-gm-action="monster-drawing-reviews"]').length,
     building:!!content.querySelector('[data-gm-group=world] [data-gm-platform-tool=place][data-gm-platform-kind=house]'),
     lottery:/抽獎|中獎率/.test(content.textContent)};
   });
   assert.deepEqual(layout.groups,['monsters','players','world','equipment','ui','audio','monitor','diagnostics','maintenance']);
   assert.equal(layout.visible,true);assert.equal(layout.reviewCount,1);assert.equal(layout.building,true);assert.equal(layout.lottery,false);
   const shortcuts=page.locator('.gm-monster-shortcuts');
   assert.equal(await shortcuts.locator('button').count(),4);
   const respawn=shortcuts.locator('[data-gm-monster-panel="gm-monster-respawn"]');
   assert.ok(await respawn.isVisible());
   const rr=await respawn.boundingBox();assert.ok(rr.height>=44&&rr.y>=0&&rr.y+rr.height<=844);
   await respawn.tap();await page.locator('[data-gm-wild-controls]').waitFor({state:'visible'});
   assert.equal(await page.locator('.gm-admin').count(),0);
   await page.locator('[data-gm-monster-panel="gm"]').tap();await page.locator('.gm-admin').waitFor({state:'visible'});
   await review.tap();
   await page.locator('[data-monster-review-form]').waitFor({state:'attached'});
   assert.ok(await page.locator('[data-ai-enable]').isVisible());
   await page.locator('[data-review-back]').tap();
   await page.locator('.gm-admin').waitFor({state:'visible'});
   assert.ok(await review.isVisible());
  }
  const result=await page.evaluate(async()=>{
   const ui=templeTest.ui,content=ui.content,admin=content.querySelector('.gm-admin'),search=content.querySelector('[data-gm-player-search]');
   const collapsed=content.querySelectorAll('[data-gm-volume]').length;
   search.value='player';search.dispatchEvent(new Event('input',{bubbles:true}));
   const payload={online:[{key:'test-0',name:'player 0',role:'fighter'}],events:Array.from({length:200},(_,i)=>({name:'player '+i,role:'fighter',event:'online',time:1700000000000+i})),knownPlayers:Array.from({length:1000},(_,i)=>({key:'test-'+i,name:'player '+i,level:1,persistent:true}))};
   ui.setGmPresence(payload);
   const log=content.querySelector('[data-gm-presence-log]'),first=log.firstElementChild;
   ui.requestGmPresence();ui.setGmPresence(structuredClone(payload));
   const stable=admin===content.querySelector('.gm-admin')&&first===log.firstElementChild&&search===content.querySelector('[data-gm-player-search]')&&search.value==='player';
   const weapon=content.querySelector('details[data-gm-audio="weapon"]');weapon.open=true;
   await new Promise(resolve=>setTimeout(resolve,100));
   const expected=(await import('/src/shared/catalog.js')).ITEMS.filter(i=>i.slot==='weapon').length;
   const opened=weapon.querySelectorAll('[data-gm-volume]').length;
   ui.renderGm();
   const preserved=weapon===content.querySelector('details[data-gm-audio="weapon"]')&&weapon.open;
   const checkpoint=window.templeRenderDiagnostics.gmMemory;
   return {stable,collapsed,opened,expected,preserved,history:log.children.length,recipients:content.querySelectorAll('[data-gm-recipient]').length,stage:checkpoint?.stage,decoderWorkers:checkpoint?.decoderWorkers,contextLost:templeTest.renderer.getContext().isContextLost()};
  });
  assert.equal(result.collapsed,0);assert.equal(result.opened,result.expected);assert.ok(result.stable&&result.preserved);
  assert.equal(result.history,200);assert.ok(result.recipients<=40);assert.equal(result.stage,'presence-applied');assert.equal(result.decoderWorkers,0);assert.equal(result.contextLost,false);
  await page.locator('#panel-close').tap();
  assert.equal(await page.locator('#panel-content > *').count(),0);
 }
 const gmMemory=await page.evaluate(()=>{
  const ui=templeTest.ui;ui.self=gmProbe.self;ui.emit=gmProbe.emit;ui.gmKnownPlayers=gmProbe.known;ui.gmPresenceData=gmProbe.data;ui.syncGmTitle();
  return {requests:gmProbe.requests,checkpoint:window.templeRenderDiagnostics.gmMemory};
 });
 assert.equal(gmMemory.requests,10);assert.equal(gmMemory.checkpoint.stage,'closed');
 console.log('V212_STATIONARY_GM_MEMORY='+JSON.stringify(gmMemory));
 // Photo mode must preserve the existing canvas input routes on touch devices.
 const photoBox=await page.locator('#photo-button').boundingBox(),guideBox=await page.locator('#gallery-guide').boundingBox(),logoBox=await page.locator('#gm-title').boundingBox();
 assert.ok(photoBox&&guideBox&&logoBox,'Photo, guide and logo are visible');
 assert.ok(Math.abs(photoBox.x+photoBox.width/2-guideBox.x-guideBox.width/2)<1,'Photo button must align with guide');
 assert.ok(photoBox.y>=guideBox.y+guideBox.height+2,'Photo button must sit below guide');
 assert.ok(photoBox.x>=logoBox.x+logoBox.width||photoBox.y>=logoBox.y+logoBox.height||photoBox.x+photoBox.width<=logoBox.x||photoBox.y+photoBox.height<=logoBox.y,'Photo button must not overlap logo');
 await page.locator('#photo-button').tap();
 await page.waitForFunction(()=>templeTest.ui.photoMode&&document.body.classList.contains('photo-mode'));
 assert.equal(await page.locator('#gm-title').isVisible(),true);
 for(const id of ['photo-button','gallery-guide','minimap','chat-hud','vitals'])assert.equal(await page.locator('#'+id).isVisible(),false,id);
 const stick=page.locator('#mobile-stick'),notice=page.locator('#photo-notice'),photoJump=page.locator('#dock [data-action=jump]');
 assert.equal(await photoJump.isVisible(),true);
 assert.ok(await page.locator('#dock > :not([data-action=jump])').evaluateAll(nodes=>nodes.every(n=>getComputedStyle(n).display==='none')));
 assert.equal(await stick.isVisible(),true);assert.equal(await stick.evaluate(n=>getComputedStyle(n).opacity),'0.5');assert.equal(await notice.isVisible(),true);
 await page.waitForFunction(()=>getComputedStyle(document.getElementById('mobile-stick')).opacity==='0');
 assert.equal(await notice.isVisible(),true,'notice persists after joystick idle timeout');
 const beforePhoto=await page.evaluate(()=>({yaw:templeTest.controller().yaw,distance:templeTest.controller().distance}));
 const touch=await page.context().newCDPSession(page);
 const stickBox=await stick.boundingBox();const sx=stickBox.x+stickBox.width*.8,sy=stickBox.y+stickBox.height*.5;
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sx,y:sy,id:3}]});
 await page.waitForFunction(()=>templeTest.controller().move.length()>.1&&getComputedStyle(document.getElementById('mobile-stick')).opacity==='0.5');
 assert.equal(await notice.isVisible(),false,'touch hides notice without consuming movement');
 const startMove=await page.evaluate(()=>templeTest.controller().root.position.toArray());
 await page.waitForFunction(p=>Math.hypot(templeTest.controller().root.position.x-p[0],templeTest.controller().root.position.z-p[2])>.1,startMove);
 await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await page.waitForFunction(()=>templeTest.controller().move.length()===0);
 await page.waitForFunction(()=>getComputedStyle(document.getElementById('mobile-stick')).opacity==='0');
 await page.waitForFunction(()=>getComputedStyle(document.querySelector('#dock [data-action=jump]')).opacity==='0'&&templeTest.controller().grounded);
 const jumpBox=await photoJump.boundingBox();
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:jumpBox.x+jumpBox.width/2,y:jumpBox.y+jumpBox.height/2,id:7}]});
 await page.waitForFunction(()=>!templeTest.controller().grounded&&getComputedStyle(document.querySelector('#dock [data-action=jump]')).opacity==='0.5');
 await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await page.waitForFunction(()=>getComputedStyle(document.querySelector('#dock [data-action=jump]')).opacity==='0');
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:165,y:420,id:1}]});
 await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:225,y:440,id:1}]});
 await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await page.waitForFunction(yaw=>Math.abs(templeTest.controller().yaw-yaw)>.01,beforePhoto.yaw);
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:140,y:420,id:1},{x:250,y:420,id:2}]});
 await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:95,y:420,id:1},{x:295,y:420,id:2}]});
 await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await page.waitForFunction(distance=>templeTest.controller().distance<distance-.1,beforePhoto.distance);
 await touch.detach();
 assert.equal(await notice.isVisible(),false);
 await page.locator('#gm-title').tap();
 await page.waitForFunction(()=>!templeTest.ui.photoMode);
 assert.equal(await page.locator('#photo-button').isVisible(),true);
 assert.equal(await page.locator('#minimap').isVisible(),true);
 // Observe the real attack receipt BEFORE installing the existing scope fixtures.
 // No mock response or synthetic ui.emit: a trusted tap must reach the Worker.
 await page.waitForFunction(()=>templeTest.network.spawnConfirmed);
 await page.evaluate(()=>{
  const network=templeTest.network,original=network.action.bind(network);
  window.realMobileAttacks=[];
  network.action=async function(action,...args){
   const result=await original(action,...args);
   if(action==='attack')window.realMobileAttacks.push({phase:args[0]?.phase||null,charge:args[0]?.charge||0,accepted:!!result.attackEvent});
   return result;
  };
 });
 await page.locator('#attack-button').tap();
 await page.waitForFunction(()=>realMobileAttacks.some(x=>x.accepted&&x.phase===null&&x.charge===0),null,{timeout:15000});
 assert.equal(await page.evaluate(()=>realMobileAttacks.filter(x=>x.accepted&&x.phase===null).length),1,'One trusted A tap must produce exactly one authoritative attack');
 // An actual pointer-only input on a touch-capable browser must not disappear.
 await page.waitForTimeout(1100);
 await page.evaluate(()=>{const button=document.querySelector('#attack-button');for(const type of ['pointerdown','pointerup'])button.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:971,button:0,bubbles:true,cancelable:true}));});
 await page.waitForFunction(()=>realMobileAttacks.filter(x=>x.accepted&&x.phase===null).length===2,null,{timeout:15000});
 // Real layout DOM and drag handles, isolated draft only (GM authorization is
 // verified separately against the Worker). Restore the original profile.
 await page.evaluate(()=>{const ui=templeTest.ui;window.layoutOriginalSelf=ui.self;ui.setSelf({...ui.self,profile:{...ui.self.profile,admin:true}});ui.controlLayout.edit();});
 const layout=page.locator('#gm-control-layout-editor'),box=layout.locator('[data-control=attack]');
 await layout.waitFor({state:'visible'});
 assert.deepEqual((await layout.locator('.control-layout-box').evaluateAll(nodes=>nodes.map(n=>n.dataset.control))).sort(),['artistGift','attack','graphics','guide','jump','mail','maskGift','photo','quickbar','stick','wingGift'].sort());
 for(const key of ['guide','photo','graphics','mail','wingGift','artistGift','maskGift'])assert.equal(await layout.locator('[data-control='+key+'] [data-edge]').count(),0,'notification and HUD icons must remain move-only');
 assert.equal(await layout.locator('[data-edge]').count(),32);
 const mobileView=await page.evaluate(async()=>{const p=await import('/src/gm-mobile-preview.js');return [p.gmPreviewDevice(),p.viewWidth(),p.viewHeight()];});assert.deepEqual(mobileView,['mobile',375,628]);
 const originalRect=await box.boundingBox();
 await page.mouse.move(originalRect.x+originalRect.width/2,originalRect.y+originalRect.height/2);
 await page.mouse.down();await page.mouse.move(originalRect.x+originalRect.width/2-30,originalRect.y+originalRect.height/2-45,{steps:5});await page.mouse.up();
 const moved=await box.boundingBox();assert.ok(Math.abs(moved.x-originalRect.x+30)<2&&Math.abs(moved.y-originalRect.y+45)<2,'GM drag moves actual A control');
 const corner=await box.locator('[data-edge=nw]').boundingBox();
 await page.mouse.move(corner.x+corner.width/2,corner.y+corner.height/2);await page.mouse.down();await page.mouse.move(corner.x+corner.width/2-15,corner.y+corner.height/2-15,{steps:4});await page.mouse.up();
 const scaled=await box.boundingBox();assert.ok(scaled.width>moved.width+10&&Math.abs(scaled.width/scaled.height-moved.width/moved.height)<.02,'corner scales proportionally');
 const edge=await box.locator('[data-edge=e]').boundingBox();await page.mouse.move(edge.x+edge.width/2,edge.y+edge.height/2);await page.mouse.down();await page.mouse.move(edge.x+edge.width/2+15,edge.y+edge.height/2,{steps:4});await page.mouse.up();
 const stretched=await box.boundingBox();assert.ok(stretched.width>scaled.width+10&&Math.abs(stretched.height-scaled.height)<2,'edge changes only one dimension');
 const mobileDraft=await page.evaluate(()=>structuredClone(templeTest.ui.controlLayout.editor.drafts.mobile));
 await layout.locator('[data-layout-device=desktop]').click();
 assert.deepEqual(await page.evaluate(async()=>{const p=await import('/src/gm-mobile-preview.js');return [p.gmPreviewDevice(),p.viewWidth(),p.viewHeight()];}),['desktop',1280,720]);
 assert.deepEqual(await page.evaluate(()=>templeTest.ui.controlLayout.editor.drafts.desktop),{});
 await layout.locator('[data-layout-device=tablet]').click();
 assert.deepEqual(await page.evaluate(async()=>{const p=await import('/src/gm-mobile-preview.js');return [p.gmPreviewDevice(),p.viewWidth(),p.viewHeight(),p.controlDevice()];}),['tablet',1024,704,'tablet']);
 assert.deepEqual(await page.evaluate(()=>templeTest.ui.controlLayout.editor.drafts.tablet),{});
 await page.waitForFunction(()=>{const ids=['#mobile-stick','#attack-button','#dock [data-action=jump]','#comfort-hotbar','#chat-hud'];const r=ids.map(id=>document.querySelector(id).getBoundingClientRect());return r.every(a=>a.width>0&&a.height>0)&&r.every((a,i)=>r.slice(i+1).every(b=>a.right<=b.left||a.left>=b.right||a.bottom<=b.top||a.top>=b.bottom));});
 await layout.locator('[data-layout-device=mobile]').click();assert.deepEqual(await page.evaluate(()=>templeTest.ui.controlLayout.editor.drafts.mobile),mobileDraft);
 await layout.locator('[data-layout-cancel]').click();
 await page.evaluate(()=>{const ui=templeTest.ui;ui.closePanel();ui.setSelf(layoutOriginalSelf);});
 assert.equal(await page.locator('#attack-button').getAttribute('data-gm-control-layout'),null,'cancel restores original control');
 const initial=await page.evaluate(()=>{
  const t=templeTest;
  const e=document.querySelector('[data-action="interact"]');
  const hidden=!e||getComputedStyle(e).display==='none';
  const coarse=matchMedia('(pointer:coarse)').matches;
  if(!t.ui.world?.profile?.equipment)throw Error('World equipment unavailable');
  // The room pushes fresh authoritative world snapshots. Keep the gun
  // equipped in ALL incoming snapshots during this isolated input test.
  // Without this, a server inventory refresh switches back to the starter
  // clam between pointerdown and the camera's next animation frame.
  const setWorld=t.ui.setWorld.bind(t.ui);
  window.mobileForceGun=true;
  t.ui.setWorld=w=>{
   if(window.mobileForceGun&&w?.profile?.equipment)w.profile.equipment.weapon='black-cat';
   if(window.mobileForcePlant&&w?.plants){
    if(!w.plants.some(p=>p.id===window.mobileForcePlant.id))w.plants.push(window.mobileForcePlant);
    if(w.profile?.equipment)w.profile.equipment.weapon='clam';
   }
   return setWorld(w);
  };
  t.ui.world.profile.equipment.weapon='black-cat';
  window.mobileAEvents=0;
  t.ui.addEventListener('attack-start',()=>window.mobileAEvents++);
  const network=t.network,real=network.action.bind(network);
  window.mobileTestShots=0;
  network.action=async function(action,...args){
   if(action==='attack'){window.mobileTestShots++;return {};}
   return real(action,...args);
  };
  return {hidden,coarse};
 });
 assert.deepEqual(initial,{hidden:true,coarse:true},'No E control; genuine coarse-pointer emulation');
 const button=page.locator('#attack-button');
 await button.tap();
 await page.waitForFunction(()=>templeTest.gun.mode===2&&
  document.querySelector('#gun-overlay').classList.contains('scoped')&&
  !document.querySelector('#gun-overlay').hidden,null,{timeout:15000});
 assert.equal(await page.evaluate(()=>window.mobileTestShots),0,'first A opens scope directly without firing');
 assert.equal(await page.locator('#vitals').evaluate(el=>getComputedStyle(el).visibility),'hidden','local vitals do not overlay scope');
 assert.equal(await page.locator('#comfort-hotbar').evaluate(el=>getComputedStyle(el).display),'none','all consumable shortcuts are hidden while scoped');
 await page.screenshot({path:output+'/mobile-sniper-scoped.png'});
 // 35vmin radius: the black region is an exit button on touch devices.
 await page.touchscreen.tap(8,422);
 await page.waitForFunction(()=>templeTest.gun.mode===0);
 assert.equal(await page.evaluate(()=>window.mobileTestShots),0,'black-region tap must not fire');
 assert.notEqual(await page.locator('#vitals').evaluate(el=>getComputedStyle(el).visibility),'hidden','vitals return after scope exit');
 assert.equal(await page.locator('#comfort-hotbar').isVisible(),true,'consumable shortcuts return after scope exit');
 await button.tap();
 await page.waitForFunction(()=>templeTest.gun.mode===2);
 // Touching the transparent scope aims ONLY; it never shoots.
 await page.touchscreen.tap(275,390);
 assert.equal(await page.evaluate(()=>window.mobileTestShots),0,'touch aiming inside scope must not fire');
 const fireButton=page.locator('.sniper-fire-button');
 assert.equal(await fireButton.isVisible(),true,'touch FIRE button appears only in scope');
 const fireBounds=await fireButton.boundingBox();
 assert.ok(fireBounds.x<130&&fireBounds.y>500,'FIRE button occupies lower-left above movement stick');
 await fireButton.tap();
 await page.waitForFunction(()=>window.mobileTestShots===1,null,{timeout:8000});
 assert.equal(await page.evaluate(()=>templeTest.gun.mode),2,'FIRE shoots without leaving scope');
 await button.tap();
 await page.waitForFunction(()=>templeTest.gun.mode===0);
 assert.equal(await page.evaluate(()=>window.mobileTestShots),1,'second A exits scope without firing');
 const setup=await page.evaluate(()=>{
  const t=templeTest,plant={id:'ci-touch-plant',author:'CI',text:'Mobile E equivalence',position:[0,0,0],media:null,parentId:null,createdAt:Date.now()};
  window.mobileForcePlant=plant;
  window.mobileForceGun=false;
  t.ui.world.plants.push(plant);
  t.ui.world.profile.equipment.weapon='clam';
  t.arena.nearest=()=>({type:'plant',id:plant.id});
  return t.controller().enabled;
 });
 assert.equal(setup,true);
 // The central writing garden is the NEW spawn. A must keep its combat
 // purpose instead of automatically opening a message window near plants.
 await button.tap();
 await page.waitForFunction(()=>window.mobileTestShots===2,null,{timeout:8000});
 assert.equal(await page.evaluate(()=>templeTest.ui.panelName),'',
  'Touch A near the central message tree must NOT open the writing panel');
 assert.equal(await page.evaluate(()=>window.mobileTestShots),2,
  'A near a writing plant should still send one normal attack');
 await page.screenshot({path:output+'/mobile-a-near-writing-tree.png'});
 // Drive the actual HUD in one turn without awarding or consuming real scrolls.
 const giftChecks=await page.evaluate(()=>{
  const ui=templeTest.ui,world=ui.world,emit=ui.emit,open=ui.openPanel;
  const green=document.getElementById('monster-gift-button'),red=document.getElementById('wing-gift-button');
  const gold=document.getElementById('artist-gift-button'),mail=document.getElementById('player-mail-new'),blue=document.getElementById('mask-gift-button');
  const mailHidden=mail.hidden,actions=[];
  const update=(monsterScrolls,wingDesignCredits,maskScrolls=0,coins=1)=>{
   ui.world={...world,profile:{...world.profile,monsterScrolls,wingDesignCredits,maskScrolls,artistMarketGift:{coins}}};
   ui.refreshHUD();
  };
  try{
   ui.emit=name=>{if(name==='use-monster-scroll')actions.push(name);};
   ui.openPanel=name=>actions.push(name);
   mail.hidden=false;update(1,1,3);
   const a=green.getBoundingClientRect(),b=red.getBoundingClientRect();
   const adjacent=a.width>0&&b.width>0&&a.right<b.left&&Math.abs(a.top-b.top)<1;
   green.click();red.click();blue.click();
   mail.hidden=true;update(2,0);
   const single=!green.hidden&&red.hidden&&gold.getBoundingClientRect().top>=green.getBoundingClientRect().bottom;
   update(0,1);green.click();
   const hiddenWithoutScroll=blue.hidden;blue.click();
   update(0,0,1,0);
   const compactBlue=!blue.hidden&&Math.abs(blue.getBoundingClientRect().top-document.getElementById('map-cluster').getBoundingClientRect().top-108)<1;
   return [adjacent,single,green.hidden&&red.hidden,hiddenWithoutScroll,compactBlue,actions];
  }finally{
   ui.world=world;mail.hidden=mailHidden;ui.emit=emit;ui.openPanel=open;ui.refreshHUD();
  }
 });
 assert.deepEqual(giftChecks,[true,true,true,true,true,['use-monster-scroll','wing-personal-painter','mask-painter']]);
 // The editor is lazy-loaded. Exercise it independently of administrator
 // credentials; server permission and actual attacks are covered in node tests.
 const openDrawing=(redeem=false)=>page.evaluate(async redeem=>{
  const {openPaperEditor}=await import('/src/paper-editor.js');
  const ui=templeTest.ui;
  const fixtureUi={self:{key:'paper-fixture'},world:{},closePanel(){},get paperEditorActive(){return ui.paperEditorActive;},set paperEditorActive(v){ui.paperEditorActive=v;},emit:(type,detail)=>ui.emit(type,detail)};
  openPaperEditor({redeem,ui:fixtureUi,network:{base:location.origin,token:'fixture'},
   sendAction:async(action,data)=>{window.paperDrawn={action,data};return {monsterId:'fixture'};}});
 },redeem);
 const scrollEditor=page.locator('#paper-editor');
 const beforeEditorLanguage=await page.evaluate(async()=>{const l=await import('/src/ui-language.js'),prev=l.uiLanguage();l.setUiLanguage('zh-Hant');return prev;});
 await openDrawing(true);
 const editorFrame=await page.evaluate(()=>templeTest.renderer.info.render.frame);
 await page.waitForTimeout(400);
 assert.equal(await page.evaluate(()=>templeTest.renderer.info.render.frame),editorFrame,'no background WebGL submissions while drawing');
 assert.equal(await page.evaluate(()=>templeTest.controller()?.enabled),false,'modal locks player input');
 assert.equal(await page.evaluate(()=>JSON.parse(render_game_to_text()).connected),true,'network stays connected');
 // Exercise the actual fast combat packet handler with bounded, local-only fixtures.
 const drawingCombat=()=>page.evaluate(()=>{
  const t=templeTest,layer=document.getElementById('damage-numbers'),time=Date.now();
  const count=layer.childElementCount;
  const events=Array.from({length:40},(_,i)=>({id:970000+i,time,owner:t.ui.self.key,kind:'critical',amount:123,position:[0,2,0]}));
  t.network.dispatchEvent(new CustomEvent('combat-damage',{detail:{events,vitals:[]}}));
  const attack={id:'drawing-combat-'+time,owner:t.ui.self.key,weapon:'clam'};
  t.network.dispatchEvent(new CustomEvent('attack',{detail:attack}));
  return {hidden:layer.hidden,display:getComputedStyle(layer).display,count,after:layer.childElementCount,consumed:t.arena.presentation.seen.has(attack.id),connected:JSON.parse(render_game_to_text()).connected};
 });
 const verifyDrawingCombat=async()=>{
  const r=await drawingCombat();
  assert.equal(r.hidden,true);assert.equal(r.display,'none');
  assert.equal(r.after,r.count,'combat while drawing must not allocate DOM nodes');
  assert.equal(r.consumed,true,'hidden attacks consumed rather than replayed');
  assert.equal(r.connected,true);
 };
 await verifyDrawingCombat();
 assert.equal(await scrollEditor.locator('[data-wild]').isChecked(),false);
 assert.match(await scrollEditor.locator('[data-save]').textContent(),/儲存並召喚/);
 await scrollEditor.locator('[data-name]').fill('Draft stays');
 await scrollEditor.locator('[data-wild]').check();
 assert.match(await scrollEditor.locator('[data-save]').textContent(),/生成野生怪物/);
 await scrollEditor.locator('[data-close]').click();
 await scrollEditor.waitFor({state:'detached'});
 await page.waitForFunction(frame=>!templeTest.ui.paperEditorActive&&templeTest.renderer.info.render.frame>frame,editorFrame);
 assert.equal(await page.locator('#damage-numbers').evaluate(el=>el.hidden),false,'damage layer resumes after closing');
 // Exercise both actual panels, granting fixture credits in the local UI only.
 for(const name of ['wing-personal-painter','mask-painter']){
  await page.evaluate(name=>{const ui=templeTest.ui,old=ui.world;ui.world={...old,profile:{...old.profile,wingDesignCredits:1,maskScrolls:1}};ui.openPanel(name);ui.world=old;},name);
  assert.equal(await page.evaluate(name=>templeTest.ui.panelName===name, name),true);
  await verifyDrawingCombat();
  await page.evaluate(()=>templeTest.ui.closePanel());
  assert.equal(await page.locator('#damage-numbers').evaluate(el=>el.hidden),false);
 }

 await openDrawing(true);
 assert.equal(await scrollEditor.locator('[data-name]').getAttribute('placeholder'),'怪物名稱');
 assert.equal(await scrollEditor.locator('[data-name]').evaluate(e=>e.value),'Draft stays');
 assert.equal(await scrollEditor.locator('[data-wild]').isChecked(),false);
 assert.match(await scrollEditor.locator('[data-save]').textContent(),/儲存並召喚/);
 await scrollEditor.locator('[data-close]').click();
 await scrollEditor.waitFor({state:'detached'});
 await page.evaluate(async prev=>(await import('/src/ui-language.js')).setUiLanguage(prev),beforeEditorLanguage);
 await openDrawing();
 let uploads=0,paperAtlas;
 await page.route('**/api/media',async route=>{
  const bytes=route.request().postDataBuffer();paperAtlas=bytes;uploads++;
  assert.ok(bytes.length>0&&bytes.length<=1500000);
  await route.fulfill({json:{type:route.request().headers()['content-type'],id:'00000000-0000-4000-8000-000000000010'}});
 });
 const paper=page.locator('#paper-editor');
 const sheet=paper.locator('[data-sheet]');
 assert.equal(await paper.locator('[data-chip]').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 0, 0)');
 assert.equal(await paper.locator('.wanted-perimeter').count(),1);
 const drawLine=async points=>{
  await sheet.scrollIntoViewIfNeeded();
  const r=await sheet.boundingBox();
  for(const [i,[x,y]] of points.entries()){
   await page.mouse.move(r.x+x*r.width/256,r.y+y*r.height/256);
   if(!i)await page.mouse.down();
  }
  await page.mouse.up();
 };
 await paper.locator('[data-name]').fill('Ink');
 await paper.locator('[data-fill-closed]').check();
 assert.equal(await paper.locator('[data-no-line]').count(),0);
 await drawLine([[40,40],[210,40],[210,210],[40,210]]);
 await page.waitForFunction(()=>document.querySelector('#paper-editor [data-sheet]').getContext('2d').getImageData(125,40,1,1).data[3]===255);
 assert.deepEqual(await sheet.evaluate(c=>[c.getContext('2d').getImageData(128,128,1,1).data[3],c.getContext('2d').getImageData(40,128,1,1).data[3]]),[0,0],'open outline has neither fill nor a closing edge');
 await paper.locator('[data-undo]').tap();
 await drawLine([[40,12],[40,40],[210,40],[210,210],[40,210],[40,40],[100,12]]);
 await page.waitForFunction(()=>document.querySelector('#paper-editor [data-sheet]').getContext('2d').getImageData(128,128,1,1).data[3]===255);
 assert.deepEqual(await sheet.evaluate(c=>[[40,14],[90,17],[40,128]].map(([x,y])=>c.getContext('2d').getImageData(x,y,1,1).data[3])),[255,255,255],'filled stroke keeps its two tails and outline');
 await paper.locator('[data-undo]').tap();
 assert.equal(await sheet.evaluate(c=>c.getContext('2d').getImageData(128,128,1,1).data[3]),0);
 await paper.locator('[data-redo]').tap();
 assert.equal(await sheet.evaluate(c=>c.getContext('2d').getImageData(128,128,1,1).data[3]),255);
 await paper.locator('[data-tab="0"]').tap();
 await paper.locator('[data-color]').evaluate(el=>{el.value='#41bc5c';el.dispatchEvent(new Event('input'));});
 assert.deepEqual(await sheet.evaluate(c=>[...c.getContext('2d').getImageData(128,128,1,1).data]),[255,219,82,255],'selecting pigment never recolors existing fill');
 await drawLine([[80,128],[176,128]]);
 await page.waitForFunction(()=>document.querySelector('#paper-editor [data-sheet]').getContext('2d').getImageData(128,128,1,1).data[1]===188);
 assert.deepEqual(await sheet.evaluate(c=>[...c.getContext('2d').getImageData(128,128,1,1).data]),[65,188,92,255]);
 assert.equal(await sheet.evaluate(c=>c.getContext('2d').getImageData(40,128,1,1).data[0]),255);
 await paper.locator('[data-tab="0"]').tap();
 await paper.locator('[data-pick]').tap();
 await sheet.tap();
 assert.equal(await paper.locator('[data-color]').inputValue(),'#41bc5c');
 await paper.locator('[data-close]').tap();
 await paper.waitFor({state:'detached'});
 await openDrawing();
 assert.deepEqual(await sheet.evaluate(c=>[...c.getContext('2d').getImageData(128,128,1,1).data]),[65,188,92,255]);
 assert.equal(uploads,0);
 await paper.locator('[data-tab="4"]').tap();
 await paper.locator('[data-lock]').uncheck();
 await drawLine([[184,128],[210,128]]);
 await paper.locator('[data-path]').selectOption('weave');
 await paper.locator('[data-tab="0"]').tap();
 await paper.locator('[data-color]').evaluate(el=>el.value='#fb496c');
 await paper.locator('[data-sheet]').tap();
 await paper.locator('[data-type]').selectOption({index:1});
 await paper.locator('[data-tab="2"]').tap();
 assert.match(await paper.locator('[data-skills]').textContent(),beforeEditorLanguage==='zh-Hant'?/隨機 5 種/:/5 random weapon skills/);
 await paper.locator('[data-save]').tap();
 await paper.waitFor({state:'detached',timeout:15000});
 assert.equal(uploads,1);
 const submission=await page.evaluate(()=>window.paperDrawn);
 assert.equal(submission.action,'gm-enemy-spawn');
 assert.equal(submission.data.paper.name,'Ink');
 assert.equal(submission.data.paper.level,undefined);
 assert.equal(submission.data.paper.quad,true);
 assert.ok(submission.data.paper.sx>1&&submission.data.paper.sy===1);
 assert.equal(submission.data.paper.path,'weave');
 assert.equal(submission.data.paper.skills,undefined);
 assert.equal(submission.data.media.type,'image/webp');
 assert.equal(submission.data.paper.bounds.length,64);
 // Reuse the editor's actual WebP atlas with an isolated inventory.
 const blank=Buffer.from(await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=1024;c.height=512;
  return c.toDataURL('image/png').split(',')[1];
 }),'base64');
 let recovered=0;
 await page.route('**/api/media/'+submission.data.media.id+'*',route=>{
  const retry=route.request().url().endsWith('?recall=1');
  if(retry)recovered++;
  return route.fulfill({body:retry?paperAtlas:blank,contentType:retry?'image/webp':'image/png',headers:{'Access-Control-Allow-Origin':'*'}});
 });
 await page.evaluate(async media=>{
  const {renderOriginalBag}=await import('/src/bag-view.js');
  const content=document.createElement('div');content.id='test-guard-bag';
  content.style.cssText='position:fixed;inset:0;z-index:999999;background:white;overflow:auto';
  document.body.append(content);
  const profile={inventory:[],inventoryInstances:[],equipment:{},guards:[{id:'ink',name:'Ink',media,level:7,equipped:true,price:60}]};
  const ui={content,world:{profile},bagCategory:'monsters',emit(type,data){
   if(type==='server-action')window.guardTestAction=data.action;
   if(type==='guard-detail')data.resolve({hp:50,maxHp:470,damage:13,skills:['stomp'],drive:50,path:'direct',pace:1});
  }};
  renderOriginalBag(ui,profile);
 },submission.data.media.id);
 const inventory=page.locator('#test-guard-bag');
 await page.waitForFunction(()=>{
  const canvas=document.querySelector('#test-guard-bag canvas[data-guard-size]');
  return canvas?.width===80&&canvas.getContext('2d').getImageData(40,40,1,1).data[3]>0;
 },null,{timeout:15000});
 assert.ok(recovered>0);
 const cell=inventory.locator('[data-guard-item]');
 assert.equal(await cell.textContent(),'');
 await cell.tap();
 assert.match(await inventory.locator('#bag-detail').innerText(),/Ink\s*· Lv 7/);
 assert.match(await inventory.locator('#bag-detail').innerText(),/HP 50 \/ 470 · ATK 13/);
 await cell.evaluate(el=>{el.click();el.click();});
 assert.equal(await page.evaluate(()=>window.guardTestAction),'guard-stow');
 await inventory.locator('[data-category="comfort"]').tap();
 assert.equal(await cell.count(),0);
 await inventory.locator('[data-category="equipment"]').tap();
 assert.equal(await inventory.locator('.equipped-guards [data-guard-item="ink"]').count(),1);
 assert.equal(await inventory.locator('.equipped-guards span').textContent(),'Ink');
 assert.equal(await inventory.locator('.comfort-bag-gear [data-guard-item]').count(),0);
 await inventory.locator('[data-category="artist-list"]').tap();
 await inventory.locator('[data-artist-list-select="ink"]').tap();
 assert.equal(await inventory.locator('#bag-detail input[name=price]').count(),1);
 assert.equal(await inventory.locator('[data-artist-withdraw]').count(),1);
 assert.match(await inventory.locator('#bag-detail').innerText(),/Ink\s*· Lv 7/);
 // Render the uploaded drawing, then stow and recall it through Apple's pixel path.
 const summons=await page.evaluate(async media=>{
  const T=await import('three'),{IslandEnemies}=await import('/src/island-enemies.js');
  const scene=new T.Scene(),enemy=new IslandEnemies(scene);
  const state={id:'ink',gmTest:true,drawn:true,name:'Ink',active:true,position:[0,0,0],hp:50,maxHp:80,skills:[]};
  const rig={ink:{...window.paperDrawn.data.paper,media}};
  const renderer=templeTest.renderer,cam=new T.OrthographicCamera(-10,10,12,-2,.1,50);
  cam.position.z=18;
  const results=[];
  for(const apple of [false,true]){
   if(apple)Object.defineProperty(navigator,'userAgent',{value:'iPhone',configurable:true});
   try{
    enemy.sync(null,[state],null);
    enemy.sync(null,[state],rig);
    const end=performance.now()+10000;
    while(!enemy.testModels.get('ink')?.root?.userData.paperMesh.material.map.image){
     if(performance.now()>end)throw Error('Drawing texture missing');
     await new Promise(requestAnimationFrame);
    }
    const root=enemy.testModels.get('ink').root;
    enemy.update(.05,Date.now(),256,cam);
    const target=new T.WebGLRenderTarget(160,112),old=renderer.getRenderTarget();
    const pixels=new Uint8Array(160*112*4);
    scene.background=new T.Color(0);
    try{
     renderer.setRenderTarget(target);renderer.render(scene,cam);
     renderer.readRenderTargetPixels(target,0,0,160,112,pixels);
     if(apple){
      const map=root.userData.paperMesh.material.map;
      if(!map.onUpdate)throw Error('Expected a compact guard texture');
      map.needsUpdate=true;
      renderer.render(scene,cam);
      const restored=new Uint8Array(pixels.length);
      renderer.readRenderTargetPixels(target,0,0,160,112,restored);
      if(!restored.every((v,i)=>v===pixels[i]))throw Error('Guard pixels changed after re-upload');
     }
    }finally{renderer.setRenderTarget(old);target.dispose();}
    let body=0,bar=0,label=0;
    for(let i=0;i<pixels.length;i+=4){
     const row=Math.floor(i/640),r=pixels[i],g=pixels[i+1],b=pixels[i+2];
     if(row<90&&g>r&&g>b)body++;
     if(row>=95&&row<=97&&r>g&&b>g)bar++;
     if(row>97&&r>20&&g>20&&b>20)label++;
    }
    results.push([body>50,bar>0,label>0,root.userData.healthBar.children[2].name,
     !!root.userData.paperMesh.material.map.isDataTexture]);
    enemy.sync(null,[]);
   }finally{if(apple)delete navigator.userAgent;}
  }
  return results;
 },submission.data.media.id);
 assert.deepEqual(summons,[[true,true,true,'Ink',false],[true,true,true,'Ink',true]]);
 const colors=await page.evaluate(async()=>{
  const {releaseInventoryPreviews}=await import('/src/item-preview.js');
  const root=document.querySelector('#test-guard-bag');
  releaseInventoryPreviews(root);root.remove();
  const {createDamageNumbers}=await import('/src/reletter/damage-numbers.js');
  const display=createDamageNumbers(await import('three'));
  const emit=(id,guardHit)=>display.receive([{id,guardHit,kind:'normal',amount:5,time:Date.now(),position:[0,0,0]}]);
  emit(1,true);
  const first=display.layer.querySelector('.damage-number'),orange=getComputedStyle(first).color;
  for(let i=2;i<=49;i++)emit(i,false);
  const reset=getComputedStyle(first).color;
  display.layer.remove();
  return [orange,reset];
 });
 assert.deepEqual(colors,['rgb(255, 138, 40)','rgb(255, 229, 52)']);
 const labels=await page.evaluate(async()=>{
  const {createDamageNumbers,outgoingDamageLabel}=await import('/src/reletter/damage-numbers.js');
  const T=await import('three'),camera=new T.PerspectiveCamera(55,375/667,.1,100);
  camera.position.set(0,2,8);camera.lookAt(0,2,0);camera.updateMatrixWorld();
  const display=createDamageNumbers(T,{labelPlacement:e=>outgoingDamageLabel(e,'me',[],()=>({position:[0,0,0],height:14}))});
  const now=Date.now();
  display.receive([{id:111,time:now,kind:'normal',owner:'me',target:'boss',amount:123,position:[0,-10,0]},
   {id:112,time:now,kind:'normal',owner:'other',target:'boss',amount:456,position:[0,-10,0]}]);
  display.update(camera,375,667,performance.now()+100);
  const own=display.layer.querySelector('[data-event-id="111"]'),other=display.layer.querySelector('[data-event-id="112"]');
  const matrix=new DOMMatrix(getComputedStyle(own).transform);
  const result=[own.hidden,other.hidden,own.textContent,matrix.m42>0&&matrix.m42<667,display.layer.querySelector('.hit-impact').hidden];
  display.layer.remove();return result;
 });
 assert.deepEqual(labels,[false,true,'123',true,true]);

 const marks=await page.evaluate(async()=>{
  const {showAnger}=await import('/src/island-enemies.js');
  const {Group}=await import('three'),a=new Group(),b=new Group(),state={lastHitAt:1000,bodyHeight:4};
  showAnger(a,state,1000);showAnger(a,state,1100);showAnger(b,state,1200);
  const mark=a.userData.angerMark,visible=mark.visible;
  showAnger(a,state,1901);
  return [a.children.length,mark.material===b.userData.angerMark.material,visible,mark.visible,mark.position.y>4];
 });
 assert.deepEqual(marks,[1,true,true,false,true]);
 console.log('GUARD_BAG_AND_DAMAGE_OK');
 console.log('PAPER_EDITOR_TOUCH_OK');
 assert.deepEqual(errors,[],errors.join('; '));
 console.log(JSON.stringify({mobileA:true,scope:true,dedicatedScopeFire:true,writingTreeAStaysCombat:true,eButtonHidden:true}));
} finally {await browser.close();}

// Keep the high-frequency canvas fixture in the actual mobile regression gate.
await import("./v442-paper-canvas-browser.mjs");
