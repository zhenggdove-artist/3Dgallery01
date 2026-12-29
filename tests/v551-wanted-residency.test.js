import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NativeArtworkLoadQueue,STATIC_INSTALL_PRIORITY,VISIBLE_ARTWORK_PRIORITY} from '../src/native-artwork-load-queue.js';
const arena=readFileSync(new URL('../src/arena-view.js',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const extract=(start,end)=>arena.slice(arena.indexOf(start),arena.indexOf(end));
const shape=()=>({visible:true});
function setup({certified=false,buildBlocked=false}={}){
 const parts={front:shape(),back:shape(),side:shape()},root={visible:true,userData:{depthParts:parts}};
 const images=new Map([[root,{nativeMipMaterials:null}]]);
 const gallery={recorded:0,observe(){return certified;},recordGateMember(){this.recorded++},beginGatePass(){},scenePressure(){return false},observeCold(){},inRegion(){return false},needsVisibility(){return true},resumeDeferredTail(){}};
 const preview={children:[]};if(buildBlocked){const node={userData:{}};preview.children.push(node);images.set(node,{lod:true});gallery.updateLOD=()=>false;}
 const params={ART_RANGE:1,ART_SURFACE:2,ART_LABEL:4,artworkRenderClass:()=>3,updateArtworkTitleResidency:()=>{},artworkGifOwners:new Map(),artworkVideoOwners:new Map(),artworkImageResidency:images,largeArtworkMember:()=>true,artworkDepthFar:()=>false,classifyArtworkDepth:()=>2};
 const body='return ({'+extract('  updateImageResidency(view','  // Called only at an actual video decoder admission').replace('  }\n  withClippedArtworkDraws(render){','  },\n  withClippedArtworkDraws(render){')+'})';
 const functions=Function(...Object.keys(params),body)(...Object.values(params));
 Object.assign(functions,{artworks:new Map([['target',root]]),largeArtworkUploads:gallery,nativeArtworkQueue:{active:true,pending:[]},bindArtworkBudget(){},buildPreview:preview});
 return {functions,parts,gallery};
}
test('Wanted jump continues drawing the world while exact native art is not ready',()=>{
 const {functions,parts,gallery}=setup();
 assert.equal(functions.updateImageResidency({},0,null),false);
 assert.equal(functions.updateImageResidency({},0,null,{allowWantedPending:true}),true);
 assert.equal(gallery.recorded,2);
 assert.equal(functions.withClippedArtworkDraws(()=>{assert.ok(Object.values(parts).every(p=>!p.visible));return 'world';}),'world');
 assert.ok(Object.values(parts).every(p=>p.visible));
});
test('Wanted completed native restore is not clipped; unfinished build preview still gates',()=>{
 const ready=setup({certified:true});assert.equal(ready.functions.updateImageResidency({},0,null,{allowWantedPending:true}),true);
 ready.functions.withClippedArtworkDraws(()=>assert.ok(Object.values(ready.parts).every(p=>p.visible)));
 const build=setup({buildBlocked:true});assert.equal(build.functions.updateImageResidency({},0,null,{allowWantedPending:true}),false);
});
test('Wanted missing artwork demands only the selected live record without awaiting scene load',()=>{
 const nav=main.slice(main.indexOf('async function navigateArtwork('),main.indexOf("ui.addEventListener('photo-request'"));
 assert.match(nav,/!exhibit&&!destination.savedLocation&&world\?\.customArtworks\?\.some/);
 assert.match(nav,/controller\?\.wantedArtworkView!==requestedView/);
 assert.match(nav,/void arena\.loadCustomArtworks\(records,network.base,\{onlyId:destination.id,layouts:world.artworkLayout,navigationDemand:true\}\)/);
 assert.doesNotMatch(nav,/await arena\.loadCustomArtworks/);
 assert.match(arena,/prioritize\(record.id,navigationDemand&&video\?2\.75:2,\{allowDeferred:true\}\)/);
 assert.match(arena,/staticInstall\?STATIC_INSTALL_PRIORITY:navigationDemand\?2\.75:!background/);
});
test('Explicit Wanted video is prioritized without overtaking visible restores or active work',async()=>{
 const queue=new NativeArtworkLoadQueue(),order=[];let unblock;
 const hold=queue.enqueue('active',()=>new Promise(resolve=>{unblock=resolve;}));
 await Promise.resolve();
 const staticJob=queue.enqueue('static',()=>order.push('static'),STATIC_INSTALL_PRIORITY);
 const videoJob=queue.enqueue('video',()=>order.push('video'),0,null,null,{defer:()=>true});
 queue.prioritize('video',2.75,{allowDeferred:true});
 const restore=queue.enqueue('visible',()=>order.push('visible'),VISIBLE_ARTWORK_PRIORITY);
 assert.deepEqual(order,[]);
 unblock();await Promise.all([hold,staticJob,videoJob,restore]);
 assert.deepEqual(order,['visible','video','static']);
});
