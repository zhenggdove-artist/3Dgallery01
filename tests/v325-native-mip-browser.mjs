// GPU parity experiment; no game renderer or user artwork is modified.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const engine=process.argv[2]||'chromium',site='http://127.0.0.1:8000';
for(let i=0;i<60;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']});
try{
 const page=await browser.newPage();
 await page.route('**/v325-mip-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><canvas width="128" height="64"></canvas>'}));
 await page.goto(site+'/v325-mip-test');
 const label=await page.evaluate(async()=>{
  const T=await import('/vendor/three/build/three.module.js');
  const {snapshotLabelTexture}=await import('/src/paint-texture-source.js');
  const {archiveLazyStaticTexture,staticTextureArchiveBytes}=await import('/src/static-texture-archive.js');
  const source=document.createElement('canvas');source.width=1024;source.height=320;
  const ctx=source.getContext('2d');ctx.font='bold 44px sans-serif';ctx.textAlign='center';ctx.fillStyle='#b8a7dd';ctx.fillText('V325 Native RGBA parity',512,160);ctx.fillStyle='rgba(231,83,19,.61)';ctx.fillText('Alpha / Artwork',512,220);
  const reference=snapshotLabelTexture(T,source,true);
  const lazy=new T.DataTexture(reference.image.data.slice(),1024,320,T.RGBAFormat,T.UnsignedByteType);
  for(const tex of [reference,lazy]){tex.colorSpace=T.SRGBColorSpace;tex.flipY=false;tex.generateMipmaps=false;tex.minFilter=T.LinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;}
  const saved=archiveLazyStaticTexture(lazy);
  const stored=staticTextureArchiveBytes(lazy.source);
  const renderer=new T.WebGLRenderer({antialias:false,alpha:true});renderer.setSize(256,80,false);
  const target=new T.WebGLRenderTarget(256,80),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);
  camera.position.z=2;const sprite=new T.Sprite(new T.SpriteMaterial({transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));sprite.scale.set(2,2,1);scene.add(sprite);
  const draw=tex=>{sprite.material.map=tex;sprite.material.needsUpdate=true;renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();renderer.render(scene,camera);const pixels=new Uint8Array(256*80*4);renderer.readRenderTargetPixels(target,0,0,256,80,pixels);return pixels;};
  const original=draw(reference),first=draw(lazy),afterFirst=staticTextureArchiveBytes(lazy.source);
  lazy.dispose();lazy.needsUpdate=true;const second=draw(lazy),afterRecovery=staticTextureArchiveBytes(lazy.source);
  const mismatch=(a,b)=>a.reduce((n,v,i)=>n+Number(v!==b[i]),0);
  const result={saved,stored,afterFirst,afterRecovery,firstMismatch:mismatch(original,first),recoveryMismatch:mismatch(original,second),nonzero:original.some(v=>v!==0),glError:renderer.getContext().getError()};
  reference.dispose();lazy.dispose();sprite.material.dispose();target.dispose();renderer.dispose();
  return result;
 });
 console.log('V325_LABEL_GPU_PARITY '+JSON.stringify({engine,label}));
 assert.ok(label.saved>0&&label.nonzero);assert.equal(label.firstMismatch,0);assert.equal(label.recoveryMismatch,0);assert.equal(label.stored,label.afterFirst);assert.equal(label.stored,label.afterRecovery);assert.equal(label.glError,0);
 const result=await page.evaluate(async()=>{
  const {captureNativeMipPages,restoreNativeMipTail}=await import('/src/artwork-native-mip-pages.js');
  const gl=document.querySelector('canvas').getContext('webgl2',{antialias:false,preserveDrawingBuffer:true,alpha:true,premultipliedAlpha:false});
  if(!gl)throw Error('WebGL2 unavailable');
  const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
  const program=gl.createProgram(),vs=shader(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}');
  const fs=shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 uniform sampler2D map;
 uniform float base;
 uniform vec2 gradScale;
 uniform int gradient;
 out vec4 color;
 void main(){
 vec2 uv=(gl_FragCoord.xy-vec2(5.2,3.7))/vec2(118.,56.);
 float lod=2.15+mod(gl_FragCoord.x,19.)/4.;
 float footprint=exp2(lod);
 vec2 dx=vec2(footprint,footprint*.27)*gradScale;
 vec2 dy=vec2(footprint*.19,footprint*.61)*gradScale;
 color=gradient==0?textureLod(map,uv,lod-base):textureGrad(map,uv,dx,dy);
 }`);
  gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);gl.bindVertexArray(gl.createVertexArray());
  gl.uniform1i(gl.getUniformLocation(program,'map'),0);gl.disable(gl.DITHER);
  const draw=(texture,base,scale,gradient)=>{
   gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1f(gl.getUniformLocation(program,'base'),base);
   gl.uniform2f(gl.getUniformLocation(program,'gradScale'),...scale);gl.uniform1i(gl.getUniformLocation(program,'gradient'),gradient);
   gl.viewport(0,0,128,64);gl.drawArrays(gl.TRIANGLES,0,3);const pixels=new Uint8Array(128*64*4);gl.readPixels(0,0,128,64,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   if(gl.getError()!==gl.NO_ERROR)throw Error('Native sample failed');return pixels;
  };
  const compare=(a,b)=>{let unequal=0,max=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d)unequal++;max=Math.max(max,d);}return {unequal,max};};
  const report=[];
  for(const [w,h] of [[512,256],[517,293],[1025,777]]){
   const original=gl.createTexture(),pixels=new Uint8Array(w*h*4);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;pixels[i]=(x*19+y*5)&255;pixels[i+1]=(x^y)&255;pixels[i+2]=(x*7+y*13)&255;pixels[i+3]=(x*11+y*3)&255;}
   gl.bindTexture(gl.TEXTURE_2D,original);gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.generateMipmap(gl.TEXTURE_2D);
   const archive=captureNativeMipPages(gl,original,w,h,2,64),tail=restoreNativeMipTail(gl,archive),roundtrip=captureNativeMipPages(gl,tail,archive.levels[0].width,archive.levels[0].height,0,64);
   const {unpackMipPage}=await import('/src/artwork-native-mip-pages.js');
   let rawMismatch=0;for(let l=0;l<archive.levels.length;l++)for(let p=0;p<archive.levels[l].pages.length;p++)rawMismatch+=compare(unpackMipPage(archive.levels[l].pages[p].encoded),unpackMipPage(roundtrip.levels[l].pages[p].encoded)).unequal;
   const explicit=compare(draw(original,0,[1/w,1/h],0),draw(tail,2,[1/w,1/h],0));
   const baseW=archive.levels[0].width,baseH=archive.levels[0].height;
   const gradient=compare(draw(original,0,[1/w,1/h],1),draw(tail,2,[1/(4*baseW),1/(4*baseH)],1));
   report.push({w,h,rawMismatch,explicit,gradient,tailBytes:archive.rawBytes,archiveBytes:archive.bytes,baseBytes:w*h*4});
   gl.deleteTexture(original);gl.deleteTexture(tail);
  }
  return report;
 });
 console.log('V325_MIP_PAGE_PARITY '+JSON.stringify({engine,result}));
 for(const r of result){assert.equal(r.rawMismatch,0,'exact hardware mip bytes must survive');assert.equal(r.explicit.unequal,0,'native explicit LOD sampling parity');assert.equal(r.gradient.unequal,0,'native gradient sampling parity');}
}finally{await browser.close();}
