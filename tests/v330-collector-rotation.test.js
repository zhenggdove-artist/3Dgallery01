import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CollectorView} from '../src/collector-view.js';
import {uiLanguage} from '../src/ui-language.js';
import {LargeArtworkUploads,prepareOriginalImageSource} from '../src/artwork-image-residency.js';
import {NativeArtworkLoadQueue} from '../src/native-artwork-load-queue.js';

test('collector speech uses new camera pose before renderer updates matrices',()=>{
 const view=new CollectorView(new T.Scene(),{});
 view.root=new T.Group();view.root.userData.chatHeadY=2.8;
 view.ring={material:{},rotation:{}};view.gun={};view.muzzle={};view.labelLanguage=uiLanguage();view.label={material:{}};
 view.speech={style:{},hidden:true,remove(){}};view.speechUntil=performance.now()+3000;
 const camera=new T.PerspectiveCamera(60,1,.1,200);camera.position.set(0,7,20);camera.lookAt(0,7,40);camera.updateMatrixWorld(true);
 camera.lookAt(0,7,0);
 const oldWidth=Object.getOwnPropertyDescriptor(globalThis,'innerWidth'),oldHeight=Object.getOwnPropertyDescriptor(globalThis,'innerHeight');
 Object.defineProperty(globalThis,'innerWidth',{value:800,configurable:true});Object.defineProperty(globalThis,'innerHeight',{value:800,configurable:true});
 try{view.update(0,camera);assert.equal(view.speech.hidden,false);assert.ok(parseFloat(view.speech.style.left)>0);camera.lookAt(0,7,40);view.update(0,camera);assert.equal(view.speech.hidden,true);}
 finally{for(const [key,old] of [['innerWidth',oldWidth],['innerHeight',oldHeight]])if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key];}
});

test('optional artwork mip deferral uses existing lane, waits for urgent work, never reserves another original',async()=>{
 const uploads=new LargeArtworkUploads({},{}),queue=new NativeArtworkLoadQueue();
 const texture=new T.DataTexture(new Uint8Array(16),2,2);
 const member={texture};await prepareOriginalImageSource(texture.source,new Blob([]),'application/octet-stream');
 uploads.ready=()=>true;uploads.mipReserve=()=>16;let copies=0;
 uploads.prepareMipTail=async()=>{copies++;};
 uploads.deferredTails.add(member);
 let finish;const urgent=queue.enqueue('visible',()=>new Promise(r=>{finish=r;}),3);
 await Promise.resolve();assert.equal(uploads.resumeDeferredTail(queue),false);assert.equal(copies,0);
 finish();await urgent;assert.equal(uploads.resumeDeferredTail(queue),true);
 await new Promise(resolve=>setImmediate(resolve));assert.equal(copies,1);assert.equal(uploads.deferredTails.size,0);
 assert.equal(uploads.resumeDeferredTail(queue),false);
 uploads.deferredTails.add(member);member.removed=true;assert.equal(uploads.resumeDeferredTail(queue),false);assert.equal(copies,1);
});

test('collector remains active and retries a failed canvas label without replacing an existing sprite',()=>{
 const view=new CollectorView(new T.Scene(),{});
 view.root=new T.Group();view.root.userData.chatHeadY=2.8;
 view.ring={material:{},rotation:{}};view.gun={};view.muzzle={};
 const old=Object.getOwnPropertyDescriptor(globalThis,'document');
 let attempts=0;
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement(){return {width:0,height:0,getContext(){attempts++;return attempts===1?null:{clearRect(){},strokeText(){},fillText(){}};}};}}});
 try{view.update(0);assert.equal(view.root.visible,true);assert.equal(attempts,1);assert.equal(view.label,undefined);view.update(0);assert.equal(attempts,1);view.labelRetryAt=0;view.update(0);assert.equal(view.label.isSprite,true);assert.equal(view.label.position.y,3.15);assert.equal(attempts,2);}
 finally{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document;}
});

test('immutable island attribute candidates are unique and do not include positions, indices or dynamic data',async()=>{
 const {islandImmutableAttributes}=await import('../src/island-enemies.js');
 const g=new T.BufferGeometry(),position=new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3);
 const normal=new T.Float32BufferAttribute([0,0,1,0,0,1,0,0,1],3),uv=new T.Float32BufferAttribute([0,0,1,0,0,1],2).setUsage(T.DynamicDrawUsage);
 g.setAttribute('position',position);g.setAttribute('normal',normal);g.setAttribute('uv',uv);g.setIndex([0,1,2]);
 const a=new T.Group(),b=new T.Group();a.add(new T.Mesh(g));b.add(new T.Mesh(g));
 assert.deepEqual(islandImmutableAttributes([a,b]),[normal]);
});
test('island filtered clips keep exact track data without allocating a second copy',async()=>{
 const {sharedIslandClips}=await import('../src/reletter/island-actors.js');
 const t=new T.VectorKeyframeTrack('arm.position',[0,1],[0,0,0,1,2,3]),hips=new T.VectorKeyframeTrack('hips.position',[0,1],[0,0,0,1,0,0]);
 const original=new T.AnimationClip('Walk',1,[t,hips],T.NormalAnimationBlendMode),asset={animations:[original]};
 const [filtered]=sharedIslandClips(asset);
 assert.equal(filtered.tracks.length,1);assert.equal(filtered.tracks[0],t);assert.equal(filtered.tracks[0].values,t.values);
 assert.equal(filtered.duration,original.duration);assert.equal(filtered.blendMode,original.blendMode);assert.equal(original.tracks.length,2);
 assert.equal(sharedIslandClips(asset)[0],filtered);
 const one=new T.Object3D(),two=new T.Object3D();
 const a=new T.Object3D(),b=new T.Object3D();a.name=b.name='arm';one.add(a);two.add(b);
 const m1=new T.AnimationMixer(one),m2=new T.AnimationMixer(two);m1.clipAction(filtered).play();m2.clipAction(filtered).play();m1.update(.25);m2.update(.75);
 assert.deepEqual(a.position.toArray(),[.25,.5,.75]);assert.deepEqual(b.position.toArray(),[.75,1.5,2.25]);assert.deepEqual(Array.from(t.values),[0,0,0,1,2,3]);
});

test('thin offscreen artwork does not require a texture just because its bounding sphere intersects',async()=>{
 const {artworkDepthMayDraw,artworkPartMayDraw}=await import('../src/artwork-mip-demand.js');
 const camera=new T.OrthographicCamera(-1,1,1,-1,.1,100);
 camera.position.z=10;camera.updateMatrixWorld(true);
 const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 const root=new T.Group(),material=new T.MeshBasicMaterial();material.userData.flatArtwork=true;
 const part=new T.Mesh(new T.PlaneGeometry(.2,20),material);root.add(part);root.position.x=3;root.updateMatrixWorld(true);
 assert.equal(frustum.intersectsObject(part),true,'old sphere false positive');
 assert.equal(artworkPartMayDraw(part,frustum),false);
 assert.equal(artworkDepthMayDraw(root,{front:part},frustum),false);
 root.position.x=.95;assert.equal(artworkDepthMayDraw(root,{front:part},frustum),true,'edge pixels remain');
 root.position.x=3;part.frustumCulled=false;assert.equal(artworkDepthMayDraw(root,{front:part},frustum),true,'explicit no-cull fails open');
 part.frustumCulled=true;material.userData.flatArtwork=false;assert.equal(artworkDepthMayDraw(root,{front:part},frustum),true,'unknown shaders fail open');
 material.dispose();part.geometry.dispose();
});
