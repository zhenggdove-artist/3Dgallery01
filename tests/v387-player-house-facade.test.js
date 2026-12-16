import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {houseTileTexture,houseWallMaterial,stuffMaterial} from '../src/build-style.js';
import {stuffBatch} from '../src/stuff-house.js';

test('Player walls reuse a single packed atlas with a readable grout and unchanged legacy channels',()=>{
 const t=houseTileTexture(),{data,width,height}=t.image;
 assert.equal(houseTileTexture(),t);
 assert.deepEqual([width,height,data.byteLength],[512,256,512*256*4]);
 const green=(x,y)=>data[(y*width+x)*4+1];
 assert.ok(green(400,97)>green(400,96)+45);
 assert.ok(green(150,97)>green(150,96)+45);
 let center=0,edge=0;
 for(let y=24;y<232;y++){center+=green(320,y);edge+=green(258,y);}
 assert.ok(center>edge,'concrete edges retain baked contact darkening');
 assert.notEqual(green(20,20),green(20,2));
 const blue=(x,y)=>data[(y*width+x)*4+2];
 // Horizontal grout every 16px; vertical joints alternate by half a tile.
 let evenJoint=0,evenInterior=0,oddJoint=0,oddInterior=0;
 for(let y=3;y<13;y++){
  evenJoint+=blue(0,y);evenInterior+=blue(16,y);
  oddJoint+=blue(16,y+16);oddInterior+=blue(0,y+16);
 }
 assert.ok(evenInterior>evenJoint+180,'even row uses 32px wide tiles');
 assert.ok(oddInterior>oddJoint+180,'odd row shifts the joint by 16px');
 assert.ok(blue(8,8)>blue(8,0)+18,'horizontal grout');
 assert.ok(green(5,190)>green(11,190)+70,'iron frame lip and deep reveal');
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
   assert.ok(values.some(v=>v<-3));assert.ok(values.some(v=>v===-2));assert.ok(values.some(v=>v===-3));
   assert.ok(values.some(v=>v>=0));
   for(let i=first;i<end;i++){
    const p=mesh.userData.parts[i],slot=slots[i];
    if(p.slot>=0)assert.equal(slot,p.slot);
    if(slot<-3){const n=-slot,q=v=>Math.min(63,Math.max(1,Math.round(v*4)));assert.deepEqual([Math.floor(n/4096),Math.floor(n/64)%64,n%64],[q(p.w),q(p.h),q(p.d)]);}
   }
  }
 }finally{mesh.dispose();g.dispose();mesh.material.dispose();}
});

test('Player houses bypass scene-light accumulation without changing the cube light path',()=>{
 const m=stuffMaterial(),shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
 m.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/else if\(bay==-1\.\)/);
 assert.match(shader.vertexShader,/faceCount\/vec2\(40\.,16\.\)/);
 assert.match(shader.fragmentShader,/texture2D\(map,vMapUv\)/);
 assert.equal((shader.fragmentShader.match(/texture2D\(map,vMapUv\)/g)||[]).length,1);
 assert.match(shader.fragmentShader,/if\(vStuffTone!=0\.\)/);
 assert.match(shader.fragmentShader,/else\{\s*#include <lights_fragment_begin>/);
 assert.match(shader.fragmentShader,/#include <lights_fragment_end>\s*\}/);
 m.dispose();
});
