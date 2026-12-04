import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {cityBlocked} from '../src/shared/city-layout.js';
import {gmHouseBlocked} from '../src/shared/arena.js';
globalThis.matchMedia??=()=>({matches:false});
const {TempleArena}=await import('../src/arena-view.js');
const revision='1302cacad8565bb5420ec4380330f0d4b6f3c3ea';
const original=execFileSync('git',['show',revision+':src/arena-view.js'],{encoding:'utf8'}).split('\n').find(line=>line.trimStart().startsWith('blocked(x,z,y=0){'));
assert.ok(original,'V171 exact collision method is required');
const baseline=new Function('cityBlocked','gmHouseBlocked','return function '+original.trim())(cityBlocked,gmHouseBlocked);
const candidate=TempleArena.prototype.blocked,types=['cube','bar','wall','house','tree','platform','column','cylinder'],rows=Array.from({length:840},(_,i)=>({kind:types[i%types.length],position:[i%35*9-153,0,Math.floor(i/35)*9-108]}));
const arena={world:{structures:rows,cityDamage:{}}};let seed=41279;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const samples=Array.from({length:16000},()=>[(rand()-.5)*320,(rand()-.5)*240,rand()*7]);
function measure(fn){let hit=0;const start=performance.now();const output=new Uint8Array(samples.length);for(let i=0;i<samples.length;i++){output[i]=+fn.call(arena,...samples[i]);hit+=output[i];}return {output,hit,ms:performance.now()-start};}
measure(baseline);measure(candidate);const old=measure(baseline),fresh=measure(candidate);assert.deepEqual(fresh.output,old.output);
console.log(JSON.stringify({baseline:revision,queries:samples.length,structures:rows.length,identicalResults:true,collisions:old.hit,baselineMs:old.ms,candidateMs:fresh.ms,scope:'CPU collision query only; same current city and GM-house predicates, not full game FPS'}));
