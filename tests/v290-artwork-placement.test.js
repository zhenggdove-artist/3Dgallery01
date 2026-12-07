import test from 'node:test';
import assert from 'node:assert/strict';
import {PlayerController} from '../src/player-controller.js';
import {publishArtBomb,validArtBombSize} from '../src/shared/art-bomb.js';
import {addArtwork,APPEARANCE_DEFAULTS} from '../src/shared/artwork-library.js';
import {setArtworkLayout} from '../src/shared/temple-rules.js';
test('upload follows player altitude without altering default ground placement',()=>{
 const c={root:{rotation:{y:0},position:{x:12,y:0,z:16}},arena:{groundHeight:()=>2}};
 for(const y of [0,8,24,60,4,0]){
  c.root.position.y=y;
  assert.deepEqual(PlayerController.prototype.buildPosition.call(c,3.2,true),[12,Math.max(2,y),19.2]);
  assert.deepEqual(PlayerController.prototype.buildPosition.call(c,3.2),[12,2,19.2]);
 }
});
test('upload and editor accept 20x and reject greater scales',()=>{
 assert.equal(validArtBombSize(20),20);
 for(const n of [20.01,0,NaN,Infinity])assert.equal(validArtBombSize(n),null);
 const w={customArtworks:[],artworks:{},artworkLayout:{},revision:1};
 const actor={key:'owner',name:'Owner',role:'fighter'},profile={admin:false,hp:100,deadUntil:0};
 const made=publishArtBomb(w,profile,actor,{artwork:{title:'Art',position:[75,18,0]},verifiedArtMedia:{id:'media',type:'image/png'},size:20},1);
 assert.ok(made.artwork,made.error);
 const id=made.artwork.id,layout=w.artworkLayout[id];
 assert.deepEqual(layout.scale,[20,20,20]);
 const change={platformId:id,expectedRevision:1,layout:{...layout,scale:[20,5,2],appearance:APPEARANCE_DEFAULTS}};
 const saved=setArtworkLayout(w,profile,change,2,actor);
 assert.ok(saved.artworkLayout,saved.error);
 assert.deepEqual(saved.artworkLayout.scale,[20,5,2]);
 assert.ok(setArtworkLayout(w,profile,{...change,expectedRevision:saved.artworkLayout.revision,layout:{...change.layout,scale:[20.1,5,2]}},3,actor).error);
});
test('player and GM publication no longer impose count limits including GIFs',()=>{
 const w={customArtworks:[],artworks:{},artworkLayout:{},revision:0};
 for(let i=0;i<70;i++){
  const result=publishArtBomb(w,{name:'Owner'},{key:'owner',name:'Owner',role:'fighter'},{artwork:{title:'Art '+i,position:[75,3,0]},verifiedArtMedia:{id:'media'+i,type:i<12?'image/gif':'image/png'},size:1},i);
  assert.ok(result.artwork,result.error);
 }
 for(let i=0;i<12;i++){
  const result=addArtwork(w,{admin:true},{key:'gm'},{artwork:{title:'GM '+i,position:[75,3,0]},verifiedArtMedia:{id:'gm-media'+i,type:'image/gif'}},100+i);
  assert.ok(result.artwork,result.error);
 }
 assert.equal(w.customArtworks.length,82);
 assert.equal(w.customArtworks.filter(a=>a.mime==='image/gif').length,24);
});
