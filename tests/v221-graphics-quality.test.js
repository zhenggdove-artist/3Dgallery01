import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {graphicsPixelRatio,loadGraphicsQuality,saveGraphicsQuality,GRAPHICS_QUALITY_KEY} from '../src/graphics-quality.js';
import {createPlantInsects} from '../src/reletter/plant-insects.js';
test('V221 original resolution unchanged and explicit presets scale both dimensions',()=>{
 for(const dpr of [1,1.5,2,3])for(const cap of [.6,1,1.35,2]){
  const base=Math.min(dpr,cap);
  assert.equal(graphicsPixelRatio('standard',dpr,cap),base);
  assert.equal(graphicsPixelRatio('low',dpr,cap),base*.5);
  assert.equal(graphicsPixelRatio('medium',dpr,cap),base*.75);
  assert.equal(graphicsPixelRatio('high',dpr,cap),Math.min(2,base*1.25));
  assert.equal(graphicsPixelRatio('invalid',dpr,cap),base);
 }
});
test('V221 settings local persistence and inaccessible storage fallback',()=>{
 const store=new Map(),storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 assert.equal(loadGraphicsQuality(storage),'standard');
 assert.equal(saveGraphicsQuality('low',storage),'low');assert.equal(store.get(GRAPHICS_QUALITY_KEY),'low');assert.equal(loadGraphicsQuality(storage),'low');
 assert.equal(saveGraphicsQuality('bad',storage),'standard');
 const denied={getItem(){throw Error('denied');},setItem(){throw Error('denied');}};
 assert.equal(loadGraphicsQuality(denied),'standard');assert.equal(saveGraphicsQuality('high',denied),'high');
});
test('V221 insects keep population and one mesh per archive change',()=>{
 const scene=new T.Scene(),runtime=createPlantInsects(scene),group=scene.children[0];
 let added=0;const original=group.add;group.add=function(...args){added+=args.length;return original.apply(this,args);};
 const plants=Array.from({length:30},(_,i)=>({id:i,position:[i,0,-i]}));
 runtime.sync(plants);assert.equal(added,1);
 const first=group.children[0];assert.equal(first.geometry.attributes.position.count,174);
 runtime.update(10);assert.ok([...first.geometry.attributes.position.array].every(Number.isFinite));
 runtime.sync(plants.slice());assert.equal(group.children[0],first);assert.equal(added,1);
 let disposed=0;first.geometry.addEventListener('dispose',()=>disposed++);
 runtime.sync([...plants,{id:31,position:[2,0,3]}]);assert.equal(added,2);assert.equal(disposed,1);assert.equal(group.children.length,1);assert.equal(group.children[0].geometry.attributes.position.count,174);
});
