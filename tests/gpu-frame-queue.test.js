import test from 'node:test';
import assert from 'node:assert/strict';
import {GPUFrameQueue} from '../src/gpu-frame-queue.js';
function mockGL(){
 const g={SYNC_GPU_COMMANDS_COMPLETE:1,TIMEOUT_EXPIRED:2,ALREADY_SIGNALED:3,CONDITION_SATISFIED:4,WAIT_FAILED:5,created:0,deleted:0,flushes:0,status:2,lost:false};
 g.isContextLost=()=>g.lost;g.fenceSync=()=>({id:++g.created});g.clientWaitSync=()=>g.status;g.deleteSync=()=>g.deleted++;g.flush=()=>g.flushes++;return g;
}
test('full resolution submissions cannot build an unbounded GPU queue',()=>{
 const gl=mockGL(),q=new GPUFrameQueue(gl,true,2);
 assert.equal(q.canSubmit(),true);q.submitted();
 assert.equal(q.canSubmit(),true);q.submitted();
 for(let i=0;i<100;i++)assert.equal(q.canSubmit(),false);
 assert.equal(gl.created,2);assert.equal(q.skipped,100);
 gl.status=gl.CONDITION_SATISFIED;assert.equal(q.canSubmit(),true);
 assert.equal(gl.deleted,2);assert.equal(q.pending.length,0);
 q.submitted();q.reset();assert.equal(gl.deleted,3);
});
test('unsupported or failed fences gracefully use original renderer path',()=>{
 const gl=mockGL(),q=new GPUFrameQueue(gl);q.submitted();gl.status=gl.WAIT_FAILED;
 assert.equal(q.canSubmit(),true);assert.equal(q.enabled,false);assert.equal(gl.deleted,1);
 assert.equal(new GPUFrameQueue({},true).canSubmit(),true);
 const lost=new GPUFrameQueue(gl);gl.lost=true;assert.equal(lost.canSubmit(),false);
});

test('transient failed fences rearm and persistent failures back off only probes',()=>{
 let now=0;const gl=mockGL(),q=new GPUFrameQueue(gl,true,2,()=>now);
 q.submitted();gl.status=gl.WAIT_FAILED;assert.equal(q.canSubmit(),true);assert.equal(q.enabled,false);
 q.submitted();assert.equal(q.enabled,true);assert.equal(q.pending.length,1);
 gl.status=gl.CONDITION_SATISFIED;now=20;assert.equal(q.canSubmit(),true);assert.equal(q.pending.length,0);
 q.submitted();gl.status=gl.TIMEOUT_EXPIRED;q.submitted();now=120;
 assert.equal(q.canSubmit(),false);assert.equal(q.diagnostics().oldestPendingMs,100);assert.equal(q.diagnostics().maxSkipStreak,1);
 gl.status=gl.WAIT_FAILED;assert.equal(q.canSubmit(),true);q.submitted();assert.equal(q.enabled,true);
 assert.equal(q.canSubmit(),true);assert.equal(q.enabled,false);q.submitted();assert.equal(q.enabled,false);
 gl.lost=true;assert.equal(q.canSubmit(),false);gl.lost=false;
 now+=1000;q.submitted();assert.equal(q.enabled,true);gl.status=gl.CONDITION_SATISFIED;assert.equal(q.canSubmit(),true);
 assert.equal(q.pending.length,0);assert.equal(q.diagnostics().recoveryAttempts,3);
});

test('600 permanent timeout polls request recovery once without dropping pending work',()=>{
 let now=0,requests=0;const gl=mockGL(),q=new GPUFrameQueue(gl,true,2,()=>now,{onStall:d=>{requests++;assert.equal(d.pending,2);}});
 q.submitted();q.submitted();
 for(let i=1;i<=600;i++){now=i*1000/60;assert.equal(q.canSubmit(),false);}
 assert.equal(requests,1);assert.equal(q.diagnostics().stallEpisodes,1);assert.equal(q.diagnostics().stallCallbackFailures,0);
 assert.equal(q.diagnostics().oldestPendingMs,10000);assert.equal(q.pending.length,2);assert.equal(gl.deleted,0);assert.equal(gl.created,2);
});
test('short timeout never requests recovery; real signal clears stall',()=>{
 let now=0,requests=0;const gl=mockGL(),q=new GPUFrameQueue(gl,true,2,()=>now,{onStall:()=>requests++});
 q.submitted();q.submitted();for(now=0;now<1000;now+=100)assert.equal(q.canSubmit(),false);assert.equal(requests,0);
 now=1000;assert.equal(q.canSubmit(),false);assert.equal(requests,1);
 gl.status=gl.ALREADY_SIGNALED;assert.equal(q.canSubmit(),true);assert.equal(q.diagnostics().stallActive,false);assert.equal(gl.deleted,2);
});
test('callback failure cannot disable queue or drop fences',()=>{
 let now=0;const gl=mockGL(),q=new GPUFrameQueue(gl,true,2,()=>now,{onStall:()=>{throw Error('test')}});
 q.submitted();q.submitted();for(now=0;now<=1000;now+=100)assert.equal(q.canSubmit(),false);now=2000;assert.equal(q.canSubmit(),false);
 assert.equal(q.diagnostics().stallCallbackFailures,1);assert.equal(q.enabled,true);assert.equal(q.pending.length,2);assert.equal(gl.deleted,0);
});
test('confirmed stall retains pending work on WAIT_FAILED until actual context loss',()=>{
 let now=0,requests=0;const gl=mockGL(),q=new GPUFrameQueue(gl,true,2,()=>now,{onStall:()=>requests++});
 q.submitted();q.submitted();for(now=0;now<=1000;now+=100)assert.equal(q.canSubmit(),false);
 gl.status=gl.WAIT_FAILED;assert.equal(q.canSubmit(),false);assert.equal(q.pending.length,2);assert.equal(gl.deleted,0);
 gl.lost=true;assert.equal(q.canSubmit(),false);q.reset();gl.lost=false;q.restore(gl);
 assert.equal(q.canSubmit(),true);assert.equal(q.diagnostics().stallActive,false);assert.equal(q.pending.length,0);
 gl.status=gl.TIMEOUT_EXPIRED;q.submitted();q.submitted();for(now=1100;now<=2100;now+=100)assert.equal(q.canSubmit(),false);assert.equal(requests,2);
});
test('partial render exception still counts submitted GPU commands in finally',()=>{
 const gl=mockGL(),q=new GPUFrameQueue(gl,true,2);let successes=0;
 for(let i=0;i<2;i++){try{throw Error('compositor fault');successes++;}catch{}finally{q.submitted();}}
 assert.equal(successes,0);assert.equal(q.pending.length,2);assert.equal(q.canSubmit(),false);
});

test('30 seconds without polling cannot request recovery on first foreground timeout',()=>{
 let now=0,requests=0;const gl=mockGL(),q=new GPUFrameQueue(gl,true,2,()=>now,{onStall:()=>requests++});
 q.submitted();q.submitted();now=30000;assert.equal(q.canSubmit(),false);
 assert.equal(requests,0);assert.equal(q.pending.length,2);assert.equal(gl.deleted,0);
 now+=16.7;gl.status=gl.ALREADY_SIGNALED;assert.equal(q.canSubmit(),true);assert.equal(requests,0);assert.equal(gl.deleted,2);
});
test('visibility interruption discards evidence, not fence ownership',()=>{
 let now=0,requests=0;const gl=mockGL(),q=new GPUFrameQueue(gl,true,2,()=>now,{onStall:()=>requests++});
 q.submitted();q.submitted();for(now=0;now<=900;now+=100)assert.equal(q.canSubmit(),false);
 q.interruptObservation();now=31000;assert.equal(q.canSubmit(),false);assert.equal(q.diagnostics().observedStallMs,0);assert.equal(requests,0);assert.equal(q.pending.length,2);assert.equal(gl.deleted,0);
 for(now=31100;now<=32000;now+=100)assert.equal(q.canSubmit(),false);assert.equal(requests,1);
});
test('long unobserved gaps are capped and no-event callback retains backpressure',()=>{
 let now=0,requests=0;const gl=mockGL(),q=new GPUFrameQueue(gl,true,2,()=>now,{onStall:()=>requests++});
 q.submitted();q.submitted();assert.equal(q.canSubmit(),false);now=30000;assert.equal(q.canSubmit(),false);assert.equal(q.diagnostics().observedStallMs,100);assert.equal(requests,0);
 for(let i=1;i<=20;i++){now=30000+i*100;assert.equal(q.canSubmit(),false);}
 assert.equal(requests,1);assert.equal(q.pending.length,2);assert.equal(gl.deleted,0);
 gl.status=gl.ALREADY_SIGNALED;assert.equal(q.canSubmit(),true);assert.equal(q.pending.length,0);
 gl.status=gl.TIMEOUT_EXPIRED;q.submitted();q.submitted();const start=now;for(let i=0;i<=10;i++){now=start+i*100;assert.equal(q.canSubmit(),false);}assert.equal(requests,2);
});

test('r397 observed failure shape: old fence and recent successful submission do not imply GPU stall',()=>{
 let now=0,requests=0;const gl=mockGL(),q=new GPUFrameQueue(gl,true,2,()=>now,{onStall:()=>requests++});
 q.submitted();now=589;assert.equal(q.canSubmit(),true);q.submitted();
 now=1050;assert.equal(q.canSubmit(),false);assert.equal(q.diagnostics().oldestPendingMs,1050);assert.equal(q.diagnostics().observedStallMs,0);assert.equal(requests,0);assert.equal(q.pending.length,2);assert.equal(gl.deleted,0);
 now=1110;gl.status=gl.ALREADY_SIGNALED;assert.equal(q.canSubmit(),true);assert.equal(requests,0);assert.equal(gl.deleted,2);
});


test('idle completion reaps signaled fences without changing submission or stall counters',()=>{
 let now=0;const gl=mockGL(),q=new GPUFrameQueue(gl,true,2,()=>now);
 q.submitted();q.submitted();now=20;assert.equal(q.canSubmit(),false);
 gl.status=gl.WAIT_FAILED;assert.equal(q.reapCompleted(),0);assert.equal(q.enabled,true);assert.equal(q.pending.length,2);
 gl.status=gl.ALREADY_SIGNALED;assert.equal(q.reapCompleted(),2);assert.equal(q.pending.length,0);
 assert.equal(q.skipped,1);assert.equal(q.failures,0);assert.equal(gl.deleted,2);assert.equal(q.canSubmit(),true);
});
