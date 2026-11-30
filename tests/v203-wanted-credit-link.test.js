import test from 'node:test';
import assert from 'node:assert/strict';
import {wantedArtworks,wantedPage,wantedDestination,ownArtworkDestination,wantedArtworkSummaries} from '../src/shared/wanted-list.js';
const fixture=()=>({profiles:{artist:{key:'artist',wanted:{name:'e_missed',createdAt:1}},uploader:{key:'uploader',admin:true,wanted:{name:'GM',createdAt:2}},other:{key:'other',wanted:{name:'Other',createdAt:3}}},customArtworks:[{id:'target',title:'Unattainable',author:'e_missed(Daria Zhernakova)',owner:'uploader',position:[65,2,0]},{id:'other-title',title:'Another work',author:'e_missed(Daria Zhernakova)',owner:'uploader',position:[75,2,0]},{id:'other-credit',title:'Unattainable',author:'Other',owner:'other',position:[85,2,0]}],artworks:{},artworkLayout:{},cityDamage:{}});
const ids=(w,k='artist')=>wantedArtworks(w,k).map(a=>a.id);
test('specific credit resolves to the Wanted handle without changing uploader, title or credit',()=>{
 const w=fixture(),before=JSON.stringify(w);
 assert.deepEqual(ids(w),['target']);
 assert.deepEqual(wantedPage(w).entries.find(p=>p.key==='artist').artworkIds,['target']);
 assert.deepEqual(wantedArtworkSummaries(w,'artist'),[{id:'target',title:'Unattainable'}]);
 assert.equal(wantedDestination(w,'artist',100,Math.random,null,'target')?.id,'target');
 assert.equal(wantedDestination(w,'artist',100,Math.random,null,'other-title'),null);
 assert.equal(ownArtworkDestination(w,'artist','target',100),null);
 assert.equal(ownArtworkDestination(w,'uploader','target',100)?.id,'target');
 assert.equal(JSON.stringify(w),before);
});
test('effective display credit and title are honored; removed, unavailable or ambiguous work is not linked incorrectly',()=>{
 const w=fixture();w.artworkLayout.target={author:'E_MISSED ( Daria Zhernakova )',title:' Unattainable ',position:[65,2,0]};
 assert.deepEqual(ids(w),['target']);
 w.artworks.target={holder:'other'};assert.equal(wantedDestination(w,'artist',100,Math.random,null,'target'),null);
 delete w.artworks.target;w.removedArtworkIds=['target'];assert.deepEqual(ids(w),[]);
 w.removedArtworkIds=[];w.customArtworks.push({...w.customArtworks[0],id:'duplicate'});assert.deepEqual(ids(w),[]);
 w.customArtworks.pop();w.profiles.duplicate={key:'duplicate',wanted:{name:'e_missed'}};assert.deepEqual(ids(w),[]);
 delete w.profiles.duplicate;w.profiles.exact={key:'exact',wanted:{name:'e_missed(Daria Zhernakova)'}};assert.deepEqual(ids(w),[]);
});
