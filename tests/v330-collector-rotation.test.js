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
 view.ring={material:{},rotation:{}};view.gun={};view.muzzle={};view.labelLanguage=uiLanguage();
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
