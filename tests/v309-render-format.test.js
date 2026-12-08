import test from 'node:test';
import assert from 'node:assert/strict';
import {renderDimensions,renderMaskSolid,packRenderAsset,inspectRenderAsset,RENDER_HEADER} from '../src/shared/artwork-render-format.js';
test('block alignment preserves full source dimensions; original mask is exact',()=>{
 assert.deepEqual(renderDimensions(3530,2527),[3532,2528]);assert.deepEqual(renderDimensions(4096,4096),[4096,4096]);assert.throws(()=>renderDimensions(4097,1));
 const mask=new Uint8Array(2048);mask[0]=1;assert.equal(renderMaskSolid(mask,0,0),true);assert.equal(renderMaskSolid(mask,1,0),false);assert.equal(renderMaskSolid(mask,-1,0),false);
});
test('malformed compressed derivative cannot replace original',()=>{
 assert.throws(()=>inspectRenderAsset(new Uint8Array(RENDER_HEADER+128)));
 assert.throws(()=>packRenderAsset(4,4,new Uint8Array(1),new Uint8Array(128)));
});
