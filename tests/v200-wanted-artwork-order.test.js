import test from 'node:test';
import assert from 'node:assert/strict';
import {moveWantedArtwork} from '../src/wanted-list.js';
import {wantedArtworks,wantedArtworkSummaries,wantedPage,setWantedArtworkOrder} from '../src/shared/wanted-list.js';
const fixture=()=>({profiles:{a:{key:'a',wanted:{name:'Artist A',createdAt:1}},b:{key:'b',wanted:{name:'Artist B',createdAt:2}}},customArtworks:[{id:'first',title:'First',owner:'a',author:'Artist A'},{id:'second',title:'Second',owner:'a',author:'Artist A'},{id:'third',title:'Third',owner:'a',author:'Artist A'},{id:'other',title:'Other',owner:'b',author:'Artist B'}]});
const ids=(w,k='a')=>wantedArtworks(w,k).map(a=>a.id);
test('artist order changes the public picker only and survives serialization',()=>{
 const w=fixture();assert.deepEqual(ids(w),['first','second','third']);assert.equal(setWantedArtworkOrder(w,'a',['second','first','third']),true);
 assert.deepEqual(wantedPage(w).entries.find(p=>p.key==='a').artworkIds,['second','first','third']);
 assert.deepEqual(wantedArtworkSummaries(w,'a').map(a=>a.title),['Second','First','Third']);
 assert.deepEqual(ids(JSON.parse(JSON.stringify(w))),['second','first','third']);assert.deepEqual(ids(w,'b'),['other']);
 assert.equal(setWantedArtworkOrder(w,'a',['second','first','third']),false);
 assert.deepEqual(w.customArtworks.map(a=>a.id),['first','second','third','other']);
});
test('invalid, incomplete, duplicate, foreign or deleted IDs cannot mutate order',()=>{
 const w=fixture();for(const bad of [null,['first'],['first','first','third'],['first','second','other'],['first','second',{}]])assert.throws(()=>setWantedArtworkOrder(w,'a',bad));
 assert.equal(w.profiles.a.wantedArtworkOrder,undefined);assert.throws(()=>setWantedArtworkOrder(w,'unknown',[]));
 setWantedArtworkOrder(w,'a',['third','second','first']);w.removedArtworkIds=['second'];w.customArtworks.push({id:'new',title:'New',owner:'a',author:'Artist A'});
 assert.deepEqual(ids(w),['third','first','new']);assert.throws(()=>setWantedArtworkOrder(w,'a',['third','second','first']));
});

test('up and down use bounded local swaps and preserve all artwork IDs',()=>{
 const draft=['a','b','c'];assert.equal(moveWantedArtwork(draft,2,-1),true);assert.deepEqual(draft,['a','c','b']);
 assert.equal(moveWantedArtwork(draft,1,-1),true);assert.deepEqual(draft,['c','a','b']);
 assert.equal(moveWantedArtwork(draft,0,-1),false);assert.equal(moveWantedArtwork(draft,2,1),false);
 assert.equal(moveWantedArtwork(draft,0,1),true);assert.deepEqual(draft,['a','c','b']);
 assert.equal(moveWantedArtwork(draft,1,1),true);assert.deepEqual(draft,['a','b','c']);
 for(const [i,d] of [[-1,1],[3,-1],[1.5,1],[1,0],[1,2]])assert.equal(moveWantedArtwork(draft,i,d),false);
 assert.equal(moveWantedArtwork([],0,1),false);assert.equal(moveWantedArtwork(['only'],0,-1),false);
 assert.deepEqual(draft,['a','b','c']);
});

test('V229 public picker includes ordered titles with effective layout edits and removed works excluded',()=>{
 const w=fixture();setWantedArtworkOrder(w,'a',['third','first','second']);w.artworkLayout={third:{title:'Renamed <work>'}};w.removedArtworkIds=['first'];const entry=wantedPage(w).entries.find(p=>p.key==='a');assert.deepEqual(entry.artworkIds,['third','second']);assert.deepEqual(entry.artworkSummaries,[{id:'third',title:'Renamed <work>'},{id:'second',title:'Second'}]);
});
