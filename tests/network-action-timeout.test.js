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
