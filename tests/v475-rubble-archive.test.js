import test from 'node:test';
import assert from 'node:assert/strict';
import {CITY_LOTS} from '../src/shared/city-layout.js';
import {buildBrokenStructure,packStaticRubblePiece,packedRubbleMaterial} from '../src/city-ruins-vfx.js';
import {archiveLazyStaticRubbleAttribute,staticAttributeArchiveInfo} from '../src/static-texture-archive.js';
test('packed rubble exact immutable attributes survive upload, disposal/reupload, accounting and explicit replacement',()=>{
 const material=packedRubbleMaterial();
 let total=0,savings=0;
 for(let i=0;i<12;i++){
  const root=buildBrokenStructure(CITY_LOTS[i],i%9,4,3,2,'#b3b4b5');
  const {mesh,bytes}=packStaticRubblePiece(root,material),geometry=mesh.geometry;
  total+=bytes;
  const attrs=geometry.attributes;
  for(const key of ['normal','color','rubbleLocal','rubbleSurface']){
   const attr=attrs[key],raw=attr.array.slice();
   let uploads=0;
   const before=()=>uploads++;
   attr.onUploadCallback=before;
   const saved=archiveLazyStaticRubbleAttribute(attr);
   savings+=saved;
   if(!saved)continue;
   assert.equal(staticAttributeArchiveInfo(attr).bytes,raw.byteLength-saved);
   const originalVersion=attr.version;
   for(let round=0;round<3;round++){
    assert.equal(staticAttributeArchiveInfo(attr).bytes,raw.byteLength-saved);
    const buffer=attr.array;
    assert.deepEqual(new Uint8Array(buffer.buffer),new Uint8Array(raw.buffer));
    assert.equal(staticAttributeArchiveInfo(attr).bytes,raw.byteLength*2-saved);
    attr.onUploadCallback();
    geometry.dispose();
    assert.equal(geometry.attributes[key],attr);
    assert.equal(attr.version,originalVersion);
   }
   assert.equal(uploads,3);
   assert.equal(archiveLazyStaticRubbleAttribute(attr),0);
   attr.array=raw;
   assert.equal(staticAttributeArchiveInfo(attr),null);
   assert.equal(attr.onUploadCallback,before);
   assert.equal(attr.array,raw);
  }
  assert.equal(staticAttributeArchiveInfo(attrs.position),null);
  assert.equal(staticAttributeArchiveInfo(geometry.index),null);
 }
 material.dispose();
 assert.ok(savings/total>.5,`actual packed piece savings ${savings}/${total}`);
});

test('real Three r160 WebGLAttributes upload and buffer retirement restore exact bytes without retaining decoded backing',async()=>{
 const {WebGLAttributes}=await import('three/src/renderers/webgl/WebGLAttributes.js');
 const material=packedRubbleMaterial(),root=buildBrokenStructure(CITY_LOTS[0],0,4,3,2,'#b3b4b5');
 const {mesh}=packStaticRubblePiece(root,material),attr=mesh.geometry.attributes.rubbleLocal,raw=attr.array.slice(),uploads=[];
 const gl={FLOAT:0x1406,ARRAY_BUFFER:0x8892,createBuffer:()=>({}),bindBuffer(){},bufferData(_target,array){uploads.push(array.slice());},deleteBuffer(){}};
 const rendererAttributes=WebGLAttributes(gl,{isWebGL2:true});
 const saved=archiveLazyStaticRubbleAttribute(attr);assert.ok(saved>0);
 for(let i=0;i<3;i++){
  rendererAttributes.update(attr,gl.ARRAY_BUFFER);
  assert.deepEqual(new Uint8Array(uploads[i].buffer),new Uint8Array(raw.buffer));
  assert.equal(staticAttributeArchiveInfo(attr).bytes,raw.byteLength-saved);
  rendererAttributes.remove(attr);
 }
 mesh.geometry.dispose();material.dispose();
});
