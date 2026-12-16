import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:640,height:400}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/__house-facade-v387',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0}</style><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>'}));
 await page.goto(base+'/__house-facade-v387');
 const metrics=await page.evaluate(async()=>{
  const T=await import('three'),{stuffBatch}=await import('/src/stuff-house.js');
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(640,400);document.body.append(renderer.domElement);
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.82;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-8,8,5,-5,.1,50);
  camera.position.set(0,2,18);camera.lookAt(0,2,0);
  // A known red sign tile verifies the actual alternative atlas route on GPU.
  const signPixels=new Uint8Array(3072*72*4);
  for(let i=0;i<signPixels.length;i+=4){signPixels[i]=250;signPixels[i+1]=20;signPixels[i+2]=20;signPixels[i+3]=255;}
  const signMap=new T.DataTexture(signPixels,3072,72);signMap.colorSpace=T.SRGBColorSpace;signMap.needsUpdate=true;
  const signs={material:{map:signMap},userData:{stuffSignTiles:[0],stuffSignHeight:72}};
  const mesh=stuffBatch([{id:'h',kind:'house',stuff:true,position:[-4,0,0],rotation:0},{id:'c',kind:'cube',position:[4,0,0],rotation:0}],()=>0,null,signs);
  scene.add(mesh);
  const ambient=new T.AmbientLight(0xffffff,.3),sun=new T.DirectionalLight(0xffffff,1);
  sun.position.set(0,6,8);const point=new T.PointLight(0xffffff,2,25);point.position.set(4,3,5);scene.add(ambient,sun,point);
  const target=new T.WebGLRenderTarget(640,400),pixels=new Uint8Array(640*400*4);
  function draw(){renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,640,400,pixels);return {pixels:pixels.slice(),draws:renderer.info.render.calls,triangles:renderer.info.render.triangles};}
  const a=draw();ambient.intensity=1.2;sun.intensity=2;point.intensity=12;const b=draw();
  let houseChanged=0,cubeChanged=0,houseLit=0,signRed=0;
  for(let y=0;y<400;y++)for(let x=0;x<640;x++){
   const i=(y*640+x)*4,changed=a.pixels[i]!==b.pixels[i]||a.pixels[i+1]!==b.pixels[i+1]||a.pixels[i+2]!==b.pixels[i+2];
   if(x<320){if(a.pixels[i]>a.pixels[i+1]*3&&a.pixels[i]>a.pixels[i+2]*3&&a.pixels[i]>30)signRed++;if(changed)houseChanged++;if(a.pixels[i]+a.pixels[i+1]+a.pixels[i+2]>12)houseLit++;}
   else if(changed)cubeChanged++;
  }
  renderer.setRenderTarget(null);renderer.render(scene,camera);
  const result={houseChanged,cubeChanged,houseLit,signRed,draws:a.draws,triangles:a.triangles,instances:mesh.count,glError:renderer.getContext().getError()};
  target.dispose();signMap.dispose();mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();return result;
 });
 console.log('HOUSE_FACADE_V387='+JSON.stringify(metrics));
 assert.equal(metrics.glError,0);assert.equal(errors.length,0,errors.join('\n'));
 assert.equal(metrics.draws,1);assert.equal(metrics.triangles,metrics.instances*12);
 assert.ok(metrics.houseLit>500);assert.ok(metrics.signRed>100,'shared atlas is sampled on the existing sign face');assert.equal(metrics.houseChanged,0,'baked houses must ignore scene lights');
 assert.ok(metrics.cubeChanged>100,'the original cube must still respond to scene lights');
 await mkdir('output/house-facade',{recursive:true});await page.screenshot({path:'output/house-facade/v387.png'});
}finally{await browser.close();}
