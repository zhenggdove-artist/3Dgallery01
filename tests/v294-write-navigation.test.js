import test from 'node:test';
import assert from 'node:assert/strict';
import {wantedApi} from '../cloudflare/wanted-api.js';
import {journeyAction,finishSettledWrite} from '../src/shared/write-journey.js';
const now=Date.now();
const journey={origin:[0,0,0],start:now-20000,expires:now+100000,drinkAt:now-10000,drinkDuration:1,landing:[2,0,1]};
async function jump(writeJourney,overrides={}){
 const p={key:'visitor',hp:100,deadUntil:0,writeJourney,...overrides};
 const world={revision:1,profiles:{visitor:p,artist:{key:'artist',wanted:{name:'Artist'}}},customArtworks:[{id:'art',title:'Artwork',owner:'artist',position:[75,2,0]}],artworks:{art:{availableAt:0}},artworkLayout:{art:{position:[75,2,0]}},cityDamage:{}};
 let saved=false,pose=null;
 const room={world:()=>world,consumeRate:()=>true,sql:{exec(q,...args){if(q.startsWith('UPDATE sessions SET state='))pose=JSON.parse(args[0]);return {toArray:()=>[]};}},ctx:{getWebSockets:()=>[],storage:{transactionSync:fn=>fn()}},save(){saved=true;},broadcastWorld(){},broadcastRoster(){}};
 const url=new URL('https://fixture/api/wanted');
 const response=await wantedApi(room,new Request(url,{method:'POST',body:JSON.stringify({action:'jump',key:'artist',id:'art'})}),{id:'session',profile_key:'visitor',role:'fighter'},url);
 return {status:response.status,result:await response.json(),p,saved,pose};
}
test('landed WRITE permits public artwork navigation even without write-finish receipt',async()=>{
 const x=await jump({...journey});assert.equal(x.status,200,JSON.stringify(x.result));assert.equal(x.result.destination.id,'art');assert.equal(x.p.writeJourney,null);assert.deepEqual(x.p.lastWriteLanding,[2,0,1]);assert.equal(x.saved,true);assert.deepEqual(x.pose.position,x.result.destination.position);assert.equal(x.p.hp,100);
});
test('actual dead and active WRITE remain blocked for their specific reasons',async()=>{
 const dead=await jump({...journey},{hp:0,deadUntil:now+100000});assert.equal(dead.status,400);assert.match(dead.result.error,/while dead/);assert.equal(dead.saved,false);
 const active=await jump({...journey,drinkAt:now});assert.equal(active.status,400);assert.match(active.result.error,/Finish WRITE/);assert.equal(active.saved,false);
});
test('expired WRITE is no longer a permanent navigation lock',async()=>{
 const x=await jump({...journey,expires:now-100});assert.equal(x.status,200,JSON.stringify(x.result));assert.equal(x.p.writeJourney,null);
});
test('write-finish is idempotent and records authoritative landing for movement',()=>{
 const p={writeJourney:{...journey}};assert.deepEqual(journeyAction({},p,{}, {action:'write-finish'},now),{ok:true});assert.deepEqual(p.lastWriteLanding,[2,0,1]);assert.equal(p.lastWriteLandingAt,now);assert.deepEqual(journeyAction({},p,{}, {action:'write-finish'},now),{ok:true});assert.equal(finishSettledWrite({writeJourney:{...journey,drinkAt:now}},now),false);
});
