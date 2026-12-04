import assert from 'node:assert/strict';
import test from 'node:test';
import {TempleNetwork} from '../src/network.js';

test('a stalled HTTP attack releases the pending action without replay',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 let requests=0;
 t.mock.method(globalThis,'fetch',(_url,{signal})=>{
  requests++;
  return new Promise((_,reject)=>{
   signal?.addEventListener('abort',()=>reject(signal.reason),{once:true});
  });
 });
 const network=new TempleNetwork({backendUrl:'https://example.invalid'});
 const pending=network.action('attack',{phase:'charge'},{preferHttp:true});
 const rejected=assert.rejects(pending,/逾時/);
 t.mock.timers.tick(8000);
 await rejected;
 assert.equal(requests,1);
});

test('closing the session stops authenticated background requests',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>assert.fail('closed session emitted another request'));
 const network=new TempleNetwork({backendUrl:'https://example.invalid'});
 network.close();
 await assert.rejects(network.action('attack'),/session is closed/);
 await assert.rejects(network.world(),/session is closed/);
 assert.equal(fetch.mock.callCount(),0);
});

test('receipt revisions already recovered do not request the same world again',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const n=new TempleNetwork({backendUrl:'https://example.invalid'});n.wireWorld={revision:2};n.token='test';let reads=0,events=0;
 n.world=async()=>{reads++;return {world:{revision:5}};};n.dispatch=()=>events++;
 n.scheduleWorldRecovery(4);n.scheduleWorldRecovery(5);t.mock.timers.tick(850);
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
 assert.equal(reads,1);assert.equal(events,1);assert.equal(n.wireWorld.revision,2);assert.equal(n.knownWorldRevision(),5);
 n.scheduleWorldRecovery(5);t.mock.timers.tick(850);assert.equal(reads,1);
 n.notePresentedWorld({revision:7});n.scheduleWorldRecovery(6);t.mock.timers.tick(850);assert.equal(reads,1);
});
