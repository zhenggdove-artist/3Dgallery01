import test from 'node:test';
import assert from 'node:assert/strict';
import {installManagedShaderCompilation} from '../src/managed-shader-compilation.js';
const fake=()=>{
 const canvas=new EventTarget(),material={},program={ready:false,isReady(){return this.ready;}};
 let disposed=0,lost=false;
 const renderer={domElement:canvas,properties:{get:()=>({currentProgram:program})},compile:()=>new Set([material]),getContext:()=>({isContextLost:()=>lost}),dispose:()=>{disposed++;}};
 return {renderer,program,lose(){lost=true;canvas.dispatchEvent(new Event('webglcontextlost'));},restore(){lost=false;},disposed:()=>disposed};
};
test('shader compilation resolves actual compiled program and cancels pending jobs on loss',async()=>{
 const f=fake();installManagedShaderCompilation(f.renderer,{timeoutMs:1000,pollMs:1});
 const scene={},job=f.renderer.compileAsync(scene,{});
 f.program.ready=true;assert.equal(await job,scene);
 f.program.ready=false;const a=f.renderer.compileAsync({},{}),b=f.renderer.compileAsync({},{});const done=Promise.all([assert.rejects(a,/context loss/),assert.rejects(b,/context loss/)]);f.lose();await done;
 f.restore();f.program.ready=true;assert.equal(await f.renderer.compileAsync(scene,{}),scene);
 f.renderer.dispose();assert.equal(f.disposed(),1);
});
test('failed native program polling settles rather than leaking a pending Promise',async()=>{
 const f=fake();installManagedShaderCompilation(f.renderer,{timeoutMs:100,pollMs:1});
 f.program.isReady=()=>{throw Error('driver unavailable');};
 await assert.rejects(f.renderer.compileAsync({},{}),/driver unavailable/);
 f.program.isReady=()=>false;const pending=f.renderer.compileAsync({},{});const done=assert.rejects(pending,/disposal/);f.renderer.dispose();await done;
});
test('unready shader times out and never pins subsequent compilations',async()=>{
 const f=fake();installManagedShaderCompilation(f.renderer,{timeoutMs:10,pollMs:1});
 await assert.rejects(f.renderer.compileAsync({},{}),/timed out/);
 f.program.ready=true;const scene={};assert.equal(await f.renderer.compileAsync(scene,{}),scene);f.renderer.dispose();
});
