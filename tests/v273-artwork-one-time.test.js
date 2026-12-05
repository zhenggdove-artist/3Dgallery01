import test from 'node:test';
import assert from 'node:assert/strict';
import {claimPreparedStaticArtwork,readArtworkPrefix,needsArtworkResidencyPass} from '../src/artwork-prepared-preview.js';
const record={id:'bomb-new',owner:'player',bomb:true,type:'image',mime:'image/png',mediaId:'verified-media'};
function fixture(){
 const group={userData:{actualArtwork:true,publishOwner:'player',publishKnownIds:new Set(['bomb-old'])},children:[]};
 const root={userData:{record:{type:'image',mime:'image/png',mediaId:'verified-media'},depthParts:{}},
  removeFromParent(){group.children.splice(group.children.indexOf(this),1);}};
 group.children.push(root);
 return {group,root};
}
test('confirmed static publication consumes exactly one prepared resource owner',()=>{
 const {group,root}=fixture();
 assert.equal(claimPreparedStaticArtwork(group,record),root);
 assert.equal(group.children.length,0);
 assert.equal(claimPreparedStaticArtwork(group,record),null);
});
test('unconfirmed, previously existing, foreign and different media cannot consume preview',()=>{
 for(const change of [{id:'bomb-old'},{owner:'another'},{bomb:false},{mediaId:'different'},{mime:'image/jpeg'},{type:'video'},{mime:'image/gif'},{type:'model'}]){
  const {group,root}=fixture();assert.equal(claimPreparedStaticArtwork(group,{...record,...change}),null);assert.equal(group.children[0],root);
 }
 const {group,root}=fixture();delete group.userData.publishOwner;
 assert.equal(claimPreparedStaticArtwork(group,record),null);assert.equal(group.children[0],root);
});
test('unfinished preview does not replace normal loading path',()=>{
 const {group,root}=fixture();group.userData.actualArtwork=false;
 assert.equal(claimPreparedStaticArtwork(group,record),null);assert.equal(group.children[0],root);
});
test('full 200 readback retains only required prefix and cancels remaining stream',async()=>{
 let cancelled=false;
 const response=new Response(new ReadableStream({start(c){c.enqueue(Uint8Array.from([1,2]));c.enqueue(Uint8Array.from([3,4,5,6]));},cancel(){cancelled=true;}}));
 assert.deepEqual(await readArtworkPrefix(response,4),Uint8Array.from([1,2,3,4]));
 assert.equal(cancelled,true);
});
test('short readback remains short so original byte verification detects truncation',async()=>{
 const response=new Response(Uint8Array.from([1,2]));
 assert.deepEqual(await readArtworkPrefix(response,4),Uint8Array.from([1,2]));
});
test('normal range response preserves every requested byte',async()=>{
 const bytes=Uint8Array.from({length:32},(_,i)=>i);
 assert.deepEqual(await readArtworkPrefix(new Response(bytes,{status:206}),32),bytes);
});
test('near active artworks need no residency work; far, pending and dormant still transition',()=>{
 assert.equal(needsArtworkResidencyPass({farSince:null,dormant:false},false),false);
 assert.equal(needsArtworkResidencyPass({farSince:null},false),false);
 assert.equal(needsArtworkResidencyPass({farSince:null,dormant:false},true),true);
 assert.equal(needsArtworkResidencyPass({farSince:0,dormant:false},false),true);
 assert.equal(needsArtworkResidencyPass({farSince:null,dormant:true},false),true);
});

test('exact 206 range consumes EOF without aborting the completed HTTP request',async()=>{
 let cancelled=false,reads=0,released=false;
 const bytes=Uint8Array.from({length:32},(_,i)=>i);
 const response={status:206,headers:new Headers({'Content-Length':'32'}),body:{getReader:()=>({async read(){reads++;return reads===1?{done:false,value:bytes}:{done:true};},async cancel(){cancelled=true;},releaseLock(){released=true;}})}};
 assert.deepEqual(await readArtworkPrefix(response,32),bytes);assert.equal(reads,2);assert.equal(cancelled,false);assert.equal(released,true);
});
test('unexpected additional data in an exact range is rejected and cancelled',async()=>{
 let cancelled=false,reads=0;
 const response={status:206,headers:new Headers({'Content-Length':'4'}),body:{getReader:()=>({async read(){reads++;return {done:false,value:new Uint8Array(reads===1?4:1)};},async cancel(){cancelled=true;},releaseLock(){}})}};
 await assert.rejects(readArtworkPrefix(response,4),/exceeded/);assert.equal(reads,2);assert.equal(cancelled,true);
});
