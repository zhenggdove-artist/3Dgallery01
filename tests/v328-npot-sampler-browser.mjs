// Research only: compare alternate NPOT sampling strategies to the original
// unmodified implicit sampler using the actual artwork depth/material shader.
// Never activate a candidate just because raw mip bytes survive copying.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const engine=process.argv[2]||'chromium',site='http://127.0.0.1:8000';
for(let i=0;i<60;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']});
try{
 const page=await browser.newPage(),faults=[];page.on('pageerror',e=>faults.push(e.message));
 await page.route('**/v328-npot-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body></body>'}));
 await page.goto(site+'/v328-npot-test');
 const report=await page.evaluate(async()=>{
  const T=await import('three'),{createNativeMipTail,exactImplicitMipLevel,canCopyNativeMip}=await import('/src/artwork-native-mip-pages.js'),{nativeMipDemand}=await import('/src/artwork-mip-demand.js'),{createFlatArtworkMaterial,addArtworkDepth,applyArtworkAppearance}=await import('/src/artwork-surface.js');
  const renderer=new T.WebGLRenderer({antialias:false,alpha:true,premultipliedAlpha:false});renderer.setSize(390,844,false);
  const target=new T.WebGLRenderTarget(390,844),camera=new T.PerspectiveCamera(55,390/844,.1,200),scene=new T.Scene(),gl=renderer.getContext();
  const modes=['implicit-tail','explicit-gradient','original-texel-gradient','pre-scaled-uv-derivative','explicit-lod','hardware-bias','full-explicit-gradient'];
  const results=[],compare=(a,b)=>{let unequal=0,max=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d)unequal++;max=Math.max(max,d);}return {unequal,max};};
  const direct=canCopyNativeMip(renderer);
  for(const [w,h] of [[2048,1357],[3530,2527],[3695,2688],[2631,2616],[3947,2219]]){
   const pixels=new Uint8Array(w*h*4);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;pixels[i]=(x*19+y*5)&255;pixels[i+1]=(x^y)&255;pixels[i+2]=(x*7+y*13)&255;pixels[i+3]=255;}
   const original=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.UnsignedByteType);
   original.colorSpace=T.SRGBColorSpace;original.generateMipmaps=true;original.minFilter=T.LinearMipmapLinearFilter;original.magFilter=T.LinearFilter;original.needsUpdate=true;renderer.initTexture(original);
   const tail=createNativeMipTail(renderer,original,w,h,2,{gpuCopy:direct});
   if(!tail)throw Error('Native NPOT experiment allocation failed');
   const root=new T.Group(),width=3*w/h,height=3;root.userData.record={type:'image',mime:'image/jpeg'};
   root.add(new T.Mesh(new T.PlaneGeometry(width,height),createFlatArtworkMaterial(original)));
   addArtworkDepth(root,original,width,height);applyArtworkAppearance(root,{depth:.1,brightness:1.13,contrast:.93,saturation:1.2,tint:'#d5d5ef'});
   scene.add(root);const d=root.userData.depthParts,materials=[d.front.material,d.back.material,d.side.material];
   const draw=(map)=>{for(const m of materials)m.map=map;renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();renderer.render(scene,camera);const p=new Uint8Array(390*844*4);renderer.readRenderTargetPixels(target,0,0,390,844,p);if(gl.getError()!==gl.NO_ERROR)throw Error('Native NPOT experiment GL error');return p;};
   const poses=[[0,0,45],[18,5,60],[-22,5,60],[35,15,90]],references=[];
   for(const p of poses){camera.position.fromArray(p);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);const matrix=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);if(!nativeMipDemand(d,{matrix,frustum:new T.Frustum().setFromProjectionMatrix(matrix)},390,844,w,h,2))continue;references.push({p,pixels:draw(original)});}
   const uniforms={mode:{value:0},originalSize:{value:new T.Vector2(w,h)},tailSize:{value:new T.Vector2(tail.width,tail.height)}};
   for(const m of materials){const old=m.onBeforeCompile;m.onBeforeCompile=function(shader,...args){old?.call(this,shader,...args);shader.uniforms.npotMode=uniforms.mode;shader.uniforms.npotOriginal=uniforms.originalSize;shader.uniforms.npotTail=uniforms.tailSize;
     shader.fragmentShader='uniform int npotMode;\n uniform vec2 npotOriginal;\n uniform vec2 npotTail;\n'+shader.fragmentShader;
     const sample=`vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);
       vec2 ox=dx*npotOriginal,oy=dy*npotOriginal;
       vec2 sx=dx*npotTail,sy=dy*npotTail;
       float ol=log2(max(length(ox),length(oy))),sl=log2(max(length(sx),length(sy)));
       vec4 sampledDiffuseColor;
       if(npotMode==0||npotMode==1)sampledDiffuseColor=texture2D(map,vMapUv);
       else if(npotMode==2)sampledDiffuseColor=textureGrad(map,vMapUv,dx*npotOriginal/(npotTail*4.),dy*npotOriginal/(npotTail*4.));
       else if(npotMode==3)sampledDiffuseColor=textureGrad(map,vMapUv,ox*(.25/npotTail),oy*(.25/npotTail));
       else if(npotMode==4)sampledDiffuseColor=textureGrad(map,vMapUv,dFdx(vMapUv*npotOriginal)/(npotTail*4.),dFdy(vMapUv*npotOriginal)/(npotTail*4.));
       else if(npotMode==5)sampledDiffuseColor=textureLod(map,vMapUv,ol-2.);
       else if(npotMode==6)sampledDiffuseColor=texture2D(map,vMapUv,ol-sl-2.);
       else sampledDiffuseColor=textureGrad(map,vMapUv,dx,dy);`;
     const chunk=T.ShaderChunk.map_fragment.replace('vec4 sampledDiffuseColor = texture2D( map, vMapUv );',sample);if(!chunk.includes('npotMode'))throw Error('Original sampler replacement failed');shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',chunk);};
    m.customProgramCacheKey=()=> 'v328-npot-research';m.needsUpdate=true;}
   const views=[];
   for(const ref of references){camera.position.fromArray(ref.p);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);uniforms.mode.value=0;const control=compare(ref.pixels,draw(original));const samples={};for(let i=0;i<modes.length;i++){uniforms.mode.value=i+1;samples[modes[i]]=compare(ref.pixels,draw(i===modes.length-1?original:tail.texture));}views.push({p:ref.p,control,nonzero:ref.pixels.some(v=>v!==0),samples});}
   results.push({w,h,tailBytes:tail.bytes,liveEligible:exactImplicitMipLevel(w,h)>0,views});
   scene.remove(root);for(const m of materials)m.dispose();d.front.geometry.dispose();d.side.geometry.dispose();original.dispose();tail.texture.dispose();
  }
  renderer.setRenderTarget(null);target.dispose();renderer.dispose();return results;
 });
 console.log('V328_NPOT_PERSPECTIVE_RESEARCH '+JSON.stringify({engine,report,faults}));
 assert.deepEqual(faults,[]);for(const r of report){assert.equal(r.liveEligible,false);assert.ok(r.views.length>=2);for(const v of r.views){assert.equal(v.control.unequal,0,'instrumented reference must match the original production shader');assert.equal(v.nonzero,true);}}
 if(process.argv.includes('--strict-npot'))for(const r of report)for(const v of r.views)assert.equal(v.samples['explicit-gradient'].unequal,0,JSON.stringify({w:r.w,h:r.h,pose:v.p,samples:v.samples}));
 // Candidate mismatches are measured, not ignored or treated as production
 // acceptance. All NPOT routes remain disabled until strict parity is proven.
}finally{await browser.close();}
