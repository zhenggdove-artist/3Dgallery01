import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const source=main.match(/^function drawingEditorForeground\(\).*$/m)[0]+'\n'+
 main.slice(main.indexOf('let maintenanceHandle='),main.indexOf('function scheduleRenderMaintenance'))+
 main.slice(main.indexOf('function scheduleRenderMaintenance'),main.indexOf('\n}',main.indexOf('function scheduleRenderMaintenance'))+2);
function fixture(profileRender){
 let now=5000,callback=null,cleanup=0,scratch=0,health=0,poolScans=0;
 const context={assetsReady:true,joined:true,document:{hidden:false},contextLost:false,gpuRecoveryWarmJob:null,wingDrawingForeground:false,ui:{paperEditorActive:false},
  performance:{now:()=>now},camera:{},graphicsResizePending:false,profileRender,renderDiagnostics:{},gpuFrames:{pending:[],limit:2,reapCompleted(){}},
  requestIdleCallback:f=>{assert.equal(callback,null);callback=f;return 1;},recordCameraStage(){},console:{warn:(m,e)=>{throw e;}},
  arena:{presentation:{vfx:{idlePoolGroups:()=>[]}},retireIdleMediaScratch(){scratch++;},releaseIdleModelDecoder(){cleanup++;},retireUnusedBuildTextures(){}},
  statusVisuals:{idlePoolGroups:()=>[]},renderMemory:{hasPendingMaintenance:()=>false,beginMaintenance(){},frameRetires:0,
   advanceSceneRetirement(){},advancePoolRetirement(){},advanceAccounting(){},beginPoolScan(){poolScans++;},retireCandidates:[]},
  recordRenderHealth(){health++;},combatPresentationPriority:()=>false,lastCombatPresentationAt:0};
 vm.createContext(context);vm.runInContext(source,context);
 const probe=(time,deadline)=>{
  now=time;context.scheduleRenderMaintenance(now);if(!callback)return false;
  const f=callback;callback=null;f(deadline);return true;
 };
 return {context,probe,counts:()=>({cleanup,scratch,poolScans,health}),setTimes:(s)=>vm.runInContext(s,context)};
}
const timedOut={didTimeout:true,timeRemaining:()=>1},ample={didTimeout:false,timeRemaining:()=>8};
test('normal and diagnostic modes revisit overdue native cleanup after the timed-out pool scan',()=>{
 for(const profile of [false,true]){
  const f=fixture(profile);
  assert.equal(f.probe(5000,timedOut),true);
  assert.deepEqual(f.counts(),{cleanup:0,scratch:1,poolScans:1,health:0});
  assert.equal(f.probe(5100,ample),false,'failed native sweep must not cause per-frame polling');
  assert.equal(f.probe(5250,ample),true,'same bounded retry even without diagnostic health due');
  assert.deepEqual(f.counts(),{cleanup:1,scratch:1,poolScans:1,health:profile?1:0});
  assert.equal(f.probe(5300,ample),false);
 }
});
test('diagnostic health alone cannot schedule extra cleanup; busy GPU retries at bounded cadence in all modes',()=>{
 for(const profile of [false,true]){
  const f=fixture(profile);
  f.setTimes('lastPoolSweepAt=5000;lastNativeScratchAt=5000;lastNativeSweepAt=5000;');
  assert.equal(f.probe(5000,ample),false);
  f.context.gpuFrames.pending.push({},{});f.setTimes('lastPoolSweepAt=10000;lastNativeScratchAt=10000;');
  assert.equal(f.probe(10000,ample),true);
  assert.equal(f.counts().cleanup,0);
  assert.equal(f.probe(10100,ample),false);
  f.context.gpuFrames.pending=[];
  assert.equal(f.probe(10250,ample),true);
  assert.equal(f.counts().cleanup,1);
 }
});
