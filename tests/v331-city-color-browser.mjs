import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const engine=process.argv[2]||'chromium',site='http://127.0.0.1:8000';
for(let i=0;i<60;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']});
try{
 const page=await browser.newPage(),faults=[];page.on('pageerror',e=>faults.push(e.message));page.on('console',m=>{if(m.type()==='error')faults.push(m.text());});
 await page.route('**/v331-city-color-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body></body>'}));
 await page.goto(site+'/v331-city-color-test');
 const report=await page.evaluate(async()=>{
  const T=await import('three'),{batchGeometry}=await import('/src/outer-city.js'),{CITY_LOTS}=await import('/src/shared/city-layout.js'),{installFacadeCracks}=await import('/src/city-ruins-vfx.js'),{installCityColorPalette}=await import('/src/city-color-palette.js');
  const renderer=new T.WebGLRenderer({antialias:false,alpha:false,preserveDrawingBuffer:true});renderer.setSize(320,240,false);const gl=renderer.getContext();
  const scene=new T.Scene();scene.background=new T.Color('#191939');scene.fog=new T.Fog('#191939',20,120);scene.add(new T.HemisphereLight('#ffeedd','#202030',2));const light=new T.DirectionalLight(0xffffff,1.5);light.position.set(3,8,5);scene.add(light);
  const lots=CITY_LOTS.slice(0,6),before=batchGeometry(lots,true),after=batchGeometry(lots,true,true),a=installFacadeCracks(before),b=installFacadeCracks(after);
  for(const lot of lots){a.set(lot.index,57,100);b.set(lot.index,57,100);a.pulse(lot.index,.3);b.pulse(lot.index,.3);}
  const packed=installCityColorPalette(after,renderer);if(!packed)throw Error('Exact palette not installed on candidate');
  const camera=new T.PerspectiveCamera(48,4/3,.1,150),target=new T.WebGLRenderTarget(320,240),rows=[];
  const draw=mesh=>{scene.add(mesh);renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,camera);const p=new Uint8Array(320*240*4);renderer.readRenderTargetPixels(target,0,0,320,240,p);const result={pixels:p,triangles:renderer.info.render.triangles,calls:renderer.info.render.calls};scene.remove(mesh);return result;};
  try{for(const lot of lots.slice(0,3)){
   for(const [x,y,z] of [[8,5,12],[-11,7,8],[0,19,-9]]){
    camera.position.set(lot.x+x,lot.height/2+y,lot.z+z);camera.lookAt(lot.x,lot.height/2,lot.z);
    const a=draw(before),b=draw(after);let unequal=0,max=0,changed=0;for(let j=0;j<a.pixels.length;j++){const v=Math.abs(a.pixels[j]-b.pixels[j]);unequal+=Number(v!==0);max=Math.max(max,v);if(j%4!==3&&a.pixels[j]!==a.pixels[j%4])changed++;}
    rows.push({unequal,max,changed,trianglesBefore:a.triangles,trianglesAfter:b.triangles,callsBefore:a.calls,callsAfter:b.calls});
   }
  }}finally{renderer.setRenderTarget(null);target.dispose();before.geometry.dispose();after.geometry.dispose();before.material.dispose();after.material.dispose();a.texture.dispose();b.texture.dispose();}
  const glError=gl.getError();renderer.dispose();return {packed,rows,glError};
 });
 console.log('V331_CITY_COLOR_PARITY '+JSON.stringify({engine,...report,faults}));
 assert.deepEqual(faults,[]);assert.equal(report.glError,0);assert.ok(report.packed.saved>0);
 for(const row of report.rows){assert.ok(row.changed>0);assert.equal(row.unequal,0);assert.equal(row.trianglesBefore,row.trianglesAfter);assert.equal(row.callsBefore,row.callsAfter);}
}finally{await browser.close();}
