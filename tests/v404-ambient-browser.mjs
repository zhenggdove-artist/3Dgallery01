// Production-shaped browser/Worker route with NPCs enabled only in this local fixture.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage','--enable-webgl']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 // Capture the first authoritative roster before the starter UI can delay
 // observation. Actors may already be carrying artwork by the time it closes.
 let spawn;
 page.on('websocket',ws=>{
  function firstRoster({payload}){
   if(spawn||typeof payload!=='string'||!payload.includes('"ambient-npcs"'))return;
   const packet=JSON.parse(payload);
   if(packet.type!=='ambient-npcs'||!packet.data?.length)return;
   spawn=packet.data;
   ws.off('framereceived',firstRoster);
  }
  ws.on('framereceived',firstRoster);
 });
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>localStorage.setItem('temple-backend-url','http://127.0.0.1:8787'));
 await page.goto('http://127.0.0.1:8000/?ambientNpcs=1',{waitUntil:'domcontentloaded'});
 await page.locator('#guest-form').waitFor({state:'visible',timeout:180000});
 await page.locator('#guest-name').fill('AmbientVisualFixture');await page.locator('#guest-enter').click();
 await page.locator('#starter-weapon-dialog [data-starter-weapon="tide-2"]').click({timeout:180000});
 await page.locator('#starter-weapon-confirm').click();
 await page.locator('#starter-weapon-dialog').waitFor({state:'hidden',timeout:30000});
 await page.locator('#entry-drawing-guide-dismiss').click({position:{x:8,y:8},timeout:30000});
 await page.waitForFunction(()=>templeTest?.ambientDiagnostics().records.length>=5,null,{timeout:60000});
 const initial=await page.evaluate(()=>templeTest.ambientDiagnostics());
 assert.ok(initial.records.length<=10);assert.ok(spawn?.length>=5&&spawn.length<=10);
 assert.ok(spawn.every(a=>Math.hypot(a.state.position[0],a.state.position[2])>=45));
 assert.ok(spawn.some(a=>Math.hypot(a.state.position[0],a.state.position[2])>125));
 const labels=await page.locator('.roster-npc .roster-name').allTextContents();
 assert.deepEqual(labels,initial.records.map(a=>a.name));assert.ok(labels.every(x=>!x.includes(' · NPC')));
 // Choose an already-visible actor if possible, otherwise face the nearest
 // actual authoritative position. Keep the same identity for both checks.
 const key=await page.evaluate(()=>{const t=templeTest,c=t.controller(),d=t.ambientDiagnostics();return d.models.find(m=>m.visible)?.key||d.records.slice().sort((a,b)=>Math.hypot(a.position[0]-c.root.position.x,a.position[2]-c.root.position.z)-Math.hypot(b.position[0]-c.root.position.x,b.position[2]-c.root.position.z))[0].key;});
 const face=async away=>page.evaluate(({key,away})=>{const t=templeTest,c=t.controller(),p=t.ambientDiagnostics().records.find(r=>r.key===key).position,dx=p[0]-c.root.position.x,dz=p[2]-c.root.position.z;c.yaw=Math.atan2(dx,dz)+(away?0:Math.PI);c.pitch=0;c.updateCamera(1,true);}, {key,away});
 await face(false);
 try{await page.waitForFunction(key=>templeTest.ambientDiagnostics().models.some(m=>m.key===key&&m.visible),key,{timeout:45000});}catch(e){console.log('Facing diagnostic',await page.evaluate(()=>templeTest.ambientDiagnostics()));throw e;}
 const seen=await page.evaluate(()=>templeTest.ambientDiagnostics());
 assert.ok(seen.models.length<=seen.records.length);
 await face(true);
 try{await page.waitForFunction(key=>templeTest.ambientDiagnostics().models.some(m=>m.key===key&&m.offscreen&&!m.visible),key,{timeout:45000});}catch(e){console.log('Away diagnostic',await page.evaluate(()=>({ambient:templeTest.ambientDiagnostics(),yaw:templeTest.controller().yaw,camera:templeTest.camera.position.toArray()})));throw e;}
 assert.deepEqual(errors,[]);
 console.log('V404: actual browser roster names, dispersed server positions, model visibility and offscreen suppression verified');
}finally{await browser.close();}
