import test from 'node:test';import assert from 'node:assert/strict';import {roundedPerimeter,normalizeZalgo,normalizeWantedLabel,validWantedLabel} from '../src/shared/wanted-style.js';
test('multiline labels preserve deliberate whitespace and reject control characters',()=>{const label='SAVAGE\n  DEBRIS\nWanted List';assert.equal(normalizeWantedLabel(label),label);assert.equal(normalizeWantedLabel('A\r\nB'),'A\nB');assert.ok(validWantedLabel(label));assert.ok(!validWantedLabel('   '));assert.ok(!validWantedLabel('A\tB'));});
test('perimeter turns clockwise continuously from right-down to bottom-left',()=>{const path=roundedPerimeter(300,200,9,8);const a=300-18-16,b=200-18-16,q=Math.PI*8/2;const right=path.at(a+q+b/2),corner=path.at(a+q+b+q/2),bottom=path.at(a+2*q+b+20);assert.ok(Math.abs(right.angle-Math.PI/2)<1e-6);assert.ok(corner.corner&&corner.bend>.99);assert.ok(Math.abs(bottom.angle-Math.PI)<1e-6);assert.ok(bottom.x<corner.x&&bottom.y>right.y);assert.deepEqual(path.at(0),path.at(path.total));});
test('Zalgo parameters are finite, bounded and independently persisted',()=>{const s=normalizeZalgo({speed:900,mutation:8,marks:0,radius:999,squeeze:100,color:'#FF0000'});assert.equal(s.speed,180);assert.equal(s.mutation,8);assert.equal(s.marks,0);assert.equal(s.radius,22);assert.equal(s.squeeze,85);assert.equal(s.color,'#ff0000');});

// Scratch samples must preserve the original path coordinates, even when an arc
// sample is followed by a straight segment or the distance wraps repeatedly.
test('reusable perimeter samples retain exact coordinates and clear previous corner state',()=>{
 for(const [w,h,inset,r] of [[300,200,9,8],[360,600,13,22],[12,12,9,3],[1000,280,18,3]]){
  const path=roundedPerimeter(w,h,inset,r),out={};
  for(let i=-2000;i<=2000;i++){
   const distance=path.total*i/997,expected=path.at(distance);
   assert.equal(path.at(distance,out),out);
   assert.deepEqual(out,{...expected,bend:expected.bend??0});
  }
  const points=[{},{},{},{}];
  points.forEach((point,i)=>path.at(path.total*i/4,point));
  points.forEach((point,i)=>{const expected=path.at(path.total*i/4);assert.deepEqual(point,{...expected,bend:expected.bend??0});});
 }
});
