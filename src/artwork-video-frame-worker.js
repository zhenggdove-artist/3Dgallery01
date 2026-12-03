// Only the video frame crosses the worker boundary. No game state or renderer.
let canvas=null,ctx=null,row=null;
self.onmessage=({data:{id,source,width,height,retireScratch}})=>{
 if(retireScratch){if(canvas)canvas.width=canvas.height=0;canvas=ctx=row=null;return;}
 try{
  if(!canvas){canvas=new OffscreenCanvas(width,height);ctx=canvas.getContext('2d',{alpha:true,willReadFrequently:true});}
  if(!ctx)throw Error('Offscreen video frame extraction unavailable');
  // Keep the shared backing store if it already fits this native frame.
  if(canvas.width<width||canvas.height<height){
   const w=Math.max(canvas.width,width),h=Math.max(canvas.height,height);
   // Bound extra scratch to 25% of the larger native frame. Avoid alternating
   // reallocations for fitting mixed sizes without retaining huge surfaces.
   const fit=w*h<=1.25*Math.max(width*height,canvas.width*canvas.height);
   canvas.width=0;canvas.height=fit?h:height;canvas.width=fit?w:width;
  }
  ctx.globalCompositeOperation='copy';ctx.drawImage(source,0,0,width,height);
  // Release the transferable native frame before allocating the full RGBA readback.
  source?.close?.();source=null;
  const pixels=ctx.getImageData(0,0,width,height).data,stride=width*4;
  if(!row||row.length!==stride)row=new Uint8Array(stride);
  // DataTexture flipY is false: keep the same UV orientation as CanvasTexture.
  for(let y=0;y<Math.floor(height/2);y++){const a=y*stride,b=(height-1-y)*stride;row.set(pixels.subarray(a,a+stride));pixels.copyWithin(a,b,b+stride);pixels.set(row,b);}
  self.postMessage({id,pixels:pixels.buffer},[pixels.buffer]);
 }catch(error){self.postMessage({id,error:String(error.message||error)});}
 finally{source?.close?.();}
};
