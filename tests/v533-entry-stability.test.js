import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {NumberedWeaponEffects,REQUESTED_VFX,nativeWarmCopyPlan} from '../src/numbered-weapon-effects.js';
import {prepareGalleryMedia,settleEntryGalleryCache} from '../src/artwork-media-cache.js';
import {retainAtlas} from '../src/paper-model.js';
import {readFileSync} from 'node:fs';

test('numbered warmup fences each unchanged native reserve before the next allocation',async()=>{
 const v=new NumberedWeaponEffects(new THREE.Scene()),camera=new THREE.PerspectiveCamera();
 let created=0,drawn=0,completed=0,prior='initial';
 const renderer={getRenderTarget:()=>prior,setRenderTarget:x=>prior=x,compileAsync:async()=>{},render(){drawn++;},getContext:()=>({isContextLost:()=>false})};
 v.create=()=>{assert.equal(created,completed,'previous native copy still queued');created++;return {group:new THREE.Group(),update(){},reset(){},dispose(){assert.fail('valid warm reserve disposed')}}};
 const expected=[...new Map(Object.values(REQUESTED_VFX).map(s=>[s.asset,s])).values()].reduce((n,s)=>n+nativeWarmCopyPlan(s).length,0);
 assert.equal(await v.warm(renderer,camera,async()=>{assert.equal(drawn,created);completed++;}),expected);
 assert.equal(created,expected);assert.equal(completed,expected);assert.equal([...v.prewarmed.values()].reduce((n,a)=>n+a.length,0),expected);
 assert.equal(prior,'initial');
});
test('cache deadline aborts active encoded requests, never launches the next download; originals remain available via normal loader',async()=>{
 const control=new AbortController(),records=[{mediaId:'A'},{mediaId:'B'},{mediaId:'C'}];let started=0,cancelled=0;
 const storage={open:async()=>({match:async()=>null,put:async()=>assert.fail('aborted stream must not be cached')})};
 const fetcher=(_url,{signal})=>new Promise((resolve,reject)=>{started++;signal.addEventListener('abort',()=>{cancelled++;reject(Error('aborted'));},{once:true});});
 const pending=prepareGalleryMedia(records,'https://fixture.invalid',()=>{},storage,fetcher,{concurrency:2,signal:control.signal});
 await settleEntryGalleryCache(pending,control,{graceMs:20});
 assert.equal(control.signal.aborted,true);
 assert.deepEqual(await pending,{total:3,cached:0,failed:3});assert.equal(started,2);assert.equal(cancelled,2);
});
test('completed archive never incurs the deadline or cancels its healthy streams',async()=>{
 const control=new AbortController();await settleEntryGalleryCache(Promise.resolve(),control,{graceMs:1});assert.equal(control.signal.aborted,false);
});
test('packed guard atlas restores exact original RGBA at first upload and native restoration',()=>{
 const pixels=new Uint8Array(1024*512*4);pixels.fill(7);pixels[73]=99;const map=new THREE.Texture();const image=retainAtlas(map,pixels,1024,512);
 assert.equal(map.isDataTexture,true);assert.deepEqual(image.data,pixels);map.onUpdate();assert.deepEqual(image.data,pixels);map.onUpdate();
 pixels[73]=11;assert.equal(image.data[73],99,'archive owns original bytes independently');
 const src=readFileSync(new URL('../src/paper-model.js',import.meta.url),'utf8');
 assert.match(src,/if\(!packed\)return \{width,height,data\};[\s\S]*?data=null;\s*map\.onUpdate/);
});

test('severe Apple allocation pressure defers only off-range background installs',async()=>{
 const {LargeArtworkUploads}=await import('../src/artwork-image-residency.js');
 const {deferColdArtworkInstall}=await import('../src/artwork-visibility.js');
 const u=Object.create(LargeArtworkUploads.prototype);Object.assign(u,{strictScenePressure:true,peakBudgetBytes:402653184,overflowWorkingSetBytes:100663296,lastExternal:530391512,lastNative:0});
 const eye={x:0,y:0,z:0},range=60,decision=p=>deferColdArtworkInstall(p,eye,range,{pressure:u.scenePressure(),guardRange:u.sceneSeverePressure()?range:75});
 assert.equal(u.sceneSeverePressure(),true);assert.equal(decision([61,0,0]),true);assert.equal(decision([60,0,0]),false);assert.equal(decision(null),false);
 u.lastExternal=450000000;assert.equal(u.sceneSeverePressure(),false);assert.equal(decision([61,0,0]),false);
 u.lastExternal=200000000;assert.equal(decision([90,0,0]),false);
});
