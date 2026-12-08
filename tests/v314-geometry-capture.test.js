import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {installGeometryCapture,geometryCategory} from '../src/geometry-capture.js';import {registerRenderOwner} from '../src/shared-render-resources.js';
test('geometry capture observes identity, dispose and re-submit, with original draw preserved',()=>{
 const events=[],renderer={info:{memory:{geometries:1}},renderBufferDirect(){return 123;}};
 const g=new T.BoxGeometry(),root=registerRenderOwner(new T.Group(),'artwork'),mesh=new T.Mesh(g);root.add(mesh);assert.equal(geometryCategory(mesh),1);
 const c=installGeometryCapture(renderer,{mark:(...e)=>events.push(e)});assert.equal(renderer.renderBufferDirect(null,null,g,null,mesh,null),123);renderer.renderBufferDirect(null,null,g,null,mesh,null);c.sample();
 assert.deepEqual(events.find(e=>e[0]==='geometry-category').slice(1,6),[1,1,1,0,0]);events.length=0;g.dispose();c.sample();assert.deepEqual(events.find(e=>e[0]==='geometry-category').slice(1,6),[1,0,1,0,1]);events.length=0;renderer.renderBufferDirect(null,null,g,null,mesh,null);c.sample();assert.deepEqual(events.find(e=>e[0]==='geometry-category').slice(1,6),[1,1,1,1,1]);g.dispose();
});
test('ordinary renderer is not wrapped without explicit diagnostics',()=>{const f=()=>{},r={renderBufferDirect:f};assert.equal(installGeometryCapture(r,null),null);assert.equal(r.renderBufferDirect,f);});
