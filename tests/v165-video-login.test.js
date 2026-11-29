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
test('entry defers videos for both login modes and retains other artwork validation',()=>{
 const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8'),arena=readFileSync(new URL('../src/arena-view.js',import.meta.url),'utf8');
 assert.match(main,/loadCustomArtworks\(snapshot\.customArtworks\|\|\[\],network\.base,\{deferVideos:true\}\)/);
 assert.match(main,/if\(!root&&art\.type==='video'\)continue;if\(!root\)throw Error/);
 assert.match(main,/backgroundVideos:true/);assert.match(arena,/if\(video&&deferVideos\)return/);assert.match(arena,/customVideoLanes/);
});
