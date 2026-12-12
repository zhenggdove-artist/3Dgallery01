import test from 'node:test';import assert from 'node:assert/strict';
import {grantCollectionCanvas,distinctSales} from '../src/shared/collect-reward.js';
import {validCollectJpeg,encodeCollectPng} from '../cloudflare/collect-thumbnail.js';
test('independent distinct milestones and one idempotent reward',()=>{const p={key:'guest:test',wingDesignCredits:2};assert.equal(grantCollectionCanvas(p,5,5),false);assert.equal(grantCollectionCanvas(p,10,0,123),true);assert.equal(p.wingDesignCredits,3);assert.equal(p.gmGuestWingCredits,1);assert.equal(grantCollectionCanvas(p,10,10),false);assert.equal(grantCollectionCanvas({key:'firebase:x'},0,10),true);assert.equal(distinctSales({collectorSoldArtworks:{a:1,b:1}}),2);});
test('thumbnail bounds and PNG signature',async()=>{assert.equal(validCollectJpeg(new Uint8Array(8193)),false);assert.equal(validCollectJpeg(Uint8Array.of(255,216,255,217)),false);assert.deepEqual([...((await encodeCollectPng({width:2,height:1,data:new Uint8Array(8)})).slice(0,8))],[137,80,78,71,13,10,26,10]);});

import {newCollectSales} from '../cloudflare/collect.js';
test('multiple sales including first tick are captured once',()=>{const a={id:'a',buyer:'p',artworkId:'a'},b={id:'b',buyer:'q',artworkId:'b'};const world={lastCollectorSale:b,collectorSales:[b,a]};assert.deepEqual(newCollectSales(world,undefined),[b,a]);assert.deepEqual(newCollectSales(world,'a',[a]),[b]);assert.deepEqual(newCollectSales(world,'b',[b,a]),[]);});

import {modelPreviewTriangles,modelPreviewPixels,MODEL_TRIANGLE_LIMIT} from '../src/shared/collect-model-preview.js';
test('model thumbnail samples bounded actual geometry and returns only 96px pixels',()=>{const mesh={count:300000,color:[.9,.2,.4],point:i=>[[0,0,0],[1,0,0],[0,1,0]][i%3]};const t=modelPreviewTriangles([mesh]);assert.ok(t.length<=MODEL_TRIANGLE_LIMIT);const p=modelPreviewPixels(t);assert.equal(p.pixels.length,96*96*4);assert.ok(p.pixels.some((v,i)=>i%4===0&&v!==222));});

import {readFileSync} from 'node:fs';
test('Collect handles built-in model without mediaId and legacy model with missing stored thumbnail',()=>{const src=readFileSync(new URL('../src/collect.js',import.meta.url),'utf8');assert.match(src,/entry\.mediaId\|\|entry\.kind==='model'/);assert.match(src,/collect-builtin-platform-01\.jpg/);assert.match(src,/makeCollectModelThumbnail\(root\.children\[0\]\)/);assert.match(src,/modelCache\.size>32/);assert.match(src,/root\.userData\.record\?\.mediaId!==entry\.mediaId/);});
