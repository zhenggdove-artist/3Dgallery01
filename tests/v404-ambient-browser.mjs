// Production-shaped browser/Worker route with NPCs enabled only in this local fixture.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage','--enable-webgl']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>localStorage.setItem('temple-backend-url','http://127.0.0.1:8787'));
 await page.goto('http://127.0.0.1:8000/?ambientNpcs=1',{waitUntil:'domcontentloaded'});
 await page.locator('#guest-form').waitFor({state:'visible',timeout:180000});
 await page.locator('#guest-name').fill('AmbientVisualFixture');await page.locator('#guest-enter').click();
 await page.locator('#starter-weapon-dialog [data-starter-weapon="tide-2"]').click({timeout:180000});
 await page.locator('#starter-weapon-confirm').click();
 await page.locator('#starter-weapon-dialog').waitFor({state:'hidden',timeout:30000});
 await page.waitForFunction(()=>templeTest?.ambientDiagnostics().records.length>=5,null,{timeout:60000});
 const initial=await page.evaluate(()=>templeTest.ambientDiagnostics());
 assert.ok(initial.records.length<=10);assert.ok(initial.records.every(a=>Math.hypot(a.target[0],a.target[2])>=45));
 assert.ok(initial.records.some(a=>Math.hypot(a.target[0],a.target[2])>125));
 const labels=await page.locator('.roster-npc .roster-name').allTextContents();
 assert.deepEqual(labels,initial.records.map(a=>a.name));assert.ok(labels.every(x=>!x.includes(' · NPC')));
 // Look directly toward a synthetic actor using the normal controller
 // camera. No NPC model is constructed for a record still outside its view.
 await page.evaluate(()=>{const t=templeTest,c=t.controller(),p=t.ambientDiagnostics().records[0].position,dx=p[0]-c.root.position.x,dz=p[2]-c.root.position.z;c.yaw=Math.atan2(dx,dz)+Math.PI;c.pitch=.05;});
 await page.waitForFunction(()=>templeTest.ambientDiagnostics().models.some(m=>m.visible),null,{timeout:45000});
 const seen=await page.evaluate(()=>templeTest.ambientDiagnostics());
 assert.ok(seen.models.length<=seen.records.length);
 const before=await page.evaluate(()=>templeTest.ambientDiagnostics().models.filter(m=>m.visible).map(m=>m.key));
 await page.evaluate(()=>{templeTest.controller().yaw+=Math.PI;});
 await page.waitForFunction(keys=>templeTest.ambientDiagnostics().models.some(m=>keys.includes(m.key)&&m.offscreen&&!m.visible),before,{timeout:45000});
 assert.deepEqual(errors,[]);
 console.log('V404: actual browser roster names, dispersed server positions, model visibility and offscreen suppression verified');
}finally{await browser.close();}
