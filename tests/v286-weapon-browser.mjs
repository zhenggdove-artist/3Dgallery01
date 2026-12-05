import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base='http://127.0.0.1:8000',backend='http://127.0.0.1:8787',out='output/v286-weapons',wait=ms=>new Promise(r=>setTimeout(r,ms));
await mkdir(out,{recursive:true});
for(let i=0;i<120;i++){try{if((await fetch(base)).ok&&(await fetch(backend+'/api/social-capabilities')).ok)break;}catch{}await wait(500);}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage','--enable-webgl']});
try{
 const reports=[];
 for(const quality of ['low','standard']){
  const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[],losses=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('crash',()=>errors.push('page crash'));page.on('console',m=>{if(m.type()==='error'&&/Shader Error|WebGLProgram|shader compilation|ERROR: 0:/i.test(m.text()))errors.push(m.text());});
  await page.addInitScript(({backend,quality})=>{localStorage.setItem('temple-backend-url',backend);localStorage.setItem('temple-graphics-quality-v1',quality);window.v286Losses=[];document.addEventListener('webglcontextlost',event=>{if(event.target?.id==='game')v286Losses.push(performance.now());},true);},{backend,quality});
  await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.body.classList.contains('ready'),null,{timeout:180000});
  await page.locator('#guest-name').fill('V286'+quality);await page.locator('#guest-enter').click();await page.locator('#hud').waitFor({state:'visible',timeout:180000});
  await page.waitForFunction(()=>templeTest.controller()?.enabled&&templeRenderDiagnostics.runtime().lastSuccessfulSubmissionAt>0,null,{timeout:180000});
  const data=await page.evaluate(async({quality})=>{
   const t=templeTest,p=t.arena.presentation,v=p.vfx,root=t.controller().root;
   const {WEAPON_VFX}=await import('/src/weapon-vfx.js'),{chargedVisualData}=await import('/src/shared/charged-visual-data.js'),{attackStats}=await import('/src/shared/catalog.js'),{isChannelStaff,weaponQuality}=await import('/src/shared/weapon-abilities.js');
   t.ui.closePanel();t.controller().teleport([-20,0,-20]);t.controller().cameraLocked=true;
   const stamp=()=>templeRenderDiagnostics.runtime().lastSuccessfulSubmissionAt;
   const submission=async prior=>{
    const end=performance.now()+30000;
    while(stamp()<=prior){if(performance.now()>end)throw Error('World stopped submitting');await new Promise(requestAnimationFrame);}
    return stamp();
   };
   const measure=()=>t.performanceSamples.submissionGap.slice();
   const cameraRows=[];t.performanceSamples.submissionGap.length=0;
   for(let i=0;i<12;i++){
    const angle=i*Math.PI/6;t.camera.position.set(8*Math.sin(angle),4,8*Math.cos(angle));t.camera.lookAt(0,1,0);
    const last=stamp();await submission(last);cameraRows.push({angle,submission:stamp()});
   }
   const cameraGaps=measure(),catalog=t.items.filter(i=>i.slot==='weapon'&&!!(WEAPON_VFX[i.id]||WEAPON_VFX[i.family]));
   const cases=[['saber-2','charged'],['black-cat','normal'],['black-cat','charged'],['ember-1','channel'],['saber-2','charged',['frost-1','ember-1']],['saber-1','charged',['saber-2','saber-3']]];
   const rows=[],baseWorld=t.ui.world;
   if(quality==='standard')for(const item of catalog){cases.push([item.id,'normal']);if(item.id!=='black-cat'&&Number(item.chargeMs)>0)cases.push([item.id,isChannelStaff(item)&&item.family!=='ice'?'channel':'charged']);}
   const effectCount=()=>v.active.length+v.snipers.length+v.staffOrbs.length+v.numberedEffects.active.length+v.signatureEffects.active.length+v.particleSkills.active.length+v.plantUltimates.active.length;
   let serial=0;
   for(const [id,kind,echoes] of cases){
    const item=catalog.find(i=>i.id===id);if(!item)throw Error('Missing catalog weapon '+id);
    // Keep each cast isolated, advance existing animation clocks normally and
    // avoid synthetic changes to server-owned equipment, health or inventory.
    v.stopChannel(root);
    const localWorld={...baseWorld,profile:{...baseWorld.profile,fusion:{...baseWorld.profile?.fusion,[id]:{...(baseWorld.profile?.fusion?.[id]||{}),effects:echoes||[]}}}};
    const origin=[-20,1,-20],direction=[0,0,1],owner=t.ui.self.key,qualityStats=weaponQuality(item);
    const event=kind==='normal'?{...attackStats(item,0),weapon:id,owner,origin,direction,charge:0,ultimate:false,qualityTier:qualityStats.tier,qualityScale:qualityStats.visual,combo:0}:
     chargedVisualData(localWorld,item,{origin,direction},owner,kind==='channel');
    const inputId='v286-'+quality+'-'+(++serial);Object.assign(event,{id:inputId,inputId});
    if(echoes&&event.fusionEchoes.length!==2)throw Error('Illegal or missing fusion fixture '+id);
    t.performanceSamples.submissionGap.length=0;
    const begin=performance.now(),prior=stamp(),before=effectCount();
    const actual=p.tryPlayAttackVisual.bind(p),attempts=[];
    p.tryPlayAttackVisual=(data,source,actor,role)=>{const result=actual(data,source,actor,role);attempts.push({role,id:source.id,ok:result});return result;};
    try{p.play(event,root);}finally{delete p.tryPlayAttackVisual;}
    const active=effectCount(),first=await submission(prior);
    if(!attempts.length||attempts.some(a=>!a.ok))throw Error('Visual initialization failed '+JSON.stringify({id,kind,attempts}));
    if(active===0&&before===0)throw Error('No active visual after '+id+' '+kind);
    if(echoes&&attempts.length!==3)throw Error('Composite layers not attempted '+id);
    const gaps=measure();
    rows.push({id,kind,echoes:echoes||[],attempts,active,firstCompleteSubmissionMs:first-begin,gaps,over50:gaps.filter(x=>x>50).length});
    // The fixed smoke cases exercise EQUIP after first visual and require
    // another successful world frame after the panel closes.
    if(serial<=6){
     t.ui.bagCategory='equipment';t.ui.openPanel('bag');
     if(t.ui.panelName!=='bag'||t.ui.panel.hidden)throw Error('Equipment panel did not open');
     await submission(stamp());t.ui.closePanel();if(!t.ui.panel.hidden)throw Error('Equipment panel did not close');
     await submission(stamp());
     const second={...event,id:inputId+'-second',inputId:inputId+'-second'};
     p.play(second,root);await submission(stamp());
    }
    v.stopChannel(root);
   }
   return {quality,catalog:catalog.map(x=>x.id),cameraRows,cameraGaps,cameraOver50:cameraGaps.filter(x=>x>50).length,rows,renderer:t.renderer.getContext().getParameter(t.renderer.getContext().RENDERER),contextLosses:window.v286Losses,renderFaults:templeRenderDiagnostics.renderFaults};
  },{quality});
  reports.push(data);
  await writeFile(out+'/'+quality+'.json',JSON.stringify(data,null,2));await page.screenshot({path:out+'/'+quality+'.png'});
  assert.deepEqual(errors,[]);assert.deepEqual(data.contextLosses,[]);assert.equal(data.renderFaults,0);
  console.log('V286 WEAPONS '+quality+' catalog='+data.catalog.length+' cases='+data.rows.length+' cameraOver50='+data.cameraOver50);
  await page.close();
 }
 await writeFile(out+'/environment.json',JSON.stringify({platform:process.platform,chrome:browser.version(),reports:reports.map(x=>({quality:x.quality,renderer:x.renderer}))},null,2));
}finally{await browser.close();}
