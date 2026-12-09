// Research-only bounded page archive: original hardware-generated mip bytes,
// not a lossy codec or substitute sampler. No production caller until the
// full world tests show a benefit. One page is held across each async write.
import * as T from 'three';
import {mipPageLayout,packMipPage,unpackMipPage} from '../../src/artwork-native-mip-pages.js';
function withPixels(gl,pack,work){
 const names=pack?['PACK_ALIGNMENT','PACK_ROW_LENGTH','PACK_SKIP_PIXELS','PACK_SKIP_ROWS']:['UNPACK_ALIGNMENT','UNPACK_ROW_LENGTH','UNPACK_SKIP_PIXELS','UNPACK_SKIP_ROWS','UNPACK_FLIP_Y_WEBGL','UNPACK_PREMULTIPLY_ALPHA_WEBGL','UNPACK_COLORSPACE_CONVERSION_WEBGL'];
 const params=names.map(n=>gl[n]),values=params.map(p=>gl.getParameter(p)),bufferTarget=pack?gl.PIXEL_PACK_BUFFER:gl.PIXEL_UNPACK_BUFFER,oldBuffer=gl.getParameter(pack?gl.PIXEL_PACK_BUFFER_BINDING:gl.PIXEL_UNPACK_BUFFER_BINDING);
 try{gl.bindBuffer(bufferTarget,null);params.forEach((p,i)=>gl.pixelStorei(p,i===0?1:i>=4&&i<=5?false:i===6?gl.NONE:0));return work();}
 finally{gl.bindBuffer(bufferTarget,oldBuffer);params.forEach((p,i)=>gl.pixelStorei(p,values[i]));}
}
const healthy=gl=>{if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('Native page GL state invalid');};
export async function archiveNativeFullChain(renderer,texture,width,height,store,{valid=()=>true}={}){
 const gl=renderer.getContext(),source=renderer.properties.get(texture).__webglTexture;
 if(!renderer.capabilities.isWebGL2||!source)throw Error('Native page source unavailable');
 const levels=mipPageLayout(width,height,0,256),fbo=gl.createFramebuffer();if(!fbo)throw Error('Native page framebuffer unavailable');
 let pages=0,rawBytes=0,storedBytes=0,maxPage=0;
 try{
  for(const l of levels)for(const p of l.pages){
   if(!valid())throw Error('Native page archive invalidated');healthy(gl);
   const data=new Uint8Array(p.width*p.height*4),old=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
   try{gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.READ_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,source,l.level);
    if(gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Native page framebuffer incomplete');
    withPixels(gl,true,()=>gl.readPixels(p.x,p.y,p.width,p.height,gl.RGBA,gl.UNSIGNED_BYTE,data));healthy(gl);
   }finally{gl.bindFramebuffer(gl.READ_FRAMEBUFFER,old);}
   const encoded=packMipPage(data);await store.put(pages,encoded);pages++;rawBytes+=data.byteLength;storedBytes+=encoded.bytes.byteLength;maxPage=Math.max(maxPage,data.byteLength);
  }
  return {width,height,levels,pages,rawBytes,storedBytes,maxPage};
 }finally{gl.deleteFramebuffer(fbo);}
}
export async function restoreNativeFullChain(renderer,original,archive,store,{valid=()=>true,wait=async()=>true}={}){
 const gl=renderer.getContext(),texture=new T.FramebufferTexture(archive.width,archive.height);
 // Preserve original hardware implicit sampling, including NPOT dimensions,
 // original anisotropy, color space and all native mip levels.
 texture.colorSpace=original.colorSpace;texture.format=original.format;texture.type=original.type;texture.internalFormat=original.internalFormat;
 texture.minFilter=original.minFilter;texture.magFilter=original.magFilter;texture.wrapS=original.wrapS;texture.wrapT=original.wrapT;texture.anisotropy=original.anisotropy;texture.generateMipmaps=false;
 texture.offset.copy(original.offset);texture.repeat.copy(original.repeat);texture.center.copy(original.center);texture.rotation=original.rotation;texture.matrixAutoUpdate=original.matrixAutoUpdate;texture.matrix.copy(original.matrix);
 try{
  healthy(gl);renderer.initTexture(texture);healthy(gl);
  const handle=renderer.properties.get(texture).__webglTexture;if(!handle)throw Error('Native page destination unavailable');
  let page=0,maxPage=0;
  for(const l of archive.levels)for(const p of l.pages){
   if(!valid())throw Error('Native page restore invalidated');
   const encoded=await store.get(page++);if(!encoded||!valid())throw Error('Native page archive incomplete');
   const data=unpackMipPage(encoded);if(data.length!==p.width*p.height*4)throw Error('Native page byte count changed');maxPage=Math.max(maxPage,data.byteLength);
   const old=gl.getParameter(gl.TEXTURE_BINDING_2D);
   try{gl.bindTexture(gl.TEXTURE_2D,handle);withPixels(gl,false,()=>gl.texSubImage2D(gl.TEXTURE_2D,l.level,p.x,p.y,p.width,p.height,gl.RGBA,gl.UNSIGNED_BYTE,data));healthy(gl);}
   finally{gl.bindTexture(gl.TEXTURE_2D,old);}
  }
  if(page!==archive.pages||!await wait(renderer)||!valid())throw Error('Native page completion unconfirmed');
  healthy(gl);return {texture,maxPage,pages:page};
 }catch(error){texture.dispose();throw error;}
}
