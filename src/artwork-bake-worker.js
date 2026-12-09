// Isolated uploader-only native mip candidate. Never used by world rendering.
// One <=256 KiB readback page, compressed exactly, with an encoded size cap.
import {BAKE_MAX,bakePageLayout,bakeHeader,bakePageHeader} from './shared/artwork-bake-format.js';
import {packMipPage} from './shared/native-mip-page-data.js';
import {staticJPEGKind} from './shared/static-artwork-jpeg.js';
async function still(blob){
 if(blob.type==='image/jpeg')return await staticJPEGKind(blob)===1;
 if(blob.type==='image/png'){
  let p=8;for(let i=0;p+12<=blob.size&&i<4096;i++){
   const b=new Uint8Array(await blob.slice(p,p+8).arrayBuffer()),n=new DataView(b.buffer).getUint32(0),tag=String.fromCharCode(...b.subarray(4));
   if(p+12+n>blob.size||['acTL','fcTL','fdAT'].includes(tag))return false;
   if(tag==='IEND')return n===0&&p+12===blob.size;p+=12+n;
  }
 }else if(blob.type==='image/webp'){
  let p=12;for(let i=0;p+8<=blob.size&&i<512;i++){
   const b=new Uint8Array(await blob.slice(p,p+9).arrayBuffer()),tag=String.fromCharCode(...b.subarray(0,4)),n=new DataView(b.buffer).getUint32(4,true),next=p+8+n+(n&1);
   if(next>blob.size||tag==='ANIM'||tag==='ANMF'||tag==='VP8X'&&(b[8]&2))return false;
   p=next;if(p===blob.size)return true;
  }
 }
 return false;
}
self.onmessage=async({data:{blob,hash}})=>{
 let bitmap,gl,texture,fbo;
 try{
  if(!await still(blob))throw Error('Unsupported or animated source');
  bitmap=await createImageBitmap(blob,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'default'});
  const w=bitmap.width,h=bitmap.height,pages=bakePageLayout(w,h);
  gl=new OffscreenCanvas(1,1).getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:false});
  if(!gl||w>gl.getParameter(gl.MAX_TEXTURE_SIZE)||h>gl.getParameter(gl.MAX_TEXTURE_SIZE))throw Error('Offline native bake unavailable');
  const check=()=>{if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('Offline native bake GL failure');};
  texture=gl.createTexture();fbo=gl.createFramebuffer();if(!texture||!fbo)throw Error('Offline native allocation failed');
  gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.pixelStorei(gl.PACK_ALIGNMENT,1);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);bitmap.close();bitmap=null;
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);check();
  const header=bakeHeader(w,h,hash),parts=[header];let total=header.length,level=-1;
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  for(const p of pages){
   if(level!==p.level){level=p.level;gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,level);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Offline mip incomplete');}
   const pixels=new Uint8Array(p.width*p.height*4);gl.readPixels(p.x,p.y,p.width,p.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);check();
   const {raw,bytes}=packMipPage(pixels);
   total+=5+bytes.length;if(total>BAKE_MAX)throw Error('Bake exceeds derivative quota');
   parts.push(bakePageHeader(raw,bytes.length),bytes);
  }
  self.postMessage({bake:new Blob(parts,{type:'application/octet-stream'}),width:w,height:h,pages:pages.length});
 }catch(error){self.postMessage({error:String(error.message||error)});}
 finally{bitmap?.close();if(gl){if(fbo)gl.deleteFramebuffer(fbo);if(texture)gl.deleteTexture(texture);gl.getExtension('WEBGL_lose_context')?.loseContext();}}
};
