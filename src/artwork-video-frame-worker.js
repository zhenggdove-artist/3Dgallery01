// Only the video frame crosses the worker boundary. No game state or renderer.
let canvas=null,ctx=null;
self.onmessage=({data:{id,source,width,height,retireScratch}})=>{
 if(retireScratch){if(canvas)canvas.width=canvas.height=0;canvas=ctx=null;return;}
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
  // Reflect during the existing native canvas draw, not in a separate CPU pixel pass.
  ctx.globalCompositeOperation='copy';ctx.setTransform(1,0,0,-1,0,height);ctx.drawImage(source,0,0,width,height);
  // Release the transferable native frame before allocating the full RGBA readback.
  source?.close?.();source=null;
  // DataTexture flipY remains false; readback already has the expected row order.
  const pixels=ctx.getImageData(0,0,width,height).data;
  self.postMessage({id,pixels:pixels.buffer},[pixels.buffer]);
 }catch(error){self.postMessage({id,error:String(error.message||error)});}
 finally{source?.close?.();}
};
