import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {CITY_LOTS} from '../src/shared/city-layout.js';
import {OuterCity} from '../src/outer-city.js';
import {packedRubbleMaterial} from '../src/city-ruins-vfx.js';
import {RenderMemoryManager,residencyView} from '../src/render-residency.js';
import {stepParkedVideoFrameArchive,staticTextureArchiveBytes,forgetStaticTexture} from '../src/static-texture-archive.js';
import {retireArtworkVideoScratch,updateArtworkVideoFrame} from '../src/artwork-video-view.js';
const city=()=>Object.assign(Object.create(OuterCity.prototype),{chunks:new Map(),preparedChunks:new Map(),preparingChunks:new Map(),chunkBuildQueue:[],root:new T.Group(),mobile:true,rubbleMaterial:packedRubbleMaterial(),ambientEnabled:false,visibilityBatches:[]});
const lot={...CITY_LOTS[2],x:0,z:65,yaw:0};
const cam=()=>{const c=new T.PerspectiveCamera(55,1,.1,250);c.position.set(0,4,0);c.lookAt(0,4,-10);return c;};
function snapshot(root){root.updateMatrixWorld(true);const chunks=[];root.traverse(o=>{if(!o.isMesh)return;const g=o.geometry;chunks.push({matrix:o.matrixWorld.toArray(),index:Array.from(g.index.array),attributes:Object.fromEntries(Object.entries(g.attributes).map(([name,a])=>[name,Array.from(a.array)]))});});return chunks;}
function complete(c,camera=null){for(let i=0;i<lot.floors+5;i++)c.stepChunkPreparation(camera,true);}
function visibility(m,c,camera){m.beginVisibilityPass();const v=residencyView(camera);c.prepareVisibility(camera,v,true);m.rememberVisibilityView(v.matrix);m.endVisibilityPass();}
test('pressure cold historical ruin releases CPU root, retains deterministic seed, returns identical geometry and matrices',()=>{
 const c=city(),camera=cam(),m=c.memoryManager=new RenderMemoryManager({mobile:true,deferSceneRetirement:true});
 c.createChunks(lot,3,false);complete(c);const old=c.chunks.get(lot.index);const expected=snapshot(old.root);
 old.lastVisibleAt=performance.now()-6000;let disposed=0;old.root.traverse(o=>o.geometry?.addEventListener('dispose',()=>disposed++));
 visibility(m,c,camera);assert.equal(m.sceneRetirements.get(old)?.kind,'rubbleSeed');
 camera.lookAt(0,1,65);visibility(m,c,camera);assert.equal(m.sceneRetirements.size,0);assert.equal(disposed,0);
 camera.lookAt(0,4,-10);old.lastVisibleAt=performance.now()-6000;visibility(m,c,camera);assert.equal(m.retireAtPressureBoundary(1000,camera,true),1);
 assert.equal(c.chunks.size,0);assert.equal(old.root.parent,null);assert.ok(disposed>0);assert.equal(c.preparingChunks.get(lot.index).root,null);assert.equal(c.preparingChunks.get(lot.index).cold,true);
 for(let i=0;i<30;i++)c.stepChunkPreparation(camera,true);assert.equal(c.chunks.size,0);assert.ok(!c.chunkBuildCurrent);
 camera.lookAt(0,1,65);complete(c,camera);assert.deepEqual(snapshot(c.chunks.get(lot.index).root),expected);
 c.disposePreparedChunks(c.chunks.get(lot.index));c.rubbleMaterial.dispose();
});
test('pressure historical nearby offscreen remains a descriptor; turning away from partial cancels without loss',()=>{
 const c=city(),camera=cam(),near={...lot,z:25};
 c.createChunks(near,3,false);c.stepChunkPreparation(camera,true);assert.ok(!c.chunkBuildCurrent);
 camera.lookAt(0,1,25);c.stepChunkPreparation(camera,true);assert.equal(c.chunkBuildCurrent.step,1);
 camera.lookAt(0,4,-10);c.stepChunkPreparation(camera,true);assert.ok(!c.chunkBuildCurrent);const job=c.preparingChunks.get(near.index);assert.equal(job.root,null);assert.equal(job.step,0);
 camera.lookAt(0,1,25);complete(c,camera);assert.equal(c.chunks.size,1);c.disposePreparedChunks(c.chunks.get(near.index));c.rubbleMaterial.dispose();
});
test('parked video frame archive runs in small steps and preserves full native RGBA on restore and replacement',()=>{
 const pixels=new Uint8Array(512*512*4);for(let i=0;i<pixels.length;i+=4){pixels[i]=42;pixels[i+1]=51;pixels[i+2]=87;pixels[i+3]=255;}
 const texture=new T.DataTexture(pixels,512,512);texture.userData.templeArtworkVideo=true;
 let work=null,steps=0,result;do{result=stepParkedVideoFrameArchive(texture,work);work=result.work;steps++;}while(!result.done);
 assert.equal(steps,4);assert.ok(result.saved>pixels.byteLength*.9);assert.ok(staticTextureArchiveBytes(texture.source)<pixels.byteLength*.1);
 assert.deepEqual(texture.image.data,pixels);texture.onUpdate();assert.ok(staticTextureArchiveBytes(texture.source)<pixels.byteLength*.1);
 const next=pixels.slice();next[0]=99;texture.image.data=next;assert.equal(staticTextureArchiveBytes(texture.source),null);assert.equal(texture.image.data,next);
 forgetStaticTexture(texture);texture.dispose();
});
test('parked video uses only existing retirement lane under pressure and cancels partial on visible return',()=>{
 const pixels=new Uint8Array(512*512*4).fill(5),texture=new T.DataTexture(pixels,512,512);texture.userData.templeArtworkVideo=true;
 const s={texture,width:512,height:512,copyVisible:false,disposed:false,capture:null,video:{paused:true,readyState:0},wanted:false,parked:true,request:null,gpuDormant:true};
 const m=new RenderMemoryManager({mobile:true,deferSceneRetirement:true});
 function observe(now){m.beginVisibilityPass();retireArtworkVideoScratch(s,now,m,true,5000);m.endVisibilityPass();}
 observe(0);observe(5000);assert.equal(m.sceneRetirements.get(s)?.kind,'videoFrameArchive');
 m.beginMaintenance();assert.equal(m.advanceSceneRetirement(1),1);assert.ok(s.parkedArchiveWork);assert.equal(texture.image.data,pixels);
 updateArtworkVideoFrame(s,true,m);assert.equal(s.parkedArchiveWork,null);assert.equal(texture.image.data,pixels);
 texture.dispose();
});
