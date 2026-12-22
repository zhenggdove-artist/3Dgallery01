import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createArtworkVideo,artworkVideoOwners,releaseArtworkVideo,videoScratchDiagnostics} from '../src/artwork-video-view.js';
import {WeaponSignatureEffects} from '../src/weapon-signature-effects.js';
import {awaitWarmContext} from '../src/weapon-vfx.js';

const video=()=>({videoWidth:540,videoHeight:540,readyState:2,currentTime:0,pause(){this.paused=true;},removeAttribute(){},load(){}});
test('first video frame interrupted by actual GPU generation change is not installed',async()=>{
 const root={},v=video(),baseline=videoScratchDiagnostics().videoOwners;
 let valid=true;
 await assert.rejects(createArtworkVideo(root,v,async(_s,w,h)=>{valid=false;v.videoWidth=v.videoHeight=0;return new Uint8Array(w*h*4);},()=>valid),/context interrupted/);
 assert.equal(artworkVideoOwners.has(root),false);
 assert.equal(videoScratchDiagnostics().videoOwners,baseline);
 assert.equal(v.paused,true);
});
test('invalid dimensions and incomplete native pixels cannot create a texture',async()=>{
 let calls=0;const bad=video();bad.videoWidth=0;
 await assert.rejects(createArtworkVideo({},bad,async()=>{calls++;return new Uint8Array(1);}),/context interrupted/);
 assert.equal(calls,0);
 const root={},v=video();
 await assert.rejects(createArtworkVideo(root,v,async()=>new Uint8Array(0)),/context interrupted/);
 assert.equal(artworkVideoOwners.has(root),false);
});
test('ordinary first frame preserves native dimensions/pixels and clears initialization guard after installation',async()=>{
 const root={},v=video(),pixels=new Uint8Array(540*540*4).fill(42);
 const tex=await createArtworkVideo(root,v,async()=>pixels,()=>true);
 assert.equal(tex.image.data,pixels);assert.equal(tex.image.width,540);assert.equal(tex.image.height,540);
 assert.equal(artworkVideoOwners.get(root).initCurrent,null);releaseArtworkVideo(root);
});
test('signature warm reaches all catalog-present original sample effects in two-item fence-certified groups',async()=>{
 const made=[],batches=[],fences=[];let target='original';
 const self={scene:new THREE.Scene(),active:[],recycled:new Map(),play(sample,item){
  if(made.length%2===0)assert.equal(fences.length,made.length/2,'previous native group completed before next group');
  made.push([item.id,sample.ultimate]);const obj=new THREE.Group();this.scene.add(obj);this.active.push({obj,key:item.id,update(){}});
 },remove(entry){this.active.splice(this.active.indexOf(entry),1);entry.obj.removeFromParent();let list=this.recycled.get(entry.key)||[];list.push(entry.obj);this.recycled.set(entry.key,list);}};
 const renderer={getRenderTarget:()=>target,setRenderTarget(value){target=value;},async compileAsync(stage){assert.ok(stage.children.length>=1&&stage.children.length<=2);},render(stage){batches.push(stage.children.length);}};
 await WeaponSignatureEffects.prototype.warm.call(self,renderer,new THREE.PerspectiveCamera(),async()=>{fences.push(true);});
 assert.deepEqual(made,[['goldfish',false],['calico-cat',true],['calico-cat',true],['goldfish',true],['goldfish',true],['bloom-1',true],['giraffe',true]]);
 assert.deepEqual(batches,[2,2,1,2]);assert.equal(fences.length,4);assert.equal(self.active.length,0);
 assert.equal(self.warmReserve.get('goldfish'),3);assert.equal(self.warmReserve.get('calico-cat'),2);assert.equal(target,'original');
});
test('loading gate waits for genuine context restore and never submits while lost',async()=>{
 const canvas=new EventTarget();let lost=true,done=false;
 const renderer={domElement:canvas,getContext:()=>({isContextLost:()=>lost})};
 const wait=awaitWarmContext(renderer,{timeoutMs:1000}).then(()=>done=true);
 await Promise.resolve();assert.equal(done,false);
 canvas.dispatchEvent(new Event('webglcontextrestored'));await Promise.resolve();assert.equal(done,false);
 lost=false;canvas.dispatchEvent(new Event('webglcontextrestored'));await wait;assert.equal(done,true);
});
