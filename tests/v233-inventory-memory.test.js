import test from 'node:test';
import assert from 'node:assert/strict';
import {EquipmentPortraitViewport} from '../src/equipment-portrait-view.js';
import {readFileSync} from 'node:fs';

test('failed equipment portrait is not rebuilt every animation frame',()=>{
 const view=new EquipmentPortraitViewport(),canvas={setAttribute(){}},root={};
 let calls=0;view.build=()=>{calls++;throw Error('allocation failed');};
 view.canvas=canvas;view.renderer={};view.markFailure(canvas,'same',Error('allocation failed'));
 for(let i=0;i<120;i++)view.sync(canvas,root,'same');
 assert.equal(calls,0);
 assert.throws(()=>view.sync(canvas,root,'changed'),/allocation failed/);
 assert.equal(calls,1);
});
test('retired portrait has no queued animation-frame callback',()=>{
 const view=new EquipmentPortraitViewport();let cancelled;
 const original=globalThis.cancelAnimationFrame;
 try{globalThis.cancelAnimationFrame=id=>{cancelled=id;};view.paintFrame=17;view.close();assert.equal(cancelled,17);assert.equal(view.paintFrame,null);}
 finally{globalThis.cancelAnimationFrame=original;}
});
test('inventory thumbnail source defers without reducing the authored PNG resolution',()=>{
 const source=readFileSync(new URL('../src/item-preview.js',import.meta.url),'utf8');
 assert.match(source,/defer\?'data-preview-src':'src'/);
 assert.match(source,/rootMargin:'128px'/);
 assert.match(source,/img\.removeAttribute\('src'\)/);
 assert.match(source,/portraitMask\?768:creatureSuit\?768:192/);
});
