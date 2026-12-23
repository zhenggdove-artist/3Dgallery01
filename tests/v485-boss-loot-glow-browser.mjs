import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
const root=new URL('../',import.meta.url);
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:2}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('http://boss-loot.test/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script>'});
  if(!path.startsWith('/src/')&&!path.startsWith('/vendor/three/build/'))return route.abort();
  return route.fulfill({contentType:'application/javascript',body:await readFile(new URL(path.slice(1),root),'utf8')});
 });
 await page.goto('http://boss-loot.test/');
 const result=await page.evaluate(async()=>{
  const THREE=await import('three'),{syncBossRewardGlows}=await import('/src/golden-burst.js'),{wearableResourceSnapshot}=await import('/src/shared-render-resources.js');
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,1,.1,120),renderer=new THREE.WebGLRenderer({antialias:false});
  camera.position.set(0,10,32);camera.lookAt(0,2,0);
  renderer.setSize(320,320,false);renderer.setClearColor(0x000000,1);
  const target=new THREE.WebGLRenderTarget(320,320);renderer.setRenderTarget(target);const pixels=new Uint8Array(320*320*4);
  const ordinary={id:'a',position:[0,.4,0]},boss={id:'b',position:[-2,.4,0],bossReward:true},weapon={id:'c',position:[2,.4,0],bossReward:true};
  const baseline=wearableResourceSnapshot().pickup.active,rows=[];
  const inspect=()=>{renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,320,320,pixels);
   let gold=0;for(let i=0;i<pixels.length;i+=4){const r=pixels[i],g=pixels[i+1],b=pixels[i+2];if(r>30&&g>15&&g>b*1.5)gold++;}
   return {gold,draws:renderer.info.render.calls,geometries:renderer.info.memory.geometries,owners:wearableResourceSnapshot().pickup.active-baseline,error:renderer.getContext().getError()};
  };
  let glow=null;
  for(let cycle=0;cycle<6;cycle++){
   glow=syncBossRewardGlows(scene,glow,[ordinary,boss,weapon],cycle);
   rows.push(inspect());
   glow=syncBossRewardGlows(scene,glow,[ordinary],cycle);rows.push(inspect());
  }
  target.dispose();renderer.dispose();return rows;
 });
 console.log(JSON.stringify(result));
 assert.deepEqual(errors,[]);
 for(let i=0;i<result.length;i++){
  const row=result[i];assert.equal(row.error,0);
  if(i%2===0){assert.equal(row.draws,1);assert.equal(row.geometries,1);assert.equal(row.owners,1);assert.ok(row.gold>100);}
  else{assert.equal(row.draws,0);assert.equal(row.geometries,0);assert.equal(row.owners,0);assert.equal(row.gold,0);}
 }
}finally{await browser.close();}
