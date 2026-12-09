import {deflateSync,inflateSync} from '../../vendor/three/examples/jsm/libs/fflate.module.js';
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
