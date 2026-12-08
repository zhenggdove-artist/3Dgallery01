import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {packRenderAsset,inspectRenderAsset,RENDER_HEADER} from '../src/shared/artwork-render-format.js';
test('official vendored encoder really creates mipmapped sRGB UASTC, and the envelope validates it',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'ggtemple-basis-'));
 let encoder,file;
 try{
  const path=join(dir,'basis.cjs');writeFileSync(path,readFileSync(new URL('../vendor/basis-encoder/basis_encoder.js',import.meta.url)));
  const BASIS=createRequire(import.meta.url)(path),wasmBinary=readFileSync(new URL('../vendor/basis-encoder/basis_encoder.wasm',import.meta.url)),m=await BASIS({wasmBinary});m.initializeBasis();
  const w=16,h=12,pixels=new Uint8Array(w*h*4);
  for(let i=0;i<pixels.length;i+=4){pixels[i]=128;pixels[i+1]=64;pixels[i+2]=32;pixels[i+3]=255;}
  encoder=new m.BasisEncoder();encoder.setCreateKTX2File(true);encoder.setUASTC(true);encoder.setPerceptual(true);encoder.setMipSRGB(true);encoder.setKTX2SRGBTransferFunc(true);encoder.setKTX2UASTCSupercompression(true);encoder.setMipGen(true);encoder.setMipSmallestDimension(1);encoder.setMipWrapping(false);encoder.setPackUASTCFlags(m.cPackUASTCLevelSlower??3);encoder.setRDOUASTC(false);encoder.setCheckForAlpha(true);
  assert.ok(encoder.setSliceSourceImage(0,pixels,w,h,false));const buffer=new Uint8Array(65536),n=encoder.encode(buffer);assert.ok(n>0);const mask=new Uint8Array(2048).fill(255);
  const bytes=packRenderAsset(15,11,mask,buffer.subarray(0,n)),meta=inspectRenderAsset(bytes);
  assert.equal(meta.width,15);assert.equal(meta.height,11);assert.equal(meta.textureWidth,w);assert.equal(meta.textureHeight,h);
  file=new m.KTX2File(bytes.subarray(RENDER_HEADER));assert.ok(file.isValid());assert.ok(file.isUASTC());assert.ok(file.startTranscoding());
  const decoded=new Uint8Array(file.getImageTranscodedSizeInBytes(0,0,0,13));assert.ok(file.transcodeImage(decoded,0,0,0,13,0,-1,-1));assert.equal(decoded.length,pixels.length);
  assert.ok(Math.abs(decoded[0]-128)<=5);assert.equal(decoded[3],255);
 }finally{file?.close();file?.delete();encoder?.delete();rmSync(dir,{recursive:true,force:true});}
});
