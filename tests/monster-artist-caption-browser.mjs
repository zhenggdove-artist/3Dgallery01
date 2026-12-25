import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';

const origin='http://monster-caption.test',root=new URL('../',import.meta.url);
const html='<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']});
try{
 for(const mobile of [false,true]){
  const page=await browser.newPage(mobile?{viewport:{width:375,height:628},userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',hasTouch:true,isMobile:true}:{viewport:{width:1280,height:800}});
  await page.route(origin+'/**',async r=>{
   const path=new URL(r.request().url()).pathname;
   if(path==='/')return r.fulfill({contentType:'text/html',body:html});
   if(!path.startsWith('/src/')&&!path.startsWith('/vendor/'))return r.abort();
   try{return r.fulfill({contentType:'application/javascript',body:await readFile(new URL(path.slice(1),root))});}catch{return r.abort();}
  });
  await page.goto(origin);
  const result=await page.evaluate(async()=>{
   const T=await import('/vendor/three/build/three.module.js');
   const {setHealthBar}=await import('/src/health-bars.js');
   const {createPaperModel}=await import('/src/paper-model.js');
   const model=createPaperModel({media:'test',quad:true,pivots:'80'.repeat(16),bounds:'0000ffff'.repeat(8)},9,()=>new T.Texture());
   setHealthBar(model,75,100);
   const bar=model.userData.healthBar;
   // Isolate the existing actual health-bar subtree, not a mock label.
   const scene=new T.Scene(),camera=new T.OrthographicCamera(-1.92,1.92,.75,-.75,.1,10);
   camera.position.z=2;scene.add(bar);bar.position.y=0;
   const renderer=new T.WebGLRenderer({alpha:true,antialias:false});
   renderer.setSize(256,100,false);renderer.setClearColor(0,0);
   const target=new T.WebGLRenderTarget(256,100);
   const render=()=>{
    renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,camera);
    const pixels=new Uint8Array(256*100*4);
    renderer.readRenderTargetPixels(target,0,0,256,100,pixels);
    // World y below -.15, safely below the health bar and original name.
    let below=0;for(let y=0;y<40;y++)for(let x=0;x<256;x++)below+=Number(pixels[4*(y*256+x)+3]>0);
    return {below,calls:renderer.info.render.calls,glError:renderer.getContext().getError()};
   };
   const topDown=texture=>{
    const image=texture.image;
    if(!image.data)return image.getContext('2d').getImageData(0,0,image.width,image.height).data;
    const rows=new Uint8Array(image.data.length),stride=image.width*4;
    for(let y=0;y<image.height;y++)rows.set(image.data.subarray((image.height-y-1)*stride,(image.height-y)*stride),y*stride);
    return rows;
   };
   model.paperName(bar,'Ink');
   const label=bar.children[2],original=label.material.map;
   const originalPixels=topDown(original),before=render();
   model.paperName(bar,'Ink','Artisan 藝術家');
   const updated=label.material.map,creditedPixels=topDown(updated),after=render();
   const topMismatch=originalPixels.reduce((n,v,i)=>n+Number(v!==creditedPixels[i]),0);
   let creditAlpha=0;for(let i=256*42*4+3;i<creditedPixels.length;i+=4)creditAlpha+=Number(creditedPixels[i]>0);
   for(let frame=0;frame<3600;frame++)model.paperName(bar,'Ink','Artisan 藝術家');
   const stable=updated===label.material.map;
   const info={before,after,topMismatch,creditAlpha,stable,children:bar.children.length,width:updated.image.width,height:updated.image.height,dataTexture:!!updated.isDataTexture};
   model.releasePaper();target.dispose();renderer.dispose();
   return info;
  });
  console.log('MONSTER_CREATOR_CAPTION_GPU',JSON.stringify({mobile,result}));
  assert.equal(result.topMismatch,0,'original name pixels unchanged');
  assert.ok(result.creditAlpha>0,'real byline canvas pixels');
  assert.equal(result.before.below,0,'uncredited name contains no glyphs below HP');
  assert.ok(result.after.below>0,'real render has byline below HP');
  assert.equal(result.before.calls,3);assert.equal(result.after.calls,3);
  assert.equal(result.before.glError,0);assert.equal(result.after.glError,0);
  assert.equal(result.stable,true);assert.equal(result.children,3);
  assert.equal(result.width,256);assert.equal(result.height,80);assert.equal(result.dataTexture,mobile);
  await page.close();
 }
}finally{await browser.close();}
