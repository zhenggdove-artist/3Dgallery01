import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {addArtworkDepth,forEachMaskEdge} from '../src/artwork-surface.js';
import {losslessPNG} from '../src/artwork-png-lossless.js';
import {deflateSync,inflateSync} from 'node:zlib';
test('opaque JPEG produces exactly the old full-alpha mask geometry without a canvas',()=>{
 const root=new THREE.Group(),texture=new THREE.Texture();
 root.userData.record={type:'image',mime:'image/jpeg'};
 root.add(new THREE.Mesh(new THREE.PlaneGeometry(3,2),new THREE.MeshStandardMaterial({map:texture})));
 const expected=[],size=128,w=3,h=2;
 forEachMaskEdge(size,(x,y)=>x>=0&&y>=0&&x<size&&y<size,(x1,y1,x2,y2)=>{
  const a=[(x1/size-.5)*w,(.5-y1/size)*h],b=[(x2/size-.5)*w,(.5-y2/size)*h];
  for(const [p,z] of [[a,-.5],[b,-.5],[b,.5],[a,-.5],[b,.5],[a,.5]])expected.push(p[0],p[1],z);
 });
 addArtworkDepth(root,texture,w,h);
 assert.deepEqual(root.userData.depthParts.side.geometry.getAttribute('position').array,new Float32Array(expected));
});
test('PNG recompression reuses validated bytes and preserves exact decompressed scanlines',async()=>{
 const raw=Buffer.alloc(1024,7),encoded=deflateSync(raw,{level:0}),chunk=Buffer.alloc(encoded.length+12);
 chunk.writeUInt32BE(encoded.length);chunk.write('IDAT',4);encoded.copy(chunk,8);
 const prefix=Buffer.from([137,80,78,71,13,10,26,10]),bytes=Buffer.concat([prefix,chunk]);
 const blob=new Blob([bytes],{type:'image/png'});
 blob.arrayBuffer=()=>{throw Error('unexpected redundant input read');};
 const result=await losslessPNG(blob,32,32,new Uint8Array(bytes));
 assert.ok(result.size<blob.size);
 const out=Buffer.from(await result.arrayBuffer());assert.deepEqual(out.subarray(0,8),prefix);
 assert.deepEqual(inflateSync(out.subarray(16,16+out.readUInt32BE(8))),raw);
});
test('entry GPU completion precedes gallery decode handoff, not another full warm draw',()=>{
 const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 const warm=main.slice(main.indexOf('async function warmPlayableScene()'),main.indexOf('function lowPeakGalleryEntry()'));
 assert.equal((warm.match(/await vhs\.warm\(/g)||[]).length,1);
 assert.match(warm,/await vhs\.warm[\s\S]*if\(lowPeakGalleryEntry\(\)&&await awaitNativeWarmGpu\(renderer\)\)return/);
});
