import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium,webkit} from 'playwright';

const root=new URL('../',import.meta.url);
const safari=process.env.BOSS_VFX_ENGINE==='webkit';
const browser=safari?await webkit.launch({headless:true}):await chromium.launch({
 headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),
 args:['--no-sandbox','--disable-dev-shm-usage','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']
});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:2});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('http://boss-vfx.test/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script>'});
  if(!path.startsWith('/src/')&&!path.startsWith('/vendor/three/build/'))return route.abort();
  return route.fulfill({contentType:'application/javascript',body:await readFile(new URL(path.slice(1),root),'utf8')});
 });
 await page.goto('http://boss-vfx.test/');
 const rows=await page.evaluate(async()=>{
  const THREE=await import('three'),{GoldenBursts}=await import('/src/golden-burst.js');
  const {wearableResourceSnapshot}=await import('/src/shared-render-resources.js');
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,1,.1,120);
  camera.position.set(0,10,26);camera.lookAt(0,3,0);
  const renderer=new THREE.WebGLRenderer({antialias:false});
  renderer.setSize(320,320,false);renderer.setClearColor(0x000000,1);
  const target=new THREE.WebGLRenderTarget(320,320);
  renderer.setRenderTarget(target);
  const pixels=new Uint8Array(320*320*4);
  const bursts=new GoldenBursts(scene),now=100000;
  const marker={id:'victory',boss:true,position:[0,0,0],time:now};
  const before=wearableResourceSnapshot().effect.active;
  bursts.playMonsterDeath(marker,now);bursts.playMonsterDeath(marker,now);
  const result=[];
  for(const elapsed of [1.1,1.8,2.5,1.1,.8]){
   bursts.update(elapsed,320);
   renderer.render(scene,camera);
   renderer.readRenderTargetPixels(target,0,0,320,320,pixels);
   let bright=0,red=0,green=0,blue=0;
   for(let i=0;i<pixels.length;i+=4){
    const r=pixels[i],g=pixels[i+1],b=pixels[i+2],m=Math.max(r,g,b);
    if(m<22)continue;bright++;
    if(r>g+8&&r>b+8)red++;
    if(g>r+8&&g>b+8)green++;
    if(b>r+8&&b>g+8)blue++;
   }
   result.push({bright,red,green,blue,draws:renderer.info.render.calls,points:renderer.info.render.points,geometries:renderer.info.memory.geometries,active:bursts.active.length,owners:wearableResourceSnapshot().effect.active-before,error:renderer.getContext().getError()});
  }
  const view=bursts.victoryGeometry;
  // Warmed scene reuses the exact geometry on subsequent celebrations.
  for(let i=0;i<4;i++){bursts.playMonsterDeath({...marker,id:'repeat'+i},now);bursts.update(.5,320);renderer.render(scene,camera);if(bursts.active[0].mesh.geometry!==view)throw Error('new geometry allocated');bursts.update(8,320);}
  result.push({afterCycles:true,geometries:renderer.info.memory.geometries,owners:wearableResourceSnapshot().effect.active-before,error:renderer.getContext().getError()});
  // Legacy gold rendering still uses the original buffers and draw count.
  bursts.play([0,0,0],'gold');bursts.update(.5,320);renderer.render(scene,camera);
  result.push({gold:true,draws:renderer.info.render.calls,points:renderer.info.render.points,error:renderer.getContext().getError()});
  bursts.update(6,320);
  target.dispose();renderer.dispose();
  return result;
 });
 console.log(JSON.stringify(rows,null,2));
 assert.deepEqual(errors,[]);
 for(const [i,row] of rows.slice(0,4).entries()){
  assert.equal(row.error,0,'GL shader error');
  assert.equal(row.draws,1,'one draw call during victory');
  assert.equal(row.points,6000);
  assert.equal(row.geometries,1);
  assert.equal(row.active,1);assert.equal(row.owners,1);
  assert.ok(row.bright>25,'visible particle field at stage '+i);
  assert.ok(row.red>5&&row.green>5&&row.blue>5,'all color bands at stage '+i);
 }
 assert.equal(rows[4].active,0);assert.equal(rows[4].draws,0);assert.equal(rows[4].owners,0);
 assert.equal(rows[5].geometries,1);assert.equal(rows[5].owners,0);assert.equal(rows[5].error,0);
 assert.equal(rows[6].draws,1);assert.equal(rows[6].points,22000);assert.equal(rows[6].error,0);
 console.log('BOSS_VICTORY_WEBGL_OK');
}finally{await browser.close();}
