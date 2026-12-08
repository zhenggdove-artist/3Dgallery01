// Real WebKit module graph startup: unlike Chromium emulation this uses
// the engine shipped in iOS Safari. Run against isolated local static files.
import assert from 'node:assert/strict';
import {webkit} from 'playwright';
import {mkdir} from 'node:fs/promises';

await mkdir('output/temple-safari-startup',{recursive:true});
const browser=await webkit.launch({headless:true});
try{
 const page=await browser.newPage({
  viewport:{width:390,height:844},isMobile:true,hasTouch:true,
  deviceScaleFactor:2
 });
 const messages=[];
 // Simulate the actual front/Worker rollout gap, then verify a complete
 // media body is cached and the actual GIF is uploaded before READY. No login or production data is used.
 const mediaId='webkit-loading-fixture',mediaBytes=Buffer.from([71,73,70,56,57,97,1,0,1,0,128,0,0,255,0,0,0,0,255,44,0,0,0,0,1,0,1,0,0,2,2,68,1,0,59]);
 const cors={'Access-Control-Allow-Origin':'http://127.0.0.1:8000','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET, OPTIONS'};
 let manifestRequests=0,mediaRequests=0;
 // Explicitly exercise the mobile low-peak branch even on desktop WebKit hosts.
 await page.addInitScript(()=>{Object.defineProperty(navigator,'maxTouchPoints',{get:()=>5});const original=window.matchMedia.bind(window);window.matchMedia=query=>query==='(pointer:coarse)'?{matches:true,media:query,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}:original(query);});
 await page.route(/\/api\/gallery-media-manifest\?prepare=1$/,async route=>{if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});manifestRequests++;return route.fulfill({status:manifestRequests===1?503:200,headers:{...cors,'Content-Type':'application/json'},body:JSON.stringify(manifestRequests===1?{error:'Worker updating'}:{preparationV299:true,artworks:[{id:'art-webkit-loading-fixture',mediaId,type:'image',mime:'image/gif',title:'Fixture',position:[0,2,0]}],layouts:{'art-webkit-loading-fixture':{position:[0,2,0],rotation:[0,0,0],scale:[1,1,1]}}})});});
 await page.route('**/api/art-media/'+mediaId,async route=>{mediaRequests++;return route.fulfill({status:200,headers:{...cors,'Content-Type':'image/gif'},body:mediaBytes});});
 page.on('pageerror',e=>messages.push('SCRIPT '+e.message));
 page.on('requestfailed',r=>messages.push('FETCH '+r.url()+' '+(r.failure()?.errorText||'')));
 page.on('console',m=>{if(m.type()==='error')messages.push('CONSOLE '+m.text());});
 await page.goto('http://127.0.0.1:8000',{waitUntil:'domcontentloaded',timeout:20000});
 try{
  await page.waitForFunction(()=>document.body.classList.contains('ready'),null,{timeout:105000});
 }catch(error){
  const diagnostic=await page.evaluate(()=>({
   state:document.body.className,
   loading:document.querySelector('#loading')?.innerText?.slice(0,900),
   logs:window.templeStartupDiagnostics,
   timings:window.templeLoadTimings,
   lastResources:performance.getEntriesByType('resource').slice(-20).map(x=>x.name.split('/').at(-1))
  }));
  await page.screenshot({path:'output/temple-safari-startup/failed.png'}).catch(()=>{});
  throw new Error('WebKit startup failed: '+JSON.stringify(diagnostic)+' ERRORS: '+messages.slice(0,12).join(' | '),{cause:error});
 }
 assert.equal(await page.locator('#loading').isVisible(),false);
 assert.equal(manifestRequests,2);assert.equal(mediaRequests,1);
 const gallery=await page.evaluate(async id=>{const c=await caches.open('ggtemple-artwork-media-v1'),hit=await c.match(window.TEMPLE_CONFIG.backendUrl+'/api/art-media/'+id);return {timings:window.templeLoadTimings.galleryMedia,bytes:hit?Array.from(new Uint8Array(await hit.arrayBuffer())):null};},mediaId);
 assert.deepEqual(gallery.timings,{total:1,cached:1,failed:0});assert.deepEqual(gallery.bytes,Array.from(mediaBytes));assert.equal(await page.evaluate(()=>templeTest.arena.artworks.has('art-webkit-loading-fixture')),true);
 assert.deepEqual(await page.evaluate(()=>window.templeLoadTimings.galleryRender),{total:1,prepared:1,failed:0});
 const prepared=await page.evaluate(async()=>{const {artworkGifOwners}=await import('/src/artwork-gif-view.js');const {arena,renderer}=templeTest,owner=artworkGifOwners.get(arena.artworks.get('art-webkit-loading-fixture')),texture=owner?.texture;return {ready:!!texture&&renderer.properties.get(texture).__version===texture.version&&!!renderer.properties.get(texture).__webglTexture,width:texture?.image.width,height:texture?.image.height};});
 assert.deepEqual(prepared,{ready:true,width:1,height:1},'GIF first frame must actually be resident on the main renderer before account selection');
 assert.equal(await page.evaluate(()=>templeTest.arena.pendingEntryImages?.length||0),0,'All built-in gallery images must be ready before account choice');
 assert.equal(await page.evaluate(()=>templeTest.arena.artworks.size),14,'Built-in gallery and fixture must be fully mounted before account choice');
 assert.ok(await page.locator('[data-google-login]').isVisible());
 assert.equal(await page.locator('[data-login-provider="apple"]').count(),0);
 assert.equal(await page.locator('[data-login-provider="facebook"]').count(),0);
 assert.ok(!(await page.locator('#entry-form').isVisible()),
  'Character naming is gated behind Google authentication');
 const loaded=await page.evaluate(()=>window.templeLoadTimings);
 // V212: decode a real compressed production asset again after the idle
 // decoder was released. Verify identical vertex/index data, no dead worker
 // references, and actual WebKit-native worker lifecycle.
 const decodeLifecycle=await page.evaluate(async()=>{
  const arena=templeTest.arena;arena.releaseIdleModelDecoder();
  const before={workers:arena.dracoLoader.workerPool.length,released:arena.decoderWorkersReleased};
  const original=arena.coinAsset.scene;
  const source=await (await fetch('/temple-assets/coin_small.temple.glb')).arrayBuffer();
  const parsed=await arena.parseArtworkModel(source);
  // Allow Draco's task cleanup microtask to settle before the idle check.
  await Promise.resolve();arena.releaseIdleModelDecoder();
  function meshArrays(root){const rows=[];root.traverse(o=>{if(o.geometry){rows.push({index:o.geometry.index?.array,attributes:Object.entries(o.geometry.attributes).map(([k,v])=>[k,v.array])});}});return rows;}
  const a=meshArrays(original),b=meshArrays(parsed.scene);
  const equals=(x,y)=>x===y||!!x&&!!y&&x.length===y.length&&x.every((v,i)=>v===y[i]);
  const identical=a.length===b.length&&a.every((r,i)=>equals(r.index,b[i].index)&&r.attributes.length===b[i].attributes.length&&r.attributes.every(([k,v],j)=>k===b[i].attributes[j][0]&&equals(v,b[i].attributes[j][1])));
  const materials=new Set(),textures=new Set(),geometry=new Set();parsed.scene.traverse(o=>{if(o.geometry)geometry.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});for(const g of geometry)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();
  return {before,after:{workers:arena.dracoLoader.workerPool.length,released:arena.decoderWorkersReleased},identical};
 });
 console.log('V212_WEBKIT_DRACO='+JSON.stringify(decodeLifecycle));
 assert.equal(decodeLifecycle.before.workers,0);assert.ok(decodeLifecycle.before.released>0);
 assert.equal(decodeLifecycle.after.workers,0);assert.ok(decodeLifecycle.after.released>decodeLifecycle.before.released);assert.equal(decodeLifecycle.identical,true);

 // Safari/iPhone is the affected engine. Exercise the exact original
 // 00GameDevs shaders with a low rear camera, lowered wand and elevated reticle.
 // Module boot alone is NOT evidence that an Arc Ray/Charged Beam is visible.
 const safariBeams=await page.evaluate(async()=>{
  const THREE=await import('three');
  const {NumberedWeaponEffects}=await import('/src/numbered-weapon-effects.js');
  const {raisedBeamDirection,crosshairNdc}=await import('/src/aiming.js');
  const renderer=templeTest.renderer,originalTarget=renderer.getRenderTarget();
  const scene=new THREE.Scene();scene.background=new THREE.Color('#000000');
  const camera=new THREE.PerspectiveCamera(55,390/844,.1,250);
  camera.position.set(0,1.1,10);
  camera.lookAt(0,6.5,-30);
  const source=new THREE.Vector3(.2,2.2,0);
  const aim=raisedBeamDirection(camera,source);
  const target=new THREE.WebGLRenderTarget(256,512,{depthBuffer:true});
  const pixels=new Uint8Array(256*512*4),res=[];
  const effects=new NumberedWeaponEffects(scene,()=>source.clone());
  try{
   for(const item of [{id:'storm-3',family:'lightning'},{id:'prism-3',family:'beam'}]){
    const play=effects.play({channel:true,ultimate:true,origin:source.toArray(),
      direction:aim.toArray(),range:35,charge:1,qualityTier:3,qualityScale:1},item,null);
    renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,camera);
    renderer.readRenderTargetPixels(target,0,0,256,512,pixels);
    let bright=0;
    for(let i=0;i<pixels.length;i+=4)if(Math.max(pixels[i],pixels[i+1],pixels[i+2])>80)bright++;
    const active=effects.active.at(-1);
    res.push({item:item.id,play,bright,phase:active?.fx.phase,aim:aim.toArray(),
      ndc:crosshairNdc(844).toArray(),glError:renderer.getContext().getError()});
    effects.remove(active);
   }
  }finally{renderer.setRenderTarget(originalTarget);effects.dispose();target.dispose();}
  return res;
 });
 console.log('WEBKIT_BEAM_VISIBILITY='+JSON.stringify(safariBeams));
 for(const result of safariBeams){
  assert.equal(result.play,true,result.item+' must instantiate the original 00GameDevs module');
  assert.equal(result.phase,'active',result.item+' cannot remain stuck charging');
  assert.ok(result.aim[1]>0,result.item+' must fire upward at the raised reticle');
  assert.ok(result.bright>60,result.item+' native beam must produce visible high-intensity pixels on mobile WebKit: '+JSON.stringify(result));
  assert.equal(result.glError,0);
 }
 // Repeated real WebGL uploads and disposal on the same live renderer.
 // Count resources after the first cycle (renderer internal caches are warm).
 const lifecycle=await page.evaluate(async()=>{
  const T=await import('three'),{createWings,disposeGardenModel}=await import('/src/reletter/garden-art.js'),{createHeadgear,disposeHeadgear}=await import('/src/reletter/headgear-model.js'),{itemById}=await import('/src/shared/catalog.js'),{outfitTextureResources}=await import('/src/shared-render-resources.js');
  const renderer=templeTest.renderer,prior=renderer.getRenderTarget(),target=new T.WebGLRenderTarget(64,64),stage=new T.Scene(),camera=new T.PerspectiveCamera(45,1,.1,20);
  camera.position.set(0,1,5);camera.lookAt(0,0,0);stage.add(new T.HemisphereLight(0xffffff,0x333333,3));
  const counts=()=>({textures:renderer.info.memory.textures,geometries:renderer.info.memory.geometries,refs:outfitTextureResources.snapshot().references});
  const before=counts(),rows=[];
  try{
   renderer.setRenderTarget(target);
   for(let i=0;i<16;i++){
    const item={id:'wing-webkit-probe',design:'painted-wing',tier:1,color:'#dd77bb',shape:'rounded',scaleX:1,scaleY:1,abilities:[]};
    const a=createWings(T,item),b=createWings(T,item),h=createHeadgear(T,itemById('hat-elephant'));
    b.position.x=.2;stage.add(a,b,h);renderer.render(stage,camera);
    const shared=a.userData.texture===b.userData.texture,canvas=a.userData.texture.image;
    disposeGardenModel(a);const alive=canvas.width>0;disposeGardenModel(b);disposeHeadgear(h);
    renderer.render(stage,camera);
    rows.push({...counts(),shared,alive,released:canvas.width===0&&canvas.height===0,glError:renderer.getContext().getError()});
   }
  }finally{renderer.setRenderTarget(prior);target.dispose();}
  return {before,rows};
 });
 console.log('WEBKIT_TEXTURE_LIFECYCLE='+JSON.stringify(lifecycle));
 const stable=lifecycle.rows[0];
 for(const row of lifecycle.rows){assert.ok(row.shared&&row.alive&&row.released);assert.equal(row.refs,lifecycle.before.refs);assert.equal(row.glError,0);assert.equal(row.textures,stable.textures);assert.equal(row.geometries,stable.geometries);}
 const weapons=await page.evaluate(async()=>{
  const T=await import('three'),{makeHeldWeapon}=await import('/src/reletter/held-weapons.js'),{makeSpellEquipment}=await import('/src/spell-equipment.js'),{itemById}=await import('/src/shared/catalog.js'),{WeaponVFX}=await import('/src/weapon-vfx.js'),{disposeOwnedVisual,wearableResourceSnapshot,outfitTextureResources}=await import('/src/shared-render-resources.js');
  const renderer=templeTest.renderer,prior=renderer.getRenderTarget(),target=new T.WebGLRenderTarget(64,64),stage=new T.Scene(),camera=new T.PerspectiveCamera(45,1,.1,40);
  camera.position.set(0,2,7);camera.lookAt(0,1,0);stage.add(new T.HemisphereLight(0xffffff,0x333333,3));
  const vfx=new WeaponVFX(stage),rows=[],before=wearableResourceSnapshot(),refs=outfitTextureResources.snapshot().references;
  try{
   renderer.setRenderTarget(target);
   for(let i=0;i<12;i++){
    const giraffe=makeHeldWeapon(itemById('giraffe')),token=makeHeldWeapon({id:'chiang-token',family:'token'}),staff=makeSpellEquipment(itemById('prism-3'));
    const fx=vfx.create('tidal-surge');fx.update(.18);
    stage.add(giraffe,token,staff,fx.group);renderer.render(stage,camera);
    let skeleton;giraffe.traverse(o=>{if(o.isSkinnedMesh)skeleton=o.skeleton;});
    const hadBoneTexture=!!skeleton?.boneTexture;disposeOwnedVisual(giraffe);disposeOwnedVisual(token);disposeOwnedVisual(staff);fx.dispose();
    renderer.render(stage,camera);
    const owners=wearableResourceSnapshot();rows.push({textures:renderer.info.memory.textures,geometries:renderer.info.memory.geometries,refs:outfitTextureResources.snapshot().references,weapon:owners.weapon.active,effect:owners.effect.active,hadBoneTexture,boneReleased:!skeleton?.boneTexture,glError:renderer.getContext().getError()});
   }
  }finally{renderer.setRenderTarget(prior);target.dispose();vfx.dispose();}
  return {rows,before,refs};
 });
 console.log('WEBKIT_WEAPON_LIFECYCLE='+JSON.stringify(weapons));
 for(const row of weapons.rows){assert.ok(row.hadBoneTexture&&row.boneReleased);assert.equal(row.glError,0);assert.equal(row.refs,weapons.refs);assert.equal(row.weapon,weapons.before.weapon.active);assert.equal(row.effect,weapons.before.effect.active);assert.equal(row.textures,weapons.rows[0].textures);assert.equal(row.geometries,weapons.rows[0].geometries);}
 console.log('WebKit Safari module graph booted: '+JSON.stringify({timings:loaded,errorCount:messages.length}));
 await page.screenshot({path:'output/temple-safari-startup/success.png'});
} finally{await browser.close();}
