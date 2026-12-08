import test from 'node:test';
import assert from 'node:assert/strict';
import create from '../vendor/00gamedevs/ice-shatter.js';
const wave=fx=>fx.group.children.find(o=>o.geometry?.type==='PlaneGeometry'&&o.geometry.parameters.width===7&&o.geometry.parameters.height===7);
test('ice-shatter prewarm shares fixed wave buffers but retains independent state and last-owner disposal',()=>{
 const a=create({density:.5,quantity:9}),b=create({density:.65,quantity:12});
 try{
  const x=wave(a),y=wave(b);assert.ok(x&&y);assert.equal(x.geometry,y.geometry);assert.notEqual(x.material,y.material);assert.notEqual(x.material.uniforms,y.material.uniforms);
  const g=x.geometry;let disposals=0;g.addEventListener('dispose',()=>disposals++);
  a.update(.25);b.update(.75);assert.notEqual(x.material.uniforms.uTime.value,y.material.uniforms.uTime.value);
  a.dispose();assert.equal(disposals,0);b.update(.95);assert.equal(y.geometry,g);b.dispose();assert.equal(disposals,1);
 }finally{a.dispose();b.dispose();}
});
