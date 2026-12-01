import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RenderMemoryManager} from '../src/render-residency.js';
import {equalHttpSceneValue,reuseHttpSceneFields} from '../src/shared/world-patch.js';

test('V215 HTTP scene comparison matches JSON identity reuse for JSON data including ordering',()=>{
 const values=[null,false,true,0,-1,1.25,'文字','',[],[1,2],{}, {x:1,y:[{z:'a'}]}, {y:[{z:'a'}],x:1}, {x:1,y:[{z:'b'}]}];
 for(const a of values)for(const b of values)assert.equal(equalHttpSceneValue(a,b),JSON.stringify(a)===JSON.stringify(b));
 const previous={artworks:{a:{id:'a',position:[1,2,3]}},cityDamage:{x:{hp:1}},spacePaint:[{id:'a'}],spacePaintRevision:2};
 const fresh=JSON.parse(JSON.stringify(previous));fresh.revision=3;fresh.cityDamage.x.hp=2;
 const result=reuseHttpSceneFields(previous,fresh);
 assert.equal(result.artworks,previous.artworks);assert.equal(result.spacePaint,previous.spacePaint);
 assert.equal(result.cityDamage,fresh.cityDamage);assert.equal(result.cityDamage.x.hp,2);assert.equal(result.revision,3);
});
test('V215 retirement bounds stale entries even when none can be disposed',()=>{
 const manager=new RenderMemoryManager({mobile:true});manager.maintenanceMs=Infinity;
 const list=Array.from({length:80},(_,i)=>({root:{parent:null},since:i}));let disposed=0;
 const group={kind:'test',list,keep:0,idleMs:1,root:e=>e.root,since:e=>e.since,dispose:()=>disposed++};
 manager.sweepPools([group],1000,null,false,0);
 assert.equal(manager.retireCandidates.length,80);
 list.splice(0,79);manager.beginMaintenance();
 assert.equal(manager.advancePoolRetirement(1,16),0);assert.equal(manager.retireCandidates.length,64);
 assert.equal(disposed,0);
 for(let i=0;i<4;i++){manager.beginMaintenance();manager.advancePoolRetirement(1,16);}
 assert.equal(disposed,1);assert.equal(list.length,0);
});
test('V215 frame intervals precede backpressure early return and forced maintenance cannot sweep pools',()=>{
 const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 const frame=main.slice(main.indexOf('function frame(now)'));
 assert.ok(frame.indexOf('frameSamples.push(elapsed)')<frame.indexOf('if(!gpuFrames.canSubmit())'));
 assert.equal(frame.match(/frameSamples\.push\(elapsed\)/g)?.length,1);
 const maintenance=main.slice(main.indexOf('function runRenderMaintenanceWork'),main.indexOf('function scheduleRenderMaintenance'));
 assert.ok(maintenance.includes('renderMemory.advancePoolScan(ample&&deadline.timeRemaining()>=2?64:16)'));
 assert.ok(maintenance.includes('if(ample&&deadline.timeRemaining()>=4&&gpuFrames.pending.length<gpuFrames.limit&&(detailRequested||now-lastNativeSweepAt>=5000))'));
 assert.ok(maintenance.includes('advancePoolRetirement(ample?Infinity:1,ample?64:16)'));
 assert.ok(main.includes('sample.frameTiming=summarizeFrameIntervals()'));
});
