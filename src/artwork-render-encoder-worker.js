// Dedicated, disposable upload-only worker. No encoder WASM in viewer memory.
let modulePromise;
self.onmessage=async({data:{blob,formatURL,encoderURL}})=>{
 let bitmap,encoder,file,canvas,maskCanvas;
 try{
  const {renderDimensions,packRenderAsset}=await import(formatURL);
  // The upload formats include PNG/WebP; animated variants must stay native.
  if(blob.type==='image/webp'){const b=new Uint8Array(await blob.slice(0,30).arrayBuffer());if(String.fromCharCode(...b.subarray(12,16))==='VP8X'&&(b[20]&2))throw Error('Animated WebP keeps original');}
  if(blob.type==='image/png'){for(let p=8,i=0;p+12<=blob.size&&i<512;i++){const b=new Uint8Array(await blob.slice(p,p+8).arrayBuffer()),n=new DataView(b.buffer).getUint32(0),tag=String.fromCharCode(...b.subarray(4));if(tag==='acTL'||tag==='fcTL')throw Error('APNG keeps original');if(tag==='IDAT')break;if(p+12+n>blob.size)throw Error('Invalid PNG');p+=n+12;}}
  importScripts(encoderURL);
  modulePromise??=BASIS({locateFile:name=>new URL(name,encoderURL).href}).then(m=>{m.initializeBasis();return m;});
  const m=await modulePromise;
  bitmap=await createImageBitmap(blob,{imageOrientation:'from-image',premultiplyAlpha:'none',colorSpaceConversion:'default'});
  const width=bitmap.width,height=bitmap.height,[w,h]=renderDimensions(width,height);
  // Same native 128x128 draw and alpha cutoff as the existing depth geometry.
  const mask=new Uint8Array(2048);
  if(blob.type==='image/jpeg')mask.fill(255);
  else{
   maskCanvas=new OffscreenCanvas(128,128);const mc=maskCanvas.getContext('2d',{willReadFrequently:true});
   mc.drawImage(bitmap,0,0,128,128);const pixels=mc.getImageData(0,0,128,128).data;
   for(let i=0;i<16384;i++)if(pixels[i*4+3]>9)mask[i>>3]|=1<<(i&7);
   maskCanvas.width=maskCanvas.height=0;
  }
  canvas=new OffscreenCanvas(w,h);const ctx=canvas.getContext('2d',{willReadFrequently:true,colorSpace:'srgb'});
  // Three compressed textures have flipY=false. Encode bottom-up rows to
  // match the established native TextureLoader orientation.
  ctx.setTransform(1,0,0,-1,0,h);ctx.drawImage(bitmap,0,0,w,h);
  bitmap.close();bitmap=null;
  const rgba=ctx.getImageData(0,0,w,h).data;canvas.width=canvas.height=0;
  encoder=new m.BasisEncoder();
  encoder.setCreateKTX2File(true);encoder.setUASTC(true);encoder.setPerceptual(true);encoder.setMipSRGB(true);
  encoder.setKTX2SRGBTransferFunc(true);encoder.setKTX2UASTCSupercompression(true);
  encoder.setMipGen(true);encoder.setMipSmallestDimension(1);encoder.setMipWrapping(false);encoder.setPackUASTCFlags(m.cPackUASTCLevelSlower??3);
  encoder.setRDOUASTC(false);encoder.setCheckForAlpha(true);
  if(!encoder.setSliceSourceImage(0,new Uint8Array(rgba.buffer,rgba.byteOffset,rgba.byteLength),w,h,false))throw Error('Basis source rejected');
  const out=new Uint8Array(Math.ceil(w*h*4/3)+65536),n=encoder.encode(out);
  encoder.delete();encoder=null;if(!n)throw Error('UASTC encode failed');
  const ktx=out.subarray(0,n);
  // Compare the transcoded base level against the actual encoding input.
  // High-contrast/alpha-sensitive art failing the conservative gate keeps its original.
  file=new m.KTX2File(ktx);
  if(!file.isValid()||!file.isUASTC()||!file.startTranscoding())throw Error('UASTC validation failed');
  const decoded=new Uint8Array(file.getImageTranscodedSizeInBytes(0,0,0,13));
  if(decoded.length!==rgba.length||!file.transcodeImage(decoded,0,0,0,13,0,-1,-1))throw Error('UASTC comparison failed');
  let error=0,count=0,alphaError=0,bad=0,edgeChanges=0;
  for(let i=0;i<rgba.length;i+=4){
   alphaError=Math.max(alphaError,Math.abs(rgba[i+3]-decoded[i+3]));if((rgba[i+3]>9)!==(decoded[i+3]>9))edgeChanges++;
   if(rgba[i+3]===0&&decoded[i+3]===0)continue;
   for(let c=0;c<3;c++){const delta=rgba[i+c]-decoded[i+c];error+=delta*delta;count++;if(Math.abs(delta)>24)bad++;}
  }
  const psnr=error?10*Math.log10(255*255*count/error):99;
  if(psnr<36||bad>count*.005||alphaError>12||edgeChanges)throw Error('Artwork did not pass UASTC quality gate');
  const result=packRenderAsset(width,height,mask,ktx);
  self.postMessage({bytes:result.buffer,psnr},[result.buffer]);
 }catch(error){self.postMessage({error:String(error?.message||error)});}
 finally{try{file?.close();file?.delete();encoder?.delete();bitmap?.close();if(canvas)canvas.width=canvas.height=0;if(maskCanvas)maskCanvas.width=maskCanvas.height=0;}catch{}}
};
