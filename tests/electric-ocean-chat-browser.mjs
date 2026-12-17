import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:640,height:400}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/__ocean-r117',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0}#chat-hud{position:fixed;left:20px;top:20px;width:120px;height:80px;z-index:3;background:white}#chat-hud.chat-minimized{width:42px;height:42px}#chat-toggle{touch-action:none;width:42px;height:42px}#chat-messages{height:32px;overflow-y:auto;font:12px/16px sans-serif}#chat-hud.chat-max #chat-messages{height:64px}#chat-hud.chat-minimized #chat-messages{display:none}</style><div id="chat-hud"><div id="chat-resize"><button id="chat-toggle">+</button></div><div id="chat-messages"></div></div><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script><script type="module">import {bindChatLayout} from '/src/chat-layout.js';bindChatLayout();window.chatReady=true;</script>`}));
 await page.goto(base+'/__ocean-r117');await page.waitForFunction(()=>window.chatReady);
 // The production meadow now meets the full-sphere nebula directly. The old
 // electric-ocean export was removed before this branch; exercise its current
 // authored replacement on the real GPU instead of skipping the visual gate.
 const metrics=await page.evaluate(async()=>{
  const T=await import('three'),{createMoonlitSky,SKY_PARTICLE_COUNTS}=await import('/src/night-sky.js'),grass=await import('/src/grass-field.js');
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(640,400);document.body.append(renderer.domElement);
  const scene=new T.Scene();scene.background=new T.Color('#101b36');const sky=createMoonlitSky(scene,renderer,{mobile:true});
  const camera=new T.PerspectiveCamera(55,1.6,.1,1000),target=new T.WebGLRenderTarget(320,200),pixels=new Uint8Array(320*200*4);
  const sample=time=>{sky.update(camera,time);renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,320,200,pixels);let lit=0;const colors=new Set();for(let i=0;i<pixels.length;i+=4){if(pixels[i]+pixels[i+1]+pixels[i+2]>60)lit++;colors.add([pixels[i]>>4,pixels[i+1]>>4,pixels[i+2]>>4].join(','));}return {lit,colors:colors.size,pixels:pixels.slice()};};
  const views=[];
  for(const [x,y,z] of [[1,.15,0],[0,-.15,1]]){
   camera.position.set(75,12,20);camera.lookAt(75+x*100,12+y*100,20+z*100);camera.updateMatrixWorld(true);
   const a=sample(.2),b=sample(7.4);let changed=0;for(let i=0;i<a.pixels.length;i+=4){if(Math.abs(a.pixels[i]-b.pixels[i])+Math.abs(a.pixels[i+1]-b.pixels[i+1])+Math.abs(a.pixels[i+2]-b.pixels[i+2])>8)changed++;}
   views.push({lit:a.lit,colors:a.colors,changed});
  }
  renderer.setRenderTarget(null);sky.update(camera,3);renderer.render(scene,camera);
  const result={views,particles:sky.particles.geometry.attributes.position.count,expected:SKY_PARTICLE_COUNTS.mobile,draws:renderer.info.render.calls,oldOceanAbsent:!('createElectricOcean' in grass),glError:renderer.getContext().getError()};
  target.dispose();sky.dispose();renderer.dispose();return result;
 });
 console.log('CURRENT_NEBULA_GPU='+JSON.stringify(metrics));
 assert.equal(metrics.glError,0);assert.equal(metrics.particles,metrics.expected);assert.equal(metrics.draws,2);assert.equal(metrics.oldOceanAbsent,true);
 // The two deterministic camera angles have different authored brightness.
 // Baseline V179 GPU run: 11984/8403 lit pixels, 250/230 colors,
 // 43645/41636 changed pixels. Preserve each angle's baseline with tolerance.
 const reference=[{lit:11984,colors:250,changed:43645},{lit:8403,colors:230,changed:41636}];
 assert.equal(metrics.views.length,reference.length);
 for(const [i,m] of metrics.views.entries())for(const key of ['lit','colors','changed'])
  assert.ok(m[key]>=reference[i][key]*.8,JSON.stringify({view:i,metric:key,actual:m,reference:reference[i]}));
 await mkdir('output/electric-ocean',{recursive:true});await page.screenshot({path:'output/electric-ocean/shoreline.png'});
 const toggle=page.locator('#chat-toggle');await toggle.click();assert.equal(await page.locator('#chat-hud').getAttribute('data-chat-size'),'min');
 let pos=await toggle.boundingBox();await page.mouse.move(pos.x+20,pos.y+20);await page.mouse.down();await page.mouse.move(pos.x+100,pos.y+80);await page.mouse.up();
 let moved=await toggle.boundingBox();assert.ok(moved.x>pos.x+40);assert.equal(await page.locator('#chat-hud').getAttribute('data-chat-size'),'min');
 await toggle.click();assert.equal(await page.locator('#chat-hud').getAttribute('data-chat-size'),'max');
 pos=await toggle.boundingBox();await page.mouse.move(pos.x+20,pos.y+20);await page.mouse.down();await page.mouse.move(pos.x+80,pos.y+45);await page.mouse.up();
 moved=await toggle.boundingBox();assert.ok(moved.x>pos.x+30,'max must move without changing size');assert.equal(await page.locator('#chat-hud').getAttribute('data-chat-size'),'max');
 await page.evaluate(()=>{const log=document.getElementById('chat-messages');for(let i=0;i<16;i++){const row=document.createElement('div');row.textContent='Message '+i;log.append(row);}log.scrollTop=log.scrollHeight;});
 const previous=await page.locator('#chat-messages').evaluate(el=>el.scrollTop);
 await toggle.click();assert.equal(await page.locator('#chat-hud').getAttribute('data-chat-size'),'medium');
 const medium=await page.locator('#chat-messages').evaluate(el=>({top:el.scrollTop,max:el.scrollHeight-el.clientHeight}));
 assert.ok(medium.top>previous,'reducing the viewport must move the scroll anchor');
 assert.ok(Math.abs(medium.top-medium.max)<=1,'medium chat must show the newest line');
 await page.locator('#chat-messages').evaluate(el=>el.scrollTop=0);
 await page.waitForTimeout(100);
 assert.equal(await page.locator('#chat-messages').evaluate(el=>el.scrollTop),0,'manual scroll must not be pinned every frame');
 pos=await toggle.boundingBox();await page.mouse.move(pos.x+20,pos.y+20);await page.mouse.down();await page.waitForTimeout(210);assert.ok(await page.locator('#chat-hud').evaluate(el=>el.classList.contains('chat-dragging')));await page.mouse.move(pos.x+60,pos.y+60);await page.mouse.up();
 moved=await toggle.boundingBox();assert.ok(moved.x>pos.x+15,'medium must move without changing size');assert.equal(await page.locator('#chat-hud').getAttribute('data-chat-size'),'medium');assert.equal(errors.length,0,errors.join('\n'));
}finally{await browser.close();}
