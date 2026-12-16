import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {houseTileTexture,houseWallMaterial,stuffMaterial} from '../src/build-style.js';
import {stuffBatch} from '../src/stuff-house.js';

test('Player walls reuse a single packed atlas with a readable grout and unchanged legacy channels',()=>{
 const t=houseTileTexture(),{data,width,height}=t.image;
 assert.equal(houseTileTexture(),t);
 assert.deepEqual([width,height,data.byteLength],[512,256,512*256*4]);
 for(let i=0;i<data.length;i+=4)assert.equal(data[i],data[i+1]);
 const blue=(x,y)=>data[(y*width+x)*4+2];
 assert.ok(blue(8,8)>blue(0,8)+60);
 assert.ok(blue(24,24)>blue(16,24)+60);
 assert.equal(t.generateMipmaps,true);
 const m=houseWallMaterial();const shader={fragmentShader:'#include <map_fragment>'};
 m.onBeforeCompile(shader);
 assert.match(shader.fragmentShader,/\.rrr/);m.dispose();
});

test('Mixed batch preserves geometry, one existing attribute and the cube and window modes',()=>{
 const home={id:'h',kind:'house',stuff:true,seed:24,position:[0,0,0],rotation:0};
 const legacy={id:'old',kind:'house',position:[10,0,0],rotation:0};
 const cube={id:'c',kind:'cube',position:[20,0,0],rotation:0};
 const mesh=stuffBatch([home,legacy,cube],()=>0),g=mesh.geometry;
 try{
  assert.ok(mesh.isInstancedMesh);assert.equal(mesh.material.map,houseTileTexture());
  assert.deepEqual(Object.keys(g.attributes).sort(),['bay','normal','position','uv']);
  assert.equal(g.attributes.position.count,24);assert.equal(g.index.count,36);
  assert.equal(mesh.castShadow,false);assert.equal(mesh.receiveShadow,false);
  assert.equal(g.attributes.bay.count,mesh.count);assert.equal(g.attributes.bay.itemSize,1);
  const slots=g.attributes.bay.array;
  assert.equal(slots.at(-1),-1);
  for(const id of ['h','old']){
   const {first,end}=mesh.userData.homes.get(id),values=slots.slice(first,end);
   assert.ok(values.some(v=>v<-2));assert.ok(values.some(v=>v===-2));
   assert.ok(values.some(v=>v>=0));
   for(let i=first;i<end;i++)if(mesh.userData.parts[i].slot>=0)assert.equal(slots[i],mesh.userData.parts[i].slot);
  }
 }finally{mesh.dispose();g.dispose();mesh.material.dispose();}
});

test('Player houses bypass scene-light accumulation without changing the cube light path',()=>{
 const m=stuffMaterial(),shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
 m.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/vStuffTone=bay==-1\.\?0\./);
 assert.match(shader.fragmentShader,/texture2D\(map,vMapUv\)/);
 assert.equal((shader.fragmentShader.match(/texture2D\(map,vMapUv\)/g)||[]).length,1);
 assert.match(shader.fragmentShader,/if\(vStuffTone!=0\.\)/);
 assert.match(shader.fragmentShader,/else\{\s*#include <lights_fragment_begin>/);
 assert.match(shader.fragmentShader,/#include <lights_fragment_end>\s*\}/);
 m.dispose();
});
