// Native hardware-generated mip pages. The live path retains exact original
// mip levels on the same world renderer, using the original implicit sampler.
// No resampling, lossy codec, extra rendering context or retained CPU pyramid.
import * as THREE from 'three';
import {deflateSync,inflateSync} from '../vendor/three/examples/jsm/libs/fflate.module.js';
export function mipPageLayout(width,height,firstLevel=0,pageSize=128){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||
    !Number.isSafeInteger(width*height*4)||!Number.isInteger(firstLevel)||firstLevel<0||
    !Number.isInteger(pageSize)||pageSize<1||pageSize>1024)throw Error('Invalid native mip layout');
 const levels=[];let w=width,h=height,level=0;
 for(;;){
  if(level>=firstLevel){
   const pages=[];
   for(let y=0;y<h;y+=pageSize)for(let x=0;x<w;x+=pageSize)pages.push({x,y,width:Math.min(pageSize,w-x),height:Math.min(pageSize,h-y)});
   levels.push({level,width:w,height:h,pages});
  }
  if(w===1&&h===1)break;
  w=Math.max(1,Math.floor(w/2));h=Math.max(1,Math.floor(h/2));level++;
 }
 if(!levels.length)throw Error('Mip start exceeds source chain');
 return levels;
}
export function packMipPage(bytes){
 if(!(bytes instanceof Uint8Array)||!bytes.byteLength||bytes.byteLength%4)throw Error('Invalid RGBA8 page');
 const packed=deflateSync(bytes,{level:3}).slice();
 if(packed.byteLength>=bytes.byteLength)return {raw:true,bytes:bytes.slice(),length:bytes.byteLength};
 const check=inflateSync(packed);
 if(check.length!==bytes.length||!check.every((v,i)=>v===bytes[i]))throw Error('Native mip page parity failed');
 return {raw:false,bytes:packed,length:bytes.byteLength};
}
export function unpackMipPage(page){
 const bytes=page.raw?page.bytes.slice():inflateSync(page.bytes);
 if(bytes.length!==page.length)throw Error('Incomplete native mip page');
 return bytes;
}
// Dedicated WebGL2 experiment only. Read native GPU-generated levels exactly,
// one bounded RGBA8 page at a time, and keep the original texture untouched.
export function captureNativeMipPages(gl,source,width,height,firstLevel=2,pageSize=128){
 const layout=mipPageLayout(width,height,firstLevel,pageSize);
 if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('Unclean WebGL context');
 const framebuffer=gl.createFramebuffer();if(!framebuffer)throw Error('Mip framebuffer unavailable');
 const old=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING),pack=gl.getParameter(gl.PACK_ALIGNMENT),buffer=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
 const rowLength=gl.getParameter(gl.PACK_ROW_LENGTH),skipPixels=gl.getParameter(gl.PACK_SKIP_PIXELS),skipRows=gl.getParameter(gl.PACK_SKIP_ROWS);
 let bytes=0,rawBytes=0;
 try{
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,framebuffer);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
  gl.pixelStorei(gl.PACK_ALIGNMENT,1);gl.pixelStorei(gl.PACK_ROW_LENGTH,0);gl.pixelStorei(gl.PACK_SKIP_PIXELS,0);gl.pixelStorei(gl.PACK_SKIP_ROWS,0);
  const levels=layout.map(l=>{
   gl.framebufferTexture2D(gl.READ_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,source,l.level);
   if(gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Native mip framebuffer incomplete: '+l.level);
   const pages=l.pages.map(p=>{
    const data=new Uint8Array(p.width*p.height*4);
    gl.readPixels(p.x,p.y,p.width,p.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
    if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('Native mip readback failed');
    const encoded=packMipPage(data);rawBytes+=data.byteLength;bytes+=encoded.bytes.byteLength;
    return {...p,encoded};
   });
   return {...l,pages};
  });
  return {width,height,firstLevel,levels,bytes,rawBytes};
 }finally{
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,old);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
  gl.pixelStorei(gl.PACK_ALIGNMENT,pack);gl.pixelStorei(gl.PACK_ROW_LENGTH,rowLength);gl.pixelStorei(gl.PACK_SKIP_PIXELS,skipPixels);gl.pixelStorei(gl.PACK_SKIP_ROWS,skipRows);gl.deleteFramebuffer(framebuffer);
 }
}
// Materialize only the exact archived mip tail, not original-level pixels.
// Source and destination use the same sRGB format and GPU sampling parameters.
// Restore each page directly; never build a complete decoded mip pyramid.
export function restoreNativeMipTail(gl,archive){
 const first=archive.levels[0],texture=gl.createTexture();if(!texture)throw Error('Mip texture unavailable');
 const old=gl.getParameter(gl.TEXTURE_BINDING_2D),buffer=gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING);
 const params=[gl.UNPACK_ALIGNMENT,gl.UNPACK_ROW_LENGTH,gl.UNPACK_SKIP_PIXELS,gl.UNPACK_SKIP_ROWS,gl.UNPACK_FLIP_Y_WEBGL,gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,gl.UNPACK_COLORSPACE_CONVERSION_WEBGL];
 const values=params.map(p=>gl.getParameter(p));
 try{
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('Unclean WebGL context');
  gl.bindTexture(gl.TEXTURE_2D,texture);gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER,null);
  [1,0,0,0,false,false,gl.NONE].forEach((v,i)=>gl.pixelStorei(params[i],v));
  gl.texStorage2D(gl.TEXTURE_2D,archive.levels.length,gl.SRGB8_ALPHA8,first.width,first.height);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  for(const l of archive.levels)for(const p of l.pages){
   const data=unpackMipPage(p.encoded);
   if(data.length!==p.width*p.height*4)throw Error('Mip page dimensions changed');
   gl.texSubImage2D(gl.TEXTURE_2D,l.level-archive.firstLevel,p.x,p.y,p.width,p.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
   if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('Native mip page upload failed');
  }
  return texture;
 }catch(error){gl.deleteTexture(texture);throw error;}
 finally{gl.bindTexture(gl.TEXTURE_2D,old);gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER,buffer);params.forEach((p,i)=>gl.pixelStorei(p,values[i]));}
}

// Eligibility is intentionally narrow: the original sampler's anisotropy,
// wrapping, color management, UV transform and format must be preserved.
const anisotropicMipSupport=new WeakMap();
export function supportsNativeMipTail(renderer,t,probe=false){
 return renderer?.capabilities?.isWebGL2===true&&t?.isTexture&&!t.isVideoTexture&&!t.isCompressedTexture&&
 t.format===THREE.RGBAFormat&&t.type===THREE.UnsignedByteType&&t.colorSpace===THREE.SRGBColorSpace&&
 t.generateMipmaps&&t.minFilter===THREE.LinearMipmapLinearFilter&&t.magFilter===THREE.LinearFilter&&
 t.wrapS===THREE.ClampToEdgeWrapping&&t.wrapT===THREE.ClampToEdgeWrapping&&(t.anisotropy===1||t.anisotropy===0&&renderer.capabilities.getMaxAnisotropy?.()===0||t.anisotropy>1&&probe)&&
 t.offset.x===0&&t.offset.y===0&&t.repeat.x===1&&t.repeat.y===1&&t.rotation===0&&t.matrixAutoUpdate;
}
// Implicit sampling must retain the original normalized texel footprint.
// When the first retained mip has rounded dimensions, WebKit's explicit
// gradient correction is not bit-identical (observed 1-LSB differences).
// Never ship that experimental path. Select only exactly divisible levels.
export function exactImplicitMipLevel(width,height){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<4||height<4)return 0;
 if(width%4===0&&height%4===0)return 2;
 return width%2===0&&height%2===0?1:0;
}
export function nativeMipTailSize(width,height,level=2){
 let w=width,h=height;
 for(let i=0;i<level;i++){w=Math.max(1,Math.floor(w/2));h=Math.max(1,Math.floor(h/2));}
 let bytes=0,x=w,y=h;
 for(;;){bytes+=x*y*4;if(x===1&&y===1)break;x=Math.max(1,Math.floor(x/2));y=Math.max(1,Math.floor(y/2));}
 return {width:w,height:h,bytes,level};
}
// Three owns the destination GL handle and disposal. FramebufferTexture
// allocates the actual mip chain, without an extra native image or mipmap
// regeneration. Copy original encoded sRGB bytes exactly, in <=256 KiB
// staging bands. A GL error discards the candidate; the original stays live.
export function createNativeMipTail(renderer,original,width,height,level=2,{gpuCopy=false,probeAnisotropy=false}={}){
 if(!supportsNativeMipTail(renderer,original,probeAnisotropy)||width>renderer.capabilities.maxTextureSize||height>renderer.capabilities.maxTextureSize)return null;
 const gl=renderer.getContext(),source=renderer.properties.get(original).__webglTexture;
 if(!source||gl.isContextLost())return null;
 const initialError=gl.getError();if(initialError!==gl.NO_ERROR){console.warn('Native mip tail skipped: original GL error',initialError);return null;}
 const size=nativeMipTailSize(width,height,level),texture=new THREE.FramebufferTexture(size.width,size.height);
 texture.colorSpace=original.colorSpace;texture.minFilter=original.minFilter;texture.magFilter=original.magFilter;
 texture.wrapS=original.wrapS;texture.wrapT=original.wrapT;texture.anisotropy=original.anisotropy;
 texture.flipY=false;texture.generateMipmaps=false;
 const framebuffer=gl.createFramebuffer();if(!framebuffer){texture.dispose();return null;}
 let success=false,oldFramebuffer,oldTexture,oldPack,oldUnpack,params=[],values=[],bound=false;
 try{
  renderer.initTexture(texture);
  const dest=renderer.properties.get(texture).__webglTexture;
  const allocationError=gl.getError();if(!dest||allocationError!==gl.NO_ERROR)throw Error('Native tail allocation failed: '+allocationError);
  oldFramebuffer=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);oldTexture=gl.getParameter(gl.TEXTURE_BINDING_2D);
  oldPack=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);oldUnpack=gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING);
  params=[gl.PACK_ALIGNMENT,gl.PACK_ROW_LENGTH,gl.PACK_SKIP_PIXELS,gl.PACK_SKIP_ROWS,gl.UNPACK_ALIGNMENT,gl.UNPACK_ROW_LENGTH,gl.UNPACK_SKIP_PIXELS,gl.UNPACK_SKIP_ROWS,gl.UNPACK_FLIP_Y_WEBGL,gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,gl.UNPACK_COLORSPACE_CONVERSION_WEBGL];
  values=params.map(p=>gl.getParameter(p));bound=true;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,framebuffer);gl.bindTexture(gl.TEXTURE_2D,dest);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER,null);
  [1,0,0,0,1,0,0,0,false,false,gl.NONE].forEach((v,i)=>gl.pixelStorei(params[i],v));
  let w=size.width,h=size.height,l=0;
  const scratch=gpuCopy?null:new Uint8Array(Math.min(256*1024,w*h*4));
  for(;;){
   gl.framebufferTexture2D(gl.READ_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,source,l+level);
   const status=gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER);if(status!==gl.FRAMEBUFFER_COMPLETE)throw Error('Native mip framebuffer incomplete: '+status+' at level '+(l+level));
   if(gpuCopy)gl.copyTexSubImage2D(gl.TEXTURE_2D,l,0,0,0,0,w,h);
   else {const band=Math.max(1,Math.floor(scratch.length/(w*4)));
   for(let y=0;y<h;y+=band){
    const rows=Math.min(band,h-y),data=scratch.subarray(0,w*rows*4);
    if(data.length!==w*rows*4)throw Error('Mip band too wide');
    gl.readPixels(0,y,w,rows,gl.RGBA,gl.UNSIGNED_BYTE,data);
    gl.texSubImage2D(gl.TEXTURE_2D,l,0,y,w,rows,gl.RGBA,gl.UNSIGNED_BYTE,data);
   }}
   const copyError=gl.getError();if(copyError!==gl.NO_ERROR||gl.isContextLost())throw Error('Native tail copy failed: '+copyError+' at level '+l);
   if(w===1&&h===1)break;w=Math.max(1,Math.floor(w/2));h=Math.max(1,Math.floor(h/2));l++;
  }
  success=true;
  return {...size,texture,gradientX:width/(size.width*2**level),gradientY:height/(size.height*2**level)};
 }catch(error){console.warn('Native mip tail unavailable',error);globalThis.templeIphoneDiag?.mark('image-native-mip-tail-failed',width,height,level);return null;}
 finally{
  if(bound){gl.bindFramebuffer(gl.READ_FRAMEBUFFER,oldFramebuffer);gl.bindTexture(gl.TEXTURE_2D,oldTexture);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,oldPack);gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER,oldUnpack);params.forEach((p,i)=>gl.pixelStorei(p,values[i]));}
  gl.deleteFramebuffer(framebuffer);if(!success)texture.dispose();
 }
}
// Research-only explicit-gradient path; NOT installed in the live renderer.
// Preserve the original map shader for L0. For a certified native mip tail,
// compensate NPOT level dimensions in both derivatives. The UV, sRGB sample,
// alpha test, artwork adjustment, fog and material parameters are unchanged.
export function installNativeMipMaterial(material,gradient){
 if(!material?.userData?.flatArtwork||material.userData.nativeMipGradient)return;
 material.userData.nativeMipGradient=gradient;
 const old=material.onBeforeCompile;
 material.onBeforeCompile=function(shader,...args){
  old?.call(this,shader,...args);
  shader.uniforms.artNativeMipGradient=gradient;
  shader.fragmentShader='uniform vec3 artNativeMipGradient;\n'+shader.fragmentShader;
  const original=THREE.ShaderChunk.map_fragment;
  const map=original.replace('texture2D( map, vMapUv )','( artNativeMipGradient.z > 0.5 ? textureGrad( map, vMapUv, dFdx( vMapUv ) * artNativeMipGradient.xy, dFdy( vMapUv ) * artNativeMipGradient.xy ) : texture2D( map, vMapUv ) )');
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',map);
 };
 material.customProgramCacheKey=()=> 'temple-art-adjust-v1-mip-tail';
 material.needsUpdate=true;
}

// Certify the exact GPU copy implementation on this renderer, using a tiny
// synthetic sRGB texture including all four channels. Never depend on an
// engine-name heuristic. The original readback path remains the fallback.
const nativeCopySupport=new WeakMap();
export function clearNativeMipCopyProbe(renderer){nativeCopySupport.delete(renderer);anisotropicMipSupport.delete(renderer);}
export function canCopyNativeMip(renderer){
 if(nativeCopySupport.has(renderer))return nativeCopySupport.get(renderer);
 const gl=renderer.getContext();let original,tail,ok=false;
 try{
  if(!renderer.capabilities?.isWebGL2||gl.isContextLost()||gl.getError()!==gl.NO_ERROR)return false;
  const bytes=new Uint8Array(16*16*4);for(let i=0;i<bytes.length;i++)bytes[i]=(i*73+Math.floor(i/7)*19)&255;
  original=new THREE.DataTexture(bytes,16,16,THREE.RGBAFormat,THREE.UnsignedByteType);
  original.colorSpace=THREE.SRGBColorSpace;original.generateMipmaps=true;original.minFilter=THREE.LinearMipmapLinearFilter;original.magFilter=THREE.LinearFilter;original.needsUpdate=true;renderer.initTexture(original);
  tail=createNativeMipTail(renderer,original,16,16,2,{gpuCopy:true});
  if(!tail)return false;
  const a=captureNativeMipPages(gl,renderer.properties.get(original).__webglTexture,16,16,2),b=captureNativeMipPages(gl,renderer.properties.get(tail.texture).__webglTexture,4,4,0);
  ok=a.levels.length===b.levels.length&&a.levels.every((l,i)=>l.pages.every((p,j)=>{const x=unpackMipPage(p.encoded),y=unpackMipPage(b.levels[i].pages[j].encoded);return x.length===y.length&&x.every((v,k)=>v===y[k]);}));
  return ok;
 }catch{return false;}
 finally{tail?.texture.dispose();original?.dispose();nativeCopySupport.set(renderer,ok);globalThis.templeIphoneDiag?.mark('image-native-mip-copy-probe',Number(ok));}
}
export function copyNativeMipTail(renderer,original,width,height,level){
 if(canCopyNativeMip(renderer)){const tail=createNativeMipTail(renderer,original,width,height,level,{gpuCopy:true});if(tail)return tail;nativeCopySupport.set(renderer,false);}
 return createNativeMipTail(renderer,original,width,height,level);
}

// Research only. Affine parity alone did not certify perspective sampling:
// Chromium produced 39 unequal channels in the actual artwork render.
// Never enable the experimental anisotropic route in production.
export function probeNativeAnisotropicMip(renderer){
 if(anisotropicMipSupport.has(renderer))return anisotropicMipSupport.get(renderer);
 const factor=Math.min(4,renderer.capabilities.getMaxAnisotropy?.()||0);
 if(factor<=1)return factor;
 const gl=renderer.getContext();if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)return 0;
 let original,tail,target,geometry,material,result=0;const previous=renderer.getRenderTarget();
 try{
  const size=512,pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4;pixels[i]=(x*73+y*19+(x>>4)*29)&255;pixels[i+1]=(x^y)&255;pixels[i+2]=(x*13+y*31)&255;pixels[i+3]=(x*7+y*11)&255;}
  original=new THREE.DataTexture(pixels,size,size,THREE.RGBAFormat,THREE.UnsignedByteType);
  original.colorSpace=THREE.SRGBColorSpace;original.generateMipmaps=true;original.minFilter=THREE.LinearMipmapLinearFilter;original.magFilter=THREE.LinearFilter;original.anisotropy=factor;original.needsUpdate=true;renderer.initTexture(original);
  tail=createNativeMipTail(renderer,original,size,size,2,{gpuCopy:canCopyNativeMip(renderer),probeAnisotropy:true});if(!tail)return 0;
  target=new THREE.WebGLRenderTarget(32,32,{depthBuffer:false});geometry=new THREE.PlaneGeometry(2,2);
  material=new THREE.ShaderMaterial({uniforms:{map:{value:original},axes:{value:new THREE.Vector4()}},vertexShader:'varying vec2 probeUv; void main(){probeUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 probeUv; uniform sampler2D map; uniform vec4 axes; void main(){vec2 p=probeUv-.5;gl_FragColor=texture2D(map,vec2(.5)+vec2(dot(axes.xy,p),dot(axes.zw,p)));}',depthTest:false,depthWrite:false,toneMapped:false});
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,10),mesh=new THREE.Mesh(geometry,material);mesh.frustumCulled=false;scene.add(mesh);
  const a=new Uint8Array(4096),b=new Uint8Array(4096);renderer.setRenderTarget(target);
  const draw=(texture,out)=>{material.uniforms.map.value=texture;renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,32,32,out);};
  for(const scale of [2.15,2.83,4.25])for(const ratio of [1,2,4])for(const angle of [0,.31,1.13]){
   const c=Math.cos(angle),s=Math.sin(angle),u=scale,v=scale*ratio;
   material.uniforms.axes.value.set(u*c,-v*s,u*s,v*c);draw(original,a);draw(tail.texture,b);
   if(!a.some(x=>x!==0)||!a.every((x,i)=>x===b[i])||gl.getError()!==gl.NO_ERROR||gl.isContextLost())return 0;
  }
  result=factor;return result;
 }catch(error){console.warn('Native anisotropic mip probe unavailable',error);return 0;}
 finally{renderer.setRenderTarget(previous);material?.dispose();geometry?.dispose();target?.dispose();tail?.texture.dispose();original?.dispose();anisotropicMipSupport.set(renderer,result);globalThis.templeIphoneDiag?.mark('image-native-mip-anisotropy-probe',factor,result);}
}
