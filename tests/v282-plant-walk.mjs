// Local-only, real keyboard movement. A/B/A rounds use paired isolated backends.
// Example: set TEMPLE_BASELINE_SITE, TEMPLE_BASELINE_BACKEND, TEMPLE_CANDIDATE_SITE,
// TEMPLE_CANDIDATE_BACKEND to two local client/backend pairs, then npm run test:plant-walk.
// Defaults: 3 rounds, counts 0,24,120,500; TEMPLE_WALK_ROUNDS=1 and
// TEMPLE_WALK_COUNTS=120 permit a shorter diagnostic run. No production room access.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

function localURL(key){
 const raw=process.env[key];if(!raw)throw Error('Required local URL: '+key);
 const url=new URL(raw);
 if(!['127.0.0.1','localhost'].includes(url.hostname)||!['http:','https:'].includes(url.protocol))throw Error('Only loopback addresses are permitted: '+key);
 return url.href;
}
const A={name:'V281',site:localURL('TEMPLE_BASELINE_SITE'),backend:localURL('TEMPLE_BASELINE_BACKEND')};
const B={name:'V282',site:localURL('TEMPLE_CANDIDATE_SITE'),backend:localURL('TEMPLE_CANDIDATE_BACKEND')};
assert.notEqual(new URL(A.backend).origin,new URL(B.backend).origin,'Use separate isolated room backends');
assert.notEqual(new URL(A.site).origin,new URL(B.site).origin,'Use separate baseline and candidate client origins');
const counts=(process.env.TEMPLE_WALK_COUNTS||'0,24,120,500').split(',').map(Number);
const rounds=Number(process.env.TEMPLE_WALK_ROUNDS||3);
assert.ok(counts.every(n=>[0,24,120,500].includes(n))&&Number.isInteger(rounds)&&rounds>0);
const output=new URL('../output/v282-plant-walk/',import.meta.url);await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:process.env.TEMPLE_WALK_CHANNEL||'chrome',headless:process.env.TEMPLE_WALK_HEADLESS!=='0'});
const results=[];
function stats(samples){
 const sorted=samples.filter(Number.isFinite).sort((a,b)=>a-b),n=sorted.length;
 const p=q=>n?sorted[Math.ceil(n*q)-1]:null;
 return {n,p95:p(.95),p99:p(.99),max:n?sorted[n-1]:null,over50:sorted.filter(x=>x>50).length,over100:sorted.filter(x=>x>100).length};
}
function summarize(data){
 const phases=['cold-forward','cold-return','warm-forward','warm-return'];
 const zones={inner:r=>r<9,central:r=>r>=9&&r<18,outer:r=>r>=25};
 const summaries={};
 for(const phase of phases)for(const [zone,match] of Object.entries(zones)){
  const rows=data.frames.filter(f=>f.phase===phase&&match(Math.hypot(f.x,f.z)));
  summaries[phase+':'+zone]={raf:stats(rows.map(f=>f.raf)),submission:stats(rows.map(f=>f.submitGap)),maxUnsubmitted:rows.length?Math.max(...rows.map(f=>f.unsubmitted)):null};
 }
 return summaries;
}
async function run(variant,count,label){
 const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await context.addInitScript(backend=>localStorage.setItem('temple-backend-url',backend),variant.backend);
 page.setDefaultTimeout(180000);
 try{
  await page.goto(variant.site);
  await page.waitForFunction(()=>document.body.classList.contains('ready')&&window.templeTest);
  const release=await page.evaluate(()=>window.templeStartupDiagnostics?.release||'');
  assert.ok(release.includes(variant.name.toLowerCase()),'Wrong client release: '+release);
  await page.evaluate(count=>{
   const t=window.templeTest,v=t.arena.adventure;
   let seed=281;const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   const records=Array.from({length:count},(_,i)=>({id:'walk-fixture-'+i,text:'walk seeded plant '+i,position:[rng()*10-5,0,rng()*10-5],createdAt:1,author:'Synthetic fixture'}));
   const originalSync=v.sync;
   v.sync=function(world){return originalSync.call(this,{...world,plants:records});};
   if(v.world)v.sync(v.world);
   const data=window.__plantWalk={phase:'join',frames:[],builds:[],rankingUpdates:[],alive:true};
   const originalReconcile=v.reconcile;
   v.reconcile=function(cache,entries,create,remove){
    if(cache!==this.plants)return originalReconcile.call(this,cache,entries,create,remove);
    const start=performance.now();let buildAndInstall=0,created=0;
    const result=originalReconcile.call(this,cache,entries,p=>{const at=performance.now();const root=create(p);buildAndInstall+=performance.now()-at;created++;return root;},remove);
    data.builds.push({phase:data.phase,kind:'baseline-batch',at:start,created,buildAndInstall,totalMs:performance.now()-start});
    return result;
   };
   const originalUpdate=v.update;
   v.update=function(dt,time,...args){
    if(time<this.nextSync)return originalUpdate.call(this,dt,time,...args);
    const at=performance.now();try{return originalUpdate.call(this,dt,time,...args);}finally{data.rankingUpdates.push({phase:data.phase,at,totalUpdateMs:performance.now()-at});}
   };
   let last=0,lastSubmission=0,lastCommit;
   function sample(now){
    if(!data.alive)return;
    const c=t.controller();
    if(c){
     const p=c.root.position,cam=t.camera.position,d=window.templeRenderDiagnostics?.runtime?.();
     const submitted=d?.lastSuccessfulSubmissionAt||0;
     const gap=submitted&&lastSubmission&&submitted!==lastSubmission?submitted-lastSubmission:null;
     if(submitted)lastSubmission=submitted;
     if(last)data.frames.push({phase:data.phase,at:now,x:p.x,z:p.z,cameraX:cam.x,cameraZ:cam.z,raf:now-last,submitGap:gap,unsubmitted:submitted?Math.max(0,now-submitted):0});
     if(v.lastPlantCommit&&v.lastPlantCommit!==lastCommit){lastCommit=v.lastPlantCommit;data.builds.push({phase:data.phase,kind:'candidate-commit',at:now,...lastCommit});}
     last=now;
    }
    requestAnimationFrame(sample);
   }
   requestAnimationFrame(sample);
  },count);
  await page.locator('#player-name').fill('PlantWalkFixture');
  await page.locator('#entry-form').evaluate(f=>f.requestSubmit());
  await page.locator('#hud').waitFor({state:'visible'});
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).connected&&window.templeTest.controller()?.enabled);
  const initial=await page.evaluate(()=>{const t=templeTest,c=t.controller();document.activeElement?.blur();c.yaw=0;c.pitch=.2;c.updateCamera(1,true);return {role:c.role,position:c.root.position.toArray(),dpr:t.renderer.getPixelRatio()};});
  assert.equal(initial.role,'fighter');
  assert.ok(Math.abs(initial.position[0]-4)<.5&&Math.abs(initial.position[2]-3)<.5,'Expected natural first-fighter spawn; reset the isolated room before rerunning');
  assert.equal(initial.dpr,1,'Use a fixed DPR=1');
  async function leg(phase,key,target,direction){
   await page.evaluate(phase=>{window.__plantWalk.phase=phase;},phase);
   await page.keyboard.down(key);
   try{await page.waitForFunction(({target,direction})=>direction<0?templeTest.controller().root.position.z<=target:templeTest.controller().root.position.z>=target,{target,direction});}
   finally{await page.keyboard.up(key);}
   const end=await page.evaluate(()=>templeTest.controller().root.position.toArray());
   assert.ok(Math.abs(end[0]-4)<1.5,'Player left the fixed X=4 route');
   await page.evaluate(()=>{window.__plantWalk.phase='settling';});
  }
  await leg('cold-forward','w',-33,-1);await leg('cold-return','s',3,1);
  await page.waitForFunction(count=>{const v=templeTest.arena.adventure;return v.plants.size===Math.min(24,count)&&!v.plantPreparation?.job;},count);
  await leg('warm-forward','w',-33,-1);await leg('warm-return','s',3,1);
  const data=await page.evaluate(()=>{const d=window.__plantWalk;d.alive=false;const t=templeTest,v=t.arena.adventure;let bytes=0;for(const root of v.plants.values()){const g=root.children[0]?.geometry;if(g){for(const a of Object.values(g.attributes))bytes+=a.array.byteLength;bytes+=g.index?.array.byteLength||0;}}return {...d,activePlants:v.plants.size,cpuGeometryBytes:bytes,runtime:window.templeRenderDiagnostics.runtime(),contextLosses:window.templeRenderDiagnostics.contextLosses,renderFaults:window.templeRenderDiagnostics.renderFaults};});
  assert.ok(data.activePlants<=24);assert.equal(data.contextLosses,0);assert.equal(data.renderFaults,0);assert.deepEqual(errors,[]);
  const summary={label,variant:variant.name,count,release,initial,activePlants:data.activePlants,cpuGeometryBytes:data.cpuGeometryBytes,segments:summarize(data),peakBuildOrCommitMs:Math.max(0,...data.builds.map(b=>b.totalMs??b.commitMs??0))};
  await writeFile(new URL(label+'.json',output),JSON.stringify({summary,data},null,2));
  console.log(JSON.stringify(summary));results.push(summary);
 }finally{
  await page.evaluate(()=>{if(window.__plantWalk)window.__plantWalk.alive=false;window.templeTest?.network.close();window.dispatchEvent(new PageTransitionEvent('pagehide'));}).catch(()=>{});
  await context.close();
 }
}
try{for(const count of counts)for(let i=0;i<rounds;i++)for(const [j,variant] of [A,B,A].entries())await run(variant,count,`plants-${count}-round-${i+1}-${j+1}-${variant.name}`);}
finally{await writeFile(new URL('summary.json',output),JSON.stringify(results,null,2));await browser.close();}
