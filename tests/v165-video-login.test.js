import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadArtworkVideo} from '../src/artwork-surface.js';
function mockVideo(){
 return {readyState:0,videoWidth:0,videoHeight:0,plays:0,pauses:0,resets:0,
  play(){this.plays++;return Promise.resolve();},pause(){this.pauses++;},
  removeAttribute(key){delete this[key];},load(){this.resets++;}};
}
test('metadata alone does not resolve; muted playback requests first frame',async()=>{
 const previous=globalThis.document,v=mockVideo();globalThis.document={createElement:()=>v};
 try{let resolved=false;const pending=loadArtworkVideo('/video','Highway').then(result=>{resolved=true;return result;});
  v.readyState=1;v.videoWidth=1920;v.videoHeight=1080;v.onloadedmetadata();await Promise.resolve();assert.equal(resolved,false);assert.equal(v.plays,1);
  v.readyState=2;v.oncanplay();assert.equal(await pending,v);assert.equal(v.pauses,1);assert.equal(v.oncanplay,null);
 }finally{globalThis.document=previous;}
});
test('timeout and abort release video source and handlers',async()=>{
 const previous=globalThis.document;try{
  let v=mockVideo();globalThis.document={createElement:()=>v};await assert.rejects(loadArtworkVideo('/video','Smoke',undefined,5),{code:'ART_VIDEO_TIMEOUT'});assert.equal(v.src,undefined);assert.equal(v.resets,1);assert.equal(v.onloadeddata,null);
  v=mockVideo();const controller=new AbortController();const pending=loadArtworkVideo('/video','Smoke',controller.signal);controller.abort();await assert.rejects(pending);assert.equal(v.src,undefined);assert.equal(v.resets,1);
 }finally{globalThis.document=previous;}
});
test('only low-peak devices stage the gallery before authentication; desktop streams after entry',()=>{
 const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8'),arena=readFileSync(new URL('../src/arena-view.js',import.meta.url),'utf8');
 const join=main.slice(main.indexOf("ui.addEventListener('join'"),main.indexOf('function acceptWorldView'));
 const boot=main.slice(main.indexOf('async function prepareInitialGallery'),main.indexOf('async function completeFirebaseLogin'));assert.match(boot,/await prepareGalleryMedia/);assert.match(boot,/arena\.artworkRenderEnabled=false/);assert.doesNotMatch(boot,/artworkCompressionRequested|compressed:arena\.artworkRenderEnabled/);assert.match(boot,/if\(encodedOnly\)\{retry.hidden=true;return;\}/);assert.match(boot,/if\(encodedOnly&&arena.largeArtworkUploads\)\{timings.nativeMipPrewarm=await arena.prepareNativeMipGallery/);assert.match(boot,/const galleryReady=prefetchGallery\?prepareInitialGallery\(timings,\{encodedOnly:true,[\s\S]*?arena\.load\(/);assert.match(boot,/await arena\.prepareEntryImages/);assert.doesNotMatch(join,/prepareEntryImages|joinGalleryProgress/);assert.match(boot,/await arena\.loadCustomArtworks\([^;]*?preparing:true/);assert.match(boot,/await vhs\.prepareWorld[\s\S]*?if\(galleryReady\)await settleEntryGalleryCache\(galleryReady,galleryAbort\);[\s\S]*?assetsReady=true;ui\.ready\(\)/);assert.doesNotMatch(join,/prepareGalleryMedia|prepareInitialGallery/);assert.doesNotMatch(join,/Account verified\. Preparing gallery/);assert.doesNotMatch(join,/await arena\.loadCustomArtworks/);assert.match(main,/background:true/);assert.match(arena,/if\(background\)return/);assert.match(arena,/customVideoLanes/);
});

test('V323 first-frame playback completion resolves without a second media event',async()=>{
 const previous=globalThis.document,v=mockVideo();globalThis.document={createElement:()=>v};
 try{let done;v.play=()=>new Promise(r=>done=r);const pending=loadArtworkVideo('/video','Frame');
 v.videoWidth=1920;v.videoHeight=1080;v.readyState=1;v.onloadedmetadata();
 v.readyState=2;done();assert.equal(await pending,v);assert.equal(v.ontimeupdate,null);assert.equal(v.onseeked,null);
 }finally{globalThis.document=previous;}
});
test('V323 frame callback handles missing loadeddata and is cancelled on abort',async()=>{
 const previous=globalThis.document;try{
 let v=mockVideo(),frame,cancelled;v.requestVideoFrameCallback=cb=>{frame=cb;return 17;};v.cancelVideoFrameCallback=id=>{cancelled=id;};globalThis.document={createElement:()=>v};
 let pending=loadArtworkVideo('/video','Frame');v.videoWidth=1280;v.videoHeight=720;v.readyState=1;v.onloadedmetadata();await Promise.resolve();v.readyState=2;frame();assert.equal(await pending,v);assert.equal(cancelled,undefined);
 const controller=new AbortController();v.readyState=1;pending=loadArtworkVideo('/video','Frame',controller.signal);v.onloadedmetadata();controller.abort();await assert.rejects(pending);assert.equal(cancelled,17);
 }finally{globalThis.document=previous;}
});
