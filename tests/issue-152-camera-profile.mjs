// Isolated diagnostic only. Start the static server and local Wrangler first.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const site=new URL(process.env.TEMPLE_SITE||'http://127.0.0.1:8000');
assert.ok(['127.0.0.1','localhost'].includes(site.hostname),'Use isolated local services only');
const variant=process.env.TEMPLE_CAMERA_VARIANT||'normal';
assert.ok(['normal','hud-hidden','vitals-hidden'].includes(variant));
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--ignore-gpu-blocklist']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}}),faults=[];
 page.on('pageerror',e=>faults.push(e.message));
 await page.goto(site.href,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.body.classList.contains('ready')&&window.templeTest,null,{timeout:180000});
 await page.evaluate(()=>{
  const t=window.templeTest,p=window.cameraProfile={phase:'cold-join',raf:[],logic:[],submit:[],submissionGap:[],losses:0};
  for(const key of ['logic','submit','submissionGap']){
   const lane=t.performanceSamples[key],push=lane.push;
   lane.push=function(...values){for(const ms of values)p[key].push({phase:p.phase,ms,now:performance.now()});return push.apply(this,values);};
  }
  t.renderer.domElement.addEventListener('webglcontextlost',()=>p.losses++);
  let previous=null;
  const sample=now=>{
   const c=t.controller(),hud=document.querySelector('#hud');
   if(c&&!hud.hidden){
    const row={now,yaw:c.yaw,phase:p.phase};
    if(previous&&previous.phase===row.phase)p.raf.push({...row,ms:now-previous.now,moving:Math.abs(row.yaw-previous.yaw)>1e-7});
    previous=row;
   }else previous=null;
   requestAnimationFrame(sample);
  };requestAnimationFrame(sample);
 });
 const started=Date.now();await page.locator('#guest-name').fill('Camera profile');await page.locator('#guest-enter').click();
 await page.locator('#hud').waitFor({state:'visible',timeout:30000});
 const joinMs=Date.now()-started;
 await page.waitForTimeout(1500);
 if(variant!=='normal')await page.addStyleTag({content:`${variant==='hud-hidden'?'#hud':'#vital-models'}{visibility:hidden!important}`});
 await page.evaluate(()=>{cameraProfile.phase='idle';});await page.waitForTimeout(1000);
 const bounds=await page.evaluate(()=>{const b=templeTest.renderer.domElement.getBoundingClientRect();return {x:b.left,y:b.top,w:b.width,h:b.height};});
 const travel=[];
 for(let run=0;run<3;run++){
  const phase='turn-'+run;const yaw=await page.evaluate(phase=>{cameraProfile.phase=phase;return templeTest.controller().yaw;},phase);
  const {x,y,w,h}=bounds;
  for(let i=0;i<6;i++){
   const left=x+w*.17,right=x+w*.83,sy=y+h*(run===2?.58:.40);
   await page.mouse.move(run===1?right:left,sy);await page.mouse.down();
   try{await page.mouse.move(run===1?left:right,sy+(run===2?(i%2?-.12:.12)*h:0),{steps:15});}finally{await page.mouse.up();}
  }
  const end=await page.evaluate(()=>({yaw:templeTest.controller().yaw,panel:templeTest.ui.panelName}));
  travel.push(Math.abs(end.yaw-yaw));assert.ok(travel.at(-1)>2*Math.PI&&!end.panel,'Actual orbit failed or opened a panel');
  await page.evaluate(()=>{cameraProfile.phase='between-turns';});await page.waitForTimeout(250);
 }
 const report=await page.evaluate(()=>{
  const p=cameraProfile,gl=templeTest.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
  const stats=rows=>{const a=rows.map(x=>x.ms).sort((a,b)=>a-b);const at=q=>a.length?a[Math.ceil(a.length*q)-1]:null;return {n:a.length,p50:at(.5),p95:at(.95),p99:at(.99),max:a.at(-1)??null,over50:a.filter(x=>x>50).length};};
  const phases=['cold-join','idle','turn-0','turn-1','turn-2'];
  return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),losses:p.losses,phases:Object.fromEntries(phases.map(phase=>{const raf=p.raf.filter(x=>x.phase===phase);return [phase,{raf:stats(raf),yawChanging:stats(raf.filter(x=>x.moving)),logic:stats(p.logic.filter(x=>x.phase===phase)),submit:stats(p.submit.filter(x=>x.phase===phase)),submissionGap:stats(p.submissionGap.filter(x=>x.phase===phase))}];}))};
 });
 console.log(JSON.stringify({variant,joinMs,travel,faults,...report},null,2));
 assert.deepEqual(faults,[]);assert.equal(report.losses,0);
 for(let run=0;run<3;run++)assert.ok(report.phases['turn-'+run].yawChanging.n>0,'No yaw-changing samples');
}finally{await browser.close();}
