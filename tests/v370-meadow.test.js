import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {GrassField,tilePushCount,MEADOW_COUNTS} from '../src/grass-field.js';

test('Mobile inner meadow culls tighter batches without discarding seeds or player influence',()=>{
 const f=new GrassField(new T.Scene(),{mobile:true,lod:true,stable:true,distantMeadow:true,groupedMeadow:true,denseGroundCover:true});
 try{
  const v=f.innerVisibility;
  assert.equal(v.tileSize,12);assert.ok(v.boxes.length<240);assert.equal(f.outerVisibility.tileSize,24);
  assert.equal(f.flowerVisibility.tileSize,24);
  assert.equal(v.packed.length,6*MEADOW_COUNTS.mobile);
  assert.equal(v.boxes.reduce((sum,t)=>sum+t.count,0),37500);
  const cam=new T.PerspectiveCamera(55,390/844,.1,400);
  const players=[new T.Vector3(-8,0,16),new T.Vector3(23.9,0,31.9)];
  f.setTerrainStyle({terrain:{grassLength:1,grassDensity:1,grassPushRadius:3}});
  f.update(1,new Map(players.map((position,i)=>[i,{visible:true,position}])));
  for(const [x,z] of [[0,12],[20,28]]){
   cam.position.set(x,3,z);
   let triangles=0;
   for(let i=0;i<6;i++){
    cam.lookAt(i%2?7:-7,2,-7);cam.updateMatrixWorld(true);f.prepareVisibility(cam,null,1139);
    for(const tile of v.boxes)assert.equal(tile.pushes,tilePushCount(tile,players,players.length,3));
    for(const g of [v.geometry,v.farMesh.geometry])triangles+=g.index.count*g.instanceCount/3;
   }
   assert.ok(triangles/6<90000,'avoid submitting large off-screen inner batches');
  }
 }finally{f.dispose();}
});
