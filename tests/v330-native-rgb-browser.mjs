// Research only: full-resolution opaque JPEG RGB8 vs RGBA8 native texture.
// No production texture format, shader, alpha test, or budget is modified.
// Physical driver allocation is NOT inferred from the three-channel format.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const engine=process.argv[2]||'chromium',site='http://127.0.0.1:8000';
for(let i=0;i<60;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']});
try{
 const page=await browser.newPage();
 await page.route('**/v330-rgb-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><canvas width="256" height="192"></canvas>'}));
 await page.goto(site+'/v330-rgb-test');
 const report=await page.evaluate(async()=>{
  const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2',{antialias:false,alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true});
  if(!gl)throw Error('WebGL2 unavailable');
  const shader=(kind,source)=>{const s=gl.createShader(kind);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
  const program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,`#version 300 es
  uniform vec4 pose;
  out vec2 uv;
  void main(){
   vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
   uv=(p-0.5)*pose.x+vec2(.5);
   float w=1.+(p.x-.5)*pose.y+(p.y-.5)*pose.z;
   gl_Position=vec4((p*2.-1.)*w,w*pose.w,w);
  }`));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;
  uniform sampler2D map;
  in vec2 uv;
  out vec4 color;
  void main(){color=texture(map,uv);}`));
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);gl.bindVertexArray(gl.createVertexArray());gl.uniform1i(gl.getUniformLocation(program,'map'),0);
  gl.disable(gl.DITHER);gl.viewport(0,0,canvas.width,canvas.height);
  const ext=gl.getExtension('EXT_texture_filter_anisotropic')||gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  const maxAniso=ext?gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT):1;
  const poses=[[.025,0,0,0],[.18,.23,.11,0],[1,0,0,0],[1.2,.24,-.17,0],[3.7,-.17,.29,0],[9,.21,.21,0],[25,.11,-.12,0]];
  const draw=tex=>{
   gl.bindTexture(gl.TEXTURE_2D,tex);
   return poses.map(p=>{gl.uniform4fv(gl.getUniformLocation(program,'pose'),p);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,3);const bytes=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);if(gl.getError()!==gl.NO_ERROR)throw Error('RGB draw failed');return bytes;});
  };
  const upload=(image,rgb,anisotropy)=>{
   const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
   gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,anisotropy);
   gl.texImage2D(gl.TEXTURE_2D,0,rgb?gl.SRGB8:gl.SRGB8_ALPHA8,rgb?gl.RGB:gl.RGBA,gl.UNSIGNED_BYTE,image);
   let error=gl.getError();if(!error){gl.generateMipmap(gl.TEXTURE_2D);error=gl.getError();}
   if(error){gl.deleteTexture(t);return {error};}return {t,error:0};
  };
  const report=[];
  for(const [w,h] of [[1025,1025],[3530,2527],[3695,2688]]){
   const source=document.createElement('canvas');source.width=w;source.height=h;
   const ctx=source.getContext('2d',{alpha:false});ctx.fillStyle='#253b8a';ctx.fillRect(0,0,w,h);
   for(let i=0;i<900;i++){ctx.fillStyle='hsl('+(i*37%360)+' 81% '+(15+i*13%65)+'%)';ctx.fillRect(i*97%w,i*131%h,7+i*19%180,9+i*23%160);}
   for(let x=0;x<Math.min(w,600);x+=3){ctx.fillStyle=x%2?'#fff':'#151515';ctx.fillRect(x,0,1,Math.min(h,650));}
   const blob=await new Promise(resolve=>source.toBlob(resolve,'image/jpeg',.94));source.width=source.height=0;
   const url=URL.createObjectURL(blob),image=new Image();image.src=url;await image.decode();
   try{for(const anisotropy of [...new Set([1,Math.min(4,maxAniso)])]){
    const rgba=upload(image,false,anisotropy);if(rgba.error)throw Error('RGBA reference upload failed: '+rgba.error);
    const ref=draw(rgba.t);gl.deleteTexture(rgba.t);gl.finish();
    const rgb=upload(image,true,anisotropy);
    if(rgb.error){report.push({w,h,anisotropy,unsupported:rgb.error});continue;}
    const candidate=draw(rgb.t);gl.deleteTexture(rgb.t);gl.finish();
    let unequal=0,max=0;for(let j=0;j<ref.length;j++)for(let i=0;i<ref[j].length;i++){const d=Math.abs(ref[j][i]-candidate[j][i]);if(d)unequal++;max=Math.max(max,d);}
    report.push({w,h,anisotropy,unequal,max,views:poses.length,referenceNonzero:ref.every(p=>p.some(v=>v!==0)),physicalAllocationVerified:false});
   }}finally{image.removeAttribute('src');URL.revokeObjectURL(url);}
  }
  return report;
 });
 console.log('V330_NATIVE_RGB_RESEARCH '+JSON.stringify({engine,report}));
 assert.ok(report.length>=3);for(const r of report)if(!r.unsupported)assert.equal(r.referenceNonzero,true);
 // Exercise the new clip certificate against actual hardware rasterization,
 // including partial viewport intersections and moving/rotated artwork.
 await page.route('**/v330-clip-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script><body></body>'}));
 await page.goto(site+'/v330-clip-test');
 const clip=await page.evaluate(async()=>{
  const T=await import('three'),{artworkDepthMayDraw}=await import('/src/artwork-mip-demand.js');
  const renderer=new T.WebGLRenderer({antialias:false,alpha:true});renderer.setSize(160,160,false);
  const target=new T.WebGLRenderTarget(160,160),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,100),root=new T.Group();
  camera.position.z=10;camera.updateMatrixWorld(true);scene.add(root);
  const material=new T.MeshBasicMaterial({color:'#f66bff',side:T.DoubleSide,toneMapped:false});material.userData.flatArtwork=true;
  const part=new T.Mesh(new T.PlaneGeometry(.2,20),material);root.add(part);
  const draw=()=>{renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();renderer.render(scene,camera);const p=new Uint8Array(160*160*4);renderer.readRenderTargetPixels(target,0,0,160,160,p);return p;};
  let rejected=0,visible=0,unequal=0,oldSphereHits=0;
  const poses=[[3,0,0,0],[.95,0,0,0],[-3,0,0,0],[0,0,.15,0],[3,.2,.02,.08],[-3,.2,-.03,-.07],[0,0,.5,0],[1.12,0,0,0],[.9,0,0,.1]];
  try{for(const [x,y,rz,ry] of poses){
   root.position.set(x,y,0);root.rotation.set(0,ry,rz);root.updateMatrixWorld(true);
   const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   const ref=draw(),may=artworkDepthMayDraw(root,{front:part},frustum);
   if(!may){rejected++;if(frustum.intersectsObject(part))oldSphereHits++;}else visible++;
   part.visible=may;const out=draw();part.visible=true;
   for(let i=0;i<ref.length;i++)unequal+=Number(ref[i]!==out[i]);
  }return {rejected,visible,oldSphereHits,unequal,glError:renderer.getContext().getError()};}
  finally{renderer.setRenderTarget(null);target.dispose();part.geometry.dispose();material.dispose();renderer.dispose();}
 });
 console.log('V330_ARTWORK_CLIP_PARITY '+JSON.stringify({engine,clip}));
 assert.ok(clip.oldSphereHits>0&&clip.visible>0);assert.equal(clip.unequal,0);assert.equal(clip.glError,0);
 // Mismatch/unsupported results deliberately fail closed: no production use.
 // A zero mismatch alone is NOT sufficient to claim a smaller GPU allocation.
}finally{await browser.close();}
