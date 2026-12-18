import test from 'node:test';
import assert from 'node:assert/strict';
import {chatter} from '../cloudflare/ambient-npcs.js';
const roomAt=chatAt=>({chatAt,agents:['Milo','nora','小李','Matt'].map((name,i)=>({key:name,profile:{name,hp:i===3?0:100},mode:'fight'}))});
test('procedural dialogue stays unique through restarts even with frozen randomness',()=>{
 let now=Date.UTC(2026,11,18),room=roomAt(now);
 const seen=new Set();
 for(let i=0;i<10000;i++){
  if(i%3===0)room=roomAt(now);
  let prior,topic;
  do{
   assert.equal(chatter(room,room.chatAt-1,()=>0),undefined);
   const e=chatter(room,room.chatAt,()=>0);
   assert.ok(e.name==='Milo'||e.name==='nora');assert.notEqual(e.name,prior);prior=e.name;
   topic??=room.turn.topic;
   assert.ok(e.text.includes(topic));
   const normalized=e.text.toLowerCase().replace(/[^a-z ]/g,'');
   assert.ok(!seen.has(normalized),e.text);seen.add(normalized);
  }while(room.turn);
  now=room.chatAt;
 }
 assert.equal(seen.size,30000);
});
test('legacy turns do not replay and departed speakers cannot reply',()=>{
 const room=roomAt(14000);room.turn={line:2,index:1,keys:['Milo','nora']};
 const e=chatter(room,14000,()=>0);
 assert.equal(e.name,'Milo');assert.ok(room.turn.topic);
 room.agents[1].profile.hp=0;
 assert.equal(chatter(room,room.chatAt,()=>0),undefined);assert.equal(room.turn,null);
});
