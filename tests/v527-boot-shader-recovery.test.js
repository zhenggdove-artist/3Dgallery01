import test from 'node:test';
import assert from 'node:assert/strict';
import {recoverBootShaderStage,installManagedShaderCompilation} from '../src/managed-shader-compilation.js';
import {prepareBootSceneBatches} from '../src/reletter-vhs.js';

test('startup batches enumerate exact hidden/visible material nodes once and retain original lighting/environment',async()=>{
 const lights=[{isLight:true,id:1},{isLight:true,id:2,castShadow:true}],nodes=Array.from({length:29},(_,i)=>({id:i,material:{id:i%4},visible:i%2===0})),environment={},fog={};let whole=0,visible=0,yields=0;
 const world={environment,fog,isScene:true,traverse(fn){whole++;for(const n of [...lights,...nodes])fn(n);},traverseVisible(fn){visible++;for(const n of [...lights,...nodes.filter(n=>n.visible)])fn(n);}};
 const passed=[],sizes=[];
 assert.equal(await prepareBootSceneBatches(world,async(subset,target)=>{
  assert.equal(target.environment,environment);assert.equal(target.fog,fog);assert.equal(target.isScene,true);
  const selected=[];target.traverseVisible(n=>selected.push(n));assert.deepEqual(selected,lights);
  let count=0;subset.traverse(n=>{passed.push(n);count++;});sizes.push(count);
 },{yieldFrame:async()=>{yields++;}}),29);
 assert.deepEqual(passed,nodes);assert.deepEqual(sizes,[12,12,5]);assert.equal(whole,1);assert.equal(visible,1);assert.equal(yields,2);assert.equal(nodes.filter(n=>n.visible).length,15);
});
function graphics(){
 const canvas=new EventTarget(),gl={lost:false,isContextLost(){return this.lost;}};
 const renderer={domElement:canvas,getContext:()=>gl,properties:{get:()=>({currentProgram:{isReady:()=>false}})},compile:()=>new Set([{}]),dispose(){}};
 return {renderer,lose(){gl.lost=true;canvas.dispatchEvent(new Event('webglcontextlost'));},restore(){gl.lost=false;canvas.dispatchEvent(new Event('webglcontextrestored'));}};
}
test('native compile loss rejects old managed job, restoration resumes same phase exactly once',async()=>{
 const g=graphics(),calls=[];let waits=0,retries=0;installManagedShaderCompilation(g.renderer,{pollMs:1});
 await recoverBootShaderStage(g.renderer,async({attempt,check})=>{
  calls.push(attempt);check();
  if(!attempt){const pending=g.renderer.compileAsync({},{});g.lose();setTimeout(()=>g.restore(),10);await pending;}
  else {g.renderer.properties.get=()=>({currentProgram:{isReady:()=>true}});await g.renderer.compileAsync({},{});}
 },{restoreTimeoutMs:100,onWait:()=>waits++,onRetry:()=>retries++});
 assert.deepEqual(calls,[0,1]);assert.equal(waits,1);assert.equal(retries,1);g.renderer.dispose();
});
test('unrelated errors do not retry; second context loss cannot spin',async()=>{
 const g=graphics();let attempts=0;
 await assert.rejects(recoverBootShaderStage(g.renderer,async()=>{attempts++;throw Error('unrelated');}),/unrelated/);assert.equal(attempts,1);
 attempts=0;await assert.rejects(recoverBootShaderStage(g.renderer,async()=>{attempts++;g.lose();setTimeout(()=>g.restore(),2);throw Error('lost');},{restoreTimeoutMs:100}),/lost/);assert.equal(attempts,2);
});
test('native restoration timeout does not loop or swallow boot failure',async()=>{
 const g=graphics();let attempts=0;await assert.rejects(recoverBootShaderStage(g.renderer,async()=>{attempts++;g.lose();throw Error('lost');},{restoreTimeoutMs:10}),/did not restore/);assert.equal(attempts,1);
});
