import test from 'node:test';
import assert from 'node:assert/strict';
import {needsFreshMotionSample,shouldIgnoreRejection} from '../src/shared/state-reconciliation.js';
import {TempleNetwork} from '../src/network.js';
import {validateState} from '../src/shared/temple-rules.js';

test('late rejection of evicted hub sample does not rewind a moving fighter',()=>{
 const n=new TempleNetwork({backendUrl:'https://example.test'});
 n.stateSequence=120;n.lastAcceptedSequence=1;n.spawnConfirmed=true;
 const current=[83,0,40],rejectedSequence=2;
 assert.equal(shouldIgnoreRejection(rejectedSequence,n.lastAcceptedSequence,n.lastCorrectedSequence),false);
 assert.equal(needsFreshMotionSample(rejectedSequence,n.stateSequence,undefined,current,n.motionRefreshPending),true);
 n.refreshMotionSample();
 assert.equal(n.lastCorrectedSequence,120);
 assert.equal(n.motionRefreshPending,true);
 assert.equal(shouldIgnoreRejection(119,n.lastAcceptedSequence,n.lastCorrectedSequence),true);
 n.stateSequence=121;
 assert.equal(shouldIgnoreRejection(121,n.lastAcceptedSequence,n.lastCorrectedSequence),false);
 assert.equal(needsFreshMotionSample(121,122,current,[100,0,40],n.motionRefreshPending),false);
});
test('ordinary recent movement keeps its existing correction rules',()=>{
 assert.equal(needsFreshMotionSample(20,21,[30,0,4],[30.5,0,4]),false);
 assert.equal(needsFreshMotionSample(20,21,[3,0,2],[60,0,4]),true);
 assert.equal(needsFreshMotionSample(21,21,undefined,[60,0,4]),false);
 assert.equal(needsFreshMotionSample(0,21,undefined,[60,0,4]),false);
});
test('congested transport replaces old motion samples rather than accumulating them',()=>{
 const old=globalThis.WebSocket;
 try{
  globalThis.WebSocket={OPEN:1};
  const n=new TempleNetwork({backendUrl:'https://example.test'}),sent=[];
  n.socket={readyState:1,bufferedAmount:4096,send:message=>sent.push(JSON.parse(message))};
  n.lastStateAt=-1000;
  n.sendState({position:[4,0,3],rotation:0});
  assert.equal(sent.length,0);assert.equal(n.stateSequence,0);
  n.socket.bufferedAmount=0;
  n.sendState({position:[40,0,3],rotation:0});
  assert.equal(sent.length,1);assert.deepEqual(sent[0].data.position,[40,0,3]);assert.equal(n.stateSequence,1);
 }finally{if(old===undefined)delete globalThis.WebSocket;else globalThis.WebSocket=old;}
});
test('refresh never bypasses server teleport validation',()=>{
 const prev={position:[4,0,3],rotation:0},next={position:[100,0,3],rotation:0};
 assert.equal(validateState(prev,next,90,'fighter',null,null,1700000000000).error,'Movement rejected');
 assert.equal(validateState(prev,{position:[4.8,0,3],rotation:0},90,'fighter',null,null,1700000000000).error,undefined);
});
