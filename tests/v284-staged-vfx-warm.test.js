import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WeaponVFX,awaitNativeWarmGpu} from '../src/weapon-vfx.js';
function fakeGl(statuses=[1]){
 const calls=[];const gl={SYNC_GPU_COMMANDS_COMPLETE:10,ALREADY_SIGNALED:1,CONDITION_SATISFIED:2,TIMEOUT_EXPIRED:3,WAIT_FAILED:4,isContextLost:()=>false,fenceSync:(...args)=>{calls.push(['fence',...args]);return {};},flush:()=>calls.push(['flush']),clientWaitSync:(_f,flags,timeout)=>{assert.equal(flags,0);assert.equal(timeout,0);calls.push(['poll']);return statuses.length>1?statuses.shift():statuses[0];},deleteSync:()=>calls.push(['delete'])};
 return {gl,calls};
}
test('startup fence waits without blocking, then deletes exactly once',async()=>{
 const {gl,calls}=fakeGl([3,3,2]);let ticks=0;
 assert.equal(await awaitNativeWarmGpu({getContext:()=>gl},{clock:()=>ticks,pause:async()=>{ticks++;}}),true);
 assert.equal(ticks,2);assert.deepEqual(calls.map(c=>c[0]),['fence','flush','poll','poll','poll','delete']);
});
test('startup fence timeout and loss release the fence, no reset or finish',async()=>{
 const {gl,calls}=fakeGl([3]);let now=0;
 await assert.rejects(awaitNativeWarmGpu({getContext:()=>gl},{timeoutMs:2,clock:()=>now,pause:async()=>{now++;}}),/timed out/);
 assert.equal(calls.filter(c=>c[0]==='delete').length,1);
 const g=fakeGl([3]);let lost=false;g.gl.isContextLost=()=>lost;
 await assert.rejects(awaitNativeWarmGpu({getContext:()=>g.gl},{pause:async()=>{lost=true;}}),/context lost/);
 assert.equal(g.calls.filter(c=>c[0]==='delete').length,1);
 const failed=fakeGl([4]);await assert.rejects(awaitNativeWarmGpu({getContext:()=>failed.gl}),/fence failed/);
 assert.equal(failed.calls.filter(c=>c[0]==='delete').length,1);
 assert.equal(await awaitNativeWarmGpu({getContext:()=>({})}),false);
});
function fixture({failAt=0}={}){
 let current='prior',created=0,disposed=0,draws=0,completed=0;
 const {gl}=fakeGl();gl.deleteSync=()=>completed++;
 const batches=[],compiles=[],fxs=[];
 const self={scene:new THREE.Scene(),pools:new Map(),create(id,options){
  if(created&&created%4===0)assert.equal(completed,created/4,'prior batch must complete before next allocation');
  created++;const fx={id,options,group:new THREE.Group(),update(t){assert.equal(t,.18);},reset(){this.resetDone=true;},dispose(){disposed++;this.group.removeFromParent();}};fxs.push(fx);return fx;
 }};
 const renderer={getContext:()=>gl,getRenderTarget:()=>current,setRenderTarget:t=>{current=t;},async compileAsync(stage){compiles.push([current,stage.children.length]);if(failAt&&created>=failAt)throw Error('fixture failure');},render(stage){assert.equal(current,'target');draws++;batches.push(stage.children.length);}};
 return {self,renderer,batches,compiles,fxs,stats:()=>({created,disposed,draws,completed,current})};
}
test('all existing base instances are retained and both shader variants warmed in bounded batches',async()=>{
 const f=fixture(),ids=Array.from({length:19},(_,i)=>'base-'+i);
 await WeaponVFX.prototype.warmNativeBatches.call(f.self,f.renderer,new THREE.Camera(),'target','prior',ids,{phase:'base',compileDefault:true});
 assert.deepEqual(f.batches,[4,4,4,4,3]);assert.equal(f.self.pools.size,19);
 assert.deepEqual(f.compiles.flatMap(([target])=>[target]),Array(5).fill(['prior','target']).flat());
 for(const fx of f.fxs){assert.equal(fx.group.parent,null);assert.equal(fx.group.visible,false);assert.ok(fx.resetDone);assert.equal(f.self.pools.get(fx.id)[0],fx);}
 assert.deepEqual(f.stats(),{created:19,disposed:0,draws:5,completed:5,current:'prior'});
});
test('frost reserve retains exactly 24 original native instances and options',async()=>{
 const f=fixture();f.self.warmNativeBatches=WeaponVFX.prototype.warmNativeBatches;
 await WeaponVFX.prototype.warmFrostSegments.call(f.self,f.renderer,new THREE.Camera(),'target','prior');
 assert.deepEqual(f.batches,[4,4,4,4,4,4]);assert.equal(f.self.pools.get('frost-segment').length,24);
 for(const fx of f.fxs){assert.equal(fx.id,'ice-shatter');assert.deepEqual(fx.options,{color:'#a7e4ff',size:1,density:.65,quantity:9,speed:1});}
});
test('failed batch disposes its instances and restores prior target without allocating more',async()=>{
 const f=fixture({failAt:8});
 await assert.rejects(WeaponVFX.prototype.warmNativeBatches.call(f.self,f.renderer,new THREE.Camera(),'target','prior',Array.from({length:12},(_,i)=>'b'+i),{phase:'base',compileDefault:true}),/fixture failure/);
 assert.equal(f.self.pools.size,4);assert.deepEqual(f.stats(),{created:8,disposed:4,draws:1,completed:1,current:'prior'});
 assert.ok(f.fxs.every(fx=>fx.group.parent===null));
});
