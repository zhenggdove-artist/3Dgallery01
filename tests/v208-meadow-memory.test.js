import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {GrassField,tilePushCount} from '../src/grass-field.js';
import {createArtworkVideo,releaseArtworkVideo,videoScratchDiagnostics,retireVideoWorkerScratch} from '../src/artwork-video-view.js';
import {RenderMemoryManager} from '../src/render-residency.js';

test('tile influence bounds include all possible nearby players and exclude remote ones',()=>{
 const tile={minX:0,maxX:24,minZ:0,maxZ:24};
 const players=[{x:25,z:24},{x:-1,z:0},{x:80,z:0},{x:24.015,z:26},{x:12,z:12},{x:0,z:0}];
 assert.equal(tilePushCount(tile,players,6,2),5);
 assert.equal(tilePushCount(tile,players,0,2),0);
 assert.equal(tilePushCount(tile,[{x:NaN,z:0}],1,2),6);
 let state=5;const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 for(let j=0;j<2000;j++){
  const x=rand()*24,z=rand()*24,r=.5+rand()*3.5,ps=Array.from({length:6},()=>({x:-8+40*rand(),z:-8+40*rand()}));
  const actual=ps.filter(p=>(p.x-x)**2+(p.z-z)**2<r*r).length;
  assert.ok(tilePushCount(tile,ps,6,r)>=actual);
 }
});

test('all authored blades and flowers retain exact deterministic density selection',()=>{
 const scene=new THREE.Scene(),g=new GrassField(scene,{mobile:true,count:2000});
 try{
  for(const density of [.8,.37,0,1,.95,.1,1]){
   g.setTerrainStyle({terrain:{grassDensity:density,flowerDensity:density}});
   for(const [mesh,b] of g.visibilityPairs){
    const expected=[];for(let i=0;i<b.packed.length;i+=6)if(density===1||density>0&&(Math.imul(i/6+1,0x9e3779b1)>>>0)/4294967296<density)for(let k=0;k<6;k++)expected.push(b.packed[i+k]);
    assert.equal(mesh.geometry.instanceCount,expected.length/6);
    assert.deepEqual(b.buffer.array.subarray(0,expected.length),Float32Array.from(expected));
    if(density===0||density===1)assert.equal(b.filtered,null);
    assert.equal(b.nextSpans.length,0,'retired spans must not hold stale filter buffers');
   }
  }
 }finally{g.dispose();}
});

test('tight tile bounds refresh on player movement even with fixed camera',()=>{
 const g=new GrassField(new THREE.Scene(),{mobile:true,count:3000}),camera=new THREE.PerspectiveCamera(55,4/3,.1,400);
 try{
  camera.position.set(0,4,0);camera.lookAt(0,1,-80);
  g.update(1,new Map());g.prepareVisibility(camera);
  const data=g.outerVisibility,tile=data.boxes.find(t=>t.maxX-t.minX>10),initial=tile.box.max.x;
  const p={visible:true,position:new THREE.Vector3(tile.maxX,0,tile.maxZ)};
  g.update(2,new Map([['player',p]]));g.prepareVisibility(camera);
  assert.equal(tile.pushes,1);assert.ok(tile.box.max.x>initial);
  p.position.set(10000,0,10000);g.update(3,new Map([['player',p]]));g.prepareVisibility(camera);
  assert.equal(tile.pushes,0);assert.equal(tile.box.max.x,initial);
  const version=data.buffer.version;g.prepareVisibility(camera);assert.equal(data.buffer.version,version);
 }finally{g.dispose();}
});

test('native-size fallback video frames have independent pixels but only one scratch canvas',async()=>{
 const old=globalThis.document;let canvases=0,source;
 globalThis.document={createElement:()=>{canvases++;const canvas={width:0,height:0,getContext:()=>({drawImage(v){source=v;},getImageData(x,y,w,h){return {data:new Uint8ClampedArray(w*h*4).fill(source.fill)}}})};return canvas;}};
 const a={},b={},video=(w,h,fill)=>({videoWidth:w,videoHeight:h,fill,currentTime:0,paused:true,pause(){this.paused=true;}});
 try{
  const [x,y]=await Promise.all([createArtworkVideo(a,video(4,2,17)),createArtworkVideo(b,video(8,4,29))]);
  assert.equal(canvases,1);assert.equal(x.image.data.length,32);assert.equal(y.image.data.length,128);
  assert.ok(x.image.data.every(v=>v===17));assert.ok(y.image.data.every(v=>v===29));
  const d=videoScratchDiagnostics();assert.ok(d.fallbackBytes>0);assert.equal(d.videoOwners,2);
  releaseArtworkVideo(a);assert.ok(videoScratchDiagnostics().fallbackBytes>0);
  const manager=new RenderMemoryManager();assert.equal(retireVideoWorkerScratch(performance.now()+16000,manager),true);
  assert.equal(videoScratchDiagnostics().fallbackBytes,0);assert.equal(y.image.data[0],29);
 }finally{releaseArtworkVideo(a);releaseArtworkVideo(b);if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});
