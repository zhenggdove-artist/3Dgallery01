import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {GrassField,tilePushCount} from '../src/grass-field.js';
import {OuterCity} from '../src/outer-city.js';
test('sparse grass push envelopes match every full-scan tile during motion and departure',()=>{
 const grass=new GrassField(new T.Scene(),{mobile:true,count:1600,stable:true,lod:true});
 const c=new T.PerspectiveCamera(55,1.5,.1,575);c.position.set(30,4,25);c.lookAt(0,1,-25);
 const p=new T.Object3D(),p2=new T.Object3D(),roots=new Map([['a',p],['b',p2]]);
 try{
  for(let i=0;i<24;i++){
   p.position.set(i<18?i*.4:10000,0,i<18?i*.7:10000);p2.position.set(6-i*.6,0,-3+i*.5);p2.visible=i<12;
   if(i===9)c.lookAt(30,1,-20);
   grass.update(i/60,roots);grass.prepareVisibility(c,null,600);
   for(const [mesh,d] of grass.visibilityPairs){
    const u=mesh.material.uniforms,players=u.uPlayers.value,count=u.uPlayerCount.value,radius=u.uPushRadius.value;
    const expected=d.boxes.map(tile=>tilePushCount(tile,players,count,radius));
    assert.deepEqual(Array.from(d.pushCounts),expected);
    assert.deepEqual(d.pushTouched.slice().sort((a,b)=>a-b),expected.flatMap((n,j)=>n?[j]:[]));
    for(let j=0;j<expected.length;j++){const tile=d.boxes[j],pad=Math.min(d.boundsPad,d.basePad+expected[j]*d.perPlayerPad);assert.equal(tile.pushes,expected[j]);assert.equal(tile.box.min.x,tile.minX-pad);assert.equal(tile.box.max.z,tile.maxZ+pad);}
   }
  }
 }finally{grass.dispose();}
});
test('city culling reuses stationary membership but updates every animated matrix',()=>{
 const mock={ambientEnabled:true,bagRecords:[{x:0,z:0,phase:2},{x:30,z:0,phase:1}],litterRecords:[{x:0,z:0,phase:3}],ratRecords:[{x:0,z:0,phase:4}]};
 const mesh=()=>new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),2);
 for(const key of ['bags','litter','rats','tails'])mock[key]=mesh();
 let tests=0;const frustum={intersectsSphere:s=>{tests++;return s.center.x<10;}},matrix=new T.Matrix4(),update=OuterCity.prototype.updateAmbientInstances;
 try{
  update.call(mock,1,frustum,matrix);assert.equal(tests,4);assert.equal(mock.bags.count,1);
  const first=Array.from(mock.bags.instanceMatrix.array);
  update.call(mock,2,frustum,matrix);assert.equal(tests,4);assert.notDeepEqual(Array.from(mock.bags.instanceMatrix.array),first);
  matrix.makeRotationY(1);update.call(mock,3,frustum,matrix);assert.equal(tests,8);
  update.call(mock,4,null);assert.equal(mock.bags.count,2);
  update.call(mock,5,frustum,matrix);assert.equal(tests,12);assert.equal(mock.bags.count,1);
 }finally{for(const key of ['bags','litter','rats','tails']){mock[key].geometry.dispose();mock[key].material.dispose();mock[key].dispose();}}
});
