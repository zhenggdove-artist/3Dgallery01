import test from 'node:test';
import assert from 'node:assert/strict';
import {NativeArtworkLoadQueue,STATIC_INSTALL_PRIORITY} from '../src/native-artwork-load-queue.js';
import {loadArtworkVideo} from '../src/artwork-surface.js';
const tick=()=>new Promise(r=>setImmediate(r));
test('V327 interrupted video releases native decoder before static work and resumes same job',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let calls=0,finish;
 const video=q.enqueue('video',async wait=>{await wait(signal=>new Promise((resolve,reject)=>{calls++;order.push('video-'+calls);finish=resolve;signal.addEventListener('abort',()=>{order.push('decoder-release');reject(signal.reason);},{once:true});}),{interruptible:true});order.push('video-installed');});
 await tick();const staticJob=q.enqueue('static',()=>order.push('static-installed'),STATIC_INSTALL_PRIORITY,null,null,{staticInstall:true});
 await staticJob;await tick();assert.deepEqual(order,['video-1','decoder-release','static-installed','video-2']);finish();await video;assert.deepEqual(order,['video-1','decoder-release','static-installed','video-2','video-installed']);assert.equal(q.active,false);assert.equal(q.waiting,null);
});
test('V327 static work cannot overlap a video decoder that has not finished abort cleanup',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let finishAbort,finish,calls=0;
 const video=q.enqueue('video',wait=>wait(signal=>new Promise((resolve,reject)=>{calls++;finish=resolve;signal.addEventListener('abort',()=>{finishAbort=()=>{order.push('released');reject(signal.reason);};},{once:true});}),{interruptible:true}));
 await tick();const a=q.enqueue('a',()=>order.push('static'),STATIC_INSTALL_PRIORITY,null,null,{staticInstall:true});await tick();assert.deepEqual(order,[]);finishAbort();await a;await tick();assert.deepEqual(order,['released','static']);assert.equal(calls,2);finish();await video;
});
test('V327 static installation bypasses encoded transport without preempting the transport',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let ready;
 const video=q.enqueue('video',async wait=>{await wait(()=>new Promise(r=>ready=r),{transportOnly:true});order.push('video');});
 await tick();await q.enqueue('static',()=>order.push('static'),STATIC_INSTALL_PRIORITY,null,null,{staticInstall:true});assert.deepEqual(order,['static']);ready();await video;assert.deepEqual(order,['static','video']);
});
test('V327 video interrupt clears source, callbacks and pending playback',async()=>{
 const old=globalThis.document,v={readyState:0,videoWidth:0,videoHeight:0,pause(){this.paused=true;},removeAttribute(k){delete this[k];},load(){this.reset=true;}};globalThis.document={createElement:()=>v};
 try{const c=new AbortController(),error=Symbol('interrupt'),p=loadArtworkVideo('/video','test',undefined,20000,c.signal);c.abort(error);await assert.rejects(p,e=>e===error);assert.equal(v.src,undefined);assert.equal(v.reset,true);assert.equal(v.onloadedmetadata,null);}finally{globalThis.document=old;}
});

test('V327 visible restore priority remains above static installation; explicit video priority can be promoted',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let resume;
 const active=q.enqueue('active',()=>new Promise(r=>resume=r));await tick();
 const video=q.enqueue('video',()=>order.push('video'),false);
 const image=q.enqueue('image',()=>order.push('static'),STATIC_INSTALL_PRIORITY,null,null,{staticInstall:true});
 const visible=q.enqueue('visible',()=>order.push('visible'),3);
 const ordinary=q.enqueue('ordinary',()=>order.push('ordinary'),false);
 q.prioritize('video');resume();await Promise.all([active,video,image,visible,ordinary]);assert.deepEqual(order,['visible','static','video','ordinary']);
});

test('V328 urgent visible restore waits for video decoder cleanup before allocating',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let abortDone,complete,calls=0;
 const video=q.enqueue('video',async wait=>{await wait(signal=>new Promise((resolve,reject)=>{calls++;complete=resolve;signal.addEventListener('abort',()=>{order.push('interrupt');abortDone=()=>{order.push('released');reject(signal.reason);};},{once:true});}),{interruptible:true});order.push('video-installed');});
 await tick();const urgent=q.enqueue('visible',()=>order.push('visible-upload'),3);
 await tick();assert.deepEqual(order,['interrupt']);abortDone();await urgent;await tick();assert.equal(calls,2);assert.deepEqual(order,['interrupt','released','visible-upload']);
 complete();await video;assert.deepEqual(order,['interrupt','released','visible-upload','video-installed']);
});
test('V328 video completion winning abort race installs before urgent image allocation',async()=>{
 const q=new NativeArtworkLoadQueue(),order=[];let release;
 const video=q.enqueue('video',async wait=>{await wait(signal=>new Promise(resolve=>{signal.addEventListener('abort',()=>resolve('first-frame-ready'),{once:true});}),{interruptible:true});order.push('video-install');await new Promise(r=>release=r);});
 await tick();const urgent=q.enqueue('visible',()=>order.push('visible-upload'),3);await tick();assert.deepEqual(order,['video-install']);release();await Promise.all([urgent,video]);assert.deepEqual(order,['video-install','visible-upload']);
});
