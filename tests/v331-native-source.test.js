import test from 'node:test';
import assert from 'node:assert/strict';
import {acquireNativeImageContent,releaseNativeImageContent} from '../src/artwork-media-cache.js';
test('V331 identical bytes share the immutable decode across independent URL owners',async()=>{
 const owner={},blob=new Blob(['same pixels'],{type:'image/jpeg'}),digest=async()=> 'identical';
 let creates=0,destroys=0;const create=async()=>({id:++creates}),destroy=()=>destroys++;
 const [a,b]=await Promise.all([acquireNativeImageContent(owner,blob,blob.type,create,destroy,digest),acquireNativeImageContent(owner,blob,blob.type,create,destroy,digest)]);
 assert.equal(a,b);assert.equal(creates,1);
 releaseNativeImageContent(a,destroy);assert.equal(destroys,0);
 releaseNativeImageContent(b,destroy);assert.equal(destroys,1);
 const c=await acquireNativeImageContent(owner,blob,blob.type,create,destroy,digest);assert.notEqual(c,a);assert.equal(creates,2);releaseNativeImageContent(c,destroy);assert.equal(destroys,2);
});
test('V331 different digest, renderer or MIME cannot share a native source; hash failure falls back',async()=>{
 const blob=new Blob(['same pixels'],{type:'image/jpeg'}),owner={};let n=0;const create=()=>({id:++n}),destroy=()=>{};
 const a=await acquireNativeImageContent(owner,blob,blob.type,create,destroy,async()=> 'a');
 const b=await acquireNativeImageContent(owner,blob,blob.type,create,destroy,async()=> 'b');
 const c=await acquireNativeImageContent({},blob,blob.type,create,destroy,async()=> 'a');
 const d=await acquireNativeImageContent(owner,blob,'image/png',create,destroy,async()=> 'a');
 const e=await acquireNativeImageContent(owner,blob,blob.type,create,destroy,async()=>{throw Error('unavailable');});
 assert.equal(new Set([a,b,c,d,e]).size,5);for(const x of [a,b,c,d,e])releaseNativeImageContent(x,destroy);
});
