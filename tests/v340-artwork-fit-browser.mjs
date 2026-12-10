import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const engine=process.argv[2]==='webkit'?webkit:chromium;
const browser=await engine.launch(engine===chromium?{channel:'chrome',headless:true}:{headless:true});
try{
 const page=await browser.newPage();await page.goto('http://127.0.0.1:8000');
 const result=await page.evaluate(async()=>{
  const {fitStaticArtwork}=await import('/src/artwork-upload.js');
  const {prepareArtwork}=await import('/src/artwork-upload.js');
  const canvas=document.createElement('canvas');canvas.width=5000;canvas.height=1000;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#ff0077';ctx.fillRect(0,0,2500,1000);
  const png=await new Promise(r=>canvas.toBlob(r,'image/png'));
  canvas.width=canvas.height=0;
  const file=new File([png],'wide.png',{type:'image/png'});
  const fitted=await prepareArtwork([file],{maxBytes:8*1024*1024});
  const bitmap=await createImageBitmap(fitted.blob);
  const probe=document.createElement('canvas');probe.width=2;probe.height=1;
  const p=probe.getContext('2d');p.drawImage(bitmap,0,0,2,1);
  const alpha=[p.getImageData(0,0,2,1).data[3],p.getImageData(0,0,2,1).data[7]];
  const out={width:bitmap.width,height:bitmap.height,alpha,lodWidth:fitted.lod?.width,lodHeight:fitted.lod?.height,size:fitted.blob.size};bitmap.close();
  const tiny=document.createElement('canvas');tiny.width=16;tiny.height=16;
  const small=await new Promise(r=>tiny.toBlob(r,'image/png'));
  out.same=await fitStaticArtwork(small,'image/png',8388608)===small;
  // A valid within-dimension, high-entropy PNG must be fitted by bytes too.
  const noisy=document.createElement('canvas');noisy.width=512;noisy.height=256;
  const n=noisy.getContext('2d'),pixels=n.createImageData(512,256);let seed=123456;
  for(let i=0;i<pixels.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;pixels.data[i]=seed>>>24;pixels.data[i+1]=(seed>>>16)&255;pixels.data[i+2]=(seed>>>8)&255;pixels.data[i+3]=255;}
  n.putImageData(pixels,0,0);
  const raw=await new Promise(r=>noisy.toBlob(r,'image/png'));noisy.width=noisy.height=0;
  const compressed=await prepareArtwork([new File([raw],'noisy.png',{type:'image/png'})],{maxBytes:32768});
  const decoded=await createImageBitmap(compressed.blob);
  out.byteFit={before:raw.size,after:compressed.blob.size,ratio:decoded.width/decoded.height};decoded.close();
  return out;
 });
 assert.ok(result.width<=4096&&result.height<=4096);assert.ok(Math.abs(result.width/result.height-5)<.02);assert.ok(result.alpha[0]>240&&result.alpha[1]<10);assert.equal(result.lodWidth,result.width);assert.equal(result.lodHeight,result.height);assert.ok(result.size<=8388608);assert.equal(result.same,true);assert.ok(result.byteFit.before>32768&&result.byteFit.after<=32768);assert.ok(Math.abs(result.byteFit.ratio-2)<.03);
 console.log('V340 artwork fit PASS',result);
}finally{await browser.close();}
