import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const engine=process.env.IDLE_ENGINE||'chromium',base='http://127.0.0.1:8000',wait=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<120;i++){try{if((await fetch(base)).ok&&(await fetch('http://127.0.0.1:8787/api/social-capabilities')).ok)break;}catch{}await wait(500);}
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage','--enable-webgl']});
try{
 const page=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const errors=[],crashes=[],navigations=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('crash',()=>crashes.push('crash'));
 page.on('framenavigated',f=>{if(f===page.mainFrame())navigations.push(f.url());});
 await page.addInitScript(()=>{localStorage.setItem('temple-backend-url','http://127.0.0.1:8787');window.idleContextEvents=[];window.bootStages=[];
 // Test-only observation of the existing bounded opt-in recorder. The game
 // has no additional listener, timer, traversal or persistent diagnostic.
 const save=Storage.prototype.setItem;
 Storage.prototype.setItem=function(key,value){
  const result=save.call(this,key,value);
  if(key==='temple-iphone-diag-v1'&&bootStages.length<256){
   const event=JSON.parse(value).current?.events?.at(-1);
   if(event)bootStages.push(event[1]);
  }
  return result;
 };for(const name of ['webglcontextlost','webglcontextrestored'])document.addEventListener(name,e=>{if(e.target?.id==='game')idleContextEvents.push(name);},true);});
 const started=Date.now();await page.goto(base+'/?iphoneDiag=1',{waitUntil:'domcontentloaded',timeout:120000});
 const snapshot=async(label)=>{const result=await page.evaluate(()=>({events:JSON.parse(window.templeIphoneDiag.snapshot('current')).session.events,ready:document.body.classList.contains('ready'),contexts:window.idleContextEvents,submission:window.templeRenderDiagnostics?.runtime().lastSuccessfulSubmissionAt||0}));console.log(engine+' '+label+' '+JSON.stringify(result));assert.deepEqual(crashes,[]);assert.deepEqual(errors,[]);assert.deepEqual(result.contexts,[]);assert.equal(navigations.length,1,'unexpected navigation/reload');return result;};
 await wait(Math.max(0,90000-(Date.now()-started)));await snapshot('navigation-90s');
 await page.waitForFunction(()=>document.body.classList.contains('ready')&&!!window.templeTest,null,{timeout:180000});
 const boot=await page.evaluate(()=>{
  const vfx=templeTest.arena.presentation.vfx;
  // Account only reachable CPU array buffers, unique object identities and
  // texture count. This is not VRAM, JS heap or native decoder memory.
  const assets=[...vfx.pools].map(([key,list])=>({name:'native:'+key,list,root:e=>e.group}));
  assets.push(...Array.from(vfx.numberedEffects.prewarmed,([key,list])=>({name:'numbered:'+key,list,root:e=>e.group})));
  const other=vfx.idlePoolGroups().filter(g=>g.kind!=='nativeVfx'&&g.kind!=='numberedVfx');
  for(const kind of new Set(other.map(g=>g.kind))){
   const groups=other.filter(g=>g.kind===kind);
   assets.push({name:kind,list:groups.flatMap(g=>g.list.map(e=>g.root(e))),root:e=>e});
  }
  const allBuffers=new Set(),allGeo=new Set(),allMat=new Set(),allTex=new Set();
  const bytes=set=>Array.from(set).reduce((n,b)=>n+b.byteLength,0);
  const rows=assets.map(asset=>{
   const buffers=new Set(),geos=new Set(),mats=new Set(),tex=new Set();
   const add=a=>{const b=a?.buffer;if(b&&typeof b.byteLength==='number'){buffers.add(b);allBuffers.add(b);}};
   const texture=t=>{if(t?.isTexture){tex.add(t);allTex.add(t);add(t.image?.data);}};
   for(const entry of asset.list)asset.root(entry)?.traverse(node=>{
    const g=node.geometry;
    if(g){geos.add(g);allGeo.add(g);add(g.index?.array);for(const a of Object.values(g.attributes||{}))add(a.array||a.data?.array);
     for(const attributes of Object.values(g.morphAttributes||{}))for(const a of attributes)add(a.array||a.data?.array);}
    add(node.instanceMatrix?.array);add(node.instanceColor?.array);
    for(const m of Array.isArray(node.material)?node.material:node.material?[node.material]:[]){
     mats.add(m);allMat.add(m);
     for(const value of Object.values(m))texture(value);
     for(const u of Object.values(m.uniforms||{}))texture(u?.value);
    }
   });
   return {name:asset.name,instances:asset.list.length,geometries:geos.size,materials:mats.size,textures:tex.size,reachableArrayBytes:bytes(buffers)};
  }).sort((a,b)=>b.reachableArrayBytes-a.reachableArrayBytes);
  return {stages:window.bootStages,baseAndFrost:[...vfx.pools.values()].reduce((n,l)=>n+l.length,0),numbered:[...vfx.numberedEffects.prewarmed.values()].reduce((n,l)=>n+l.length,0),hud:!!templeTest.vitals(),audit:{rows,uniqueReachableArrayBytes:bytes(allBuffers),geometries:allGeo.size,materials:allMat.size,textures:allTex.size}};
 });
 console.log(engine+' boot-resource-audit '+JSON.stringify(boot));
 const stage=name=>boot.stages.indexOf(name);
 assert.ok(stage('vfx-warm-done')>=0&&stage('vfx-warm-done')<stage('item-preview-done'),'all VFX before preview completion');
 assert.ok(stage('item-preview-done')<stage('vhs-warm-done')&&stage('vhs-warm-done')<stage('hud-context-start')&&stage('hud-context-start')<stage('hud-warm-done')&&stage('hud-warm-done')<stage('entry-ready'),'HUD created and warmed only after preview disposal and before READY');
 if(stage('preview-context-created')>=0)assert.ok(stage('preview-context-release')>stage('preview-context-created')&&stage('preview-context-release')<stage('vhs-warm-done'),'cold preview context released before HUD creation');
 assert.equal(boot.hud,true);
 assert.equal(boot.baseAndFrost,54,'retain 19 base + 11 layered + 24 frost');
 assert.equal(boot.numbered,42,'retain all numbered/fusion warm instances');
 assert.ok(boot.audit.uniqueReachableArrayBytes>0);
 await wait(90000);assert.equal((await snapshot('ready-90s')).ready,true);
 await page.evaluate(()=>templeTest.ui.emit('join',{name:'IdleCI',color:'#43b59a',backendUrl:'http://127.0.0.1:8787'}));
 await page.waitForFunction(()=>window.templeRenderDiagnostics?.runtime().lastSuccessfulSubmissionAt>0&&templeTest.controller()?.enabled,null,{timeout:180000});
 const first=await snapshot('first-world-frame');await wait(90000);const last=await snapshot('room-90s');
 assert.ok(last.submission>first.submission+60000,'world submissions stopped advancing');
 await page.close();
 // Failure is injected only into this test page's auxiliary HUD canvas.
 const fallback=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const fallbackErrors=[],fallbackCrashes=[];
 fallback.on('pageerror',e=>fallbackErrors.push(e.message));fallback.on('crash',()=>fallbackCrashes.push('crash'));
 await fallback.addInitScript(()=>{
  localStorage.setItem('temple-backend-url','http://127.0.0.1:8787');
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   if(this.id==='vital-models'&&['webgl2','webgl','experimental-webgl'].includes(type))return null;
   return get.call(this,type,...args);
  };
 });
 await fallback.goto(base+'/?iphoneDiag=1',{waitUntil:'domcontentloaded',timeout:120000});
 await fallback.waitForFunction(()=>document.body.classList.contains('ready')&&!!window.templeTest,null,{timeout:180000});
 assert.equal(await fallback.evaluate(()=>templeTest.vitals()),null);
 assert.equal(await fallback.locator('#vital-models').count(),0);
 const fallbackEvents=await fallback.evaluate(()=>JSON.parse(templeIphoneDiag.snapshot('current')).session.events.map(e=>e[1]));
 assert.equal(fallbackEvents.filter(e=>e==='hud-context-failed').length,1);
 await fallback.evaluate(()=>templeTest.ui.emit('join',{name:'IdleFallbackCI',color:'#43b59a',backendUrl:'http://127.0.0.1:8787'}));
 await fallback.waitForFunction(()=>window.templeRenderDiagnostics?.runtime().lastSuccessfulSubmissionAt>0&&templeTest.controller()?.enabled,null,{timeout:180000});
 const firstFallback=await fallback.evaluate(()=>templeRenderDiagnostics.runtime().lastSuccessfulSubmissionAt);
 await fallback.waitForFunction(first=>templeRenderDiagnostics.runtime().lastSuccessfulSubmissionAt>first+3000,firstFallback,{timeout:60000});
 for(const id of ['hp','hp-label','mana-bar','mana-label','wallet'])assert.ok(await fallback.locator('#'+id).isVisible(),id+' remains visible');
 assert.equal(await fallback.locator('#vital-models').count(),0);
 assert.deepEqual(fallbackErrors,[]);assert.deepEqual(fallbackCrashes,[]);
 console.log(engine+' HUD context allocation failure: READY, DOM vitals and continuing world submissions verified');
}finally{await browser.close();}
