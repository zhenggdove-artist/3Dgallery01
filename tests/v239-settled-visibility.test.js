import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {GrassField} from '../src/grass-field.js';
import {OuterCity} from '../src/outer-city.js';
import {RenderMemoryManager,residencyView} from '../src/render-residency.js';

test('settled grass retains uploaded visibility and wakes newly visible tiles immediately',()=>{
 const grass=new GrassField(new THREE.Scene(),{mobile:true,count:1800}),camera=new THREE.PerspectiveCamera(55,4/3,.1,400);
 try{
  camera.position.set(55,3,35);camera.lookAt(55,1,95);
  let view=residencyView(camera);grass.prepareVisibility(camera,view,600);
  const d=grass.innerVisibility;
  assert.ok(d.exactNeeded<d.count);
  // Reproduce a previously retained superset: all exact tiles plus
  // conservative offscreen tiles, with unchanged authored buffers.
  d.active.fill(1);d.covered=d.count;d.repack();
  const before=d.instances,repacks=d.stats.repacks,bytes=d.stats.dirtyBytes;
  for(let i=0;i<42;i++)grass.prepareVisibility(camera,residencyView(camera),600);
  assert.equal(d.instances,before);assert.equal(d.stats.repacks,repacks);
  assert.equal(d.stats.dirtyBytes,bytes);
  for(let i=0;i<d.boxes.length;i++)if(view.frustum.intersectsBox(d.boxes[i].box))assert.equal(d.active[i],1);
  camera.lookAt(95,1,-15);view=residencyView(camera);grass.prepareVisibility(camera,view,600);
  for(const [,data] of grass.visibilityPairs)for(let i=0;i<data.boxes.length;i++)
   if(view.frustum.intersectsBox(data.boxes[i].box))assert.equal(data.active[i],1);
 }finally{grass.dispose();}
});

test('city keeps V214 guarded stream across pauses and recomputes on movement',()=>{
 const camera=new THREE.PerspectiveCamera(55,1,.1,400),calls=[];
 const city=Object.assign(Object.create(OuterCity.prototype),{chunks:new Map(),ambientEnabled:false,visibilityBatches:[{prepare:(...args)=>calls.push(args)}]});
 camera.position.set(0,4,0);camera.lookAt(0,4,-10);
 for(let i=0;i<20;i++)city.prepareVisibility(camera,residencyView(camera));
 assert.equal(calls.length,1);assert.ok(calls[0][1]);
 camera.lookAt(10,4,0);city.prepareVisibility(camera,residencyView(camera));
 assert.equal(calls.length,2);assert.ok(calls[1][1]);
});

test('cold rubble retirement survives the live visibility epoch and wakes without removing the ruin',()=>{
 const manager=new RenderMemoryManager({mobile:true,deferSceneRetirement:true});
 manager.maintenanceMs=Infinity;
 const scene=new THREE.Scene(),root=new THREE.Group(),geometry=new THREE.BoxGeometry(),material=new THREE.MeshBasicMaterial();
 root.add(new THREE.Mesh(geometry,material));root.position.set(0,0,150);scene.add(root);root.updateMatrixWorld(true);
 let disposed=0;geometry.addEventListener('dispose',()=>disposed++);
 const effect={root,staticRubble:true,worldBounds:new THREE.Box3().setFromObject(root),lastVisibleAt:performance.now()-31000};
 const city=Object.assign(Object.create(OuterCity.prototype),{chunks:new Map([[0,effect]]),ambientEnabled:false,visibilityBatches:[],memoryManager:manager});
 const camera=new THREE.PerspectiveCamera(55,1,.1,400);camera.position.set(0,4,0);camera.lookAt(0,4,-10);
 manager.beginVisibilityPass();city.prepareVisibility(camera,residencyView(camera));manager.endVisibilityPass();
 assert.equal(root.visible,false);assert.equal(manager.sceneRetirements.size,1);
 manager.advanceSceneRetirement();assert.equal(disposed,1);assert.equal(effect.gpuReleased,true);assert.equal(root.parent,scene);
 camera.lookAt(0,0,150);manager.beginVisibilityPass();city.prepareVisibility(camera,residencyView(camera));manager.endVisibilityPass();
 assert.equal(root.visible,true);assert.equal(effect.gpuReleased,false);assert.equal(manager.sceneRetirements.size,0);
 material.dispose();
});

// V258: GPU backpressure can skip a visibility pass while input and camera
// continue updating. Old offscreen decisions must not release the incoming view.
test('deferred scene retirement cannot evict resources after an unsubmitted camera turn',()=>{
 const manager=new RenderMemoryManager({mobile:true,deferSceneRetirement:true});manager.maintenanceMs=Infinity;
 const camera=new THREE.PerspectiveCamera(55,1,.1,400),resource={};let retired=0;
 camera.position.set(0,4,0);camera.lookAt(0,4,-10);
 manager.beginVisibilityPass();manager.queueSceneRetirement(resource,'artwork',()=>retired++,()=>true);manager.rememberVisibilityView(residencyView(camera).matrix);manager.endVisibilityPass();
 // Native input updates the camera while GPU submission is backpressured.
 camera.lookAt(10,4,0);manager.beginMaintenance();
 assert.equal(manager.advanceSceneRetirement(Infinity,camera),0);assert.equal(retired,0);assert.equal(manager.sceneRetirements.size,1);
 // Next rendered visibility pass sees the resource and cancels its old job.
 manager.beginVisibilityPass();manager.cancelSceneRetirement(resource);manager.rememberVisibilityView(residencyView(camera).matrix);manager.endVisibilityPass();
 assert.equal(manager.advanceSceneRetirement(Infinity,camera),0);assert.equal(retired,0);
 // A genuine cold resource may still retire at the next unchanged view.
 manager.beginVisibilityPass();manager.queueSceneRetirement(resource,'artwork',()=>retired++,()=>true);manager.rememberVisibilityView(residencyView(camera).matrix);manager.endVisibilityPass();
 assert.equal(manager.advanceSceneRetirement(Infinity,camera),1);assert.equal(retired,1);
 // Camera projection changes also invalidate the observed visibility.
 manager.beginVisibilityPass();manager.queueSceneRetirement(resource,'artwork',()=>retired++,()=>true);manager.rememberVisibilityView(residencyView(camera).matrix);manager.endVisibilityPass();
 camera.aspect=2;camera.updateProjectionMatrix();manager.beginMaintenance();assert.equal(manager.advanceSceneRetirement(Infinity,camera),0);assert.equal(retired,1);
 // An interrupted visibility traversal cannot authorize retirement.
 manager.beginVisibilityPass();manager.queueSceneRetirement(resource,'artwork',()=>retired++,()=>true);manager.endVisibilityPass();assert.equal(manager.advanceSceneRetirement(Infinity,camera),0);assert.equal(retired,1);
});
