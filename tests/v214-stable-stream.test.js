import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {StableSpanStream,flushStableRanges} from '../src/visible-spans.js';
import {readFileSync} from 'node:fs';

test('V214 stable two-ended streams preserve every complete instance across 1000 visibility and LOD changes',()=>{
 const sizes=Array.from({length:80},(_,i)=>3+i%17),spans=sizes.map((n,i)=>Float32Array.from({length:n*6},(_,j)=>i*10000+j));
 const capacity=spans.reduce((n,s)=>n+s.length,0),attr=new T.InstancedInterleavedBuffer(new Float32Array(capacity),6),dirty=[];
 let start=0;for(const s of spans){attr.array.set(s,start);start+=s.length;}
 const near=new StableSpanStream(spans),far=new StableSpanStream();let seed=1847;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const sorted=(arr)=>{const rows=[];for(let i=0;i<arr.length;i+=6)rows.push(Array.from(arr.subarray(i,i+6)).join(','));return rows.sort();};
 const expected=list=>sorted(Float32Array.from(list.flatMap(s=>Array.from(s))));
 const stats={copiedBytes:0,dirtyBytes:0};
 for(let frame=0;frame<1000;frame++){
  const a=[],b=[];for(const s of spans){const r=rand();if(r<.33)a.push(s);else if(r<.66)b.push(s);}
  const farSize=b.reduce((n,s)=>n+s.length,0),offset=capacity-farSize;
  const n=near.pack(attr,a,0,dirty,stats);far.pack(attr,b,offset,dirty,stats);
  flushStableRanges(attr,dirty,stats);
  assert.ok(n<=offset);
  assert.deepEqual(sorted(attr.array.subarray(0,n)),expected(a));
  assert.deepEqual(sorted(attr.array.subarray(offset)),expected(b));
  assert.ok(attr.updateRanges.length<=8);
  if(frame%3===0)attr.clearUpdateRanges();
 }
});
test('stable range upload only changes entering or displaced data; pending changes survive',()=>{
 const a=Float32Array.from([1,2,3]),b=Float32Array.from([4,5,6]),c=Float32Array.from([7,8,9]),d=Float32Array.from([10,11,12]);
 const attr=new T.BufferAttribute(Float32Array.from([...a,...b,...c,0,0,0]),1),stream=new StableSpanStream([a,b,c]),dirty=[],stats={copiedBytes:0,dirtyBytes:0};
 stream.pack(attr,[a,c,d],0,dirty,stats);flushStableRanges(attr,dirty,stats);
 assert.equal(stats.copiedBytes,12);assert.deepEqual([...attr.array.slice(0,9)],[1,2,3,10,11,12,7,8,9]);
 stream.pack(attr,[b,c,d],0,dirty,stats);flushStableRanges(attr,dirty,stats);
 assert.deepEqual(attr.updateRanges,[{start:0,count:6}]);
 const version=attr.version;stream.pack(attr,[b,c,d],0,dirty,stats);flushStableRanges(attr,dirty,stats);assert.equal(attr.version,version);
});
test('initial loading version is hardcoded before entry and matches release token',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const version=html.match(/const release = '\d+-v(\d+)-/)[1];
 for(const id of ['loading-version','entry-version']){
  const tag=html.match(new RegExp('id="'+id+'"[^>]*>GGTEMPLE V'+version+'<'));
  assert.ok(tag,id+' must be plain version text');
  assert.match(tag[0],/color:#fff;background:none;border:0;box-shadow:none/);
 }
 assert.match(html,/<\/section><span id="loading-version"/,'version must sit outside the progress window');
});
