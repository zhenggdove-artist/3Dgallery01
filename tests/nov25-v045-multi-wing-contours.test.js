import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {normalizePaintedWing,wingContours} from '../src/shared/custom-wings.js';
import {wingBounds,reflectWingArtwork,isDrawnWingContourClosed} from '../src/gm-wing-painter.js';
import {addEpicDust,animateEpicDust} from '../src/reletter/epic-specimens.js';
const contours=[{points:[[.1,.1],[.25,.1],[.2,.25]],color:'#f00000',size:4},{points:[[.6,.6],[.9,.6],[.7,.9]],color:'#00f000',size:14},{points:[[.4,.1],[.5,.1],[.45,.2]],color:'#0000f0',size:7}];
const raw={name:'Three contours',tier:3,color:'#ffffff',abilities:['sparkle'],shape:'freehand',contours,strokes:[],scaleX:1,scaleY:1,impulse:10,gravity:.58,flapMs:300,drawRatePct:0};
test('all independent contours and per-contour ink survive authoritative round trip',()=>{
 const item=normalizePaintedWing(raw,'test');
 assert.deepEqual(item.contours,contours);
 assert.deepEqual(item.outline,contours[0].points);
 assert.deepEqual(normalizePaintedWing(JSON.parse(JSON.stringify(item)),'test').contours,contours);
 const legacy=normalizePaintedWing({...raw,contours:undefined,outline:contours[0].points},'old');
 assert.equal(wingContours(legacy)[0].size,8);
 assert.throws(()=>normalizePaintedWing({...raw,contours:[{...contours[0],size:91}]},'bad'));
 assert.throws(()=>normalizePaintedWing({...raw,contours:Array(25).fill(contours[0])},'bad'));
});
test('mirror and handles include every independent contour',()=>{
 const b=wingBounds(raw);assert.ok(Math.abs(b.left-.1)<1e-9&&Math.abs(b.right-.9)<1e-9);
 const r=reflectWingArtwork(raw);assert.deepEqual(r.contours.map(c=>c.color),contours.map(c=>c.color));
 assert.equal(r.contours[0].points[0][0],.9);assert.equal(r.contours.length,3);
});
test('dust birth batches remain at original world position as player moves',()=>{
 const root=new T.Group();addEpicDust(T,root);animateEpicDust(root,1,0);
 const d=root.userData.epicDust.userData,old=d.left.value[0].clone();
 root.position.x=10;animateEpicDust(root,1.1,.1);assert.equal(d.next,1);
 animateEpicDust(root,1.4,Math.PI);assert.equal(d.next,2);
 assert.deepEqual(d.left.value[0].toArray(),old.toArray());assert.ok(d.left.value[1].x>9);
 assert.equal(d.births.value[1],1.4);
});

test('open outlines round trip and mirror without changing previously stored closed contours',()=>{
 const open={...contours[0],points:contours[0].points.slice(0,2),closed:false};
 const item=normalizePaintedWing({...raw,contours:[open,contours[1]]},'open');
 assert.deepEqual(normalizePaintedWing(JSON.parse(JSON.stringify(item)),'open').contours,[open,contours[1]]);
 assert.equal(reflectWingArtwork(item).contours[0].closed,false);
 assert.equal(isDrawnWingContourClosed([[.2,.1],[.4,.2],[.2,.8]],768,640,8),false);
 assert.equal(isDrawnWingContourClosed([[.2,.1],[.4,.2],[.2005,.101]],768,640,8),true);
 assert.equal(isDrawnWingContourClosed([[.2,.1],[.4,.2],[.203,.101]],768,640,8),true);
 assert.equal(isDrawnWingContourClosed([[.2,.1],[.4,.2],[.216,.072]],768,640,8),false);
});


test('1px closure finds contact along a previous segment without bridging a gap',()=>{
 const points=[[10,10],[10,90],[90,90],[90,40]];
 assert.equal(isDrawnWingContourClosed([...points,[10.75,40]],1,1,1),true);
 assert.equal(isDrawnWingContourClosed([...points,[11.25,40]],1,1,1),false);
 assert.equal(isDrawnWingContourClosed([[0,0],[20,0],[10,0]],1,1,1),false);
 const joined={...contours[0],points:[[.1,.1],[.1,.3],[.1,.9],[.9,.9],[.9,.3],[.1,.3]],closed:true,fillStart:1};
 assert.deepEqual(normalizePaintedWing({...raw,contours:[joined]},'join').contours[0],joined);
 assert.equal(reflectWingArtwork({...raw,contours:[joined]}).contours[0].fillStart,1);
 assert.throws(()=>normalizePaintedWing({...raw,contours:[{...joined,fillStart:5}]},'bad'));
});
