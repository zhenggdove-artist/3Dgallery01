import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {initializeArtMedia,uploadArtworkRender,getArtworkRender,deleteArtMedia,artworkRenderInfo} from '../cloudflare/art-media.js';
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
  const db=new DatabaseSync(':memory:'),sql={exec(q,...args){return {toArray:()=>db.prepare(q).all(...args)};}};
  // initializeArtMedia uses exec for DDL immediately, just like Durable Objects.
  sql.exec=(q,...args)=>{const rows=db.prepare(q).all(...args);return {toArray:()=>rows};};
  try{
   initializeArtMedia(sql);for(const [id,owner] of [['a','owner'],['b','owner'],['c','other']]){sql.exec('INSERT INTO art_media VALUES(?,?,?,?,?)',id,owner,'image/png',100,1);sql.exec('INSERT INTO art_media_links VALUES(?,?)',id,'image/png:fixture');}
   const room={sql,world:()=>({profiles:{owner:{},other:{}}}),consumeRate:()=>true,ctx:{storage:{transactionSync:fn=>fn()}}};const req=()=>new Request('https://test/render',{method:'POST',body:bytes});
   assert.equal((await uploadArtworkRender(req(),{profile_key:'other'},room,'a')).status,403);
   assert.equal((await uploadArtworkRender(req(),{profile_key:'owner'},room,'a')).status,200);assert.equal(artworkRenderInfo(sql,'a').renderHash,artworkRenderInfo(sql,'b').renderHash);assert.equal(artworkRenderInfo(sql,'c').renderV1,undefined);
   assert.deepEqual(new Uint8Array(await getArtworkRender(sql,'b',new Request('https://test/render')).arrayBuffer()),bytes);
   deleteArtMedia(sql,'a');assert.equal(getArtworkRender(sql,'b',new Request('https://test/render',{method:'HEAD'})).status,200);deleteArtMedia(sql,'b');assert.equal(getArtworkRender(sql,'b',new Request('https://test/render')).status,404);assert.equal(sql.exec('SELECT COUNT(*) AS n FROM art_render_v1').toArray()[0].n,0);
  }finally{db.close();}
 }finally{file?.close();file?.delete();encoder?.delete();rmSync(dir,{recursive:true,force:true});}
});
