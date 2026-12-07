import test from 'node:test';
import assert from 'node:assert/strict';
import {GPUFrameQueue} from '../src/gpu-frame-queue.js';
import {VitalModels} from '../src/vital-models.js';
import {adoptFlippedRGBA,copyFlippedRows} from '../src/paint-texture-source.js';

test('HUD does not submit more than two unfinished frames and resumes without altering its scene',()=>{
 const gl={SYNC_GPU_COMMANDS_COMPLETE:1,TIMEOUT_EXPIRED:2,ALREADY_SIGNALED:3,CONDITION_SATISFIED:4,WAIT_FAILED:5,status:2,created:0,deleted:0};
 gl.isContextLost=()=>false;gl.fenceSync=()=>++gl.created;gl.clientWaitSync=()=>gl.status;gl.deleteSync=()=>gl.deleted++;gl.flush=()=>{};
 const scene={},camera={};let draws=0;
 const hud={contextLost:false,gpuFrames:new GPUFrameQueue(gl,true,2),scene,camera,renderer:{render(s,c){assert.equal(s,scene);assert.equal(c,camera);draws++;}}};
 for(let i=0;i<1800;i++)VitalModels.prototype.draw.call(hud);
 assert.equal(draws,2);assert.equal(gl.created,2);assert.equal(hud.gpuFrames.pending.length,2);
 gl.status=gl.ALREADY_SIGNALED;
 VitalModels.prototype.draw.call(hud);
 assert.equal(draws,3);assert.equal(gl.deleted,2);
 hud.contextLost=true;
 VitalModels.prototype.draw.call(hud);assert.equal(draws,3);
});
test('HUD partial render failure still owns submitted GPU work',()=>{
 let submitted=0;
 const hud={contextLost:false,gpuFrames:{canSubmit:()=>true,submitted:()=>submitted++},renderer:{render(){throw Error('draw failed');}}};
 assert.throws(()=>VitalModels.prototype.draw.call(hud),/draw failed/);assert.equal(submitted,1);
});
test('in-place texture snapshot retains every RGBA byte and original backing buffer',()=>{
 for(let w=1;w<=29;w++)for(let h=1;h<=29;h++){
  const source=new Uint8ClampedArray(new ArrayBuffer(w*h*4+8),4,w*h*4);
  for(let i=0;i<source.length;i++)source[i]=(i*193+11)%256;
  const expected=new Uint8Array(source.length);copyFlippedRows(source,w,h,expected);
  const result=adoptFlippedRGBA(source,w,h);
  assert.equal(result.buffer,source.buffer);assert.equal(result.byteOffset,source.byteOffset);assert.deepEqual(result,expected);
 }
});
