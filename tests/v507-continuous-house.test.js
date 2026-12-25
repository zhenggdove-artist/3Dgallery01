import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const handlers=main.slice(main.indexOf('async function confirmBuildPlacement(){'),main.indexOf('function followSpectator('));
assert.ok(handlers.includes('function cancelBuildPlacement()'));
function setup(kind='house',bookstore=false){
 const draft={kind,bookstore,requestId:'first-receipt',publishing:false,valid:true,seed:123,rotation:1.25,position:[40,0,20]};
 let cleared=0,hidden=0,ids=0;
 const calls=[],responses=[],button={disabled:false,dataset:{}};
 const ctx={buildPlacement:draft,controller:{},artBombUploading:false,artworkWork:null,
  document:{getElementById:()=>button},crypto:{randomUUID:()=>`new-receipt-${++ids}`},
  arena:{clearBuildPreview:()=>cleared++,buildPreview:null},ui:{clearBuildMode:()=>hidden++,toast:()=>{}},
  actionFeedback:()=>()=>{},insideArtworkNoPlacementZone:()=>false,
  sendAction:(action,body)=>{calls.push({action,body});return responses.shift()??Promise.resolve({structure:{id:'house-'+calls.length}});}
 };
 runInNewContext(handlers,ctx);
 return {ctx,draft,calls,responses,button,counts:()=>({cleared,hidden})};
}
test('two distinct confirmed houses can be placed without closing the toolbar',async()=>{
 const {ctx,draft,calls,button,counts}=setup();
 await ctx.confirmBuildPlacement();
 assert.equal(ctx.buildPlacement,draft);assert.equal(draft.requestId,'new-receipt-1');
 assert.equal(draft.valid,false);assert.equal(button.disabled,false);
 assert.deepEqual(counts(),{cleared:0,hidden:0});
 await ctx.confirmBuildPlacement();assert.equal(calls.length,1,'must wait for fresh valid preview');
 draft.valid=true;draft.position=[43,0,20];
 await ctx.confirmBuildPlacement();
 assert.equal(calls.length,2);assert.equal(calls[0].body.requestId,'first-receipt');
 assert.equal(calls[1].body.requestId,'new-receipt-1');assert.equal(calls[1].body.seed,123);assert.equal(calls[1].body.rotation,1.25);
 assert.equal(ctx.buildPlacement,draft);
 ctx.cancelBuildPlacement();assert.equal(ctx.buildPlacement,null);assert.deepEqual(counts(),{cleared:1,hidden:1});
});
test('pending placement is locked; rejected attempt keeps receipt and remains usable',async()=>{
 const {ctx,draft,calls,responses,button}=setup();let finish;
 responses.push(new Promise(resolve=>{finish=resolve;}));
 const first=ctx.confirmBuildPlacement();
 await ctx.confirmBuildPlacement();assert.equal(calls.length,1);assert.equal(button.disabled,true);
 finish(null);await first;
 assert.equal(ctx.buildPlacement,draft);assert.equal(button.disabled,false);assert.equal(draft.requestId,'first-receipt');
 await ctx.confirmBuildPlacement();assert.equal(calls[1].body.requestId,'first-receipt');assert.equal(draft.requestId,'new-receipt-1');
});
test('explicit exit during a pending house placement closes once it resolves',async()=>{
 for(const result of [null,{structure:{id:'made'}}]){
  const {ctx,responses,counts}=setup();let finish;
  responses.push(new Promise(resolve=>{finish=resolve;}));
  const pending=ctx.confirmBuildPlacement();ctx.cancelBuildPlacement();
  finish(result);await pending;assert.equal(ctx.buildPlacement,null);assert.deepEqual(counts(),{cleared:1,hidden:1});
 }
});
test('block and special GM bookstore placement still close on success',async()=>{
 for(const args of [['cube',false],['house',true]]){
  const {ctx,counts}=setup(...args);await ctx.confirmBuildPlacement();
  assert.equal(ctx.buildPlacement,null);assert.deepEqual(counts(),{cleared:1,hidden:1});
 }
});
test('two ordinary houses consume only the normal per-house cost',async()=>{
 const {createInitialWorld,ensureProfile,applyAction}=await import('../src/shared/temple-rules.js');
 const now=100000000,actor={key:'builder',name:'Builder',color:'#ffffff',position:[65,0,0],role:'fighter'};
 const world=createInitialWorld(now),profile=ensureProfile(world,actor.key,actor.name,actor.color,now);
 profile.wallet=400;
 const first=applyAction(world,actor,{action:'build',kind:'house',stuff:true,seed:123,rotation:0,position:[70,0,0]},{now,actors:[]});
 assert.ok(first.structure,first.error);assert.equal(profile.wallet,200);
 const second=applyAction(world,actor,{action:'build',kind:'house',stuff:true,seed:123,rotation:0,position:[70,0,5]},{now,actors:[]});
 assert.ok(second.structure,second.error);assert.notEqual(second.structure.id,first.structure.id);assert.equal(profile.wallet,0);
 assert.ok(world.structures.some(s=>s.id===first.structure.id));assert.ok(world.structures.some(s=>s.id===second.structure.id));
 assert.ok(applyAction(world,actor,{action:'build',kind:'house',stuff:true,seed:123,rotation:0,position:[70,0,-5]},{now,actors:[]}).error);
 assert.equal(profile.wallet,0);
});
