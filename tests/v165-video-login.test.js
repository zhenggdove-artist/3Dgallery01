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
test('mobile entry downloads once then prepares actual gallery textures before authentication',()=>{
 const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8'),arena=readFileSync(new URL('../src/arena-view.js',import.meta.url),'utf8');
 const join=main.slice(main.indexOf("ui.addEventListener('join'"),main.indexOf('function acceptWorldView'));
 const boot=main.slice(main.indexOf('async function prepareInitialGallery'),main.indexOf('async function completeFirebaseLogin'));
 assert.match(boot,/await prepareGalleryMedia/);assert.match(boot,/if\(encodedOnly\)\{retry\.hidden=true;return manifest;\}/);
 assert.match(boot,/galleryManifest=lowPeak\?await prepareInitialGallery\(timings,\{encodedOnly:true,start:0,end:\.20\}\)/);
 assert.match(boot,/await arena\.prepareEntryImages/);assert.doesNotMatch(join,/prepareEntryImages|joinGalleryProgress/);
 assert.match(boot,/await arena\.loadCustomArtworks\([^;]*?preparing:true/);
 assert.match(boot,/await prepareInitialGallery\(timings,lowPeak\?\{preparedManifest:galleryManifest[\s\S]*?assetsReady=true;ui\.ready\(\)/);
 assert.doesNotMatch(join,/prepareGalleryMedia|prepareInitialGallery/);
 assert.match(join,/await arena\.loadCustomArtworks\(world\.customArtworks,network\.base,\{preparing:true[\s\S]*?roomSceneReady=true/);
 assert.match(main,/background:true/);assert.match(arena,/if\(background\)return/);assert.match(arena,/customVideoLanes/);
});
