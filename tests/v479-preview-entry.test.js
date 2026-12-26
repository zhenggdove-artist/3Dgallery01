import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {OuterCity} from '../src/outer-city.js';
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
test('Preview skips prefetch; production touch prefetch is bounded before authentication',()=>{
 const line=main.match(/const prefetchGallery=([^;]+);/)[1];
 const policy=Function('lowPeak','window','return '+line);
 assert.equal(policy(true,{TEMPLE_CONFIG:{preview:true}}),false);
 assert.equal(policy(true,{TEMPLE_CONFIG:{preview:false}}),true);
 assert.equal(policy(true,{}),true);
 assert.equal(policy(false,{TEMPLE_CONFIG:{preview:true}}),false);
 assert.match(main,/const galleryReady=prefetchGallery\?prepareInitialGallery/);
 assert.match(main,/if\(galleryReady\)await settleEntryGalleryCache\(galleryReady,galleryAbort\);[\s\S]*?assetsReady=true;ui\.ready\(\)/);
});
test('Preview starts the original authoritative artwork records after entry in nearest-first order',()=>{
 const start=main.slice(main.indexOf('function startEntryGallery()'),main.indexOf('function lowPeakGalleryEntry()'));
 const records=[{mediaId:'far',lodV1:false},{mediaId:'near',lodV1:true}];let result;
 const arena={loadCustomArtworks:(...v)=>{result=v;return Promise.resolve();}};
 Function('window','lowPeakGalleryEntry','world','orderArtworkEntry','localRoot','camera','arena','network','ui','iphoneDiag', 'let entryWarmFence=null;'+start+';startEntryGallery();')({TEMPLE_CONFIG:{preview:true}},()=>true,{customArtworks:records,artworkLayout:{}},r=>r.slice().reverse(),{position:{}},{},arena,{base:'test'},{toast(){}},null);
 assert.deepEqual(result[0],[records[1],records[0]]);assert.equal(result[2].background,true);
 assert.equal(arena.lodAvailability.get('far'),false);assert.equal(arena.lodAvailability.get('near'),true);
});
test('staged city cannot advance the next allocation before the current yield releases',async()=>{
 const city=Object.create(OuterCity.prototype),calls=[];
 city.entryInitialization=(function*(){calls.push('walls');yield;calls.push('signs');yield;calls.push('finished');})();
 let release;const pending=city.finishEntry(n=>{calls.push(n);if(n===1)return new Promise(r=>release=r)});
 assert.deepEqual(calls,['walls',1]);release();await pending;
 assert.deepEqual(calls,['walls',1,'signs',2,'finished']);assert.equal(city.entryInitialization,null);
 await city.finishEntry(()=>assert.fail('must not build twice'));
});
