import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateDrawing,traitsForDrawing,drawingComment,DRAWING_REVIEW_TIERS,DRAWING_REVIEW_MAX,DRAWING_REVIEW_TIER_LIMIT,drawingReviewTier,normalizeDrawingReviews,addDrawingReview,selectDrawingReview} from '../src/shared/monster-drawing-score.js';
import {monsterDrawingReviewsApi,publicEntrySettings} from '../cloudflare/entry-settings.js';
import {applyAction,createInitialWorld,ensureProfile,guardDetails,worldView,migrateWorld} from '../src/shared/temple-rules.js';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const review={action:'add',tier:'80-100',zh:'<b>精彩！</b> 值得展出。',en:'<img src=x onerror=bad()> Exceptional.'};
const detailed={version:2,trace:{activeMs:180000,slowMs:72000,fastMs:18000,pauses:12,strokes:32,short:13,long:9,length:4500,lengthSq:1100000,steps:3600,turns:40,fastTurns:3,peak:2,changes:14,colorChanges:6,sizeChanges:6,erasures:3,undos:3},pixels:{coverage:.42,grid:13,balance:.9,hues:6,dominant:.31,edges:.15}};
test('sharp bilingual reviews preserve evidence codes and score boundaries, praise excellent work',()=>{
 assert.deepEqual([0,19,20,39,40,59,60,79,80,100].map(s=>drawingReviewTier(s).id),['0-19','0-19','20-39','20-39','40-59','40-59','60-79','60-79','80-100','80-100']);
 const good=evaluateDrawing(detailed);assert.ok(good.score>=80);assert.match(good.comment,/^color:/);
 assert.match(drawingComment(good.comment,false,good.score),/精彩|漂亮/);
 assert.match(drawingComment(good.comment,true,good.score),/Brilliant|outstanding|compelling/);
 assert.match(drawingComment('wild:0|rapid',false,12),/交通事故/);
 assert.match(drawingComment('wild:0|rapid',true,12),/traffic accident/);
 assert.match(drawingComment('minimal:0|short',false,9),/留白/);
 assert.match(drawingComment('filled:1|narrow',true,12),/repainting/);
 assert.notEqual(drawingComment('plain',false,45),drawingComment('plain',false,15));
});
test('GM bank is score-bound, has deterministic stock/custom choices and strict bounded bilingual records',()=>{
 const rows=addDrawingReview([],review,uid(1));assert.deepEqual(rows,[{id:uid(1),tier:'80-100',zh:review.zh,en:review.en}]);
 for(const bad of [{...review,tier:'all'},{...review,zh:''},{...review,en:'x'.repeat(DRAWING_REVIEW_MAX+1)},{...review,zh:'a\u0000b'},{...review,en:42}])assert.throws(()=>addDrawingReview(rows,bad,uid(2)));
 assert.throws(()=>addDrawingReview(rows,review,uid(2)));
 assert.deepEqual(normalizeDrawingReviews([rows[0],rows[0],{...rows[0],id:uid(2),tier:'invalid'}]),rows);
 const draws=Array.from({length:100},(_,i)=>selectDrawingReview(rows,100,'color:0|edge',uid(i)));
 assert.ok(draws.some(x=>typeof x==='string')&&draws.some(x=>typeof x==='object'));
 const selected=draws.find(x=>typeof x==='object');assert.equal(drawingComment(selected),review.zh);assert.equal(drawingComment(selected,true),review.en);
 assert.equal(selectDrawingReview(rows,79,'color:0|edge',uid(1)),'color:0|edge');
 let full=[];for(let i=0;i<DRAWING_REVIEW_TIER_LIMIT;i++)full=addDrawingReview(full,{...review,zh:'評語 '+i},uid(i+30));
 assert.throws(()=>addDrawingReview(full,{...review,zh:'第25則'},uid(100)));
});
test('authenticated GM add, list and remove persist only private bank; unauthorized user never mutates',async()=>{
 let world={profiles:{gm:{admin:true},regular:{admin:false}}},saves=0;
 const room={readWorld:()=>world,world:()=>world,consumeRate:()=>true,save:w=>{world=JSON.parse(JSON.stringify(w));saves++;}};
 const req=(method,body,key='gm')=>monsterDrawingReviewsApi(room,new Request('https://local.test/api/gm/monster-drawing-reviews',{method,...(method==='POST'?{body:JSON.stringify(body)}:{})}),{profile_key:key});
 assert.equal((await req('GET',null,'regular')).status,403);assert.equal((await req('POST',review,'regular')).status,403);assert.equal(saves,0);
 const added=await req('POST',review);assert.equal(added.status,200);const row=(await added.json()).reviews[0];assert.equal(row.zh,review.zh);assert.equal(row.en,review.en);assert.equal(saves,1);
 assert.equal((await req('POST',{...review,tier:'all'})).status,400);assert.equal(saves,1);
 assert.equal((await req('POST',review)).status,400);assert.equal(saves,1);
 assert.deepEqual((await (await req('GET')).json()).reviews,[row]);
 assert.equal(publicEntrySettings(world).monsterDrawingReviews,undefined);
 assert.equal((await req('POST',{action:'remove',id:row.id})).status,200);assert.equal(saves,2);
 assert.deepEqual((await (await req('GET')).json()).reviews,[]);
});
test('selected review survives world reload and stowing/equipping; bank never changes stats or RNG',()=>{
 const now=1700000000000,actor={key:'player',name:'Painter',role:'fighter',position:[60,0,0]};
 const run=withBank=>{
  let w=createInitialWorld(now),p=ensureProfile(w,actor.key,actor.name,null,now,false);p.monsterScrolls=1;
  const bank=addDrawingReview([],review,uid(111));if(withBank)w.monsterDrawingReviews=bank;
  const {score,comment}=evaluateDrawing(detailed),media=Array.from({length:100},(_,i)=>uid(i)).find(id=>typeof selectDrawingReview(bank,score,comment,id)==='object');
  let rolls=0;const made=applyAction(w,actor,{action:'redeem-monster-scroll',media:{type:'image/webp',id:media},paper:{name:'Ink',quad:false,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),evaluation:detailed,drawingComment:'forged',drawingScore:0}},{now,rng:()=>{rolls++;return .01;}});
  assert.ok(made.monsterId,JSON.stringify(made));assert.equal(made.drawingScore,score);assert.equal(made.level,traitsForDrawing(score).level);
  const stats=guardDetails(w,actor.key,made.monsterId);assert.equal(stats.drawingScore,score);
  if(withBank){
   assert.deepEqual(made.drawingComment,{zh:review.zh,en:review.en});
   assert.deepEqual(stats.drawingComment,made.drawingComment);
   assert.equal(worldView(w,actor.key,now).monsterDrawingReviews,undefined);
   w=migrateWorld(JSON.parse(JSON.stringify(w)),now);
   delete w.monsterDrawingReviews;
   assert.ok(applyAction(w,actor,{action:'guard-stow',guardId:made.monsterId},{now:now+500}).guardId);
   assert.deepEqual(guardDetails(w,actor.key,made.monsterId).drawingComment,made.drawingComment);
   assert.ok(applyAction(w,actor,{action:'guard-equip',guardId:made.monsterId},{now:now+1000}).guardId);
   assert.deepEqual(guardDetails(w,actor.key,made.monsterId).drawingComment,made.drawingComment);
  }
  delete stats.drawingComment;return {stats,rolls};
 };
 assert.deepEqual(run(true),run(false));
});

test('GM level cap defaults to 100, validates and persists independently of the review bank',async()=>{
 let world={profiles:{gm:{admin:true},regular:{admin:false}},monsterDrawingReviews:[{id:uid(1),tier:'80-100',zh:review.zh,en:review.en}]},saves=0;
 const room={readWorld:()=>world,world:()=>world,consumeRate:()=>true,save:w=>{world=JSON.parse(JSON.stringify(w));saves++;}};
 const req=(method,body,key='gm')=>monsterDrawingReviewsApi(room,new Request('https://local.test/api/gm/monster-drawing-reviews',{method,...(method==='POST'?{body:JSON.stringify(body)}:{})}),{profile_key:key});
 assert.equal((await (await req('GET')).json()).maxLevel,100);
 assert.equal((await req('POST',{action:'set-level-cap',maxLevel:250},'regular')).status,403);
 for(const maxLevel of [0,-1,1000,1.5,'100',null])assert.equal((await req('POST',{action:'set-level-cap',maxLevel})).status,400);
 assert.equal(saves,0);
 assert.equal((await (await req('POST',{action:'set-level-cap',maxLevel:250})).json()).maxLevel,250);
 assert.equal((await (await req('GET')).json()).maxLevel,250);
 assert.equal(world.monsterDrawingReviews.length,1);assert.equal(saves,1);
 assert.equal(publicEntrySettings(world).monsterDrawingLevelCap,undefined);
});
test('the configured cap is server-authoritative for all new monster categories, not existing drawings',()=>{
 const now=1700000000000,actor={key:'player',name:'Painter',role:'fighter',position:[60,0,0]};
 let w=createInitialWorld(now),p=ensureProfile(w,actor.key,actor.name,null,now,false);p.monsterScrolls=4;p.bossScrolls=2;
 const draw=(action='redeem-monster-scroll',wild=false)=>applyAction(w,actor,{action,media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:'Ink',quad:false,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),evaluation:detailed,wild,level:999,maxLevel:999}},{now,rng:()=>.01});
 const orig=draw();assert.ok(orig.monsterId,JSON.stringify(orig));assert.equal(orig.level,100);
 w.monsterDrawingLevelCap=50;w=migrateWorld(JSON.parse(JSON.stringify(w)),now);
 assert.equal(w.monsterDrawingLevelCap,50);
 assert.equal(guardDetails(w,actor.key,orig.monsterId).level,100);
 for(const [action,wild] of [['redeem-monster-scroll',false],['redeem-monster-scroll',true],['redeem-boss-scroll',true]]){
  const result=draw(action,wild);assert.equal(result.drawingScore,100);assert.equal(result.level,50);
 }
 assert.equal(worldView(w,actor.key,now).monsterDrawingLevelCap,undefined);
});
test('level cap scales monotonically, with unchanged score, pace and drive',()=>{
 for(const cap of [1,20,100,999]){
  assert.equal(traitsForDrawing(0,cap).level,1);
  assert.equal(traitsForDrawing(100,cap).level,cap);
  for(let score=0;score<100;score++){
   const a=traitsForDrawing(score,cap),b=traitsForDrawing(score+1,cap);
   assert.ok(a.level<=b.level);
   assert.equal(a.drive,score);assert.equal(a.pace,traitsForDrawing(score).pace);
  }
 }
 assert.equal(traitsForDrawing(100,'999').level,100);
});
