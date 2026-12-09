// V325 experimental exact native mip-page archive. Not imported by the live
// renderer: hardware sampling parity and safe demand bounds must be verified
// before any artwork material can use this path. No resampling or lossy codec.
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
