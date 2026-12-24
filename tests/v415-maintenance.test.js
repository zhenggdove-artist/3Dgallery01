import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
test('continuous short idle callbacks still drain cold resources without full scans',()=>{
 let now=0,callback=null,queued=10,work=0;
 const context={assetsReady:true,joined:true,document:{hidden:false},contextLost:false,gpuRecoveryWarmJob:null,gpuAuxSuspended:false,wingDrawingForeground:false,ui:{paperEditorActive:false},
  performance:{now:()=>now},camera:{},graphicsResizePending:false,profileRender:true,renderDiagnostics:{},gpuFrames:{pending:[],limit:2},
  requestIdleCallback:f=>{callback=f;return 1;},recordCameraStage(){},console:{warn:(m,e)=>{throw e;}},
  arena:{presentation:{vfx:{}},retireIdleMediaScratch(){}},
  renderMemory:{hasPendingMaintenance:()=>queued>0,beginMaintenance(){work++;},poolScan:{},frameRetires:1,
   advancePoolScan:n=>assert.equal(n,16),advanceSceneRetirement:n=>{assert.equal(n,1);queued--;}}};
 const drawingForeground=main.match(/^function drawingEditorForeground\(\).*$/m)[0];
 vm.runInNewContext(drawingForeground+'\n'+main.slice(main.indexOf('let maintenanceHandle='),main.indexOf('function scheduleRenderMaintenance'))+
  main.slice(main.indexOf('function scheduleRenderMaintenance'),main.indexOf('\n}',main.indexOf('function scheduleRenderMaintenance'))+2),context);
 for(now=0;now<=10000;now+=50){
  context.scheduleRenderMaintenance(now);
  if(callback){const f=callback;callback=null;f({didTimeout:false,timeRemaining:()=>1});}
 }
 assert.equal(work,10);assert.equal(queued,0);
 // A scheduled maintenance callback cannot run expensive work when the
 // foreground modal opens between scheduling and callback execution.
 queued=1;now=11000;context.scheduleRenderMaintenance(now);
 assert.ok(callback);context.ui.paperEditorActive=true;
 {const f=callback;callback=null;f({didTimeout:true,timeRemaining:()=>1});}
 assert.equal(work,10);assert.equal(queued,1);
 now=12000;context.scheduleRenderMaintenance(now);
 assert.ok(callback);{const f=callback;callback=null;f({didTimeout:false,timeRemaining:()=>5});}
 assert.equal(work,11);assert.equal(queued,0);
 queued=1;now=13000;context.gpuFrames.pending.push({});context.scheduleRenderMaintenance(now);
 assert.ok(callback);{const f=callback;callback=null;f({didTimeout:false,timeRemaining:()=>5});}
 assert.equal(work,11);assert.equal(queued,1);
 context.ui.paperEditorActive=false;context.gpuFrames.pending=[];now=14000;context.scheduleRenderMaintenance(now);
 assert.ok(callback);{const f=callback;callback=null;f({didTimeout:true,timeRemaining:()=>1});}
 assert.equal(work,12);assert.equal(queued,0);
 // The full-screen wing painter shares the same bounded maintenance path.
 queued=1;now=15000;context.scheduleRenderMaintenance(now);
 assert.ok(callback);context.wingDrawingForeground=true;
 {const f=callback;callback=null;f({didTimeout:true,timeRemaining:()=>1});}
 assert.equal(work,12);assert.equal(queued,1);
 now=16000;context.scheduleRenderMaintenance(now);
 assert.ok(callback);{const f=callback;callback=null;f({didTimeout:false,timeRemaining:()=>5});}
 assert.equal(work,13);assert.equal(queued,0);
 // Actual GPU loss must suppress maintenance, but a still-muted auxiliary
 // lane after native restoration must not starve pending world reclamation.
 context.wingDrawingForeground=false;queued=1;now=17000;context.gpuAuxSuspended=true;context.contextLost=true;
 context.scheduleRenderMaintenance(now);assert.ok(callback);{const f=callback;callback=null;f({didTimeout:true,timeRemaining:()=>1});}
 assert.equal(work,13);assert.equal(queued,1);
 now=17500;context.contextLost=false;context.gpuRecoveryWarmJob={};context.scheduleRenderMaintenance(now);assert.ok(callback);{const f=callback;callback=null;f({didTimeout:true,timeRemaining:()=>1});}assert.equal(work,13);assert.equal(queued,1);
 now=18000;context.gpuRecoveryWarmJob=null;context.scheduleRenderMaintenance(now);assert.ok(callback);
 {const f=callback;callback=null;f({didTimeout:true,timeRemaining:()=>1});}
 assert.equal(work,14);assert.equal(queued,0);
});
