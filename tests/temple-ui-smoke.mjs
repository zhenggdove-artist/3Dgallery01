// Real browser smoke for the ephemeral local Cloudflare Worker. No production URLs.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const output='output/temple-ui-smoke';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage','--enable-webgl']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});page.setDefaultTimeout(45000);
 const errors=[],abortedBlobImages=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('requestfailed',req=>{
  const url=req.url(),failure=req.failure()?.errorText;
  // Only local blob image cancellation can be expected when retiring a
  // thumbnail. Keep every other request failure as an error.
  if(req.resourceType()==='image'&&url.startsWith('blob:')&&failure==='net::ERR_ABORTED')abortedBlobImages.push(url);
  else errors.push('REQUEST '+url+' '+failure);
 });
 // Test-only lifecycle recorder: a cancelled URL must actually belong to a
 // SHOP/BAG equipment image whose source was cleared or whose node retired.
 // All visible-image decode and gameplay assertions below remain mandatory.
 await page.addInitScript(()=>{
  const retired=new Set();window.__retiredPreviewSources=retired;
  const record=src=>{if(src?.startsWith('blob:'))retired.add(src);};
  const removed=node=>{
   if(node.nodeType!==1)return;
   if(node.matches('img[data-preview]'))record(node.getAttribute('src'));
   for(const img of node.querySelectorAll('img[data-preview]'))record(img.getAttribute('src'));
  };
  new MutationObserver(records=>{
   for(const mutation of records){
    if(mutation.type==='attributes'&&mutation.target.matches('img[data-preview]')){
     if(mutation.oldValue!==mutation.target.getAttribute('src'))record(mutation.oldValue);
    }else if(mutation.type==='childList')for(const node of mutation.removedNodes)removed(node);
   }
  }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['src'],attributeOldValue:true});
 });page.on('console',m=>{if(m.type()==='error'&&/Shader Error|WebGLProgram|shader compilation|ERROR: 0:/i.test(m.text()))errors.push(m.text());});
 await page.addInitScript(()=>localStorage.setItem('temple-backend-url','http://127.0.0.1:8787'));
 await page.addInitScript(()=>localStorage.setItem('temple-ui-language-v1','en'));
 await page.goto('http://127.0.0.1:8000',{waitUntil:'domcontentloaded'});
 try{await page.waitForFunction(()=>document.body.classList.contains('ready'),null,{timeout:180000});}
 catch(error){
  const debug=await page.evaluate(()=>({
   bodyClass:document.body.className,
   loading:document.querySelector('#loading')?.textContent?.slice(0,1000),
   entryError:document.querySelector('#entry-error')?.textContent,
   status:document.querySelector('#loading-status')?.textContent,
   templeTest:!!window.templeTest,
   readyState:document.readyState,
   loadTimings:window.templeLoadTimings,
   resources:performance.getEntriesByType('resource').slice(-16).map(r=>({name:r.name.split('/').slice(-3).join('/'),ms:Math.round(r.duration),size:r.transferSize})),
   pendingAssets:document.querySelectorAll('script[type="module"]').length
  }));
  throw new Error('Temple never loaded: '+JSON.stringify(debug)+'; PAGEERRORS='+errors.join('; ').slice(0,2400),{cause:error});
 }
 // Join through the real guest character form (name/color -> network -> Worker).
 // Google login remains an independent authenticated path.
 await page.locator('#guest-form').waitFor({state:'visible'});
 await page.locator('#guest-name').fill('CIBrowser');
 await page.locator('#guest-enter').click();
 await page.locator('#starter-weapon-dialog [data-starter-weapon="tide-2"]').click({timeout:180000});
 await page.locator('#starter-weapon-confirm').click();
 await page.locator('#starter-weapon-dialog').waitFor({state:'hidden',timeout:30000});
 await page.locator('#entry-drawing-guide-dismiss').click({position:{x:8,y:8},timeout:30000});
 await page.locator('#hud').waitFor({state:'visible'});
 await page.waitForFunction(()=>window.templeTest?.controller()&&JSON.parse(window.render_game_to_text()).connected);
 // Startup must initialize the actual live scene buffers before entry.
 assert.ok(await page.evaluate(()=>Number.isFinite(window.templeLoadTimings?.liveRenderWarmMs)));
 const grounding=await page.evaluate(()=>{
  const a=templeTest.arena;
  const cached=a.createPlayer('#ff6600',false,'Cached');
  const cache=a.avatarIdlePose;a.avatarIdlePose=null;
  const fresh=a.createPlayer('#0088ff',true,'Fresh');
  const result={cached:[cached.userData.model.position.y,cached.userData.chatHeadY],fresh:[fresh.userData.model.position.y,fresh.userData.chatHeadY]};
  a.removePlayer(cached);a.removePlayer(fresh);a.avatarIdlePose=cache;
  return result;
 });
 assert.deepEqual(grounding.cached,grounding.fresh);
 const pointerRecovery=await page.evaluate(()=>{
  const ui=templeTest.ui,button=document.getElementById('attack-button'),events=[],emit=ui.emit;
  ui.emit=type=>events.push(type.replace('attack-',''));
  const own=button.setPointerCapture,has=button.hasPointerCapture,rel=button.releasePointerCapture;
  let captured=null;
  button.setPointerCapture=id=>{captured=id;};button.hasPointerCapture=id=>captured===id;button.releasePointerCapture=id=>{if(captured===id)captured=null;};
  const event=(type,id)=>new PointerEvent(type,{pointerId:id,pointerType:'mouse',button:0,bubbles:true,cancelable:true});
  try{button.dispatchEvent(event('pointerdown',101));window.dispatchEvent(new Event('blur'));button.dispatchEvent(event('pointerdown',102));button.dispatchEvent(event('pointerup',102));}
  finally{button.setPointerCapture=own;button.hasPointerCapture=has;button.releasePointerCapture=rel;ui.emit=emit;}
  return events;
 });
 assert.deepEqual(pointerRecovery,['start','cancel','start','release']);
 console.log('V238 live render warmup, cached avatar grounding and lost attack-pointer recovery verified');
 assert.equal(await page.locator('[data-gm-action="copy-runtime"]').count(),0,'ordinary players never receive the GM copy button');
 // Mobile preview must suppress GM UI even when the authenticated UI profile is admin.
 const previewResult=await page.evaluate(async()=>{
  const t=templeTest,original=t.ui.self;
  // Test the viewport interaction contract without changing the Worker account.
  t.ui.self={...original,profile:{...original.profile,admin:true}};
  const mod=await import('./src/gm-mobile-preview.js');
  mod.setGmMobilePreview(true);
  const during=t.ui.isGM()===false&&document.getElementById('gm-help').hidden&&!document.getElementById('gm-title').hasAttribute('role');
  t.ui.openPanel('editor');const blocked=!t.ui.panelName;
  t.ui.openPanel('build');const ordinary=t.ui.panelName==='build';t.ui.closePanel();
  document.getElementById('gm-mobile-preview-exit').click();
  const restored=t.ui.isGM()&&document.getElementById('gm-title').getAttribute('role')==='button';
  t.ui.setSelf(original);
  return {during,blocked,ordinary,restored};
 });
 assert.deepEqual(previewResult,{during:true,blocked:true,ordinary:true,restored:true});
 // Real production CHAT size transitions preserve the newest line even with a long log.
 await page.evaluate(()=>{const ui=templeTest.ui;for(let i=0;i<20;i++)ui.addChat({name:'Fixture',text:'Chat line '+i,time:Date.now()});});
 const chatToggle=page.locator('#chat-toggle'),chatHud=page.locator('#chat-hud'),chatLog=page.locator('#chat-messages');
 if(await chatHud.getAttribute('data-chat-size')==='medium')await chatToggle.click();
 if(await chatHud.getAttribute('data-chat-size')==='min')await chatToggle.click();
 assert.equal(await chatHud.getAttribute('data-chat-size'),'max');
 await chatLog.evaluate(el=>el.scrollTop=el.scrollHeight);
 await chatToggle.click();
 assert.equal(await chatHud.getAttribute('data-chat-size'),'medium');
 assert.ok(await chatLog.evaluate(el=>el.scrollHeight>el.clientHeight&&Math.abs(el.scrollHeight-el.clientHeight-el.scrollTop)<=1),'latest message must be visible in medium chat');
 await page.evaluate(()=>templeTest.ui.clearChat());
 // Desktop photo mode uses the normal canvas orbit and wheel; exiting restores UI.
 const photoBox=await page.locator('#photo-button').boundingBox(),guideBox=await page.locator('#gallery-guide').boundingBox(),logoBox=await page.locator('#gm-title').boundingBox();
 assert.ok(photoBox&&guideBox&&logoBox,'Photo, guide and logo are visible');
 assert.ok(Math.abs(photoBox.x+photoBox.width/2-guideBox.x-guideBox.width/2)<1,'Photo button must align with guide');
 assert.ok(photoBox.y>=guideBox.y+guideBox.height+2,'Photo button must sit below guide');
 assert.ok(photoBox.x>=logoBox.x+logoBox.width||photoBox.y>=logoBox.y+logoBox.height||photoBox.x+photoBox.width<=logoBox.x||photoBox.y+photoBox.height<=logoBox.y,'Photo button must not overlap logo');
  const gearBox=await page.locator('#graphics-button').boundingBox();
  assert.ok(gearBox&&gearBox.y>=photoBox.y+photoBox.height&&Math.abs(gearBox.x-photoBox.x)<1,'Graphics gear below camera');
  const originalRatio=await page.evaluate(()=>templeTest.renderer.getPixelRatio());
  await page.locator('#graphics-button').click();
  await page.locator('#graphics-quality').selectOption('low');
  await page.waitForFunction(r=>Math.abs(templeTest.renderer.getPixelRatio()-r*.5)<.001,originalRatio);
  assert.equal(await page.evaluate(()=>localStorage.getItem('temple-graphics-quality-v1')),'low');
  await page.locator('#graphics-quality').selectOption('high');
  await page.waitForFunction(r=>Math.abs(templeTest.renderer.getPixelRatio()-Math.min(2,r*1.25))<.001,originalRatio);
  await page.locator('#graphics-quality').selectOption('standard');
  await page.waitForFunction(r=>Math.abs(templeTest.renderer.getPixelRatio()-r)<.001,originalRatio);
  await page.locator('#panel-close').click();
  await page.waitForFunction(()=>!templeTest.ui.panelName);
  console.log('V221 graphics gear, low/high/standard live resolution and local storage verified');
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

 await page.locator('#photo-button').click();
 await page.waitForFunction(()=>templeTest.ui.photoMode);
 assert.equal(await page.locator('#gm-title').isVisible(),true);
 assert.equal(await page.locator('#photo-button').isVisible(),false);
 assert.equal(await page.locator('#minimap').isVisible(),false);
 assert.equal(await page.locator('#photo-notice').isVisible(),true);
 await page.waitForFunction(()=>getComputedStyle(document.getElementById('mobile-stick')).opacity==='0');
 assert.equal(await page.locator('#photo-notice').isVisible(),true);
 const photoCamera=await page.evaluate(()=>({yaw:templeTest.controller().yaw,distance:templeTest.controller().distance}));
 await page.mouse.move(400,300);await page.mouse.down();await page.mouse.move(470,325,{steps:4});await page.mouse.up();
 await page.waitForFunction(yaw=>Math.abs(templeTest.controller().yaw-yaw)>.01,photoCamera.yaw);
 assert.equal(await page.locator('#photo-notice').isVisible(),false);
 await page.mouse.wheel(0,100);
 await page.waitForFunction(distance=>templeTest.controller().distance>distance+.1,photoCamera.distance);
 await page.locator('#gm-title').click();
 await page.waitForFunction(()=>!templeTest.ui.photoMode);
 assert.equal(await page.locator('#minimap').isVisible(),true);
 // Visible SHOP cells must display full 3D previews. Hidden rows are
 // deliberately not decoded until they approach the scroll viewport (V233).
 // Test every row by scrolling it into view, not by requiring all decoded
 // images to coexist in memory.
 await page.evaluate(()=>templeTest.ui.openPanel('shop'));
 const visibleShopReady=()=>{
  const grid=document.querySelector('.shop-grid');if(!grid)return false;
  const bounds=grid.getBoundingClientRect();
  const cards=[...grid.querySelectorAll('.shop-cell')].filter(card=>{
   const b=card.getBoundingClientRect();
   return b.bottom>bounds.top&&b.top<bounds.bottom&&b.right>bounds.left&&b.left<bounds.right;
  });
  return cards.length>0&&cards.every(card=>{
   const img=card.querySelector('img');
   return img?.complete&&img.naturalWidth>0&&/^(blob:|https?:)/.test(img.currentSrc);
  });
 };
 await page.waitForFunction(visibleShopReady,null,{timeout:12000});
 await page.screenshot({path:output+'/shop-complete-3d-previews.png'});
 const gridInfo=await page.evaluate(()=>{
  const grid=document.querySelector('.shop-grid');
  return {height:grid.clientHeight,max:grid.scrollHeight-grid.clientHeight};
 });
 for(let y=0;y<gridInfo.max;y+=Math.max(1,gridInfo.height*.8)){
  await page.evaluate(y=>document.querySelector('.shop-grid').scrollTop=y,y);
  await page.waitForFunction(visibleShopReady,null,{timeout:12000});
 }
 await page.evaluate(y=>document.querySelector('.shop-grid').scrollTop=y,gridInfo.max);
 try{await page.waitForFunction(visibleShopReady,null,{timeout:12000});}catch(error){
  console.error('SHOP bottom-row diagnostics',await page.evaluate(()=>{const grid=document.querySelector('.shop-grid'),bounds=grid.getBoundingClientRect();return [...grid.querySelectorAll('.shop-cell')].filter(c=>{const b=c.getBoundingClientRect();return b.bottom>bounds.top&&b.top<bounds.bottom;}).map(c=>{const img=c.querySelector('img');return {key:c.dataset.shopSelect,src:!!img?.getAttribute('src'),deferred:!!img?.dataset.previewSrc,loading:img?.loading,complete:img?.complete,width:img?.naturalWidth,card:c.getBoundingClientRect().toJSON(),image:img?.getBoundingClientRect().toJSON()};});}));throw error;
 }
 await page.evaluate(()=>document.querySelector('.shop-grid').scrollTop=0);
 await page.waitForFunction(visibleShopReady,null,{timeout:12000});
 const stableShop=await page.evaluate(()=>{
  const grid=document.querySelector('.shop-grid'),bounds=grid.getBoundingClientRect();
  const cells=[...grid.querySelectorAll('.shop-cell')].filter(card=>{
   const b=card.getBoundingClientRect();return b.bottom>bounds.top&&b.top<bounds.bottom;
  });
  const images=cells.map(c=>c.querySelector('img')),sources=images.map(i=>i.getAttribute('src'));
  for(const card of cells.slice(0,5))card.click();
  return cells.length>=2&&cells.every((c,i)=>c.isConnected&&c.querySelector('img')===images[i]&&images[i].getAttribute('src')===sources[i]);
 });
 assert.ok(stableShop,'SHOP selection must preserve existing decoded image nodes and sources');
 console.log('V236 SHOP visible-row decode, full scroll traversal and live selection identity verified');

 // The new outfit portrait must come from the fully skinned character, not
 // the removed box-doll placeholder. Confirm live suit and matching headgear
 // can both attach to the same animated player rig.
 const wearable=await page.evaluate(()=>{
  const {arena,controller,ui}=window.templeTest,root=controller()?.root;
  const original={...(ui.world?.profile?.equipment||{})};
  arena.setPlayerEquipment(root,{...original,outfit:'outfit-creature-elephant',head:'hat-elephant'});
  const outfit=root?.userData?.outfit,head=root?.userData?.headgear;
  const result={surfaces:outfit?.surfaces?.length||0,
   parts:outfit?.parts?.length||0,headChildren:head?.children?.length||0,
   skinned:outfit?.surfaces?.some(p=>p.mesh.isSkinnedMesh)||false};
  arena.setPlayerEquipment(root,original);
  return result;
 });
 assert.ok(wearable.skinned&&wearable.surfaces>0&&wearable.parts>0&&wearable.headChildren>0,
  'Creature head and body must both be wearable on the original SkinnedMesh rig: '+JSON.stringify(wearable));
 await page.evaluate(()=>{
  templeTest.ui.shopTab='outfit';templeTest.ui.renderPanel();
 });
 await page.evaluate(()=>{
  const card=[...document.querySelectorAll('.shop-grid .shop-cell')]
   .find(node=>node.textContent.includes('Elephant Parade Suit'));
  card?.scrollIntoView({block:'center'});
 });
 await page.waitForFunction(()=>{
  const card=[...document.querySelectorAll('.shop-grid .shop-cell')]
   .find(node=>node.textContent.includes('Elephant Parade Suit'));
  const image=card?.querySelector('img');
  return !!image?.complete&&image.naturalWidth>0;
 },null,{timeout:12000});
 await page.evaluate(()=>{
  templeTest.ui.shopTab='near';templeTest.ui.renderPanel();
 });

 // SHOP hides #hud, so purchase confirmation must remain visible on top.
 await page.evaluate(()=>templeTest.ui.purchaseNotice('Comfort Cash · $20',3));
 await page.locator('#purchase-notice').waitFor({state:'visible',timeout:2500});
 assert.equal(await page.locator('#purchase-notice').textContent(),'PURCHASE SUCCESSFUL · Comfort Cash · $20 ×3');
 await page.waitForTimeout(1000);
 assert.equal(await page.locator('#purchase-notice').isVisible(),true,'Purchase popup must persist after one second');
 await page.locator('#purchase-notice').waitFor({state:'hidden',timeout:4000});

 await page.locator('#panel-close').click();
 // FISH has been retired from both the dock and shop.
 assert.equal(await page.locator('[data-action="fish"]').count(),0);
 // Inventory categories, custom 3D spell preview, readable descriptions.
 await page.evaluate(()=>{
  templeTest.ui.bagCategory='equipment';templeTest.ui.openPanel('bag');
 });
 await page.waitForFunction(()=>{
  const view=templeTest.portraitViewport,canvas=document.querySelector('#bag-portrait');
  return !!view?.model&&view.drawCount>0&&canvas?.width>=128&&!canvas.dataset.renderError;
 },null,{timeout:20000});
 const equipPixels=await page.evaluate(()=>{
  const canvas=document.querySelector('#bag-portrait');
  const ctx=canvas?.getContext('2d');
  if(!ctx)return {error:'missing shared-renderer portrait surface'};
  const view=templeTest.portraitViewport;
  view.draw(view.paintRevision);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  let visible=0;
  for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]===255&&(Math.abs(pixels[i]-245)+Math.abs(pixels[i+1]-244)+Math.abs(pixels[i+2]-247)>15))visible++;
  const t=templeTest.portraitViewport;
  let meshes=0,bones=0;t.model?.traverse(o=>{if(o.isMesh)meshes++;if(o.isBone)bones++;});
  return {visible,width:canvas.width,height:canvas.height,error:0,
   meshes,bones,focus:{size:t.focus?.size?.toArray(),center:t.focus?.center?.toArray()},
   camera:t.camera?.position?.toArray(),modelScale:t.model?.scale?.toArray(),
   orientation:t.model?.quaternion?.toArray(),
   canvasRect:canvas.getBoundingClientRect().toJSON()};

 });
 await page.screenshot({path:output+'/equip-diagnostic.png'});
 assert.ok(equipPixels.visible>100&&equipPixels.meshes>0&&equipPixels.bones>0,
  'EQUIP must render an actual 3D A-pose model, not blank alt-text: '+JSON.stringify(equipPixels));
 await page.screenshot({path:output+'/equip-3d-paper-doll.png'});
 // V339: one flat Weapons tab, with no secondary range categories.
 for(const type of ['near','mid','far'])assert.equal(await page.locator('[data-category="'+type+'"]').count(),0,'EQUIP must hide '+type);
 await page.locator('[data-category="weapons"]').click();
 assert.equal(await page.locator('[data-category="weapons"]').getAttribute('aria-pressed'),'true');
 for(const type of ['near','mid','far'])assert.equal(await page.locator('[data-category="'+type+'"]').count(),0,'Weapons must not expose '+type);
 const weaponList=await page.evaluate(()=>{
  const catalog=new Map(templeTest.items.map(i=>[i.id,i]));
  const expected=[...new Set(templeTest.ui.world.profile.inventory.filter(id=>catalog.get(id)?.slot==='weapon'))].sort();
  const actual=[...new Set([...document.querySelectorAll('#bag-items [data-bag-item]')].map(e=>e.dataset.bagItem))].sort();
  return {expected,actual};
 });
 assert.deepEqual(weaponList.actual,weaponList.expected,'Weapons must contain every owned weapon and no other equipment');
 await page.locator('[data-category="all"]').click();
 await page.locator('[data-category="weapons"]').click();
 assert.equal(await page.locator('[data-category="weapons"]').getAttribute('aria-pressed'),'true');
 for(const type of ['near','mid','far'])assert.equal(await page.locator('[data-category="'+type+'"]').count(),0,'Returning to Weapons must not expose '+type);
 assert.ok(await page.locator('#bag-items [data-bag-item="tide-2"]').count()>0,'The selected green Tide staff must appear in Weapons');
 await page.screenshot({path:output+'/weapons.png'});
 await page.locator('#panel-close').click();
 // Browser geometry regression: blue-heart shield stat never overlaps HP, wallet or LV.
 // Check full desktop, portrait phones and narrow/landscape viewports.
 for(const [width,height] of [[1280,800],[390,844],[320,568],[844,390]]){
  await page.setViewportSize({width,height});
  const layout=await page.evaluate(()=>{
   const ui=templeTest.ui,profile=ui.world.profile;
   ui.world={...ui.world,profile:{...profile,
    equipment:{...profile.equipment,shield:'shield-1'},
    shield:{item:'shield-1',hp:12,maxHp:20,lastHit:0}}};
   ui.refreshHUD();
   const get=s=>{const el=document.querySelector(s),r=el?.getBoundingClientRect();
    return r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}:null;};
   return {hp:get('#hp-label'),shield:get('#shield-label'),blue:get('#shield-readout .shield-heart'),
    level:get('#player-level'),wallet:get('#wallet'),shown:!document.querySelector('#shield-readout').hidden};
  });
  const overlaps=(a,b)=>a&&b&&Math.min(a.right,b.right)>Math.max(a.left,b.left)&&
   Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top);
  assert.ok(layout.shown,'Shield heart absent at '+width+'x'+height);
  assert.ok(['hp','shield','blue','level','wallet'].every(key=>layout[key]?.width>0),
   'Missing vital readout at '+width+'x'+height+': '+JSON.stringify(layout));
  for(const [a,b] of [['hp','shield'],['hp','blue'],['shield','wallet'],['blue','wallet'],['level','hp']])
   assert.ok(!overlaps(layout[a],layout[b]),'Overlapping '+a+' and '+b+' at '+width+'x'+height+': '+JSON.stringify(layout));
  await page.screenshot({path:output+'/shield-hud-'+width+'x'+height+'.png'});
 }
 await page.setViewportSize({width:1280,height:800});



 // World pickups must contain the full 3D weapon mesh, never a billboard.
 const weaponMesh=await page.evaluate(()=>{
  const view=templeTest.arena.adventure,previous=view.world;
  view.world={...previous,groundDrops:[...(previous?.groundDrops||[]),{id:'ci-3d-drop',kind:'weapon',itemId:'tide-1',position:[10,0,10]}]};
  view.nextSync=0;
  view.update(.016,performance.now()/1000,new Map(),templeTest.controller().camera);
  const obj=view.loot.get('ci-3d-drop');
  view.world=previous;
  return !!obj?.userData.weaponDrop&&obj.children.some(child=>child.isGroup&&child.children.some(part=>part.isMesh));
 });
 assert.ok(weaponMesh,'Weapon ground pickup must render a real 3D model');
 // Only real backend-supported WRITE can initiate the cinematic.
 await page.evaluate(()=>templeTest.ui.openPanel('social'));
 await page.waitForFunction(()=>templeTest.writer.phase==='write',null,{timeout:25000});
 const ascent=await page.evaluate(()=>({height:templeTest.controller().root.position.y,disc:templeTest.writer.disc.visible}));
 assert.ok(ascent.disc&&ascent.height>190,'WRITE must lift the character to the high disc');
 assert.equal(await page.locator('[data-form="plant"]').count(),1);
 await page.locator('[data-form="plant"] textarea[name="text"]').fill('Browser-tested eternal message');
 // Observe actual frames before submit, rather than polling a temporary
 // object after the backend snapshot arrives. The cinematic retires reveal
 // at finish; slow software GPU frames can miss its short lifetime.
 await page.evaluate(()=>{
  const w=templeTest.writer,update=w.update,save=w.saveLandingPlant;
  const trace=window.ciWriteTrace={fall:false,showcase:false,confirmedId:null,visibleConfirmedId:null};
  w.update=function(...args){
   const result=update.apply(this,args);
   if(this.phase==='fall'&&this.fallCameraActive&&this.controller()?.cameraLocked)trace.fall=true;
   if(this.phase==='showcase'&&this.plantHalo.visible){
    trace.showcase=true;
    if(this.reveal?.plantId)trace.visibleConfirmedId=this.reveal.plantId;
   }
   return result;
  };
  w.saveLandingPlant=async function(...args){
   const plant=await save.apply(this,args);
   if(plant?.id)trace.confirmedId=plant.id;
   return plant;
  };
  window.restoreCiWriteTrace=()=>{w.update=update;w.saveLandingPlant=save;};
 });
 await page.locator('[data-form="plant"]').evaluate(f=>f.requestSubmit());
 await page.waitForFunction(()=>templeTest.ui.world?.plants?.some(p=>p.text==='Browser-tested eternal message'),null,{timeout:40000});
 try{
  await page.waitForFunction(()=>window.ciWriteTrace?.confirmedId&&window.ciWriteTrace?.visibleConfirmedId,null,{timeout:40000,polling:150});
 }catch(error){
  throw Error('WRITE confirmed reveal not observed: '+JSON.stringify(await page.evaluate(()=>({trace:window.ciWriteTrace,phase:templeTest.writer.phase,reveal:templeTest.writer.reveal,toast:document.querySelector('#toast')?.textContent}))),{cause:error});
 }
 const trace=await page.evaluate(()=>{window.restoreCiWriteTrace();return window.ciWriteTrace;});
 assert.equal(trace.visibleConfirmedId,trace.confirmedId,'WRITE must visibly orbit the actual server-confirmed plant');
 assert.equal(trace.showcase,true,'WRITE showcase must be rendered');
 assert.equal(trace.fall,true,'The WRITE camera must track the falling avatar');
 // The cinematic clears writer.reveal asynchronously. Pin the durable
 // backend plant ID instead of dereferencing an already-retired frame.
 const plantedId=await page.evaluate(()=>templeTest.ui.world?.plants?.find(p=>p.text==='Browser-tested eternal message')?.id);
 assert.ok(plantedId,'WRITE must persist the message plant');
 assert.equal(plantedId,trace.confirmedId,'Visible reveal must refer to the durable server plant');
 await page.waitForFunction(id=>templeTest.arena.adventure.plants.has(id),plantedId,{timeout:20000});
 const plantGrowth=await page.evaluate(id=>{
  const root=templeTest.arena.adventure.plants.get(id);
  if(!root)throw Error('Persisted plant disappeared before visual inspection: '+id);
  return {duration:root.userData.growDur,start:root.userData.growStart,full:root.userData.fullScale.x,now:root.scale.x};
 },plantedId);
 assert.equal(plantGrowth.duration,3100);
 assert.ok(plantGrowth.start>0&&plantGrowth.full>0&&plantGrowth.now<=plantGrowth.full,'A new plant must grow from a hidden initial state');
 await page.screenshot({path:output+'/write-and-plants.png'});
 await page.waitForFunction(()=>!templeTest.writer.active,null,{timeout:30000});
 assert.equal(await page.evaluate(()=>templeTest.controller().cameraLocked),false,'Camera must return to regular controls');
 await page.evaluate(()=>templeTest.ui.showPlantList());
 assert.ok((await page.locator('#panel-content').textContent()).includes('Browser-tested eternal message'));
 await page.locator('#panel-close').click();
 // Non-GM can upload and preview their own art bomb from BUILD.
 await page.evaluate(()=>templeTest.ui.openPanel('build'));
 assert.deepEqual(await page.locator('[data-build-tab]').evaluateAll(nodes=>nodes.map(n=>n.dataset.buildTab)),['upload','manage','stuff']);
 assert.equal(await page.locator('[data-build-skin],[data-build],[data-build-page="structures"]').count(),0);
 await page.locator('[data-build-tab="manage"]').click();await page.locator('[data-build-page="manage"]').waitFor({state:'visible'});
 await page.locator('[data-build-tab="upload"]').click();
 assert.equal(await page.locator('[data-form="art-bomb-upload"]').count(),0);
 await page.locator('[data-build-wanted]').click();
 const registration=page.locator('[data-wanted-profile]');await registration.waitFor({state:'visible'});
 await registration.locator('[name="name"]').fill('CI Artist');
 await registration.getByRole('button',{name:'Save profile'}).click();
 await page.locator('[data-form="art-bomb-upload"]').waitFor({state:'visible'});
 const upload=page.locator('[data-form="art-bomb-upload"] input[name="artwork"]');
 assert.equal(await upload.count(),1);
 assert.equal(await page.locator('[data-form="art-bomb-upload"] input[name="size"]').getAttribute('min'),'1');
 assert.equal(await page.locator('[data-form="art-bomb-upload"] input[name="size"]').getAttribute('max'),'20');
 const png=await page.screenshot({clip:{x:50,y:50,width:128,height:128}});
 await upload.setInputFiles({name:'ci-art.png',mimeType:'image/png',buffer:png});
 await page.locator('[data-form="art-bomb-upload"] [name="title"]').fill('CI Artwork · 作品名稱');
 await page.locator('[data-form="art-bomb-upload"] [name="size"]').fill('2');
 await page.locator('[data-form="art-bomb-upload"]').evaluate(f=>f.requestSubmit());
 await page.waitForTimeout(1200);
 console.log('art-bomb-upload diagnostics',JSON.stringify(await page.evaluate(()=>({toast:document.querySelector('#toast')?.textContent,buildMode:!document.querySelector('#build-mode')?.hidden,preview:templeTest.arena.buildPreview?.userData.kind,network:templeTest.network.base}))));
 await page.waitForFunction(()=>templeTest.arena.buildPreview?.userData.kind==='art-bomb',{},{timeout:20000});
 await page.waitForFunction(()=>templeTest.arena.buildPreview?.userData.actualArtwork===true,null,{timeout:30000});
 assert.ok(await page.evaluate(()=>templeTest.arena.buildPreview.children[0]?.userData?.record?.mediaId),'The real uploaded media must be rendered instead of a placeholder');
 assert.equal(await page.evaluate(()=>templeTest.arena.buildPreview.children[0]?.userData?.record?.title),'CI Artwork · 作品名稱');
 assert.ok(await page.evaluate(()=>!!templeTest.arena.buildPreview.children[0]?.userData?.titlePlate),'Uploaded artwork must show its name on a black title plate');
 const start=await page.evaluate(()=>templeTest.arena.buildPreview.position.toArray());
 const stateBefore=await page.evaluate(()=>({enabled:templeTest.controller().enabled,grounded:templeTest.controller().grounded,position:templeTest.controller().root.position.toArray(),panel:templeTest.ui.panelName,buildKind:templeTest.ui.buildKind,active:templeTest.writer.active,focused:document.activeElement?.tagName}));
 await page.keyboard.down('w');
 try{
  // SwiftShader in headless CI renders only a few frames per wall-clock
  // second. Wait for actual world-space movement instead of a fixed delay.
  await page.waitForFunction(start=>Math.hypot(
   templeTest.controller().root.position.x-start[0],
   templeTest.controller().root.position.z-start[2])>.35,
   stateBefore.position,{timeout:30000,polling:150});
 }finally{await page.keyboard.up('w');}
 const stateDuring=await page.evaluate(()=>({enabled:templeTest.controller().enabled,grounded:templeTest.controller().grounded,position:templeTest.controller().root.position.toArray(),keys:[...templeTest.controller().keys],speed:templeTest.controller().speed}));
 const end=await page.evaluate(()=>templeTest.arena.buildPreview.position.toArray());
 console.log('art-bomb-carry diagnostics',JSON.stringify({start,end,stateBefore,stateDuring}));
 assert.ok(Math.hypot(end[0]-start[0],end[2]-start[2])>.25,'Uploaded art preview must follow the moving player');
 const scale=await page.evaluate(()=>templeTest.arena.buildPreview.scale.x);
 assert.equal(scale,2);
 await page.screenshot({path:output+'/art-bomb-placement.png'});
 // Exercise real WebGL compilation of bespoke charged attacks (the source-only
 // tests cannot catch browser shader compilation or alpha/blend regressions).
 const vfxState=await page.evaluate(()=>{
  const t=templeTest,items=t.items,v=t.arena.presentation.vfx,recipes={};
  for(const family of ['swatter','pan','saber','petal','planter','palm']){
   const item=items.find(w=>w.slot==='weapon'&&w.family===family&&!w.exotic);
   v.play({origin:[-20,1,-20],direction:[0,0,-1],range:24,charge:1,ultimate:true,area:{mode:'corridor',center:[-20,1,-40],radius:7}},item,null);
   recipes[family]=['palm','planter'].includes(family)?v.plantUltimates.active.at(-1)?.group?.name:v.numberedEffects.active.at(-1)?.group?.name;
  }
  const gun=items.find(w=>w.id==='calico-cat');
  v.play({origin:[-20,1,-20],direction:[0,0,-1],range:8,charge:1,ultimate:true},gun,null);
  recipes.shotgun=v.signatureEffects.active.at(-1)?.obj?.name;
  const giraffe=items.find(w=>w.id==='giraffe');v.play({origin:[-20,1,-20],direction:[0,0,-1],range:28,charge:1,ultimate:true},giraffe,null);recipes.giraffe=v.signatureEffects.active.at(-1)?.obj?.name;
  return {recipes,sky:t.arena.scene.userData.moonlitSky?.root?.name};
 });
 assert.deepEqual(vfxState.recipes,{swatter:'00GameDevs original VFX #53 darkchain-detonation',pan:'00GameDevs original VFX #68 rolling-fireburst',saber:'00GameDevs original VFX energy-sword-wave',petal:'00GameDevs original VFX #43 revival-bloom',planter:'Three waves of eight green falling chains',palm:'Green lightning-fire tornado',shotgun:'Twenty independent glowing rainbow shotgun spheres',giraffe:'Visible spinning yellow giraffe model, outbound and returning'});
 assert.equal(vfxState.sky,'Cosmic nebula turbulent particle ocean');
 await page.waitForTimeout(300);
 await page.screenshot({path:output+'/charged-particles.png'});
 // Exercise every exact source inside a real WebGL renderer (not merely in
 // Node). The magic-circle center and native group origin are inspected from
 // the same server-authoritative event data; shader errors are collected above.
 const numberedInspection=await page.evaluate(async()=>{
  const t=templeTest,v=t.arena.presentation.vfx,check=[
   ['clam',33,'channel'],['clam',33,'ultimate'],['saber-1',0,'ultimate'],['palm-1','lightning-fire-tornado','ultimate'],['planter-1','golden-chain-rain','ultimate'],['bloom-1',43,'channel'],['bloom-1',43,'ultimate'],
   ['swatter-1',53,'ultimate'],['ember-1',73,'channel'],['pan-1',68,'ultimate'],
   ['frost-1','ice-shatter','ultimate'],['storm-1',8,'channel'],['nova-1',20,'channel'],['nova-1',20,'ultimate'],
   ['saber-4',47,'combo'],['jellybrella',26,'ultimate'],['whip-1',48,'ultimate']
  ],records=[];
  for(const [id,num,kind] of check){
   v.numberedEffects.dispose();
   const item=t.items.find(x=>x.id===id);
   const event={origin:[-22,1,-22],direction:[0,0,1],range:17,qualityScale:1,
    qualityTier:kind==='combo'?4:1,combo:kind==='combo'?5:0,
    channel:kind==='channel',ultimate:kind!=='combo',
    area:{mode:'area',center:[-22,.12,-8],visualCenter:[-22,.16,-8],radius:4,travel:14}};
   v.play(event,item,null);
   const ice=num==='ice-shatter',botanical=typeof num==='string'&&!ice;
   const iceEntry=ice?v.active.findLast(e=>e.id==='ice-shatter'):null;
   const fx=ice?iceEntry?.fx:botanical?v.plantUltimates.active.at(-1):v.numberedEffects.active[0];
   records.push({id,num,source:fx?.group?.userData?.vfxSource,
    actual:ice||botanical?fx?.group?.userData?.vfxId:fx?.spec?.number,group:fx?.group?.name,
    // Native cone/beam/wave/sword skills begin at the real nozzle; only
    // remote blast spells should be located at the ground AoE centre.
    aligned:ice
      ?!!fx&&Math.hypot(fx.group.position.x+22,fx.group.position.y-.44,fx.group.position.z+8)<.0001&&!!iceEntry.iceScale
      :botanical
      ?Math.hypot(fx.group.position.x+22,fx.group.position.y-.16,fx.group.position.z+8)<.0001
      :num===0
      ?Math.hypot(fx.group.position.x+22,fx.group.position.y-.12,fx.group.position.z+22)<.0001&&Math.abs(fx.group.scale.x-17/17.5)<.0001
      :kind!=='ultimate'||[20,31,33,43].includes(num)
        ?kind!=='ultimate'||Math.hypot(
          fx.group.position.x+22,fx.group.position.y-1,fx.group.position.z+22)<.0001
        :Math.hypot(
          fx.group.position.x+22,fx.group.position.y-.16,fx.group.position.z+8)<.0001});
   // Allow at least one real frame with each source material. #70 / #73
   // also exercise their mandatory authored render pipeline through VHS.
   await new Promise(resolve=>setTimeout(resolve,220));
  }
  v.numberedEffects.dispose();
  return records;
 });
 assert.equal(numberedInspection.length,17);
 for(const result of numberedInspection){
  assert.equal(result.actual,result.num,JSON.stringify(result));
  assert.equal(result.source,'00GameDevs',JSON.stringify(result));
  assert.equal(result.aligned,true,JSON.stringify(result));
 }
 // Reproduce the two reported browser freezes under the real WebGL scene:
 // repeated #47 saber finales and a humanoid stomp at landing.
 const animationStress=await page.evaluate(async()=>{
  const {MonsterAttackEffects}=await import('/src/monster-attack-effects.js');
  const monsters=new MonsterAttackEffects(templeTest.arena.scene);
  const numbered=templeTest.arena.presentation.vfx.numberedEffects;
  const actor=templeTest.arena.islandEnemies.extraModels[0];
  const saber=templeTest.items.find(item=>item.id==='saber-2');
  if(!actor||!saber)throw Error('Missing live model or saber for VFX stress test');
  let frames=0,landings=0,jumpHeight=0;
  try{
   for(let i=0;i<4;i++){
    const t=performance.now();
    const ascent={id:'ci-stomp-'+i,motion:'stomp',phase:'active',
     origin:[-35,0,-35],aim:[-35,0,-35],start:t-650,end:t+850,radius:7};
    templeTest.arena.islandEnemies.updateModel(actor,{
     active:true,skills:[ascent],moving:false,lastHitAt:0
    },.016,t);
    jumpHeight=Math.max(jumpHeight,actor.userData.pivot.position.y);
    const landing={...ascent,start:t-1200,end:t+300};
    monsters.sync([{id:'ci-monster-'+i,active:true,position:[-35,0,-35],skills:[landing]}],t);
    const effect=[...monsters.live.values()][0];
    if(!effect?.rubble?.visible||!effect?.fractures?.visible)
     throw Error('Monster stomp landing FX did not activate');
    landings++;
    numbered.play({id:'ci-rend-'+i,origin:[-35,1,-35],direction:[0,0,1],
     range:8,qualityTier:2,combo:5,ultimate:false},saber,null);
    numbered.update(.016);
    if(numbered.active.filter(e=>e.spec.number===47).length!==1)
     throw Error('Concurrent dimensional-rend GPU effects are not bounded to one');
    await new Promise(resolve=>requestAnimationFrame(resolve));
    frames++;
    monsters.sync([],t+350);
   }
   return {frames,landings,jumpHeight,failed:[...monsters.failedSkills],
    nativeFailed:[...(numbered.failedEffects||[])]};
  }finally{
   monsters.sync([],performance.now());
   numbered.dispose();
  }
 });
 assert.equal(animationStress.frames,4,'four successive GPU frames must complete');
 assert.equal(animationStress.landings,4,'stomp debris and cracks must activate every time');
 assert.ok(animationStress.jumpHeight>1,'humanoid must visibly rise during the leap');
 assert.deepEqual(animationStress.failed,[],'stomp rendering must not throw');
 assert.deepEqual(animationStress.nativeFailed,[],'original dimensional-rend update must not throw');
 // CSS must keep field labels left and numeric controls right, even on a narrow
 // mobile portrait screen; no hidden second row or horizontal overflow.
 await page.setViewportSize({width:360,height:740});
 const mobileFields=await page.evaluate(async()=>{
  const {editorPanelMarkup}=await import('/src/art-editor-panel.js');
  const el=document.getElementById('art-editor');
  el.innerHTML=editorPanelMarkup({depth:.1,brightness:1,contrast:1,saturation:1,blackPoint:0,tint:'#ffffff'},3.2,true);
  el.hidden=false;
  const fields=[...el.querySelectorAll('.art-editor-field')];
  const result={count:fields.length,aligned:fields.every(row=>{
   const label=row.querySelector('.art-field-name')?.getBoundingClientRect(),
     input=row.querySelector('input')?.getBoundingClientRect();
   return label&&input&&input.left>=label.right-1&&input.right<=innerWidth-3&&input.top>=row.getBoundingClientRect().top-2;
  }),overflows:el.scrollWidth>el.clientWidth+2};
  el.hidden=true;
  return result;
 });
 assert.ok(mobileFields.count>=9&&mobileFields.aligned&&!mobileFields.overflows,JSON.stringify(mobileFields));
 // A mobile screenshot exposed ATTACK physically covering the chat input.
 // Keep these interactive rectangles disjoint in the actual viewport.
 const mobileControls=await page.evaluate(()=>{
  const get=id=>{const r=document.querySelector(id).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
  const chat=get('#chat-hud'),attack=get('#attack-button'),jump=get('[data-action=jump]'),
   stick=get('#mobile-stick'),interactButton=document.querySelector('[data-action=interact]');
  const overlaps=(a,b)=>a.left<b.right-2&&a.right>b.left+2&&a.top<b.bottom-2&&a.bottom>b.top+2;
  const controls={chat,attack,jump,stick};
  return {controls,collisions:Object.entries(controls).flatMap(([id,rect],i)=>Object.entries(controls).slice(i+1).filter(([,r])=>overlaps(rect,r)).map(([key])=>id+' / '+key)),
   interactVisible:!!interactButton&&getComputedStyle(interactButton).display!=='none',
   chatInside:chat.left>=0&&chat.right<=innerWidth+1&&chat.top>=0&&chat.bottom<=innerHeight+1};
 });
 assert.equal(mobileControls.interactVisible,false,'mobile E must be removed (A handles context)');
 assert.ok(mobileControls.chatInside,JSON.stringify(mobileControls));
 assert.deepEqual(mobileControls.collisions,[],'mobile chat, joystick, A and jump must never overlap');
 await page.screenshot({path:output+'/mobile-responsive.png'});
 // Isolate desktop sniper tests AFTER WRITE and all other server smoke.
 await page.setViewportSize({width:1280,height:800});
 // Desktop sniper regression: one V press (CAMERA) enter 2x scope, and
 // BOTH an ordinary mouse click and a mask-area click must fire, not exit.
 const setupDesk=await page.evaluate(()=>{
  const t=templeTest,gun=t.gun;
  // Exactly like real online game updates, old snapshots can restore "clam".
  // Force the authoritative local snapshot to carry the actual sniper so
  // GunController's CLOSED-OVER weapon() callback also sees black-cat.
  const originalSetWorld=t.ui.setWorld.bind(t.ui);
  const originalAction=t.network.action.bind(t.network);
  window.desktopScopeShots=0;
  window.desktopScopeLog=[];
  window.desktopForceGun=true;
  t.ui.setWorld=w=>{
   if(window.desktopForceGun&&w?.profile?.equipment)w.profile.equipment.weapon='black-cat';
   return originalSetWorld(w);
  };
  t.ui.world.profile.equipment.weapon='black-cat';
  t.network.action=async function(action,...args){
   if(action==='attack'){window.desktopScopeShots++;return {};}
   return originalAction(action,...args);
  };
  addEventListener('pointerdown',e=>window.desktopScopeLog.push({
   target:e.target?.id||e.target?.tagName,
   type:e.pointerType,x:e.clientX,y:e.clientY,locked:!!document.pointerLockElement
  }),true);
  // Pointer lock may remain stuck indefinitely in overloaded headless Chrome.
  // This test checks scoped shooting; native lock is covered by GunController
  // separately, and is not necessary to exercise pointer event routing.
  const originalRequestLock=gun.canvas.requestPointerLock;
  gun.canvas.requestPointerLock=()=>Promise.resolve();
  window.restoreDesktopScope=()=>{
   gun.canvas.requestPointerLock=originalRequestLock;
   gun.end();window.desktopForceGun=false;
   t.ui.setWorld=originalSetWorld;t.network.action=originalAction;
   t.ui.world.profile.equipment.weapon='clam';
  };
  t.controller().setEnabled(true);
  gun.cycle();
  return {mode:gun.mode,scopeVisible:!gun.overlay.hidden,weapon:gun.weapon()?.id};
 });
 assert.equal(setupDesk.mode,2,'desktop sniper CAMERA enters full scope');
 // Headless Chrome can swallow Playwright mouse events during native pointer lock.
 // Release the test browser's lock without ending the sniper scope, then
 // exercise real DOM pointerdown with Playwright's ordinary mouse input.
 await page.evaluate(()=>{if(document.pointerLockElement)document.exitPointerLock();});
 await page.waitForFunction(()=>document.pointerLockElement===null,{timeout:5000}).catch(async()=>{
  await page.evaluate(()=>document.exitPointerLock?.());
 });
 await page.mouse.click(640,400);
 await page.waitForTimeout(200);
 const firstScope=await page.evaluate(()=>({
  shots:window.desktopScopeShots,mode:templeTest.gun.mode,
  gunWeapon:templeTest.gun.weapon()?.id,
  worldWeapon:templeTest.ui.world?.profile?.equipment?.weapon,
  controllerEnabled:templeTest.controller()?.enabled,
  holdingArt:templeTest.controller()?.holdingArt,
  panel:templeTest.ui.panelName,events:window.desktopScopeLog,
  locked:document.pointerLockElement?.id,
  canvas:document.elementFromPoint(640,400)?.id||document.elementFromPoint(640,400)?.tagName
 }));
 assert.equal(firstScope.shots,1,'desktop scope must fire: '+JSON.stringify(firstScope));
 assert.equal(await page.evaluate(()=>templeTest.gun.mode),2,
  'desktop mouse click must fire without quitting sniper view');
 await page.mouse.click(1010,620);
 await page.waitForTimeout(200);
 const secondScope=await page.evaluate(()=>({
  shots:window.desktopScopeShots,mode:templeTest.gun.mode,
  events:window.desktopScopeLog,locked:document.pointerLockElement?.id
 }));
 assert.equal(secondScope.shots,2,'desktop mask click must fire: '+JSON.stringify(secondScope));
 assert.equal(await page.evaluate(()=>templeTest.gun.mode),2,
  'desktop click outside glass circle must not trigger mobile-only scope exit');
 await page.evaluate(()=>window.restoreDesktopScope());
 // SUPPORT sells a fixed personal painting entitlement, never random wings.
 await page.evaluate(()=>templeTest.ui.openPanel('wing-shop'));
 await page.locator('.wing-design-support [data-wing-checkout]').waitFor({state:'attached'});
 assert.equal(await page.locator('.wing-design-support .wing-gacha-machine').count(),0);
 const support=await page.evaluate(()=>{
  const panel=document.querySelector('#panel'),app=document.querySelector('.wing-design-support'),
   button=app.querySelector('[data-wing-checkout]');
  const p=panel.getBoundingClientRect(),r=app.getBoundingClientRect();
  return {panelWidth:p.width,panelHeight:p.height,appWidth:r.width,
   gachaCount:app.querySelectorAll('[data-draw-wing]').length,
   oneCheckout:app.querySelectorAll('[data-wing-checkout]').length,
   title:app.querySelector('.wing-shop-hero h3')?.textContent||'',
   canvasOptions:[...app.querySelectorAll('button[data-design-reward]')].map(b=>[b.dataset.designReward,b.getAttribute('aria-pressed'),Boolean(b.querySelector('svg'))]),
   canvasDropdowns:app.querySelectorAll('select[data-design-reward]').length,
   buttonVisible:getComputedStyle(button).display!=='none'};
 });
 assert.ok(support.panelWidth>900&&support.panelHeight>600,support);
 assert.equal(support.oneCheckout,1,support);
 assert.equal(support.gachaCount,0,support);
 assert.ok(support.buttonVisible,support);
 assert.equal(support.title,'Buy extra wing or monster drawing scrolls');
 assert.deepEqual(support.canvasOptions,[['wing','true',true],['monster','false',true]]);
 assert.equal(support.canvasDropdowns,0);
 await page.screenshot({path:output+'/win98-support-personal-wing.png'});
 await page.locator('#panel-close').click();
 const retiredSources=new Set(await page.evaluate(()=>[...window.__retiredPreviewSources]));
 for(const url of abortedBlobImages)if(!retiredSources.has(url))errors.push('UNEXPLAINED ABORT '+url);
 console.log('Verified retired equipment thumbnail cancellations:',abortedBlobImages.length);
 assert.deepEqual(errors,[],errors.join('\n'));
 console.log(JSON.stringify({ok:true,write:true,artBombPreview:scale,errors}));
}catch(err){console.error(err);throw err;}finally{await browser.close();}
