import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deferColdArtworkInstall} from '../src/artwork-visibility.js';
import {NativeArtworkLoadQueue,STATIC_INSTALL_PRIORITY,VISIBLE_ARTWORK_PRIORITY} from '../src/native-artwork-load-queue.js';

test('native pressure defers only cold background root outside the existing 75m guard',()=>{
 const eye={x:0,y:0,z:0};
 assert.equal(deferColdArtworkInstall([76,0,0],eye,60,{pressure:true}),true);
 for(const pos of [[75,0,0],[69,0,0],[60,0,0],[30,20,10]])assert.equal(deferColdArtworkInstall(pos,eye,60,{pressure:true}),false);
 assert.equal(deferColdArtworkInstall([76,0,0],eye,100,{pressure:true}),false,'larger GM render range remains authoritative');
 assert.equal(deferColdArtworkInstall([61,0,0],eye,60,{busy:true,pressure:true}),true,'combat busy behavior not relaxed');
 assert.equal(deferColdArtworkInstall([76,0,0],eye,60,{}),false,'normal idle queue unchanged');
 assert.equal(deferColdArtworkInstall(null,eye,60,{pressure:true}),false,'unknown position must remain eligible');
});
test('cached pressure cannot block a near/visible or explicitly requested job; movement and relief admit the same pending work',async()=>{
 const q=new NativeArtworkLoadQueue(),eye={x:0,y:0,z:0};let pressure=true,order=[];
 const defer=position=>()=>deferColdArtworkInstall(position,eye,60,{pressure});
 const cold=q.enqueue('cold',async()=>order.push('cold'),STATIC_INSTALL_PRIORITY,null,()=>STATIC_INSTALL_PRIORITY,{staticInstall:true,defer:defer([130,0,0])});
 const other=q.enqueue('other',async()=>order.push('other'),STATIC_INSTALL_PRIORITY,null,()=>STATIC_INSTALL_PRIORITY,{staticInstall:true,defer:defer([-140,0,0])});
 const near=q.enqueue('near',async()=>order.push('near'),STATIC_INSTALL_PRIORITY,null,()=>STATIC_INSTALL_PRIORITY,{staticInstall:true,defer:defer([50,0,0])});
 const visible=q.enqueue('visible',async()=>order.push('visible'),VISIBLE_ARTWORK_PRIORITY,null,null,{defer:()=>true});
 await Promise.all([near,visible]);assert.deepEqual(order,['visible','near']);assert.equal(q.pending.length,2);
 // Direct Go To Artwork / selection is an explicit non-background request.
 q.prioritize('other',2,{allowDeferred:true});await other;assert.deepEqual(order,['visible','near','other']);
 eye.x=65;q.drain();await cold;assert.deepEqual(order,['visible','near','other','cold']);
 const last=q.enqueue('relief',async()=>order.push('relief'),STATIC_INSTALL_PRIORITY,null,()=>STATIC_INSTALL_PRIORITY,{staticInstall:true,defer:defer([-220,0,0])});
 assert.equal(q.pending.length,1);pressure=false;q.drain();await last;assert.equal(order.at(-1),'relief');assert.equal(q.pending.length,0);
});

test('native recovery blocks only new background installs until first draw; active and explicit work are not starved',async()=>{
 const q=new NativeArtworkLoadQueue();let recovering=false,order=[],finish;
 const backgroundDefer=()=>recovering;
 const active=q.enqueue('already-active',async()=>{order.push('already-active');await new Promise(resolve=>finish=resolve);},STATIC_INSTALL_PRIORITY,null,()=>STATIC_INSTALL_PRIORITY,{staticInstall:true,defer:backgroundDefer});
 await Promise.resolve();await Promise.resolve();assert.ok(finish);
 recovering=true;
 const background=q.enqueue('near-unmounted',async()=>order.push('near-unmounted'),STATIC_INSTALL_PRIORITY,null,()=>STATIC_INSTALL_PRIORITY,{staticInstall:true,defer:backgroundDefer});
 const explicit=q.enqueue('explicit',async()=>order.push('explicit'),STATIC_INSTALL_PRIORITY,null,()=>STATIC_INSTALL_PRIORITY,{staticInstall:true,defer:backgroundDefer});
 const restore=q.enqueue('visible-restore',async()=>order.push('visible-restore'),VISIBLE_ARTWORK_PRIORITY,null,null,{defer:backgroundDefer});
 q.prioritize('explicit',2,{allowDeferred:true});
 finish();await Promise.all([active,restore,explicit]);assert.deepEqual(order,['already-active','visible-restore','explicit']);assert.equal(q.pending.length,1);
 recovering=false;q.drain();await background;assert.deepEqual(order,['already-active','visible-restore','explicit','near-unmounted']);
 const arena=readFileSync(new URL('../src/arena-view.js',import.meta.url),'utf8'),main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 assert.match(arena,/const defer=background\?\(\)=>\{if\(this\.galleryRecoveryHold\)return true/);
 assert.match(main,/arena\.setGalleryRecoveryHold\(true\)/);assert.match(main,/if\(gpuRecoveryState!==['"]idle['"]\)arena\.setGalleryRecoveryHold\(false\)/);
});
