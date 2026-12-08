import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {LargeArtworkUploads,prepareOriginalImageSource,registerOriginalImageMember,removeOriginalImageMember,releaseOriginalImageSource,ensureOriginalImageSource,staticLargeJPEG,largeArtworkMember,originalImageResidencyStats} from '../src/artwork-image-residency.js';
import {NativeArtworkLoadQueue} from '../src/native-artwork-load-queue.js';
const jpeg=(mpf=false)=>new Blob([Uint8Array.from([255,216,...(mpf?[255,226,0,6,77,80,70,0]:[]),255,192,0,8,8,8,0,8,0,3,255,218,0,2,255,217])],{type:'image/jpeg'});
function mockRenderer(){
 let lost=false,fail=false,props=new WeakMap();const tracked=new WeakSet();const gl={NO_ERROR:0,getError:()=>fail?1285:0,isContextLost:()=>lost};
 return {properties:{get(o){if(!props.has(o))props.set(o,{});return props.get(o);}},getContext:()=>gl,initTexture(t){if(fail)return;if(!tracked.has(t)){tracked.add(t);t.addEventListener('dispose',()=>props.delete(t));}const p=this.properties.get(t);p.__version=t.version;p.__webglTexture={};this.properties.get(t.source).__version=t.source.version;t.onUpdate?.(t);},lose(){lost=true;props=new WeakMap();},restore(){lost=false;},fail(v){fail=v;}};
}
async function fixture(wait=async()=>true){
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'navigator');Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'iPhone'}});
 const r=mockRenderer(),uploads=new LargeArtworkUploads(r,{wait}),source=new T.Source({width:2048,height:2048,removeAttribute(){}});try{await prepareOriginalImageSource(source,jpeg(),'image/jpeg',uploads);}finally{if(descriptor)Object.defineProperty(globalThis,'navigator',descriptor);else delete globalThis.navigator;}
 const add=()=>{const texture=new T.Texture();texture.needsUpdate=true;texture.source=source;const m={texture};registerOriginalImageMember(m);return m;};
 return {r,uploads,source,add};
}
test('JPEG marker inspection retains EXIF/ICC metadata and rejects MPO/non-JPEG',async()=>{
 assert.equal(await staticLargeJPEG(jpeg()),true);assert.equal(await staticLargeJPEG(jpeg(true)),false);assert.equal(await staticLargeJPEG(new Blob(['x'],{type:'image/jpeg'})),false);
});
test('all shared members must be initialized and fenced; source and texture versions are unchanged when released',async()=>{
 const {uploads,source,add}=await fixture(),a=add(),b=add();assert.equal(largeArtworkMember(a),true);const v=a.texture.version,sv=source.version;
 await uploads.upload(a);uploads.maintain();assert.ok(source.data);
 await uploads.upload(b);uploads.maintain();assert.equal(source.data,null);assert.equal(a.texture.version,v);assert.equal(source.version,sv);assert.equal(uploads.ready(a),true);assert.equal(uploads.ready(b),true);
 removeOriginalImageMember(a);assert.equal(uploads.ready(b),true);releaseOriginalImageSource(source);assert.equal(source.data,null);
});
test('failed upload and failed fence never detach decoded pixels',async()=>{
 const f=await fixture(async()=>false),a=f.add();assert.equal(await f.uploads.upload(a),false);f.uploads.maintain();assert.ok(f.source.data);
 f.r.fail(true);const b=f.add();await assert.rejects(()=>f.uploads.upload(b),/unconfirmed|initialized/);f.uploads.maintain();assert.ok(f.source.data);releaseOriginalImageSource(f.source);
});
test('context loss before fence, including two consecutive losses, invalidates old completion',async()=>{
 let resolve;const f=await fixture(()=>new Promise(r=>resolve=r)),a=f.add();
 const job=f.uploads.upload(a);await new Promise(r=>setImmediate(r));f.r.lose();f.uploads.invalidate(true);f.r.restore();f.uploads.invalidate(false);f.r.lose();f.uploads.invalidate(true);resolve(true);assert.equal(await job,false);f.uploads.maintain();assert.ok(f.source.data);releaseOriginalImageSource(f.source);
});
test('desktop and non-JPEG preserve the existing source',async()=>{
 const source=new T.Source({width:2048,height:2048});const owner=new LargeArtworkUploads(mockRenderer(),{wait:async()=>true});await prepareOriginalImageSource(source,jpeg(),'image/jpeg',owner);const texture=new T.Texture();texture.source=source;const member={texture};registerOriginalImageMember(member);assert.equal(largeArtworkMember(member),false);owner.maintain();assert.ok(source.data);releaseOriginalImageSource(source);
});
test('the existing queue puts explicit work before queued cold work',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let done;const active=q.enqueue('active',()=>new Promise(r=>done=r));const cold=q.enqueue('cold',()=>order.push('cold'));const user=q.enqueue('user',()=>order.push('user'),true);await new Promise(r=>setImmediate(r));done();await Promise.all([active,cold,user]);assert.deepEqual(order,['user','cold']);
});

test('deleting the last owner during re-decode invalidates the completion; new owner pins prevent release',async()=>{
 const f=await fixture(),a=f.add();await f.uploads.upload(a);f.uploads.maintain();assert.equal(f.source.data,null);
 let resolve;const old=T.TextureLoader.prototype.loadAsync;
 try{T.TextureLoader.prototype.loadAsync=()=>new Promise(r=>resolve=r);const pending=ensureOriginalImageSource(f.source);await new Promise(r=>setImmediate(r));removeOriginalImageMember(a);releaseOriginalImageSource(f.source);resolve(new T.Texture({width:2048,height:2048,removeAttribute(){}}));await assert.rejects(pending,/invalidated/);assert.equal(f.source.data,null);}finally{T.TextureLoader.prototype.loadAsync=old;}
});
test('cold retirement never decodes just to evict; stale camera prevents disposal; wake restores original',async()=>{
 const f=await fixture(),a=f.add();await f.uploads.upload(a);f.uploads.maintain();assert.equal(f.source.data,null);let far=true,job,decodes=0;
 const q=new NativeArtworkLoadQueue(),manager={cancelSceneRetirement(){job=null;},renewSceneRetirement(){return false;},queueSceneRetirement(k,kind,dispose,valid){job={dispose,valid};return true;},recordWake(){}};
 const old=T.TextureLoader.prototype.loadAsync;
 try{
  T.TextureLoader.prototype.loadAsync=async()=>{decodes++;return new T.Texture({width:2048,height:2048,removeAttribute(){}});};
  f.uploads.observeCold(a,true,1,manager,q,()=>far);f.uploads.observeCold(a,true,15002,manager,q,()=>far);assert.equal(job.valid(),true);
  far=false;job.dispose();assert.equal(f.uploads.ready(a),true);assert.equal(decodes,0);
  far=true;f.uploads.observeCold(a,true,15003,manager,q,()=>far);job.dispose();assert.equal(a.dormant,true);assert.equal(f.source.data,null);assert.equal(f.uploads.ready(a),false);assert.equal(decodes,0);
  const version=f.source.version;far=false;f.uploads.observeCold(a,false,15004,manager,q,()=>far);assert.equal(a.dormant,false);assert.equal(f.source.version,version);assert.equal(f.uploads.needsVisibility(a),true);
  assert.equal(f.uploads.observe(a,true,q),false);await a.restoreJob;assert.equal(f.uploads.ready(a),true);assert.equal(decodes,1);f.uploads.maintain();assert.equal(f.source.data,null);releaseOriginalImageSource(f.source);
 }finally{T.TextureLoader.prototype.loadAsync=old;}
});

test('an upload completion cannot certify a source after a new member is registered',async()=>{
 let resolve;const f=await fixture(()=>new Promise(r=>resolve=r)),a=f.add();const job=f.uploads.upload(a);await new Promise(r=>setImmediate(r));const b=f.add();resolve(true);await job;f.uploads.maintain();assert.ok(f.source.data);removeOriginalImageMember(a);removeOriginalImageMember(b);releaseOriginalImageSource(f.source);
});

test('confirmed release is bounded on a forced maintenance deadline and waits for CPU pins',async()=>{
 const f=await fixture(),a=f.add(),g=await fixture(),b=g.add();
 // Reuse the same renderer/source coordinator for a separate source.
 const second=new T.Source({width:2048,height:2048,removeAttribute(){}});
 const desc=Object.getOwnPropertyDescriptor(globalThis,'navigator');Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'iPhone'}});
 try{await prepareOriginalImageSource(second,jpeg(),'image/jpeg',f.uploads);}finally{if(desc)Object.defineProperty(globalThis,'navigator',desc);else delete globalThis.navigator;}
 const t=new T.Texture();t.needsUpdate=true;t.source=second;const c={texture:t};registerOriginalImageMember(c);
 const {pinOriginalImageSource}=await import('../src/artwork-image-residency.js');
 const unpin=pinOriginalImageSource(f.source);await f.uploads.upload(a);await f.uploads.upload(c);
 f.uploads.maintain(null,1);assert.ok(f.source.data);assert.equal(second.data,null);
 unpin();f.uploads.maintain(null,1);assert.equal(f.source.data,null);
 releaseOriginalImageSource(f.source);releaseOriginalImageSource(second);removeOriginalImageMember(b);releaseOriginalImageSource(g.source);
});

 test('RGBA8 estimate counts full mip levels and handles, not just detached CPU pixels',async()=>{
  const {rgba8TextureBytes}=await import('../src/artwork-image-residency.js');
  assert.equal(rgba8TextureBytes(4,2,true),44);assert.equal(rgba8TextureBytes(4,2,false),32);
  const f=await fixture(),a=f.add();await f.uploads.upload(a);f.uploads.maintain();const root={};
  const j=originalImageResidencyStats([root],new Map([[root,a]])).largeJPEG;
  assert.equal(j.estimatedNativeBytes,0);assert.equal(j.residentGPUHandles,1);assert.equal(j.estimatedResidentRGBA8Bytes,rgba8TextureBytes(2048,2048,true));releaseOriginalImageSource(f.source);
 });

 test('initially distant source is parked without allocating a GPU texture; same-source live owner stays valid',async()=>{
  const f=await fixture(),a=f.add();assert.equal(f.uploads.parkUnseen(a),true);assert.equal(a.dormant,true);assert.equal(f.source.data,null);assert.equal(f.uploads.ready(a),false);
  const old=T.TextureLoader.prototype.loadAsync;let decodes=0;
  try{T.TextureLoader.prototype.loadAsync=async()=>{decodes++;return new T.Texture({width:2048,height:2048,removeAttribute(){}});};
   const b=f.add();await f.uploads.upload(b);f.uploads.maintain();assert.equal(f.source.data,null);assert.equal(f.uploads.ready(b),true);assert.equal(decodes,1);assert.equal(f.uploads.ready(a),false);
   assert.equal(await f.uploads.upload(b),true);assert.equal(decodes,1);assert.equal(f.uploads.ready(b),true);
  }finally{T.TextureLoader.prototype.loadAsync=old;releaseOriginalImageSource(f.source);}
 });
 test('certified texture reuse does not submit an extra GPU fence',async()=>{
  let waits=0;const f=await fixture(async()=>{waits++;return true;}),a=f.add();await f.uploads.upload(a);f.uploads.maintain();assert.equal(waits,1);assert.equal(await f.uploads.upload(a),true);assert.equal(waits,1);releaseOriginalImageSource(f.source);
 });
