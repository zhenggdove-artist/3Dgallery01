import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fillTilePushCounts,tilePushCount} from '../src/grass-field.js';
import {OuterCity} from '../src/outer-city.js';
test('V217 exact grass broad phase preserves every tile count',()=>{
 const tiles=[],index=new Map();
 for(let x=-12;x<=12;x++)for(let z=-12;z<=12;z++){if((x+z)%5===0)continue;index.set(x+':'+z,tiles.length);tiles.push({minX:x*24+.01,maxX:x*24+23.99,minZ:z*24+.01,maxZ:z*24+23.99});}
 const out=new Uint8Array(tiles.length);let seed=37;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let n=0;n<300;n++){const players=Array.from({length:n%7},()=>({x:rand()*700-350,z:rand()*700-350})),radius=n%9===0?1000:rand()*32;
 fillTilePushCounts(tiles,index,out,players,players.length,radius);
 assert.deepEqual([...out],tiles.map(t=>tilePushCount(t,players,players.length,radius)));}
 for(const [players,count,radius] of [[[{x:NaN,z:0}],1,2], [[],7,2],[[],0,NaN],[ [{x:-24,z:24}],1,0]]){
 fillTilePushCounts(tiles,index,out,players,count,radius);assert.deepEqual([...out],tiles.map(t=>tilePushCount(t,players,count,radius)));}
});
test('V217 speculative city selection only runs in idle and not during collapse',()=>{
 const old=globalThis.requestIdleCallback;let callback,selected=0;
 globalThis.requestIdleCallback=fn=>{callback=fn;return 1;};
 try{const city=Object.create(OuterCity.prototype);Object.assign(city,{basisLastNearby:-10000,collapseAnimations:new Map(),pendingEjections:[],debris:[],selectNearbyBasis(){selected++;}});
 const camera={position:{x:0,z:0}};city.queueNearbyBasis(camera);assert.equal(selected,0);
 callback({timeRemaining:()=>1});assert.equal(selected,0);
 city.queueNearbyBasis(camera);city.collapseAnimations.set(1,{});callback({timeRemaining:()=>20});assert.equal(selected,0);
 city.collapseAnimations.clear();city.queueNearbyBasis(camera);callback({timeRemaining:()=>20});assert.equal(selected,1);
 }finally{if(old===undefined)delete globalThis.requestIdleCallback;else globalThis.requestIdleCallback=old;}
});
