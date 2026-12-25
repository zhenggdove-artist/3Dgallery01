import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,createProfile,migrateWorld,worldView} from '../src/shared/temple-rules.js';
import {grantExhibitionBossScroll,migrateExhibitionBossScrolls} from '../src/shared/collect-reward.js';
import {publishArtBomb} from '../src/shared/art-bomb.js';
import {addArtwork} from '../src/shared/artwork-library.js';

const now=1700000000000;
const profile=(world,key,admin=false)=>world.profiles[key]=createProfile(key,key,'#123456',now,admin);
const body=(mediaId,position=[20,0,20])=>({artwork:{title:'First work',author:'Other artist',position},verifiedArtMedia:{id:mediaId,type:'image/png'},size:1});
test('Existing exhibiting owners each receive exactly one scroll, including offline owners; never use editable author names',()=>{
 const w=createInitialWorld(now),a=profile(w,'guest:a'),b=profile(w,'firebase:b'),non=profile(w,'guest:other'),npc=profile(w,'npc:fake');
 npc.ambientNpc=true;a.bossScrolls=2;
 w.customArtworks=[{id:'a1',owner:a.key,author:non.key},{id:'a2',owner:a.key},{id:'b1',owner:b.key},{id:'fake',owner:npc.key},{id:'deleted',owner:non.key},{id:'ownerless',author:non.key},{id:'missing',owner:'missing'}];
 w.removedArtworkIds.push('deleted');
 assert.equal(migrateExhibitionBossScrolls(w,now),2);
 assert.deepEqual([a.bossScrolls,b.bossScrolls,non.bossScrolls,npc.bossScrolls],[3,1,0,0]);
 assert.equal(b.lastWingCanvasGrant.source,'exhibition');assert.equal(b.lastWingCanvasGrant.reward,'boss');
 a.bossScrolls=2;b.bossScrolls=0;
 const reloaded=JSON.parse(JSON.stringify(w));
 assert.equal(migrateExhibitionBossScrolls(reloaded,now+1),0);
 assert.equal(grantExhibitionBossScroll(reloaded.profiles[b.key],now+2),false);
 assert.equal(reloaded.profiles[b.key].bossScrolls,0);
 assert.equal(worldView(reloaded,a.key,now).profile.bossScrolls,2);
});
test('Successful placement grants once; rejected upload, spoofed author, repeat placement and delete/re-upload do not add a second scroll',()=>{
 for(const admin of [false,true]){
  const w=createInitialWorld(now),p=profile(w,'guest:artist',admin),other=profile(w,'Other artist');
  const actor={key:p.key,name:p.name,admin,role:'fighter'};
  migrateWorld(w,now);assert.equal(p.bossScrolls,0);
  const place=admin?addArtwork:publishArtBomb;
  assert.ok(place(w,p,actor,body('bad',[0,0,0]),now).error);assert.equal(p.bossScrolls,0);
  assert.ok(place(w,p,actor,body('one'),now).artwork);assert.equal(p.bossScrolls,1);
  assert.equal(other.bossScrolls,0);
  assert.equal(worldView(w,p.key,now).profile.bossScrolls,1);
  assert.ok(place(w,p,actor,body('two'),now).artwork);assert.equal(p.bossScrolls,1);
  p.bossScrolls=0;w.customArtworks=[];
  const restored=JSON.parse(JSON.stringify(w));
  assert.ok(place(restored,restored.profiles[p.key],actor,body('three'),now).artwork);
  assert.equal(restored.profiles[p.key].bossScrolls,0);
 }
});
test('Migration in world load is persisted with the existing world snapshot',()=>{
 const w=createInitialWorld(now),p=profile(w,'guest:old');
 w.customArtworks=[{id:'exhibited',owner:p.key,position:[20,0,20]}];
 migrateWorld(w,now);assert.equal(p.bossScrolls,1);assert.equal(p.exhibitionBossScrollGrantedV506,true);
 const copy=JSON.parse(JSON.stringify(w));copy.profiles[p.key].bossScrolls=0;
 migrateWorld(copy,now+10000);assert.equal(copy.profiles[p.key].bossScrolls,0);
});
