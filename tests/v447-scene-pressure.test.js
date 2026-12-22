import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {LargeArtworkUploads} from '../src/artwork-image-residency.js';
import {RenderMemoryManager,residencyView} from '../src/render-residency.js';
import {OuterCity} from '../src/outer-city.js';
import {updateArtworkModelResidency} from '../src/artwork-surface.js';
import {retireArtworkVideoScratch,updateArtworkVideoFrame} from '../src/artwork-video-view.js';
const MiB=1024*1024;
const camera=()=>{const c=new THREE.PerspectiveCamera(55,1,.1,400);c.position.set(0,4,0);c.lookAt(0,4,-10);return c;};
const manager=()=>new RenderMemoryManager({mobile:true,deferSceneRetirement:true});
function pass(m,c,observe){m.beginVisibilityPass();const v=residencyView(c);observe(v);m.rememberVisibilityView(v.matrix);m.endVisibilityPass();}
test('V446 measured 540 MiB unmanaged pressure rejects optional original uploads even with historical savings; real visibility still admitted',()=>{
 let external=540*MiB;
 const uploads=new LargeArtworkUploads({}, {strictScenePressure:true,peakBudgetBytes:384*MiB,budgetBytes:192*MiB,overflowWorkingSetBytes:96*MiB,externalBytes:()=>external,verifiedSavings:()=>100*MiB,verifiedBufferSavings:()=>100*MiB});
 assert.equal(uploads.makeRoom(null,18*MiB,true,14*MiB),false);
 assert.equal(uploads.scenePressure(),true);
 assert.equal(uploads.makeRoom(null,18*MiB,false,14*MiB),true);
 external=200*MiB;assert.equal(uploads.makeRoom(null,18*MiB,true,14*MiB),true);assert.equal(uploads.scenePressure(),false);
});
test('pressure retirement at exact final camera drains one job; old camera still fails closed and routine frames do no work',()=>{
 const m=manager(),c=camera(),a={},b={};let retired=0;
 const observe=()=>{for(const key of [a,b])m.queueSceneRetirement(key,'rubble',()=>retired++,()=>true);};
 pass(m,c,observe);c.lookAt(5,4,-10);
 assert.equal(m.retireAtPressureBoundary(1000,c,true),0);
 pass(m,c,observe);
 assert.equal(m.retireAtPressureBoundary(1000,c,false),0);
 assert.equal(m.retireAtPressureBoundary(1000,c,true),1);
 assert.equal(m.retireAtPressureBoundary(1100,c,true),0);
 assert.equal(retired,1);assert.equal(m.retireAtPressureBoundary(1250,c,true),1);assert.equal(retired,2);
});
test('pressure retires cold ruin outside guard without removing original geometry; visible return cancels retirement',()=>{
 const m=manager(),c=camera(),scene=new THREE.Scene(),root=new THREE.Group(),g=new THREE.BoxGeometry(),mat=new THREE.MeshBasicMaterial();
 root.add(new THREE.Mesh(g,mat));root.position.z=45;scene.add(root);root.updateMatrixWorld(true);
 const effect={root,staticRubble:true,worldBounds:new THREE.Box3().setFromObject(root),lastVisibleAt:performance.now()-6000};
 const city=Object.assign(Object.create(OuterCity.prototype),{chunks:new Map([[0,effect]]),ambientEnabled:false,visibilityBatches:[],memoryManager:m});
 let retired=0;g.addEventListener('dispose',()=>retired++);
 pass(m,c,v=>city.prepareVisibility(c,v,true));assert.equal(m.sceneRetirements.size,1);
 c.lookAt(0,0,45);pass(m,c,v=>city.prepareVisibility(c,v,true));assert.equal(m.sceneRetirements.size,0);assert.equal(retired,0);
 c.lookAt(0,4,-10);effect.lastVisibleAt=performance.now()-6000;pass(m,c,v=>city.prepareVisibility(c,v,true));
 assert.equal(m.retireAtPressureBoundary(1000,c,true),1);assert.equal(retired,1);assert.equal(root.parent,scene);assert.equal(g.attributes.position.count,24);
 c.lookAt(0,0,45);pass(m,c,v=>city.prepareVisibility(c,v,true));assert.equal(effect.gpuReleased,false);assert.equal(root.visible,true);
});
test('cold custom 3D artwork frees only GPU handles, keeps exact geometry, map data, material, and ownership',()=>{
 const m=manager(),c=camera(),scene=new THREE.Scene(),root=new THREE.Group(),g=new THREE.BoxGeometry(),pixels=new Uint8Array([1,2,3,255]),tex=new THREE.DataTexture(pixels,1,1),mat=new THREE.MeshBasicMaterial({map:tex});
 root.userData={model:true,record:{mediaId:'private-model'}};root.add(new THREE.Mesh(g,mat));scene.add(root);
 let retiredG=0,retiredT=0,retiredM=0;g.addEventListener('dispose',()=>retiredG++);tex.addEventListener('dispose',()=>retiredT++);mat.addEventListener('dispose',()=>retiredM++);
 pass(m,c,()=>updateArtworkModelResidency(root,0,m,true,true));pass(m,c,()=>updateArtworkModelResidency(root,5000,m,true,true));assert.equal(m.sceneRetirements.size,1);
 pass(m,c,()=>updateArtworkModelResidency(root,5001,m,false,true));assert.equal(m.sceneRetirements.size,0);
 pass(m,c,()=>updateArtworkModelResidency(root,5100,m,true,true));pass(m,c,()=>updateArtworkModelResidency(root,10100,m,true,true));
 assert.equal(m.retireAtPressureBoundary(10200,c,true),1);assert.deepEqual([retiredG,retiredT,retiredM],[1,1,0]);assert.equal(tex.image.data,pixels);assert.equal(root.parent,scene);
 pass(m,c,()=>updateArtworkModelResidency(root,10300,m,false,true));assert.equal(root.userData.modelResidency.dormant,false);
});
test('pressure cold video retains exact native RGBA and wakes unchanged',()=>{
 const m=manager(),c=camera(),pixels=new Uint8Array([1,2,3,255]),texture=new THREE.DataTexture(pixels,1,1);
 const s={texture,copyVisible:false,disposed:false,capture:null,video:{paused:true,readyState:0},wanted:false,request:null,gpuDormant:false};let disposed=0;texture.addEventListener('dispose',()=>disposed++);
 pass(m,c,()=>retireArtworkVideoScratch(s,0,m,true,5000));pass(m,c,()=>retireArtworkVideoScratch(s,5000,m,true,5000));
 assert.equal(m.retireAtPressureBoundary(5000,c,true),1);assert.equal(disposed,1);
 updateArtworkVideoFrame(s,true,m);assert.equal(s.gpuDormant,false);assert.equal(texture.image.data,pixels);
});
test('pressure does not prepare intact buildings speculatively but a collapsed building is still admitted',()=>{
 const c=camera(),city=Object.assign(Object.create(OuterCity.prototype),{chunkBuildQueue:[]});
 const lot={x:0,z:-15,width:3,depth:3,height:3};
 const optional={lot,activate:false},actual={lot:{...lot,x:1},activate:true};
 city.chunkBuildQueue.push(optional,actual);
 assert.equal(city.selectChunkJob(c,true),actual);
 assert.equal(city.selectChunkJob(c,true),null);
 assert.equal(city.selectChunkJob(c,false),optional);
});

test('context generation invalidates every mip owner even if an optional disposal faults',()=>{
 const uploads=new LargeArtworkUploads({},{}),bad={texture:{},nativeMipTail:{confirmed:true}},good={texture:{}},observed=[];
 uploads.members=new Set([bad,good]);uploads.generation=5;uploads.pending.add({});uploads.confirmed.set({},1);uploads.flight={};uploads.retirementFlight={};
 uploads.dropMipTail=member=>{observed.push(member);assert.equal(uploads.lost,true);if(member===bad)throw Error('optional disposal');};
 const saved=console.warn;console.warn=()=>{};
 try{uploads.invalidate(true);assert.equal(uploads.generation,6);assert.equal(uploads.lost,true);assert.equal(uploads.pending.size,0);assert.equal(uploads.confirmed.size,0);assert.equal(uploads.flight,null);assert.equal(uploads.retirementFlight,null);assert.equal(bad.nativeMipTail.confirmed,false);assert.deepEqual(observed,[bad,good]);
 uploads.invalidate(false);assert.equal(uploads.generation,7);assert.equal(uploads.lost,false);assert.deepEqual(observed,[bad,good,bad,good]);}
 finally{console.warn=saved;}
});
