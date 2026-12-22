import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
const origin='http://rubble-archive.test',root=new URL('../',import.meta.url);
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:320,height:320}});
 await page.route(origin+'/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:'<script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>'});
  if(!path.startsWith('/src/')&&!path.startsWith('/vendor/'))return route.abort();
  try{return route.fulfill({contentType:'application/javascript',body:await readFile(new URL(path.slice(1),root))});}catch{return route.abort();}
 });
 await page.goto(origin+'/');
 const report=await page.evaluate(async()=>{
  const T=await import('three'),{CITY_LOTS}=await import('/src/shared/city-layout.js');
  const {buildBrokenStructure,packStaticRubblePiece,packedRubbleMaterial}=await import('/src/city-ruins-vfx.js');
  const {archiveLazyStaticRubbleAttribute,staticAttributeArchiveInfo}=await import('/src/static-texture-archive.js');
  const renderer=new T.WebGLRenderer({antialias:false});renderer.setSize(192,192,false);const gl=renderer.getContext();
  const scene=new T.Scene();scene.background=new T.Color('#30303b');scene.add(new T.AmbientLight('#ffffff',2));const light=new T.DirectionalLight('#ffffff',3);light.position.set(4,7,8);scene.add(light);
  const material=packedRubbleMaterial();const piece=buildBrokenStructure(CITY_LOTS[0],0,4,3,2,'#b3b4b5');const {mesh}=packStaticRubblePiece(piece,material);scene.add(piece);
  const center=new T.Box3().setFromObject(piece).getCenter(new T.Vector3()),cam=new T.PerspectiveCamera(42,1,.1,100);cam.position.copy(center).add(new T.Vector3(5,4,7));cam.lookAt(center);
  const target=new T.WebGLRenderTarget(192,192);
  function capture(){renderer.setRenderTarget(target);renderer.render(scene,cam);const bytes=new Uint8Array(192*192*4);renderer.readRenderTargetPixels(target,0,0,192,192,bytes);return bytes;}
  const original=capture(),base=original.slice(0,4),detailed=original.some((v,i)=>i%4!==3&&v!==base[i%4]);
  mesh.geometry.dispose();let saved=0,attrs=[];
  for(const key of ['normal','color','rubbleLocal','rubbleSurface']){const attr=mesh.geometry.attributes[key];const n=archiveLazyStaticRubbleAttribute(attr);saved+=n;if(n)attrs.push(attr);}
  const same=[],packed=[];
  for(let i=0;i<3;i++){const result=capture();same.push(result.every((v,j)=>v===original[j]));packed.push(attrs.every(a=>staticAttributeArchiveInfo(a).bytes<staticAttributeArchiveInfo(a).rawBytes));mesh.geometry.dispose();}
  const error=gl.getError();renderer.setRenderTarget(null);target.dispose();material.dispose();renderer.dispose();
  return {same,packed,saved,detailed,error};
 });
 assert.equal(report.detailed,true,'reference rendering has actual rubble pixels');
 assert.ok(report.saved>0);assert.deepEqual(report.same,[true,true,true]);assert.deepEqual(report.packed,[true,true,true]);assert.equal(report.error,0);
 console.log('V475_RUBBLE_ARCHIVE_WEBGL_OK',JSON.stringify(report));
}finally{await browser.close();}
