// iPadOS can report a desktop Mac user agent. Keep the existing desktop
// texture route elsewhere; on Apple touch devices retain actual RGBA bytes
// rather than depending on a live Canvas2D backing store for future uploads.
export function useStablePaintPixels(nav=globalThis.navigator){
 return !!nav&&(/iPad|iPhone|iPod/i.test(nav.userAgent||'')||(/Mac/i.test(nav.platform||'')&&nav.maxTouchPoints>1));
}
export function rgbaTexture(T,pixels,width,height){
 const texture=new T.DataTexture(pixels,width,height,T.RGBAFormat,T.UnsignedByteType);
 texture.colorSpace=T.SRGBColorSpace;texture.flipY=false;texture.needsUpdate=true;
 return texture;
}
export function copyFlippedRows(source,width,height,destination,destWidth=width,x=0,y=0){
 const stride=width*4;
 for(let row=0;row<height;row++)destination.set(source.subarray(row*stride,(row+1)*stride),((y+height-1-row)*destWidth+x)*4);
}
// Immutable outfit pixels keep identical dimensions, alpha, wrapping,
// sRGB sampling, linear filtering and mipmaps; no canvas is needed after
// the snapshot. Fall back to the original source if readback fails.
export function staticPaintTexture(T,canvas,stable=useStablePaintPixels()){
 if(!stable||!T.MathUtils.isPowerOfTwo(canvas.width)||!T.MathUtils.isPowerOfTwo(canvas.height))return new T.CanvasTexture(canvas);
 try{
  const {width,height}=canvas,ctx=canvas.getContext('2d');
  const source=ctx.getImageData(0,0,width,height).data,pixels=new Uint8Array(source.length);
  if(!source.some((v,i)=>i%4===3&&v!==0))return new T.CanvasTexture(canvas);
  copyFlippedRows(source,width,height,pixels);
  const texture=rgbaTexture(T,pixels,width,height);
  texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
  canvas.width=canvas.height=0;
  return texture;
 }catch{return new T.CanvasTexture(canvas);}
}
// Render the original atlas in narrow horizontal bands with one guard row
// above and below. This preserves cross-tile antialiasing and draw order,
// without retaining a huge live Canvas2D surface on iPad.
export function paintAtlasBands(T,columns,rows,tile,count,draw,bandRows=4){
 const width=columns*tile,height=rows*tile,pixels=new Uint8Array(width*height*4);
 const canvas=document.createElement('canvas');canvas.width=width;
 try{
  for(let first=0;first<rows;first+=bandRows){
   const end=Math.min(rows,first+bandRows),from=Math.max(0,first-1),to=Math.min(rows,end+1);
   canvas.height=(to-from)*tile;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Sign atlas band unavailable');
   for(let i=from*columns;i<Math.min(count,to*columns);i++)draw(ctx,i,i%columns*tile,(Math.floor(i/columns)-from)*tile);
   const band=ctx.getImageData(0,(first-from)*tile,width,(end-first)*tile);
   // Every populated sign has an opaque background. Do not upload an
   // empty backing store as if it contained valid artwork.
   for(let i=first*columns;i<Math.min(count,end*columns);i++){
    const x=i%columns*tile+Math.floor(tile/2),y=(Math.floor(i/columns)-first)*tile+Math.floor(tile/2);
    if(band.data[(y*width+x)*4+3]!==255)throw Error('Sign atlas band lost its pixels');
   }
   copyFlippedRows(band.data,width,band.height,pixels,width,0,height-end*tile);
  }
  const texture=rgbaTexture(T,pixels,width,height);
  texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
  return texture;
 }finally{canvas.width=canvas.height=0;}
}
export function fillPaintTile(pixels,stride,x,y,tile,hex){
 const color=parseInt(hex.slice(1),16);
 for(let row=y;row<y+tile;row++)for(let col=x;col<x+tile;col++){
  const at=(row*stride+col)*4;pixels[at]=color>>16;pixels[at+1]=color>>8&255;pixels[at+2]=color&255;pixels[at+3]=255;
 }
}

// Wall and disc graffiti share a CPU raster workspace per existing resolution.
// No persistent Canvas2D backing store per mural. Retained GPU sources are
// independent RGBA bytes, and cold murals can be replayed from their strokes.
const decalWork=new Map();
function decalContext(size){
 let entry=decalWork.get(size);
 if(entry&&!entry.ctx.isContextLost?.())return entry.ctx;
 if(entry){entry.canvas.width=entry.canvas.height=0;decalWork.delete(size);}
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(!ctx||ctx.isContextLost?.()){canvas.width=canvas.height=0;return null;}
 decalWork.set(size,{canvas,ctx});return ctx;
}
export class DecalPaintRaster{
 constructor(T,size,anisotropy=1){
  this.size=size;this.texture=new T.DataTexture(null,size,size,T.RGBAFormat,T.UnsignedByteType);
  this.texture.colorSpace=T.SRGBColorSpace;this.texture.flipY=false;
  this.texture.generateMipmaps=true;this.texture.minFilter=T.LinearMipmapLinearFilter;this.texture.magFilter=T.LinearFilter;this.texture.anisotropy=anisotropy;
  this.dirty=true;this.ready=false;this.retryAt=0;
 }
 invalidate(){this.dirty=true;}
 render(paint,now=performance.now()){
  if(!this.dirty)return this.ready;
  if(now<this.retryAt)return this.ready;
  let ctx;
  try{
   ctx=decalContext(this.size);if(!ctx)throw Error('Graffiti raster unavailable');
   ctx.clearRect(0,0,this.size,this.size);
   paint(ctx);
   if(ctx.isContextLost?.())throw Error('Graffiti raster context lost');
   const source=ctx.getImageData(0,0,this.size,this.size).data;
   if(ctx.isContextLost?.()||source.length!==this.size*this.size*4)throw Error('Graffiti raster readback unavailable');
   const pixels=this.texture.image.data||new Uint8Array(source.length);
   copyFlippedRows(source,this.size,this.size,pixels);
   this.texture.image.data=pixels;this.texture.needsUpdate=true;
   this.ready=true;this.dirty=false;this.retryAt=0;
  }catch{
   // Do not replace a good texture with a blank or incomplete upload.
   // Reset a failed workspace and retry on the next eligible visibility pass.
   const entry=decalWork.get(this.size);
   if(entry){entry.canvas.width=entry.canvas.height=0;decalWork.delete(this.size);}
   this.retryAt=now+250;
  }
  return this.ready;
 }
 release(){this.texture.dispose();this.texture.image.data=null;this.ready=false;this.dirty=true;this.retryAt=0;}
}

// Immutable labels use one CPU pixel source instead of a permanent native
// Canvas2D surface per sprite. NPOT dimensions and transparent pixels remain
// exactly as authored. Only the original CanvasTexture sampling options are
// copied; callers continue to configure their own filters and mipmaps.
export function snapshotLabelTexture(T,canvas,stable=useStablePaintPixels()){
 const fallback=()=>new T.CanvasTexture(canvas);
 if(!stable)return fallback();
 try{
  const width=canvas.width,height=canvas.height,ctx=canvas.getContext('2d');
  if(!ctx||ctx.isContextLost?.())return fallback();
  const image=ctx.getImageData(0,0,width,height);
  if(ctx.isContextLost?.()||image.data.length!==width*height*4)return fallback();
  const pixels=new Uint8Array(image.data.length);
  copyFlippedRows(image.data,width,height,pixels);
  const texture=rgbaTexture(T,pixels,width,height);
  // CanvasTexture inherits ordinary Texture defaults.
  texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
  canvas.width=canvas.height=0;
  return texture;
 }catch{return fallback();}
}

// Exact native RGBA run encoding for cold immutable labels. If runs cannot
// reduce storage by at least half, retain the original pixels instead.
export function packColdLabelPixels(pixels){
 if(!(pixels instanceof Uint8Array||pixels instanceof Uint8ClampedArray)||pixels.byteOffset%4||pixels.byteLength%4||!pixels.byteLength)return null;
 const words=new Uint32Array(pixels.buffer,pixels.byteOffset,pixels.byteLength/4);
 let runs=1;const maxRuns=Math.floor(words.length/4);
 for(let i=1;i<words.length;i++)if(words[i]!==words[i-1]&&++runs>maxRuns)return null;
 if(runs>maxRuns)return null;
 const packed=new Uint32Array(runs*2);let start=0,k=0;
 for(let i=1;i<=words.length;i++)if(i===words.length||words[i]!==words[start]){packed[k++]=i-start;packed[k++]=words[start];start=i;}
 return packed;
}
export function unpackColdLabelPixels(packed,byteLength){
 const result=new Uint8Array(byteLength),words=new Uint32Array(result.buffer);let offset=0;
 for(let i=0;i<packed.length;i+=2){const end=offset+packed[i];words.fill(packed[i+1],offset,end);offset=end;}
 if(offset!==words.length)throw Error('Invalid cold label pixels');return result;
}

// Both BAG and the world use the same immutable media. A successful load event
// does not ensure that WebKit actually supplied pixels to the destination.
export function readGuardImage(url,draw,done){
 const image=new Image();
 image.crossOrigin='anonymous';image.decoding='async';
 let retried=false;
 function clear(){image.onload=image.onerror=null;}
 function fail(){
  if(!retried){
   retried=true;
   globalThis.templeIphoneDiag?.mark('guard-image-retry');
   image.src=url+'?recall=1';return;
  }
  clear();globalThis.templeIphoneDiag?.mark('guard-image-failed');
  done(false);
 }
 image.onerror=fail;
 image.onload=()=>{
  if(image.naturalWidth!==1024||image.naturalHeight!==512)return fail();
  let painted=false;
  try{painted=draw(image);}catch(error){console.warn('Guard image decode',error.message);}
  if(!painted)return fail();
  clear();
  if(retried)globalThis.templeIphoneDiag?.mark('guard-image-restored');
  done(true);
 };
 image.src=url;
 return image;
}
