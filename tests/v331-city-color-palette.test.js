import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {packCityColors,installCityColorPalette} from '../src/city-color-palette.js';
import {batchGeometry} from '../src/outer-city.js';
import {CITY_LOTS} from '../src/shared/city-layout.js';
test('V331 city palette retains exact Float32 RGB bytes in the actual mobile district',()=>{
 const mesh=batchGeometry(CITY_LOTS,true),a=mesh.geometry.getAttribute('color'),p=packCityColors(a);
 assert.ok(p&&p.count<=128);assert.equal(p.indices.length,a.count);assert.ok(p.bytes<a.array.byteLength/5);
 const before=new Uint32Array(a.array.buffer,a.array.byteOffset,a.array.length),colors=new Uint32Array(p.colors.buffer);
 for(let i=0;i<p.indices.length;i++){const j=p.indices[i]*3;for(let c=0;c<3;c++)if(before[i*3+c]!==colors[j+c])assert.fail('City color bits changed at '+i);}
 console.log('V331_CITY_PALETTE_BYTES '+JSON.stringify({vertices:a.count,raw:p.rawBytes,packed:p.bytes,colors:p.count}));
 mesh.geometry.dispose();mesh.material.dispose();
});
test('V331 color palette falls back on unsupported capacity and preserves the existing shader hooks',()=>{
 const geometry=new T.PlaneGeometry(),a=new T.Float32BufferAttribute([.1,.2,.3,.1,.2,.3,.4,.5,.6,.1,.2,.3],3);geometry.setAttribute('color',a);
 const m=new T.MeshStandardMaterial({vertexColors:true}),mesh=new T.Mesh(geometry,m);m.customProgramCacheKey=()=> 'previous';m.onBeforeCompile=s=>{s.uniforms.prior={value:1};};
 assert.equal(installCityColorPalette(mesh,{capabilities:{isWebGL2:true,maxVertexUniforms:96}}),null);
 assert.equal(geometry.getAttribute('color'),a);
 assert.ok(installCityColorPalette(mesh,{capabilities:{isWebGL2:true,maxVertexUniforms:256}}));assert.equal(geometry.getAttribute('color'),undefined);
 const shader={uniforms:{},vertexShader:'#include <color_vertex>'};m.onBeforeCompile(shader);
 assert.ok(shader.uniforms.prior);assert.match(shader.vertexShader,/uCityExactColors/);assert.match(m.customProgramCacheKey(),/^previous-exact-city-color-/);
 assert.equal(m.vertexColors,true);assert.equal(geometry.getAttribute('position').count,4);
});

test('V334 exact city tile layout preserves every Float32 UV and binary flag',()=>{
 const before=batchGeometry(CITY_LOTS,true),after=batchGeometry(CITY_LOTS,true,true),a=before.geometry.getAttribute('cityTile'),b=after.geometry.getAttribute('cityTile'),flags=after.geometry.getAttribute('cityTileEnabled');assert.equal(a.count,b.count);assert.equal(flags.count,a.count);assert.equal(flags.normalized,false);const x=new Uint32Array(a.array.buffer),y=new Uint32Array(b.array.buffer);for(let i=0;i<a.count;i++){if(x[3*i]!==y[2*i]||x[3*i+1]!==y[2*i+1]||a.getZ(i)!==flags.getX(i))assert.fail('city tile changed at '+i);}const saved=a.array.byteLength-b.array.byteLength-flags.array.byteLength;assert.equal(saved,3*a.count);assert.deepEqual(before.geometry.index.array,after.geometry.index.array);assert.equal(before.geometry.attributes.position.count,after.geometry.attributes.position.count);console.log('V334_CITY_TILE_BYTES '+JSON.stringify({vertices:a.count,raw:a.array.byteLength,packed:b.array.byteLength+flags.array.byteLength,saved}));before.geometry.dispose();after.geometry.dispose();before.material.dispose();after.material.dispose();
});
