import test from 'node:test';
import assert from 'node:assert/strict';
import {collectorOffer,tickCollectors,COLLECTOR_RADIUS,COLLECTOR_INTERVAL_MS,initialCollector} from '../src/shared/collector.js';
const now=100000;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const fighter=(key,position)=>({key,position,role:'fighter'});
const profile=()=>({hp:100,wallet:0,deadUntil:0,collectorSoldArtworks:{}});
test('V226 comment bonus is monotonic for an identical roll, bounded and zero preserves original offers',()=>{
 for(const roll of [0,.1,.5,.9999999999999999]){
  assert.equal(collectorOffer(roll,0),1+Math.floor(roll*9999));
  let prev=collectorOffer(roll,0);
  for(let n=1;n<=200;n++){const next=collectorOffer(roll,n);assert.ok(next>=prev&&next<=9999);prev=next;}
 }
 assert.ok(collectorOffer(.5,20)>collectorOffer(.5,0));
});
test('V226 three independent collectors spawn separately and simultaneous transactions retain both appraisals',()=>{
 const world={collector:initialCollector(now),profiles:{a:profile(),b:profile()},artworks:{x:{holder:'a'},y:{holder:'b'}}};
 tickCollectors(world,[],now,()=>.4,null,null);
 const all=[world.collector,...world.collectorExtras];assert.equal(all.length,3);assert.ok(all.every(c=>c.active));
 for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++)assert.ok(distance(all[i].position,all[j].position)>COLLECTOR_RADIUS*2);
 const before=[...all[2].position],queries=[];
 tickCollectors(world,[fighter('a',all[0].position),fighter('b',all[1].position)],now+1,()=>.5,null,id=>{queries.push(id);return id==='x'?20:0;});
 assert.deepEqual(queries,['x','y']);assert.equal(world.profiles.a.wallet,collectorOffer(.5,20));assert.equal(world.profiles.b.wallet,collectorOffer(.5,0));
 assert.equal(all[0].active,false);assert.equal(all[1].active,false);assert.equal(all[2].active,true);assert.equal(all[0].nextSpawnAt,now+1+COLLECTOR_INTERVAL_MS);assert.deepEqual(all[2].position,before);
 assert.deepEqual(world.collectorSales.map(s=>s.buyer),['b','a']);
 tickCollectors(world,[],now+1+COLLECTOR_INTERVAL_MS,()=>.4,null,()=>assert.fail('No query outside a real purchase'));
 assert.ok(all.every(c=>c.active));assert.deepEqual(all[2].position,before);
});
