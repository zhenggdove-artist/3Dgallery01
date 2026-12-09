import test from 'node:test';
import assert from 'node:assert/strict';
import {mipPageLayout,packMipPage,unpackMipPage} from '../src/artwork-native-mip-pages.js';
test('V325 mip pages cover odd dimensions exactly, including NPOT tail and edge pages',()=>{
 const levels=mipPageLayout(3947,2219,2,128);
 assert.deepEqual(levels.slice(0,3).map(l=>[l.level,l.width,l.height]),[[2,986,554],[3,493,277],[4,246,138]]);
 assert.deepEqual(levels.at(-1).pages,[{x:0,y:0,width:1,height:1}]);
 for(const l of levels){assert.equal(l.pages.reduce((n,p)=>n+p.width*p.height,0),l.width*l.height);const seen=new Uint8Array(l.width*l.height);
 for(const p of l.pages)for(let y=p.y;y<p.y+p.height;y++)for(let x=p.x;x<p.x+p.width;x++){assert.ok(!seen[y*l.width+x]);seen[y*l.width+x]=1;}}
 assert.throws(()=>mipPageLayout(2,2,4));assert.throws(()=>mipPageLayout(0,1));assert.throws(()=>mipPageLayout(2,2,0,0));
});
test('V325 page compression preserves all four bytes and falls back to raw incompressible pages',()=>{
 for(const data of [new Uint8Array(128*128*4).fill(193),Uint8Array.from({length:4},(_,i)=>i*61)]){
 const packed=packMipPage(data);assert.deepEqual(unpackMipPage(packed),data);assert.ok(packed.bytes.length<=data.length);}
 assert.throws(()=>unpackMipPage({raw:true,bytes:new Uint8Array(4),length:8}));
});
