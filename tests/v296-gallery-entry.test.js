import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareGalleryMedia} from '../src/artwork-media-cache.js';
const base='https://test.invalid',records=[{mediaId:'one'},{mediaId:'one'},{mediaId:'two'},{mediaId:'three'}];
function fixture(){const stored=new Map();let calls=0,active=0,peak=0;const cache={async match(url){return stored.get(url);},async put(url,response){stored.set(url,new Response(await response.arrayBuffer(),{status:200}));}};return {storage:{open:async()=>cache},stored,stats:()=>({calls,peak}),fetcher:async()=>{calls++;peak=Math.max(peak,++active);await Promise.resolve();active--;return new Response(new Uint8Array([1,2,3]));}};}
test('entry downloads each immutable media once, reuses cache on next login',async()=>{const f=fixture();const progress=[];assert.deepEqual(await prepareGalleryMedia(records,base,(...p)=>progress.push(p),f.storage,f.fetcher),{total:4,cached:4,failed:0});assert.deepEqual(progress,[[0,4,0,0],[0,4,2,0],[2,4,0,0,null],[2,4,1,0],[3,4,0,0,null],[3,4,1,0],[4,4,0,0,null]]);assert.deepEqual(f.stats(),{calls:3,peak:1});assert.deepEqual(await prepareGalleryMedia(records,base,()=>{},f.storage,f.fetcher),{total:4,cached:4,failed:0});assert.equal(f.stats().calls,3);});
test('cache unavailable reports all missing artworks without false completion',async()=>{const f=fixture();assert.deepEqual(await prepareGalleryMedia(records,base,()=>{},{open:async()=>{throw Error('disabled');}},f.fetcher),{total:4,cached:0,failed:4});assert.equal(f.stats().calls,0);});
test('partial range is never treated as a complete cached artwork',async()=>{const f=fixture();assert.deepEqual(await prepareGalleryMedia(records,base,()=>{},f.storage,async()=>new Response('partial',{status:206})),{total:4,cached:0,failed:4});assert.equal(f.stored.size,0);});

import {retireNativeVideoSource,wakeNativeVideoSource} from '../src/artwork-video-view.js';
test('far paused decoder releases its source and wakes at the exact paused time without replacing pixels',()=>{
 class Video extends EventTarget{constructor(){super();this.src='blob:fixture';this.currentTime=12.75;this.paused=true;this.seeking=false;this.loads=0;}getAttribute(){return this.src;}removeAttribute(){this.src='';}load(){this.loads++;this.currentTime=0;}}
 const video=new Video(),pixels=new Uint8Array([3,5,7,9]),s={video,allowNativeDormancy:true,texture:{image:{data:pixels}},copyVisible:false};
 assert.equal(retireNativeVideoSource({...s,wanted:true}),false);assert.equal(retireNativeVideoSource({...s,audible:true}),false);assert.equal(retireNativeVideoSource(s),true);assert.equal(video.src,'');assert.equal(s.nativeTime,12.75);assert.equal(s.texture.image.data,pixels);
 wakeNativeVideoSource(s);assert.equal(video.src,'blob:fixture');assert.ok(s.nativeRestore);video.dispatchEvent(new Event('loadedmetadata'));assert.equal(video.currentTime,12.75);assert.equal(s.nativeRestore,null);assert.equal(s.texture.image.data,pixels);
});

test('temporary media HTTP failure retries once and does not overcount progress',async()=>{const f=fixture();let calls=0;const result=await prepareGalleryMedia([{mediaId:'retry'}],base,()=>{},f.storage,async()=>++calls===1?new Response('unavailable',{status:503}):new Response(new Uint8Array([1,2,3])));assert.deepEqual(result,{total:1,cached:1,failed:0});assert.equal(calls,2);});
