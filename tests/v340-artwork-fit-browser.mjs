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
  return out;
 });
 assert.ok(result.width<=4096&&result.height<=4096);assert.ok(Math.abs(result.width/result.height-5)<.02);assert.ok(result.alpha[0]>240&&result.alpha[1]<10);assert.equal(result.lodWidth,result.width);assert.equal(result.lodHeight,result.height);assert.ok(result.size<=8388608);assert.equal(result.same,true);
 console.log('V340 artwork fit PASS',result);
}finally{await browser.close();}
