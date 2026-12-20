import test from 'node:test';
import assert from 'node:assert/strict';
import {TempleNetwork} from '../src/network.js';

const init=()=>{
 const net=new TempleNetwork({backendUrl:'https://example.test'});
 net.connect=async()=>{};
 net.token='source';net.roomId=1;net.roomSwitchV441=true;
 net.joinData={self:{key:'same-profile'}};
 net.wireWorld={revision:800,house:'old'};
 net.presentedWorldRevision=800;net.stateSequence=33;
 return net;
};
const target={committed:true,token:'destination',roomId:2,self:{key:'same-profile'},players:[],world:{revision:1,house:'new'}};

test('wrong, full or returned-to-source handoff cannot alter the playable source',()=>{
 const net=init();
 for(const b of [{...target,committed:false,code:'full'},{...target,self:{key:'wrong'}},{...target,roomId:3},{...target,world:null}])
  assert.equal(net.adoptCommittedRoom(b,2),false);
 assert.equal(net.token,'source');assert.equal(net.knownWorldRevision(),800);
});

test('committed room resets network state, rejects old HTTP, then connects after baseline event',async(t)=>{
 const oldFetch=globalThis.fetch;t.after(()=>{globalThis.fetch=oldFetch;});
 const net=init(),received=[];
 net.addEventListener('room-changed',e=>received.push(e.detail.world.house));
 net.connect=async()=>received.push(net.token);
 net.socket={readyState:1,onclose:()=>assert.fail('old reconnect'),close(){received.push('old closed');}};
 let resolveHttp;
 globalThis.fetch=()=>new Promise(resolve=>{resolveHttp=resolve;});
 const prior=net.request('/api/world');
 net.sentStates.set(1,{});
 assert.equal(net.adoptCommittedRoom(target,2),true);
 assert.equal(net.knownWorldRevision(),1);
 assert.equal(net.stateSequence,0);assert.equal(net.sentStates.size,0);
 assert.deepEqual(received,['old closed','new','destination']);
 resolveHttp(Response.json({world:{revision:801}}));
 await assert.rejects(prior,/Room changed/);
 assert.equal(net.adoptCommittedRoom(target,2),false);
});
