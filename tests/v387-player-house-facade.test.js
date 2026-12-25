import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {houseTileTexture,houseWallMaterial,stuffMaterial} from '../src/build-style.js';
import {stuffBatch,seededParts} from '../src/stuff-house.js';
import {stuffPlan} from '../src/shared/arena.js';
import {readFileSync} from 'node:fs';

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
   assert.ok(values.some(v=>v<-3));assert.ok(values.some(v=>v===-2));assert.ok(values.some(v=>v===-3));assert.ok(values.some(v=>v===-3.25));
   assert.ok(values.some(v=>v>=0));
   for(let i=first;i<end;i++){
    const p=mesh.userData.parts[i],slot=slots[i];
    if(p.slot>=0)assert.equal(slot,p.slot);
    if(slot<-3.5){const n=-slot,q=v=>Math.min(63,Math.max(1,Math.round(v*4)));assert.deepEqual([Math.floor(n/4096),Math.floor(n/64)%64,n%64],[q(p.w),q(p.h),q(p.d)]);}
   }
  }
 }finally{mesh.dispose();g.dispose();mesh.material.dispose();}
});

test('Player houses bypass scene-light accumulation without changing the cube light path',()=>{
 const m=stuffMaterial(),shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
 m.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/else if\(bay==-1\.\)/);
 assert.match(shader.vertexShader,/faceCount\/vec2\(40\.,16\.\)/);
 assert.match(shader.fragmentShader,/texture2D\(map,vMapUv\)/);
 assert.equal((shader.fragmentShader.match(/texture2D\(map,vMapUv\)/g)||[]).length,1);
 assert.match(shader.fragmentShader,/if\(vStuffTone!=0\.&&vStuffTone<4\.\)/);
 assert.equal((shader.fragmentShader.match(/texture2D\(uPlayerRuin,vMapUv\)/g)||[]).length,1,'final player rubble uses the one shared texture instead of the intact atlas');
 assert.ok(shader.uniforms.uPlayerRuin.value.isDataTexture);
 assert.match(shader.fragmentShader,/else\{\s*#include <lights_fragment_begin>/);
 assert.match(shader.fragmentShader,/#include <lights_fragment_end>\s*\}/);
 m.dispose();
});

test('V389 actual facade depth stays inside the existing 44-box budget across seeded plans',()=>{
 const iron='#899693';
 for(let seed=0;seed<1000;seed++){
  const s={kind:'house',stuff:true,seed},plan=stuffPlan(seed),parts=seededParts(s),level=(plan.height-.32)/plan.floors;
  assert.ok(parts.length<=44);
  for(const p of parts){
   assert.ok(Math.abs(p.x)+(p.yaw?p.d:p.w)/2<=plan.width/2+.001);
   assert.ok(Math.abs(p.z)+(p.yaw?p.w:p.d)/2<=plan.depth/2+.001);
  }
  for(const pane of parts.filter(p=>!p.yaw&&(p.slot===0||p.slot===1)&&p.y>level)){
   const bar=parts.find(p=>p.c===iron&&!p.yaw&&p.x===pane.x&&p.y===pane.y);
   assert.ok(bar,'actual steel mullion, not another facade image');
   assert.ok(bar.z-bar.d/2>pane.z+pane.d/2+.1);
   const sill=parts.find(p=>p.slot<0&&p.c!==iron&&p.w>=pane.w&&p.y<pane.y&&p.y+p.h/2>pane.y-level*.3&&p.z+p.d/2>pane.z+pane.d/2+.15);
   assert.ok(sill,'structural sill projects in front of glazing');
  }
  for(const door of parts.filter(p=>p.slot===2)){
   const jambs=parts.filter(p=>p.c===iron&&!p.yaw&&p.y===door.y&&Math.abs(p.x-door.x)<door.w/2);
   assert.equal(jambs.length,2);
   for(const p of jambs)assert.ok(p.z+p.d/2>door.z+door.d/2+.08);
  }
  for(let form=0;form<4;form++)assert.ok(seededParts({...s,ruin:true,form},plan).every(p=>p.c!==iron));
 }
});
test('V389 removes ruin download UI and event without removing archive sync; house ghost is blue',()=>{
 const read=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
 assert.doesNotMatch(read('ui.js'),/data-ruin-export|export-ruins/);
 assert.doesNotMatch(read('main.js'),/exportRuins|export-ruins/);
 assert.doesNotMatch(read('ruin-view.js'),/exportRuins|link.download/);
 assert.match(read('main.js'),/ruinView.sync\(network,world.ruinCount\)/);
 const arena=read('arena-view.js');
 assert.ok(arena.includes("kind==='house'?'#2455b5':'#85d9bd'"));
 assert.ok(arena.includes("opacity:kind==='house'?.43:.34"));
});

test('V390 smooth metal, aged concrete and darker glazing share the original atlas',()=>{
 const {data,width}=houseTileTexture().image,g=(x,y)=>data[(y*width+x)*4+1];
 assert.ok(g(400,97)>g(400,96)+45,'corrugated sheet retains ribs');
 let dark=0,bright=0;for(let y=150;y<235;y++)for(let x=20;x<110;x++){
  const value=g(x,y);if(value<80)dark++;if(value>100)bright++;
 }
 assert.ok(dark>1000&&bright>100,'shadowed room and visible ironwork coexist');
 assert.ok(Math.max(...Array.from({length:96},(_,i)=>g(480,i+60)))-Math.min(...Array.from({length:96},(_,i)=>g(480,i+60)))>15,'smooth metal has baked wear');
 const m=stuffMaterial(),shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};m.onBeforeCompile(shader);
 assert.equal((shader.fragmentShader.match(/texture2D\(map,vMapUv\)/g)||[]).length,1);m.dispose();
});

test('V391 seeded signs reuse the existing storefront part, one bay and the borrowed atlas',()=>{
 const signs={material:{map:new THREE.Texture()},userData:{stuffSignTiles:[0,2,8,13,19,29,31,42],stuffSignHeight:576}};
 const list=Array.from({length:100},(_,seed)=>({id:'house'+seed,kind:'house',stuff:true,seed,position:[seed*8,0,0],rotation:0}));
 const a=stuffBatch(list,()=>0,null,signs),b=stuffBatch(list,()=>999,null,signs),plain=stuffBatch(list,()=>0);
 try{
  assert.equal(a.count,plain.count);
  assert.deepEqual(Object.keys(a.geometry.attributes).sort(),['bay','normal','position','uv']);
  assert.equal(a.geometry.index.count,36);
  assert.equal(a.material.map,houseTileTexture());
  assert.deepEqual(a.geometry.attributes.bay.array,b.geometry.attributes.bay.array);
  const values=new Set();
  for(const lot of a.userData.homes.values()){
   const indices=[];
   for(let i=lot.first;i<lot.end;i++)if(a.userData.parts[i].slot===-4)indices.push(i);
   assert.equal(indices.length,1);
   const i=indices[0],part=a.userData.parts[i],slot=a.geometry.attributes.bay.array[i];
   assert.ok(signs.userData.stuffSignTiles.includes(slot-4));
   assert.ok(part.h>=.32&&part.h<=.52);
   values.add(slot);
  }
  assert.ok(values.size>4);
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  a.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uStuffSigns.value,signs.material.map);
  assert.equal(shader.uniforms.uStuffSignHeight.value,576);
  assert.match(shader.fragmentShader,/if\(vStuffTone>3\.\)\{diffuseColor\.rgb\*=texture2D\(uStuffSigns,vMapUv\)\.rgb;\}else\{vec4 texel=texture2D\(map,vMapUv\)/);
  for(let form=0;form<4;form++)assert.ok(seededParts({...list[0],ruin:true,form}).every(p=>p.slot!==-4));
 }finally{
  for(const m of [a,b,plain]){m.dispose();m.geometry.dispose();m.material.dispose();}
  signs.material.map.dispose();
 }
});
