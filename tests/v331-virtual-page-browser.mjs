// Research only. Fixed native sRGB page array, exact encoded texel copy,
// one-texel gutters and independent NPOT mip dimensions. Compare hardware
// implicit sampling against the candidate page sampler. Never enable the
// production shader on a finite experiment, even if these cases match.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const engine=process.argv[2]||'chromium',site='http://127.0.0.1:8000';
for(let i=0;i<60;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']});
try{
 const page=await browser.newPage();
 await page.route('**/v331-virtual-page-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><canvas width="160" height="120"></canvas>'}));
 await page.goto(site+'/v331-virtual-page-test');
 const report=await page.evaluate(async()=>{
  const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2',{antialias:false,alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true});
  if(!gl)throw Error('WebGL2 unavailable');
  const pageSide=256,interior=254,capacity=Math.min(64,gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS)),pool=gl.createTexture(),fbo=gl.createFramebuffer(),layerFbo=gl.createFramebuffer();
  const assertGL=()=>{const e=gl.getError();if(e!==gl.NO_ERROR||gl.isContextLost())throw Error('Virtual page GL error '+e);};
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D_ARRAY,pool);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.SRGB8_ALPHA8,pageSide,pageSide,capacity);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);assertGL();
  const compile=(type,src)=>{const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));return shader;};
  const vertex=`#version 300 es
  uniform vec4 pose;out vec2 uv;
  void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
   uv=(p-.5)*pose.x+vec2(.5);
   float w=1.+(p.x-.5)*pose.y+(p.y-.5)*pose.z;
   gl_Position=vec4((p*2.-1.)*w,0.,w);}`;
  const makeProgram=fragment=>{const p=gl.createProgram(),vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,fragment);gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;};
  const original=makeProgram(`#version 300 es
  precision highp float;in vec2 uv;uniform sampler2D map;out vec4 color;
  void main(){color=texture(map,uv);}`);
  const virtual=makeProgram(`#version 300 es
  precision highp float;precision highp int;precision highp sampler2DArray;
  in vec2 uv;uniform sampler2DArray pages;uniform ivec2 originalSize;
  uniform int firstLevel;uniform int lastLevel;uniform int offsets[16];out vec4 color;
  vec4 mip(int level){
   ivec2 size=max(originalSize>>level,ivec2(1));
   vec2 texel=clamp(uv*vec2(size)-.5,vec2(0.),vec2(size)-1.);
   ivec2 tile=ivec2(floor(texel/254.));
   int columns=(size.x+253)/254;
   int layer=offsets[level]+tile.y*columns+tile.x;
   vec2 local=texel-vec2(tile*254)+vec2(1.5);
   return textureLod(pages,vec3(local/256.,float(layer)),0.);
  }
  void main(){
   vec2 u=uv*vec2(originalSize);float lod=clamp(log2(max(length(dFdx(u)),length(dFdy(u)))),0.,float(lastLevel));
   int a=int(floor(lod)),b=min(a+1,lastLevel);
   if(a<firstLevel){color=vec4(1.,0.,1.,0.);return;}
   color=mix(mip(a),mip(b),fract(lod));
  }`);
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.disable(gl.DITHER);gl.viewport(0,0,160,120);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.pixelStorei(gl.PACK_ALIGNMENT,1);
  const ext=gl.getExtension('EXT_texture_filter_anisotropic'),maxAniso=ext?gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT):1;
  const output=[];let totalUploads=0;
  try{for(const [w,h,firstLevel] of [[1025,1025,0],[3530,2527,2],[3695,2688,2],[2631,2616,2]]){
   const sourceCanvas=document.createElement('canvas');sourceCanvas.width=w;sourceCanvas.height=h;
   const ctx=sourceCanvas.getContext('2d',{alpha:false});ctx.fillStyle='#675ca4';ctx.fillRect(0,0,w,h);
   for(let i=0;i<321;i++){ctx.fillStyle='hsl('+(i*37%360)+' 80% 48%)';ctx.fillRect(i*79%w,i*131%h,137,183);}
   const blob=await new Promise(resolve=>sourceCanvas.toBlob(resolve,'image/jpeg',.92));sourceCanvas.width=sourceCanvas.height=0;
   const url=URL.createObjectURL(blob),img=new Image();img.src=url;await img.decode();URL.revokeObjectURL(url);
   const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,gl.RGBA,gl.UNSIGNED_BYTE,img);img.removeAttribute('src');
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.generateMipmap(gl.TEXTURE_2D);assertGL();
   const lastLevel=Math.floor(Math.log2(Math.max(w,h))),offsets=new Int32Array(16);let layer=0,byteMismatch=0,maxStage=0;
   // The same fixed array handle is reused for each independent artwork.
   // Read exactly the original hardware mip bytes including neighbouring
   // texels; edge gutters repeat only the actual CLAMP_TO_EDGE texel.
   try{
    for(let level=firstLevel;level<=lastLevel;level++){
     const lw=Math.max(1,w>>level),lh=Math.max(1,h>>level);offsets[level]=layer;
     gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,level);
     if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Source mip incomplete');
     for(let y=0;y<lh;y+=interior)for(let x=0;x<lw;x+=interior){
      if(layer>=capacity)throw Error('Fixed page pool exhausted');
      const x0=Math.max(0,x-1),y0=Math.max(0,y-1),x1=Math.min(lw,x+interior+1),y1=Math.min(lh,y+interior+1),rw=x1-x0,rh=y1-y0;
      const read=new Uint8Array(rw*rh*4),data=new Uint8Array(pageSide*pageSide*4);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.readPixels(x0,y0,rw,rh,gl.RGBA,gl.UNSIGNED_BYTE,read);
      for(let j=0;j<pageSide;j++)for(let i=0;i<pageSide;i++){
       const sx=Math.max(0,Math.min(lw-1,x+i-1))-x0,sy=Math.max(0,Math.min(lh-1,y+j-1))-y0;
       const a=(sy*rw+sx)*4,b=(j*pageSide+i)*4;
       data[b]=read[a];data[b+1]=read[a+1];data[b+2]=read[a+2];data[b+3]=read[a+3];
      }
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D_ARRAY,pool);gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,layer,pageSide,pageSide,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
      gl.bindFramebuffer(gl.FRAMEBUFFER,layerFbo);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,pool,0,layer);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Page layer incomplete');
      const check=new Uint8Array(data.length);gl.readPixels(0,0,pageSide,pageSide,gl.RGBA,gl.UNSIGNED_BYTE,check);
      for(let i=0;i<data.length;i++)byteMismatch+=Number(data[i]!==check[i]);assertGL();
      maxStage=Math.max(maxStage,read.length,data.length,check.length);layer++;totalUploads++;
     }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
    const poses=[[1,0,0,0],[1.3,.31,.16,0],[.85,-.24,.2,0],[1.2,.16,-.36,0],[2.7,.3,-.2,0],[.05,0,0,0]];
    const results=[];let missing=0;
    const draw=(program,pose)=>{gl.useProgram(program);gl.uniform4fv(gl.getUniformLocation(program,'pose'),pose);
     if(program===original)gl.uniform1i(gl.getUniformLocation(program,'map'),0);
     else{gl.uniform1i(gl.getUniformLocation(program,'pages'),1);gl.uniform2i(gl.getUniformLocation(program,'originalSize'),w,h);gl.uniform1i(gl.getUniformLocation(program,'firstLevel'),firstLevel);gl.uniform1i(gl.getUniformLocation(program,'lastLevel'),lastLevel);gl.uniform1iv(gl.getUniformLocation(program,'offsets[0]'),offsets);}
     gl.drawArrays(gl.TRIANGLES,0,3);const out=new Uint8Array(160*120*4);gl.readPixels(0,0,160,120,gl.RGBA,gl.UNSIGNED_BYTE,out);assertGL();return out;};
    for(const anisotropy of new Set([1,Math.min(4,maxAniso)])){
     if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,anisotropy);
     for(const pose of poses){const a=draw(original,pose),b=draw(virtual,pose);let unequal=0,max=0,unavailable=0;
      for(let i=0;i<a.length;i+=4){if(b[i+3]===0){unavailable++;continue;}for(let j=0;j<4;j++){const delta=Math.abs(a[i+j]-b[i+j]);unequal+=Number(delta!==0);max=Math.max(max,delta);}}
      missing+=unavailable;results.push({anisotropy,pose,unequal,max,unavailable});
     }
    }
    output.push({w,h,firstLevel,layer,byteMismatch,maxStage,missing,results,exact:results.every(x=>x.unequal===0&&x.unavailable===0)});
   }finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteTexture(tex);}
  }}finally{gl.deleteFramebuffer(fbo);gl.deleteFramebuffer(layerFbo);gl.deleteTexture(pool);gl.deleteVertexArray(vao);gl.deleteProgram(original);gl.deleteProgram(virtual);}
  return {capacity,poolBytes:capacity*pageSide*pageSide*4,totalUploads,output,glError:gl.getError()};
 });
 console.log('V331_VIRTUAL_PAGE_RESEARCH '+JSON.stringify({engine,...report}));
 assert.equal(report.glError,0);assert.ok(report.totalUploads>report.capacity);
 for(const r of report.output){assert.equal(r.byteMismatch,0);assert.ok(r.layer<=report.capacity&&r.maxStage<=256*1024);assert.ok(r.results.some(x=>x.unavailable===0));}
 // A missing page or any mismatch is a failed candidate, not permission
 // to render an approximation. Full original sampling stays enabled.
 console.log('V331_VIRTUAL_PAGE_CANDIDATE_CERTIFIED_FOR_TEST_CASES',report.output.every(r=>r.exact));
}finally{await browser.close();}
