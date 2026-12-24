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

// These fixtures inspect the encoded directory only; the native image object
// remains authoritative and is never repacked, resampled or color-converted.
const pngChunk=(tag,n=0)=>{const b=new Uint8Array(n+12);new DataView(b.buffer).setUint32(0,n);b.set([...tag].map(c=>c.charCodeAt(0)),4);return b;};
const png=(animated=false)=>new Blob([Uint8Array.of(137,80,78,71,13,10,26,10),pngChunk('IHDR',13),...(animated?[pngChunk('acTL',8)]:[]),pngChunk('IDAT',2),pngChunk('IEND')],{type:'image/png'});
function webp(animated=false){const b=new Uint8Array(12+18+10);b.set([82,73,70,70],0);new DataView(b.buffer).setUint32(4,b.length-8,true);b.set([87,69,66,80,86,80,56,88],8);new DataView(b.buffer).setUint32(16,10,true);b[20]=animated?2:0;b.set([86,80,56,32],30);new DataView(b.buffer).setUint32(34,2,true);return new Blob([b],{type:'image/webp'});}
test('static PNG/WebP may use native recovery, but APNG/animated WebP cannot',async()=>{
 const {isStaticArtworkImage}=await import('../src/artwork-image-residency.js');
 for(const [blob,valid] of [[png(),true],[png(true),false],[webp(),true],[webp(true),false]])assert.equal(await isStaticArtworkImage(blob,blob.type),valid);
});
test('the serial installer can release a certified source before the next decode without touching unrelated owners',async()=>{
 const f=await fixture(),a=f.add();const g=await fixture(),b=g.add();
 await f.uploads.upload(a);assert.ok(f.source.data);assert.equal(f.uploads.releaseConfirmed(a),true);assert.equal(f.source.data,null);assert.ok(g.source.data);assert.equal(f.uploads.ready(a),true);
 assert.equal(f.uploads.releaseConfirmed(a),false);removeOriginalImageMember(a);removeOriginalImageMember(b);releaseOriginalImageSource(f.source);releaseOriginalImageSource(g.source);
});
test('static PNG and WebP retain exact native source until a real completion fence, then release and remain reconstructible',async()=>{
 const desc=Object.getOwnPropertyDescriptor(globalThis,'navigator');Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'iPhone'}});
 try{for(const blob of [png(),webp(),png(true),webp(true)]){
  const renderer=mockRenderer(),uploads=new LargeArtworkUploads(renderer,{wait:async()=>true});const source=new T.Source({width:2048,height:2048,removeAttribute(){}});await prepareOriginalImageSource(source,blob,blob.type,uploads);
  const texture=new T.Texture();texture.needsUpdate=true;texture.source=source;const member={texture};registerOriginalImageMember(member);const eligible=await (await import('../src/artwork-image-residency.js')).isStaticArtworkImage(blob,blob.type);
  assert.equal(largeArtworkMember(member),eligible);assert.equal(uploads.releaseConfirmed(member),false);assert.ok(source.data);
  if(eligible){await uploads.upload(member);assert.equal(uploads.releaseConfirmed(member),true);assert.equal(source.data,null);assert.equal(uploads.ready(member),true);}
  else assert.ok(source.data);
  removeOriginalImageMember(member);releaseOriginalImageSource(source);
 }}finally{if(desc)Object.defineProperty(globalThis,'navigator',desc);else delete globalThis.navigator;}
});

test('validated baseline-primary and auxiliary MPF keeps the complete original file; malformed MPF stays rejected',async()=>{
 const {makeMPF}=await import('./fixtures/mpf-jpeg.js'),{staticJPEGKind}=await import('../src/shared/static-artwork-jpeg.js');
 const blob=makeMPF(jpeg(),jpeg());assert.equal(await staticJPEGKind(blob),2);
 const bytes=new Uint8Array(await blob.arrayBuffer());bytes[10+66]=0x80;assert.equal(await staticJPEGKind(new Blob([bytes],{type:blob.type})),0);
 assert.equal(await staticJPEGKind(new Blob([blob,Uint8Array.of(255,217)],{type:blob.type})),0);
 assert.equal(await staticJPEGKind(jpeg(true)),0);
});
test('actual visible restores take precedence over speculative guard jobs, FIFO within priority',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let release;
 const a=q.enqueue('active',()=>new Promise(r=>release=r)),cold=q.enqueue('cold',()=>order.push('cold')),guard=q.enqueue('guard',()=>order.push('guard'),1),visible=q.enqueue('visible',()=>order.push('visible'),2);
 await new Promise(r=>setImmediate(r));release();await Promise.all([a,cold,guard,visible]);assert.deepEqual(order,['visible','guard','cold']);
});
test('a speculative restore that is no longer visible does not decode or upload',async()=>{
 const f=await fixture(),a=f.add();assert.equal(f.uploads.parkUnseen(a),true);a.dormant=false;let needed=true,release;
 const q=new NativeArtworkLoadQueue(),active=q.enqueue('active',()=>new Promise(r=>release=r));
 assert.equal(f.uploads.observe(a,true,q,{needed:()=>needed,priority:1}),false);needed=false;await new Promise(r=>setImmediate(r));release();await active;await a.restoreJob;assert.equal(f.source.data,null);assert.equal(f.uploads.ready(a),false);releaseOriginalImageSource(f.source);
});

test('GPU pressure evicts only offscreen reconstructible owners and does not refuse mandatory visible uploads',async()=>{
 const f=await fixture(),a=f.add();f.uploads.budgetBytes=24*1024*1024;a.liveVisibility=()=>0;await f.uploads.upload(a);f.uploads.releaseConfirmed(a);
 const b=await fixture(); // independent renderer unaffected
 const foreign=b.add();await b.uploads.upload(foreign);
 const desc=Object.getOwnPropertyDescriptor(globalThis,'navigator');Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'iPhone'}});
 const source=new T.Source({width:2048,height:2048,removeAttribute(){}});try{await prepareOriginalImageSource(source,jpeg(),'image/jpeg',f.uploads);}finally{if(desc)Object.defineProperty(globalThis,'navigator',desc);else delete globalThis.navigator;}
 const t=new T.Texture();t.needsUpdate=true;t.source=source;const c={texture:t,liveVisibility:()=>2};registerOriginalImageMember(c);
 assert.equal(await f.uploads.upload(c),true);assert.equal(f.uploads.ready(a),false);assert.equal(a.dormant,true);assert.equal(f.source.data,null);assert.equal(f.uploads.ready(c),true);assert.equal(b.uploads.ready(foreign),true);
 f.uploads.releaseConfirmed(c);f.uploads.budgetBytes=1;
 assert.equal(f.uploads.makeRoom(null,0,true),false);assert.equal(f.uploads.ready(c),true);
 releaseOriginalImageSource(f.source);releaseOriginalImageSource(source);releaseOriginalImageSource(b.source);
});
test('speculative GPU admission is rejected without evicting an actual visible or guarded map',async()=>{
 const f=await fixture(),a=f.add();let visibility=2;a.liveVisibility=()=>visibility;await f.uploads.upload(a);f.uploads.releaseConfirmed(a);
 f.uploads.budgetBytes=24*1024*1024;const b=f.add();b.liveVisibility=()=>1;
 assert.equal(await f.uploads.upload(b,{speculative:true}),false);assert.equal(f.uploads.ready(a),true);assert.equal(f.uploads.ready(b),false);
 visibility=1;assert.equal(await f.uploads.upload(b,{speculative:true}),false);assert.equal(f.uploads.ready(a),true);
 releaseOriginalImageSource(f.source);
});

test('speculative backoff never delays a mandatory visible restore',async()=>{
 const f=await fixture(),a=f.add();assert.equal(f.uploads.parkUnseen(a),true);a.dormant=false;a.liveVisibility=()=>2;a.speculativeRetryAt=performance.now()+60000;
 const old=T.TextureLoader.prototype.loadAsync;try{T.TextureLoader.prototype.loadAsync=async()=>new T.Texture({width:2048,height:2048,removeAttribute(){}});assert.equal(f.uploads.observe(a,true,new NativeArtworkLoadQueue(),{priority:2}),false);assert.ok(a.restoreJob);await a.restoreJob;assert.equal(f.uploads.ready(a),true);}finally{T.TextureLoader.prototype.loadAsync=old;releaseOriginalImageSource(f.source);}
});
async function extraSource(owner,visibility){
 const desc=Object.getOwnPropertyDescriptor(globalThis,'navigator');Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'iPhone'}});
 const source=new T.Source({width:2048,height:2048,removeAttribute(){}});try{await prepareOriginalImageSource(source,jpeg(),'image/jpeg',owner);}finally{if(desc)Object.defineProperty(globalThis,'navigator',desc);else delete globalThis.navigator;}
 const texture=new T.Texture();texture.needsUpdate=true;texture.source=source;const member={texture,liveVisibility:visibility};registerOriginalImageMember(member);return {source,member};
}
test('V317 guard admission never evicts a resident map, even when it is offscreen',async()=>{
 const f=await fixture(),a=f.add();a.liveVisibility=()=>0;await f.uploads.upload(a);f.uploads.releaseConfirmed(a);f.uploads.budgetBytes=24*1024*1024;
 const b=await extraSource(f.uploads,()=>1);assert.equal(await f.uploads.upload(b.member,{speculative:true}),false);assert.equal(f.uploads.ready(a),true);assert.equal(f.uploads.pressureEvictions,0);releaseOriginalImageSource(f.source);releaseOriginalImageSource(b.source);
});
test('V317 mandatory demand selects cold older maps before a recently drawn map and reservation preserves recent use',async()=>{
 const f=await fixture(),a=f.add();let now=0;f.uploads.clock=()=>now;a.liveVisibility=()=>0;
 await f.uploads.upload(a);f.uploads.releaseConfirmed(a);
 now=9000;const b=await extraSource(f.uploads,()=>0);await f.uploads.upload(b.member);f.uploads.releaseConfirmed(b.member);
 f.uploads.budgetBytes=48*1024*1024;const c=await extraSource(f.uploads,()=>2);
 assert.equal(await f.uploads.upload(c.member),true);assert.equal(f.uploads.ready(a),false);assert.equal(f.uploads.ready(b.member),true);assert.equal(f.uploads.recentEvictions,0);
 f.uploads.releaseConfirmed(c.member);await f.uploads.beforeDecode();assert.equal(f.uploads.ready(b.member),true);assert.equal(f.uploads.ready(c.member),true);
 for(const s of [f.source,b.source,c.source])releaseOriginalImageSource(s);
});
test('V317 retirement fence resolves before a subsequent native decode and GPU upload',async()=>{
 const order=[];let releaseFence,waits=0;const f=await fixture(async()=>{waits++;if(waits===2){order.push('retirement-fence');return new Promise(r=>releaseFence=r);}order.push('upload-fence');return true;}),a=f.add();a.liveVisibility=()=>0;
 await f.uploads.upload(a);f.uploads.releaseConfirmed(a);f.uploads.budgetBytes=24*1024*1024;
 const b=await extraSource(f.uploads,()=>2);assert.equal(f.uploads.parkUnseen(b.member),true);b.member.dormant=false;
 const old=T.TextureLoader.prototype.loadAsync;try{T.TextureLoader.prototype.loadAsync=async()=>{order.push('decode');return new T.Texture({width:2048,height:2048,removeAttribute(){}});};
 const pending=f.uploads.upload(b.member);await new Promise(r=>setImmediate(r));assert.deepEqual(order,['upload-fence','retirement-fence']);assert.equal(f.uploads.ready(b.member),false);
 releaseFence(true);assert.equal(await pending,true);assert.deepEqual(order,['upload-fence','retirement-fence','decode','upload-fence']);assert.equal(f.uploads.retirementFences,1);
 }finally{T.TextureLoader.prototype.loadAsync=old;releaseOriginalImageSource(f.source);releaseOriginalImageSource(b.source);}
});
test('V317 turning between two fitting resident originals does not re-decode or evict',async()=>{
 const f=await fixture(),a=f.add();let facing=0;a.liveVisibility=()=>facing===0?2:0;const b=await extraSource(f.uploads,()=>facing===1?2:0);f.uploads.budgetBytes=48*1024*1024;
 await f.uploads.upload(a);f.uploads.releaseConfirmed(a);await f.uploads.upload(b.member);f.uploads.releaseConfirmed(b.member);const q=new NativeArtworkLoadQueue();
 for(let i=0;i<20;i++){facing=i%2;const m=facing?b.member:a;f.uploads.used(m);assert.equal(f.uploads.observe(m,true,q),true);assert.equal(f.uploads.needsVisibility(m),false);}
 assert.equal(f.uploads.pressureEvictions,0);assert.equal(f.uploads.restoreMisses,2);assert.equal(q.pending.length,0);releaseOriginalImageSource(f.source);releaseOriginalImageSource(b.source);
});

test('V318 native decode plus GPU mip allocation is charged against the scene peak before eviction',async()=>{
 const f=await fixture(),a=f.add();a.liveVisibility=()=>0;await f.uploads.upload(a);f.uploads.releaseConfirmed(a);
 const b=await extraSource(f.uploads,()=>2);assert.equal(f.uploads.parkUnseen(b.member),true);
 f.uploads.budgetBytes=192*1024*1024;f.uploads.peakBudgetBytes=100*1024*1024;f.uploads.externalBytes=()=>60*1024*1024;
 const old=T.TextureLoader.prototype.loadAsync;
 try{T.TextureLoader.prototype.loadAsync=async()=>new T.Texture({width:2048,height:2048,removeAttribute(){}});
  assert.equal(await f.uploads.upload(b.member,{speculative:true}),false);assert.equal(f.uploads.ready(a),true);
  assert.equal(await f.uploads.upload(b.member),true);assert.equal(f.uploads.ready(a),false);assert.equal(f.uploads.ready(b.member),true);
  assert.equal(f.uploads.lastReserve,2048*2048*4+(await import('../src/artwork-image-residency.js')).rgba8TextureBytes(2048,2048,true));
 }finally{T.TextureLoader.prototype.loadAsync=old;releaseOriginalImageSource(f.source);releaseOriginalImageSource(b.source);}
});
test('V318 image headers reserve original pixel dimensions without decoding',async()=>{
 const {nativeImageHeader}=await import('../src/artwork-peak-budget.js');
 const b=new Uint8Array(33);b.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);const d=new DataView(b.buffer);d.setUint32(16,4000);d.setUint32(20,4000);
 assert.deepEqual(await nativeImageHeader(new Blob([b],{type:'image/png'})),{width:4000,height:4000});
 const j=Uint8Array.of(255,216,255,192,0,11,8,15,160,15,160,1,1,17,0,255,217);
 assert.deepEqual(await nativeImageHeader(new Blob([j],{type:'image/jpeg'})),{width:4000,height:4000});
 const w=new Uint8Array(30);w.set([82,73,70,70,22,0,0,0,87,69,66,80,86,80,56,88,10,0,0,0]);w.set([159,15,0,159,15,0],24);
 assert.deepEqual(await nativeImageHeader(new Blob([w],{type:'image/webp'})),{width:4000,height:4000});
 assert.equal(await nativeImageHeader(new Blob([Uint8Array.of(255,216,255,192,0,11)])),null);
});
test('V318 external scene estimate deduplicates shared geometry and excludes managed image sources',async()=>{
 const {estimateExternalArtworkBytes}=await import('../src/artwork-peak-budget.js');
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(9),3));
 const texture=new T.Texture({width:4,height:2});const material=new T.MeshBasicMaterial({map:texture});
 const scene=new T.Scene();scene.add(new T.Mesh(g,material),new T.Mesh(g,material));
 const handle={};const renderer={properties:{get:()=>({__webglTexture:handle})}};
 assert.equal(estimateExternalArtworkBytes(scene,renderer,new Set()),36+32+44);
 assert.equal(estimateExternalArtworkBytes(scene,renderer,new Set([{texture}])),36);
});

test('V319 visible image bypasses slow media wait; ordinary work and native commit remain serial',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let media,restore;
 const a=q.enqueue('video',async wait=>{order.push('media-wait');await wait(()=>new Promise(r=>media=r));order.push('video-pixels');});
 await new Promise(r=>setImmediate(r));
 const cold=q.enqueue('cold',()=>order.push('cold'));
 const guard=q.enqueue('guard',()=>order.push('guard'),1);
 const visible=q.enqueue('visible',()=>{order.push('restore');return new Promise(r=>restore=r);},3);
 await new Promise(r=>setImmediate(r));assert.deepEqual(order,['media-wait','restore']);
 media();await new Promise(r=>setImmediate(r));assert.deepEqual(order,['media-wait','restore']);
 restore();await Promise.all([a,cold,guard,visible]);
 assert.deepEqual(order,['media-wait','restore','video-pixels','guard','cold']);assert.equal(q.active,false);assert.equal(q.waiting,null);
});
test('V319 promoted visible restore bypasses wait and media rejection releases the lane',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let fail;
 const media=q.enqueue('video',wait=>wait(()=>new Promise((_,reject)=>fail=reject)));
 const rejected=assert.rejects(media,/cancelled/);
 await new Promise(r=>setImmediate(r));
 const restore=q.enqueue('map',()=>order.push('restore'),1);q.prioritize('map',3);
 await restore;assert.deepEqual(order,['restore']);
 const cold=q.enqueue('cold',()=>order.push('cold'));fail(Error('cancelled'));await rejected;await cold;
 assert.deepEqual(order,['restore','cold']);assert.equal(q.active,false);assert.equal(q.waiting,null);
});
test('V319 exhausted external baseline keeps a bounded real working set without speculative growth',async()=>{
 const f=await fixture(),a=f.add();let facing=0;a.liveVisibility=()=>facing===0?2:0;
 f.uploads.budgetBytes=192*1024*1024;f.uploads.peakBudgetBytes=384*1024*1024;f.uploads.overflowWorkingSetBytes=96*1024*1024;f.uploads.externalBytes=()=>585*1024*1024;
 await f.uploads.upload(a);f.uploads.releaseConfirmed(a);
 const b=await extraSource(f.uploads,()=>facing===1?2:1);
 assert.equal(await f.uploads.upload(b.member,{speculative:true}),false);assert.equal(f.uploads.ready(a),true);
 facing=1;assert.equal(await f.uploads.upload(b.member),true);f.uploads.releaseConfirmed(b.member);
 await f.uploads.beforeDecode(4000,4000);
 const q=new NativeArtworkLoadQueue();
 for(let i=0;i<20;i++){facing=i%2;const m=facing?b.member:a;f.uploads.used(m);assert.equal(f.uploads.observe(m,true,q),true);}
 assert.equal(f.uploads.pressureEvictions,0);assert.equal(f.uploads.restoreMisses,2);
 assert.ok(f.uploads.lastExternal>f.uploads.peakBudgetBytes);
 f.uploads.overflowWorkingSetBytes=24*1024*1024;facing=1;assert.equal(f.uploads.makeRoom(b.member),true);assert.equal(f.uploads.ready(a),false);assert.equal(f.uploads.ready(b.member),true);
 releaseOriginalImageSource(f.source);releaseOriginalImageSource(b.source);
});

test('V320 guard work uses only proven savings and cannot evict a resident map',async()=>{
 const f=await fixture(),a=f.add();a.liveVisibility=()=>0;
 f.uploads.budgetBytes=192*1024*1024;f.uploads.peakBudgetBytes=384*1024*1024;f.uploads.overflowWorkingSetBytes=96*1024*1024;f.uploads.externalBytes=()=>585*1024*1024;
 await f.uploads.upload(a);f.uploads.releaseConfirmed(a);
 const b=await extraSource(f.uploads,()=>1);
 assert.equal(await f.uploads.upload(b.member,{speculative:true}),false);
 f.uploads.verifiedSavings=()=>40*1024*1024;
 assert.equal(await f.uploads.upload(b.member,{speculative:true}),true);f.uploads.releaseConfirmed(b.member);
 assert.equal(f.uploads.ready(a),true);assert.equal(f.uploads.pressureEvictions,0);
 assert.equal(f.uploads.makeRoom(null,120*1024*1024,true,16*1024*1024),false);assert.equal(f.uploads.ready(a),true);
 releaseOriginalImageSource(f.source);releaseOriginalImageSource(b.source);
});
test('V320 verified guard may fill suspended media wait but ready media beats queued guards',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let resume,finishGuard;
 const media=q.enqueue('media',async wait=>{await wait(()=>new Promise(r=>resume=r),{transportOnly:true});order.push('media');});
 await new Promise(r=>setImmediate(r));
 const g=q.enqueue('guard1',()=>{order.push('guard1');return new Promise(r=>finishGuard=r);},1,()=>true);
 await new Promise(r=>setImmediate(r));const g2=q.enqueue('guard2',()=>order.push('guard2'),1,()=>true);
 resume();await new Promise(r=>setImmediate(r));assert.deepEqual(order,['guard1']);
 finishGuard();await Promise.all([media,g,g2]);assert.deepEqual(order,['guard1','media','guard2']);
});

test('V321 verified savings do not raise the V319 mandatory resident cap',async()=>{
 const f=await fixture(),a=f.add();a.liveVisibility=()=>0;
 f.uploads.budgetBytes=192*1024*1024;f.uploads.peakBudgetBytes=384*1024*1024;f.uploads.overflowWorkingSetBytes=96*1024*1024;f.uploads.externalBytes=()=>585*1024*1024;f.uploads.verifiedSavings=()=>44*1024*1024;
 await f.uploads.upload(a);f.uploads.releaseConfirmed(a);
 assert.equal(f.uploads.makeRoom(null,80*1024*1024,true,0),false);
 assert.equal(f.uploads.makeRoom(null,4*1024*1024,true,24*1024*1024),false);
 assert.equal(f.uploads.makeRoom(null,4*1024*1024,true,8*1024*1024),true);
 assert.equal(f.uploads.ready(a),true);
 releaseOriginalImageSource(f.source);
});
test('V321 verified guard cannot overlap native video decoder wait but visible demand retains V319 bypass',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let resume;
 const media=q.enqueue('video',async wait=>{await wait(()=>new Promise(r=>resume=r));order.push('video');});
 await new Promise(r=>setImmediate(r));
 const guard=q.enqueue('guard',()=>order.push('guard'),1,()=>true);
 const visible=q.enqueue('visible',()=>order.push('visible'),3);
 await visible;assert.deepEqual(order,['visible']);
 resume();await Promise.all([media,guard]);assert.deepEqual(order,['visible','video','guard']);
});
test('V321 denied guard can park decoded source without allocating a GL texture',async()=>{
 const f=await fixture(),a=f.add();a.liveVisibility=()=>1;
 f.uploads.budgetBytes=192*1024*1024;f.uploads.peakBudgetBytes=384*1024*1024;f.uploads.overflowWorkingSetBytes=96*1024*1024;f.uploads.externalBytes=()=>585*1024*1024;
 assert.equal(await f.uploads.upload(a,{speculative:true}),false);assert.ok(f.source.data);
 assert.equal(f.uploads.parkUnseen(a),true);assert.equal(f.source.data,null);assert.equal(f.uploads.ready(a),false);assert.equal(f.uploads.restoreMisses,0);releaseOriginalImageSource(f.source);
});

test('V322 only new vertex savings fund capped resident credit, not atlas savings',async()=>{
 const f=await fixture();f.uploads.budgetBytes=192*1024*1024;f.uploads.peakBudgetBytes=384*1024*1024;f.uploads.overflowWorkingSetBytes=96*1024*1024;f.uploads.externalBytes=()=>585*1024*1024;f.uploads.verifiedSavings=()=>44*1024*1024;
 assert.equal(f.uploads.makeRoom(null,104*1024*1024,true,0),false);
 f.uploads.verifiedBufferSavings=()=>24*1024*1024;
 assert.equal(f.uploads.makeRoom(null,104*1024*1024,true,0),true);
 assert.equal(f.uploads.makeRoom(null,109*1024*1024,true,0),false);
 f.uploads.verifiedBufferSavings=()=>100*1024*1024;
 assert.equal(f.uploads.makeRoom(null,113*1024*1024,true,0),false);
 f.uploads.verifiedBufferSavings=()=>0;
 assert.equal(f.uploads.makeRoom(null,104*1024*1024,true,0),false);
 releaseOriginalImageSource(f.source);
});

test('V323 stale visible priority cannot bypass an active native decoder',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let resume,rank=3;
 const media=q.enqueue('video',async wait=>{await wait(()=>new Promise(r=>resume=r));order.push('video');});
 await new Promise(r=>setImmediate(r));
 const image=q.enqueue('image',()=>order.push('image'),3,()=>true,()=>rank);
 rank=1;
 await new Promise(r=>setImmediate(r));assert.deepEqual(order,[]);
 q.prioritize('image',3);await new Promise(r=>setImmediate(r));assert.deepEqual(order,[]);
 resume();await Promise.all([media,image]);assert.deepEqual(order,['video','image']);
});
test('V323 live promotion still bypasses decoder, while offscreen work cannot',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let resume,rank=0;
 const media=q.enqueue('video',async wait=>{await wait(()=>new Promise(r=>resume=r));order.push('video');});
 await new Promise(r=>setImmediate(r));
 const a=q.enqueue('a',()=>order.push('a'),3,()=>true,()=>rank);
 const b=q.enqueue('b',()=>order.push('b'),3,()=>true,()=>0);
 await new Promise(r=>setImmediate(r));assert.deepEqual(order,[]);
 rank=3;q.prioritize('a',3);await a;assert.deepEqual(order,['a']);
 resume();await Promise.all([media,b]);assert.deepEqual(order,['a','video','b']);
});

test('V324 fixed-position neighbourhood survives pressure before a recently drawn outside map',async()=>{
 const f=await fixture(),a=f.add();let facing=false;
 a.liveVisibility=()=>facing?2:0;a.liveRegion=()=>true;
 await f.uploads.upload(a);f.uploads.releaseConfirmed(a);
 const outside=await extraSource(f.uploads,()=>0);
 await f.uploads.upload(outside.member);f.uploads.releaseConfirmed(outside.member);
 f.uploads.budgetBytes=48*1024*1024;
 const b=await extraSource(f.uploads,()=>facing?0:2);b.member.liveRegion=()=>true;
 assert.equal(await f.uploads.upload(b.member),true);f.uploads.releaseConfirmed(b.member);
 assert.equal(f.uploads.ready(a),true);assert.equal(f.uploads.ready(outside.member),false);
 const q=new NativeArtworkLoadQueue(),misses=f.uploads.restoreMisses;
 for(let i=0;i<20;i++){facing=i%2===0;assert.equal(f.uploads.observe(facing?a:b.member,true,q),true);}
 assert.equal(f.uploads.restoreMisses,misses);assert.equal(f.uploads.regionalEvictions,0);
 for(const source of [f.source,outside.source,b.source])releaseOriginalImageSource(source);
});
test('V324 oversized region remains bounded: speculation cannot retire neighbours and visible fallback is measured',async()=>{
 const f=await fixture(),a=f.add();a.liveVisibility=()=>0;a.liveRegion=()=>true;
 await f.uploads.upload(a);f.uploads.releaseConfirmed(a);f.uploads.budgetBytes=24*1024*1024;
 const b=await extraSource(f.uploads,()=>2);b.member.liveRegion=()=>true;
 assert.equal(await f.uploads.upload(b.member,{speculative:true}),false);
 assert.equal(f.uploads.ready(a),true);assert.equal(f.uploads.regionalFits(),false);
 assert.equal(await f.uploads.upload(b.member),true);
 assert.equal(f.uploads.ready(a),false);assert.equal(f.uploads.regionalEvictions,1);
 assert.ok(f.uploads.budgetSnapshot().bytes<=f.uploads.budgetBytes);
 for(const source of [f.source,b.source])releaseOriginalImageSource(source);
});
test('V324 regional prefetch checks total originals and native staging against the existing envelope',async()=>{
 const f=await fixture(),a=f.add();a.liveVisibility=()=>0;a.liveRegion=()=>true;
 f.uploads.budgetBytes=48*1024*1024;await f.uploads.upload(a);f.uploads.releaseConfirmed(a);
 const b=await extraSource(f.uploads,()=>0);b.member.liveRegion=()=>true;
 assert.equal(f.uploads.regionalFits(),false,'two full mipmaps plus native staging exceed 48 MiB');
 f.uploads.budgetBytes=80*1024*1024;assert.equal(f.uploads.makeRoom(null,0,true),true);
 assert.equal(f.uploads.regionalFits(),true);
 assert.equal(await f.uploads.upload(b.member,{speculative:true}),true);
 assert.equal(f.uploads.ready(a),true);assert.equal(f.uploads.pressureEvictions,0);
 for(const source of [f.source,b.source])releaseOriginalImageSource(source);
});

test('V326 a stale restore abandons decoded staging before GPU upload without retry penalty',async()=>{
 const f=await fixture(),a=f.add();
 assert.equal(f.uploads.parkUnseen(a),true);
 const old=T.TextureLoader.prototype.loadAsync;let finish,needed=true,disposed=0;
 try{
  T.TextureLoader.prototype.loadAsync=()=>new Promise(resolve=>finish=()=>resolve(new T.Texture({width:2048,height:2048,removeAttribute(){disposed++;}})));
  const job=f.uploads.upload(a,{stillNeeded:()=>needed});await new Promise(r=>setImmediate(r));assert.equal(typeof finish,'function');needed=false;finish();
  assert.equal(await job,false);assert.equal(f.uploads.ready(a),false);assert.equal(f.source.data,null);assert.equal(disposed,1);
  needed=true;T.TextureLoader.prototype.loadAsync=async()=>new T.Texture({width:2048,height:2048,removeAttribute(){}});
  assert.equal(await f.uploads.upload(a,{stillNeeded:()=>needed}),true);assert.equal(f.uploads.ready(a),true);
 }finally{T.TextureLoader.prototype.loadAsync=old;releaseOriginalImageSource(f.source);}
});

test('V329 partial region admits a fitting member even when the complete neighbourhood cannot fit',async()=>{
 const f=await fixture(),a=f.add();a.liveVisibility=()=>0;a.liveRegion=()=>true;await f.uploads.upload(a);f.uploads.releaseConfirmed(a);
 const b=await extraSource(f.uploads,()=>1),c=await extraSource(f.uploads,()=>1);
 b.member.liveRegion=c.member.liveRegion=()=>true;b.member.liveRegionalDistance=()=>4;c.member.liveRegionalDistance=()=>40;
 f.uploads.budgetBytes=48*1024*1024;f.uploads.lastLimit=f.uploads.budgetBytes;
 assert.equal(f.uploads.regionalFits(),false);
 assert.equal(f.uploads.regionalCandidate(new NativeArtworkLoadQueue()),b.member);
 assert.equal(await f.uploads.upload(b.member,{speculative:true}),true);f.uploads.releaseConfirmed(b.member);
 assert.equal(f.uploads.regionalCandidate(new NativeArtworkLoadQueue()),null);assert.equal(f.uploads.ready(a),true);assert.equal(f.uploads.pressureEvictions,0);
 for(const s of [f.source,b.source,c.source])releaseOriginalImageSource(s);
});

test('V329 optional native mip allocation cannot evict another resident original',async()=>{
 const f=await fixture(),a=f.add();a.liveVisibility=()=>0;
 await f.uploads.upload(a);f.uploads.releaseConfirmed(a);
 const b=await extraSource(f.uploads,()=>2);
 f.uploads.budgetBytes=48*1024*1024;
 // A real tail would be a further allocation. Stub only the optional
 // reservation/copy, leaving the actual admission and eviction path live.
 f.uploads.mipReserve=()=>8*1024*1024;
 let attempted=false;
 f.uploads.prepareMipTail=async()=>{attempted=true;assert.ok(f.uploads.budgetSnapshot().bytes+8*1024*1024>f.uploads.lastLimit);};
 assert.equal(await f.uploads.upload(b.member),true);
 assert.equal(attempted,true);assert.equal(f.uploads.ready(a),true);assert.equal(f.uploads.pressureEvictions,0);
 releaseOriginalImageSource(f.source);releaseOriginalImageSource(b.source);
});
test('V329 urgent visible restore overtakes same-pass guard work before native allocation starts',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];
 const guard=q.enqueue('guard',()=>order.push('guard'),1,null,()=>1);
 const visible=q.enqueue('visible',()=>order.push('visible'),3);
 await Promise.all([guard,visible]);assert.deepEqual(order,['visible','guard']);
});

test('V331 near-overflow eviction floor protects only existing bytes, not speculative admission',async()=>{
 const f=await fixture(),a=f.add();a.liveVisibility=()=>0;
 f.uploads.budgetBytes=192*1024*1024;f.uploads.peakBudgetBytes=384*1024*1024;f.uploads.overflowWorkingSetBytes=96*1024*1024;
 await f.uploads.upload(a);f.uploads.releaseConfirmed(a);
 const before=f.uploads.budgetSnapshot().bytes;f.uploads.externalBytes=()=>383*1024*1024;
 assert.equal(f.uploads.makeRoom(null,0,true,0),false);
 assert.equal(f.uploads.ready(a),true);assert.equal(f.uploads.lastLimit,1024*1024);
 assert.equal(f.uploads.makeRoom(null,0,false,16*1024*1024),true);
 assert.equal(f.uploads.ready(a),true);assert.equal(f.uploads.budgetSnapshot().bytes,before);
 assert.equal(f.uploads.makeRoom(null,4*1024*1024,true,0),false);
 releaseOriginalImageSource(f.source);
});


test('V332 optional tail admission reuses one fresh scan and preserves full-only peak decision',async()=>{
 const f=await fixture(),a=f.add(),M=1024*1024;let scans=0;
 f.uploads.budgetBytes=192*M;f.uploads.peakBudgetBytes=64*M;
 f.uploads.externalBytes=()=>{scans++;return 30*M;};
 assert.equal(f.uploads.makeRoom(a,25*M,true,0,16*M),true);
 assert.equal(scans,1);assert.equal(f.uploads.lastReserve,16*M);
 assert.equal(f.uploads.makeRoom(a,25*M,true,0,20*M),false);
 assert.equal(scans,2);assert.equal(f.uploads.pressureEvictions,0);
 releaseOriginalImageSource(f.source);
});
test('V332 dynamic restore completes and releases decoded pixels before optional mip copy',async()=>{
 const f=await fixture(),a=f.add(),q=new NativeArtworkLoadQueue();
 f.uploads.budgetBytes=192*1024*1024;a.liveVisibility=()=>2;
 let copies=0,checks=0,rankReads=0;
 f.uploads.useNativeMip=()=>{checks++;return false;};
 f.uploads.mipReserve=()=>16;
 f.uploads.prepareMipTail=async()=>{copies++;};
 assert.equal(f.uploads.observe(a,true,q,{liveRank:()=>{rankReads++;return 2;},mipChecked:true}),false);
 await a.restoreJob;
 assert.ok(rankReads>0);assert.equal(checks,0);
 assert.equal(f.uploads.ready(a),true);assert.equal(f.source.data,null);
 assert.equal(copies,0);assert.equal(f.uploads.deferredTails.has(a),true);
 assert.equal(f.uploads.resumeDeferredTail(q),true);
 await new Promise(r=>setImmediate(r));assert.equal(copies,1);
 releaseOriginalImageSource(f.source);
});
test('V332 generic decode reservation never evaluates tail or distance for protected regional owners',async()=>{
 const f=await fixture(),a=f.add();a.liveVisibility=()=>0;a.liveRegion=()=>true;
 await f.uploads.upload(a);f.uploads.releaseConfirmed(a);f.uploads.budgetBytes=1;
 let extra=0;a.liveRegionalDistance=()=>{extra++;return 0;};
 f.uploads.regionalTailCandidate=()=>{extra++;return false;};
 assert.equal(f.uploads.makeRoom(null,0,false,0),true);
 assert.equal(extra,0);assert.equal(f.uploads.ready(a),true);
 assert.equal(f.uploads.pressureEvictions,0);releaseOriginalImageSource(f.source);
});

test('V334 candidate preflight requires only mandatory original storage',async()=>{const f=await fixture(),a=f.add(),M=1024*1024;a.liveVisibility=()=>1;a.liveRegion=()=>true;f.uploads.budgetBytes=24*M;f.uploads.lastLimit=24*M;f.uploads.mipReserve=()=>8*M;assert.equal(f.uploads.regionalCandidate(new NativeArtworkLoadQueue()),a);assert.equal(f.uploads.pressureEvictions,0);releaseOriginalImageSource(f.source);});

test('V379 a refused full LOD promotion leaves neighbours and retirement fences intact',async()=>{
 const f=await fixture(),u=f.uploads,a=f.add(),M=1024*1024;
 a.liveVisibility=()=>0;
 const b=await extraSource(u,()=>0),c=await extraSource(u,()=>2);
 for(const m of [a,b.member]){assert.ok(await u.upload(m));u.releaseConfirmed(m);}
 c.member.lod=true;
 // One handle may yield, while another is pinned by an in-flight draw.
 const {pinOriginalImageSource}=await import('../src/artwork-image-residency.js');
 const unpin=pinOriginalImageSource(b.source);
 try{
  u.budgetBytes=45*M;
  const serial=u.retirementSerial;
  assert.equal(u.makeRoom(c.member,32*M),false);
  assert.equal(u.pressureEvictions,0);assert.equal(u.retirementSerial,serial);
  assert.ok(u.ready(a)&&u.ready(b.member));
  assert.equal(u.pressureDeferrals,1);
 }finally{unpin();}
 assert.equal(u.makeRoom(c.member,32*M),true);
 assert.equal(u.pressureEvictions,2);
 assert.ok(!u.ready(a)&&!u.ready(b.member));
 for(const s of [f.source,b.source,c.source])releaseOriginalImageSource(s);
});

test('V379 guard pressure skips redundant scans without delaying visible originals',async()=>{
 const f=await fixture(),u=f.uploads,a=f.add(),M=1024*1024;
 const b=await extraSource(u,()=>1);
 a.liveVisibility=()=>1;
 let scans=0,now=100;
 u.clock=()=>now;u.peakBudgetBytes=128*M;u.externalBytes=()=>{scans++;return 110*M;};
 assert.equal(await u.upload(a,{speculative:true}),false);assert.equal(scans,1);
 assert.equal(await u.upload(b.member,{speculative:true}),false);assert.equal(scans,1);
 now+=501;assert.equal(await u.upload(b.member,{speculative:true}),false);assert.equal(scans,2);
 assert.ok(u.guardFullUntil>now);
 a.liveVisibility=()=>2;
 assert.equal(await u.upload(a),true);assert.equal(scans,3);
 assert.ok(u.ready(a));assert.equal(u.pressureEvictions,0);
 u.invalidate(true);assert.equal(u.guardFullUntil,0);
 releaseOriginalImageSource(f.source);releaseOriginalImageSource(b.source);
});

test('V379 a blocked frame can request an early fence poll but still waits for retirement',async()=>{
 let finish,opts;
 const f=await fixture((_renderer,options)=>{opts=options;return new Promise(r=>{finish=r;});});
 const u=f.uploads;
 u.noteRetirement();
 const first=u.waitForRetirements(true),other=u.waitForRetirements(false);
 await new Promise(r=>setImmediate(r));
 assert.equal(typeof opts.pause,'function');
 assert.equal(u.retirementConfirmed,0);
 finish(true);
 assert.deepEqual(await Promise.all([first,other]),[true,true]);
 assert.equal(u.retirementConfirmed,1);assert.equal(u.retirementFences,1);
 u.noteRetirement();const normal=u.waitForRetirements();
 await new Promise(r=>setImmediate(r));
 assert.equal(opts,undefined);
 finish(false);assert.equal(await normal,false);assert.equal(u.retirementConfirmed,1);
 releaseOriginalImageSource(f.source);
});

test('desktop streaming validates once, keeps native dimensions and parks only an unused original',async()=>{
 const {isStaticArtworkImage}=await import('../src/artwork-image-residency.js');
 const head=Uint8Array.of(137,80,78,71,13,10,26,10),ihdr=pngChunk('IHDR',13);
 // Split the next header across the read boundary. Animation may be declared late.
 const body=pngChunk('IDAT',256*1024-8-25-12-3),end=pngChunk('IEND');
 const make=(...extra)=>new Blob([head,ihdr,body,...extra,end],{type:'image/png'});
 for(const tag of ['acTL','fcTL','fdAT'])assert.equal(await isStaticArtworkImage(make(pngChunk(tag,10)),'image/png'),false);
 const blob=make(...Array(646).fill(pngChunk('IDAT',13)));
 let reads=0;const slice=blob.slice.bind(blob);
 blob.slice=(a,b)=>{reads++;assert.ok(b-a<=256*1024);return slice(a,b);};
 assert.equal(await isStaticArtworkImage(blob,blob.type),true);assert.equal(reads,2);
 const owner=new LargeArtworkUploads(mockRenderer(),{wait:async()=>true,manageOriginals:true,budgetBytes:192*1024*1024});
 const texture=new T.Texture({width:2160,height:2700,removeAttribute(){}}),source=texture.source;
 await prepareOriginalImageSource(source,blob,blob.type,owner);assert.equal(reads,2);
 const member={texture};registerOriginalImageMember(member,owner);assert.equal(largeArtworkMember(member),true);
 assert.equal(source.data.width,2160);assert.equal(source.data.height,2700);
 assert.equal(owner.parkUnseen(member),true);assert.equal(source.data,null);
 assert.equal(owner.needsVisibility(member),true);removeOriginalImageMember(member);releaseOriginalImageSource(source);
});

test('a full static budget skips repeat predictions, but a turn or retirement immediately reopens admission',async()=>{
 const f=await fixture(),m=f.add(),u=f.uploads;
 u.budgetBytes=192*1024*1024;m.liveVisibility=()=>1;
 u.parkUnseen(m);const queue={count:0,enqueue(){this.count++;return new Promise(()=>{});}};
 const snapshot=u.budgetSnapshot.bind(u);
 u.budgetSnapshot=()=>({bytes:u.budgetBytes-1,handles:new Map()});
 assert.equal(u.makeRoom(m,1024,true),false);
 for(let i=0;i<60;i++)u.observe(m,true,queue,{priority:1});
 assert.equal(queue.count,0);u.observe(m,true,queue,{priority:2});assert.equal(queue.count,1);
 m.restoreJob=null;u.budgetSnapshot=snapshot;u.noteRetirement();u.observe(m,true,queue,{priority:1});
 assert.equal(queue.count,2);releaseOriginalImageSource(f.source);
});

test('V489 shared scene pressure suppresses repeat guard predictions and cancels queued speculative work, visible demand remains',async()=>{
 const f=await fixture(),m=f.add(),u=f.uploads;
 u.strictScenePressure=true;u.peakBudgetBytes=384*1024*1024;u.lastExternal=596*1024*1024;
 m.liveVisibility=()=>1;u.parkUnseen(m);let count=0,rank=null;
 const queue={enqueue(_m,_fn,_p,_save,live){count++;rank=live;return new Promise(()=>{});},prioritize(){}};
 for(let i=0;i<60;i++)u.observe(m,true,queue,{priority:1,liveRank:()=>1});
 assert.equal(count,0);
 u.lastExternal=200*1024*1024;let visible=1;
 u.observe(m,true,queue,{priority:1,liveRank:()=>visible});assert.equal(count,1);assert.ok(rank()>0);
 u.lastExternal=596*1024*1024;assert.equal(rank(),0);visible=2;
 u.observe(m,true,queue,{priority:2,liveRank:()=>visible});assert.ok(rank()>1);
 m.restoreJob=null;releaseOriginalImageSource(f.source);
});

test('V491 reproduces the 2804×3739 V490 peak: optional promotion stays on existing proxy without evicting neighbouring originals',async()=>{
 const f=await fixture(),u=f.uploads,a=f.add(),M=1024*1024;
 a.liveVisibility=()=>0;await u.upload(a);u.releaseConfirmed(a);
 u.budgetBytes=192*M;u.peakBudgetBytes=384*M;u.overflowWorkingSetBytes=96*M;u.strictScenePressure=true;u.verifiedBufferSavings=()=>32*M;
 let external=623604652;u.externalBytes=()=>external;
 const target={texture:new T.Texture(),lod:true};const reserved=55907320,decode=41936624;
 const serial=u.retirementSerial;
 assert.equal(u.makeRoom(target,reserved,false,decode),false);assert.equal(target.promotionPeakDeferred,true);assert.equal(u.ready(a),true);assert.equal(u.retirementSerial,serial);
 // Relief reopens the exact same full-resolution allocation; no new proxy or dimension change.
 external=160*M;assert.equal(u.makeRoom(target,reserved,false,decode),true);assert.equal(target.promotionPeakDeferred,false);
 releaseOriginalImageSource(f.source);
});
test('V491 emergency optional full admission counts decoded native bytes even before severe pressure',async()=>{
 const u=new LargeArtworkUploads(mockRenderer(),{manageOriginals:true,wait:async()=>true,budgetBytes:192*1024*1024,peakBudgetBytes:384*1024*1024,overflowWorkingSetBytes:96*1024*1024,externalBytes:()=>410*1024*1024,strictScenePressure:true});
 const target={texture:new T.Texture(),lod:true};const M=1024*1024;
 assert.equal(u.makeRoom(target,70*M,false,30*M),false);assert.equal(u.makeRoom(target,60*M,false,30*M),true);
 // Mandatory visible exact original cannot be suppressed by the optional proxy rule.
 target.lod=false;assert.equal(u.makeRoom(target,70*M,false,30*M),true);
});
test('V491 desktop exact source metadata installs without native pixels and decodes only once for real visibility',async()=>{
 const {originalArtworkDeferred,originalArtworkDimensions}=await import('../src/artwork-image-residency.js');
 const r=mockRenderer(),u=new LargeArtworkUploads(r,{manageOriginals:true,wait:async()=>true,budgetBytes:192*1024*1024});const source=new T.Source(null),blob=jpeg();
 await prepareOriginalImageSource(source,blob,'image/jpeg',u,null,{width:2804,height:3739});const texture=new T.Texture();texture.source=source;texture.needsUpdate=true;const m={texture,liveVisibility:()=>2};registerOriginalImageMember(m,u);
 assert.equal(originalArtworkDeferred(texture),true);assert.equal(originalArtworkDimensions(texture).width,2804);assert.equal(source.data,null);assert.equal(u.needsVisibility(m),true);assert.equal(m.lod,undefined);
 const old=T.TextureLoader.prototype.loadAsync;let decodes=0;T.TextureLoader.prototype.loadAsync=async()=>{decodes++;return new T.Texture({width:2804,height:3739,removeAttribute(){}});};
 try{assert.equal(await u.upload(m),true);assert.equal(decodes,1);u.releaseConfirmed(m);assert.equal(source.data,null);assert.equal(u.ready(m),true);assert.equal(await u.upload(m),true);assert.equal(decodes,1);}finally{T.TextureLoader.prototype.loadAsync=old;removeOriginalImageMember(m);releaseOriginalImageSource(source);}
});
test('V491 cold deferred installation cannot block a newly visible restore and resumes after GPU relief',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let busy=true;
 const cold=q.enqueue('cold',()=>order.push('cold'),2.5,null,null,{staticInstall:true,defer:()=>busy});
 await q.enqueue('visible',()=>order.push('visible'),3);assert.deepEqual(order,['visible']);
 busy=false;q.drain();await cold;assert.deepEqual(order,['visible','cold']);
});

test('V491 near LOD restore priority is revoked when camera no longer sees the artwork before native allocation',async()=>{
 const f=await fixture(),m=f.add(),u=f.uploads;let visible=true;m.lod=true;m.liveLODNear=()=>true;m.liveLODVisible=()=>visible;
 const tail={texture:new T.Texture(),confirmed:true,generation:u.generation};m.nativeMipTail=tail;f.r.initTexture(tail.texture);
 let rank;u.observe=(_m,_v,_q,options)=>{rank=options.liveRank;};u.updateLOD(m,{},true);assert.equal(rank(),2);visible=false;assert.equal(rank(),0);visible=true;assert.equal(rank(),2);
 releaseOriginalImageSource(f.source);
});

test('V492 desktop camera guard only spends unused emergency resident capacity including native staging, never evicts',async()=>{
 const f=await fixture(),u=f.uploads,m=f.add(),MiB=1024*1024;
 u.budgetBytes=192*MiB;u.peakBudgetBytes=768*MiB;u.overflowWorkingSetBytes=192*MiB;
 u.strictScenePressure=true;u.externalBytes=()=>1280*MiB;
 let busy=false;u.desktopPredictiveGuard=()=>!busy;
 assert.equal(u.makeRoom(m,32*MiB,true,20*MiB),true);
 assert.equal(u.scenePressure(),true);assert.equal(u.guardBlocked(),false);
 assert.equal(u.makeRoom(m,180*MiB,true,20*MiB),false);
 assert.equal(u.pressureEvictions,0);
 busy=true;assert.equal(u.guardBlocked(),true);assert.equal(u.makeRoom(m,32*MiB,true,20*MiB),false);
 u.desktopPredictiveGuard=null;busy=false;assert.equal(u.guardBlocked(),true);assert.equal(u.makeRoom(m,32*MiB,true,20*MiB),false);
 releaseOriginalImageSource(f.source);
});

test('V494 post-restore pre-existing GL error is not blamed on a clean exact native upload',async()=>{
 const f=await fixture(),m=f.add(),u=f.uploads;f.r.lose();u.invalidate(true);f.r.restore();u.invalidate(false);
 const gl=f.r.getContext();let errors=[1282,0,0];gl.getError=()=>errors.shift()??0;
 assert.equal(await u.upload(m),true);assert.equal(u.releaseConfirmed(m),true);assert.equal(f.source.data,null);
 releaseOriginalImageSource(f.source);
});
test('V494 an actual upload error preserves original data, removes only uncertified handle, and retries exact pixels',async()=>{
 const f=await fixture(),m=f.add(),u=f.uploads;f.r.lose();u.invalidate(true);f.r.restore();u.invalidate(false);
 const gl=f.r.getContext();let errors=[0,1285];gl.getError=()=>errors.shift()??0;
 await assert.rejects(()=>u.upload(m),/unconfirmed/);assert.ok(f.source.data);assert.equal(u.ready(m),false);assert.equal(u.releaseConfirmed(m),false);
 errors=[];assert.equal(await u.upload(m),true);assert.equal(u.releaseConfirmed(m),true);assert.equal(f.source.data,null);
 releaseOriginalImageSource(f.source);
});
