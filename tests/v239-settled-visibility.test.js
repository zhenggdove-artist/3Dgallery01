import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {GrassField} from '../src/grass-field.js';
import {OuterCity} from '../src/outer-city.js';
import {RenderMemoryManager,residencyView} from '../src/render-residency.js';

test('settled grass removes only conservative offscreen tiles and wakes newly visible ones immediately',()=>{
 const grass=new GrassField(new THREE.Scene(),{mobile:true,count:1800}),camera=new THREE.PerspectiveCamera(55,4/3,.1,400);
 try{
  camera.position.set(55,3,35);camera.lookAt(55,1,95);
  let view=residencyView(camera);grass.prepareVisibility(camera,view,600);
  const d=grass.innerVisibility;
  assert.ok(d.exactNeeded<d.count);
  // Reproduce a previously retained superset: all exact tiles plus
  // conservative offscreen tiles, with unchanged authored buffers.
  d.active.fill(1);d.covered=d.count;d.repack();
  const before=d.instances;
  for(let i=0;i<12;i++)grass.prepareVisibility(camera,residencyView(camera),600);
  assert.ok(d.instances<before);assert.equal(d.covered,d.exactNeeded);
  for(let i=0;i<d.boxes.length;i++)assert.equal(d.active[i],+view.frustum.intersectsBox(d.boxes[i].box));
  const repacks=d.stats.repacks;
  for(let i=0;i<30;i++)grass.prepareVisibility(camera,residencyView(camera),600);
  assert.equal(d.stats.repacks,repacks);
  camera.lookAt(95,1,-15);view=residencyView(camera);grass.prepareVisibility(camera,view,600);
  for(const [,data] of grass.visibilityPairs)for(let i=0;i<data.boxes.length;i++)
   if(view.frustum.intersectsBox(data.boxes[i].box))assert.equal(data.active[i],1);
 }finally{grass.dispose();}
});

test('city compacts once on a settled camera, retains guard during movement',()=>{
 const camera=new THREE.PerspectiveCamera(55,1,.1,400),calls=[];
 const city=Object.assign(Object.create(OuterCity.prototype),{chunks:new Map(),ambientEnabled:false,visibilityBatches:[{prepare:(...args)=>calls.push(args)}]});
 camera.position.set(0,4,0);camera.lookAt(0,4,-10);
 for(let i=0;i<20;i++)city.prepareVisibility(camera,residencyView(camera));
 assert.equal(calls.length,2);assert.ok(calls[0][1]);assert.equal(calls[1].length,1);
 camera.lookAt(10,4,0);city.prepareVisibility(camera,residencyView(camera));
 assert.equal(calls.length,3);assert.ok(calls[2][1]);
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
