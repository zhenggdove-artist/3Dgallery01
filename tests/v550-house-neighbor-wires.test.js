import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {stuffBatch,poseHome,queueHouseBirths,animateHouseBirths,syncHomeTiers,disposeStuffUtility,NEIGHBOR_VERTICES,NEIGHBOR_CABLES} from '../src/stuff-house.js';
const house=(i,x,z,y=0)=>({id:'h'+i,kind:'house',stuff:true,seed:i*4,hp:220,maxHp:220,position:[x,y,z],rotation:i*.41});
const boot=mesh=>{mesh.userData.pristineMatrices=Array.from({length:mesh.count},(_,i)=>{const m=new T.Matrix4();mesh.getMatrixAt(i,m);return m;});mesh.userData.baseMatrices=mesh.userData.pristineMatrices.map(m=>m.clone());syncHomeTiers(mesh);};
const cleanup=m=>{disposeStuffUtility(m);m.dispose();m.geometry.dispose();m.material.dispose();};
const edgeKey=e=>[e.a.id,e.b.id].sort().join('/');
const span=(m,e)=>m.userData.utilityWires.geometry.attributes.position.array.slice(e.first*3,e.end*3);
test('nearby houses without own poles use one shared line buffer, deterministic five distinct sagging cables per pair',()=>{
 const houses=[house(0,0,0),house(1,7,0),house(2,0,7),house(3,7,7),house(4,40,40),house(5,0,0,15)];
 const a=stuffBatch(houses,()=>0),b=stuffBatch([...houses].reverse(),()=>0);
 assert.ok(a.userData.neighbors.length>=4);assert.deepEqual(a.userData.neighbors.map(edgeKey),b.userData.neighbors.map(edgeKey));
 assert.equal(a.userData.utilityWires.geometry.attributes.position.count,a.userData.neighbors.length*NEIGHBOR_VERTICES);
 assert.ok(a.userData.homes.get('h4').neighborEdges===undefined);assert.ok(a.userData.homes.get('h5').neighborEdges===undefined);
 for(const edge of a.userData.neighbors){
  assert.equal(edge.cables.length,NEIGHBOR_CABLES);assert.equal(edge.end-edge.first,NEIGHBOR_VERTICES);
  assert.ok(edge.cables.every(c=>c.sag>0));assert.equal(new Set(edge.cables.map(c=>c.a.join(','))).size,NEIGHBOR_CABLES);
  assert.ok(span(a,edge).every(Number.isFinite));assert.ok(edge.a.neighborEdges.length<=3&&edge.b.neighborEdges.length<=3);
 }
 cleanup(a);cleanup(b);
});
test('collapse, support-height changes and assembly only modify adjacent ranges; no idle writes',()=>{
 const a=stuffBatch([house(0,0,0),house(1,7,0),house(2,0,7),house(3,7,7)],()=>0);boot(a);
 const l=a.userData.homes.get('h0'),e=l.neighborEdges[0],other=a.userData.neighbors.find(x=>x.a!==l&&x.b!==l),saved=span(a,e),untouched=span(a,other);
 poseHome(l,8);const hidden=span(a,e);assert.ok(hidden.every((v,i)=>v===hidden[Math.floor(i/(WIRE_GROUP))*WIRE_GROUP+i%3]));assert.deepEqual(span(a,other),untouched);
 poseHome(l,0);assert.deepEqual(span(a,e),saved);
 a.userData.records=a.userData.records.map(r=>r.id===l.id?{...r,position:[0,2,0]}:r);syncHomeTiers(a);assert.notDeepEqual(span(a,e),saved);
 const next=stuffBatch([house(0,0,0,2),house(1,7,0),house(2,0,7),house(3,7,7),house(6,14,0)],()=>0);queueHouseBirths(next,a,100,true);boot(next);
 const born=next.userData.homes.get('h6'),newEdge=born.neighborEdges[0];assert.equal(newEdge.hidden,true);
 animateHouseBirths(next,new Map(),880);assert.equal(newEdge.hidden,false);const version=next.userData.utilityWires.geometry.attributes.position.version;animateHouseBirths(next,new Map(),900);assert.equal(next.userData.utilityWires.geometry.attributes.position.version,version);
 cleanup(a);cleanup(next);
});
const WIRE_GROUP=NEIGHBOR_VERTICES*3/NEIGHBOR_CABLES;
