import test from 'node:test';
import assert from 'node:assert/strict';
import {ImmutableArtworkAssets,acquireArtworkAsset,releaseArtworkAssets,immutableArtworkAssets} from '../src/artwork-media-cache.js';
import shatter from '../vendor/00gamedevs/ice-shatter.js';
test('identical media source prepares once, independent consumers release on last owner',async()=>{
 const assets=new ImmutableArtworkAssets();let creates=0,signal;
 const create=async s=>{signal=s;creates++;return {immutable:true};};
 const a=assets.acquire('same',create),b=assets.acquire('same',create);
 assert.equal(await a.promise,await b.promise);assert.equal(creates,1);
 a.release();a.release();assert.equal(signal.aborted,false);assert.equal(assets.entries.size,1);
 b.release();assert.equal(signal.aborted,true);assert.equal(assets.entries.size,0);
 const c=assets.acquire('same',create);await c.promise;assert.equal(creates,2);c.release();
});
test('aborting one artwork does not cancel the shared source of another',async()=>{
 const a={},b={},abort=new AbortController();let resolve,created=0;
 const create=()=>{created++;return new Promise(r=>resolve=r);};
 const key='fixture:abort';const first=acquireArtworkAsset(a,key,create,abort.signal),second=acquireArtworkAsset(b,key,create);
 await Promise.resolve();abort.abort();await assert.rejects(first);assert.equal(created,1);
 const entry=immutableArtworkAssets.entries.get(key);assert.equal(entry.controller.signal.aborted,false);
 resolve({pixels:true});assert.deepEqual(await second,{pixels:true});
 releaseArtworkAssets(a);assert.equal(entry.refs,1);releaseArtworkAssets(b);assert.equal(immutableArtworkAssets.entries.has(key),false);
});
test('ice crystal geometry is shared while material, density and playback remain independent',()=>{
 const a=shatter({density:.65,color:'#ffffff'}),b=shatter({density:.25,color:'#001122'});
 const A=a.group.getObjectByName('ice-shatter-crystals'),B=b.group.getObjectByName('ice-shatter-crystals');
 assert.ok(A&&B);assert.equal(A.geometry,B.geometry);assert.notEqual(A.material,B.material);
 let disposed=0;A.geometry.addEventListener('dispose',()=>disposed++);
 const geometry=A.geometry,original=Array.from(geometry.getAttribute('position').array);
 try{a.update(.12);b.update(.6);a.setOptions({quantity:5,density:.9});assert.deepEqual(Array.from(geometry.getAttribute('position').array),original);assert.notEqual(a.elapsed,b.elapsed);a.dispose();assert.equal(disposed,0);b.update(.1);assert.equal(B.geometry,geometry);}
 finally{a.dispose();b.dispose();}
 assert.equal(disposed,1);
});

test('a failed shared preparation does not poison subsequent attempts',async()=>{
 const assets=new ImmutableArtworkAssets();const a=assets.acquire('retry',async()=>{throw Error('decode failed');});
 await assert.rejects(a.promise,/decode failed/);assert.equal(assets.entries.size,0);
 const b=assets.acquire('retry',async()=>42);assert.equal(await b.promise,42);a.release();assert.equal(assets.entries.size,1);b.release();assert.equal(assets.entries.size,0);
});


test('shared encoded media cleanup runs once after the last lease and on late resolution',async()=>{
 const assets=new ImmutableArtworkAssets(),destroyed=[];
 const dispose=value=>destroyed.push(value);
 const a=assets.acquire('video',async()=> 'blob:one',dispose),b=assets.acquire('video',async()=>{throw Error('duplicate creation');},dispose);
 assert.equal(await a.promise,'blob:one');assert.equal(await b.promise,'blob:one');
 a.release();assert.deepEqual(destroyed,[]);b.release();b.release();assert.deepEqual(destroyed,['blob:one']);
 let resolve;const c=assets.acquire('late',()=>new Promise(r=>resolve=r),dispose);
 await Promise.resolve();c.release();resolve('blob:late');await c.promise;assert.deepEqual(destroyed,['blob:one','blob:late']);
 assert.equal(assets.entries.size,0);
});
