import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePaintedWing} from '../src/shared/custom-wings.js';
import {wingRenderKey} from '../src/shared-render-resources.js';
const s={tool:'brush',material:'ink',color:'#ff0000',size:12,opacity:1,points:[[.1,.1],[.9,.9]]};
const base={name:'Layered',tier:3,color:'#ffff00',abilities:['glide'],shape:'freehand',contours:[],outline:[],strokes:[{...s,layer:0},{...s,layer:1,clipLayers:[0,1],fillColor:'#00ff00'},{tool:'clear',layer:0,points:[]}],layers:[1,0],scaleX:1,scaleY:1,impulse:11,gravity:.53,flapMs:300};
test('layers preserve historical clipping dependencies through authoritative normalization',()=>{
 const item=normalizePaintedWing(base,'test');
 assert.deepEqual(item.layers,[1,0]);assert.deepEqual(item.strokes[1].clipLayers,[0,1]);assert.equal(item.strokes[1].fillColor,'#00ff00');assert.deepEqual(item.strokes[2],{tool:'clear',layer:0,points:[]});assert.deepEqual(item.contours,[]);assert.notEqual(wingRenderKey(item),wingRenderKey({...item,layers:[0,1]}));
 for(const layers of [[],[0,0],[1,2],[0,6],[0,'1']])assert.throws(()=>normalizePaintedWing({...base,layers},'test'),/layer/i);
 for(const clipLayers of [[],[1,1],[0,2],[0],null])assert.throws(()=>normalizePaintedWing({...base,strokes:[{...s,layer:1,clipLayers}]},'test'),/clip/i);
 assert.throws(()=>normalizePaintedWing({...base,strokes:[{...s,layer:9}]},'test'),/layer/i);
 assert.throws(()=>normalizePaintedWing({...base,strokes:[{...s,layer:0,fillColor:'<bad>'}]},'test'),/fill/i);
 assert.throws(()=>normalizePaintedWing({...base,strokes:[{...s}]},'test'),/layer/i);
});
test('legacy wings retain original contour and stroke representation',()=>{
 const old=normalizePaintedWing({...base,layers:undefined,contours:[{points:[[.2,.2],[.8,.2],[.5,.8]],size:8,color:'#111111'}],strokes:[s]},'old');
 assert.equal(Object.hasOwn(old,'layers'),false);assert.equal(Object.hasOwn(old.strokes[0],'layer'),false);assert.equal(old.outline.length,3);
});
