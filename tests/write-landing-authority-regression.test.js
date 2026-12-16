import test from 'node:test';
import assert from 'node:assert/strict';
import {validateState} from '../src/shared/temple-rules.js';
import {journeyPose,finishSettledWrite} from '../src/shared/write-journey.js';
const start=1700000000000;
const journey={start,origin:[30,0,40],expires:start+900000,drinkAt:start+4000,drinkDuration:2,landing:[2,0,1]};
const state=(position)=>({position,rotation:0,animation:'walk',visible:true});
test('settled WRITE yields movement authority once even when finish receipt is lost',()=>{
 const before=start+8000,after=start+10000;
 const falling=validateState(state([0,201.5,0]),state([0,80,0]),90,'fighter',null,journey,before);
 assert.equal(falling.authority.kind,'write');
 assert.equal(falling.state.writeJourneyStart,start);
 const landed=validateState(falling.state,state(journey.landing),90,'fighter',null,journey,after);
 assert.equal(landed.authority.kind,'write');
 assert.equal(landed.state.writeLandingStart,start);
 assert.deepEqual(landed.state.position,journeyPose(journey,after).position);
 let prev=landed.state;
 for(let i=1;i<=24;i++){
  const next=state([2+i*.8,0,1]);
  const accepted=validateState(prev,next,100,'fighter',null,journey,after+i*100);
  assert.equal(accepted.error,undefined);
  assert.equal(accepted.authority,undefined);
  assert.deepEqual(accepted.state.position,next.position.map(n=>+n.toFixed(3)));
  prev=accepted.state;
 }
 assert.ok(prev.position[0]>20);
 assert.equal(validateState(prev,state([150,0,150]),100,'fighter',null,journey,after+2500).error,'Movement rejected');
 const profile={writeJourney:journey};
 assert.equal(finishSettledWrite(profile,after),true);
 assert.equal(profile.writeJourney,null);
});
test('legacy already-landed sessions do not get pulled back to the WRITE hub',()=>{
 const previous=state([40,0,40]);
 const accepted=validateState(previous,state([40.5,0,40]),100,'fighter',null,journey,start+12000);
 assert.equal(accepted.error,undefined);
 assert.equal(accepted.authority,undefined);
 assert.deepEqual(accepted.state.position,[40.5,0,40]);
});
test('a stale WRITE record cannot reassert authority during legitimate post-landing flight',()=>{
 const previous={...state([40,70,40]),writeLandingStart:start};
 const next={...state([40,70.2,40]),paintFlight:'2d'};
 const accepted=validateState(previous,next,100,'fighter',null,journey,start+12000,{stats:{speed:1}});
 assert.equal(accepted.error,undefined);
 assert.equal(accepted.authority,undefined);
 assert.deepEqual(accepted.state.position,next.position);
});
