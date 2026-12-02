import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CityVisibilityTree} from '../src/city-visible-indices.js';
import {readFileSync} from 'node:fs';
test('tree leaf narrowing is exactly equivalent to brute force across a full camera rotation',()=>{
 const broad=[],exact=[];
 for(let x=-8;x<=8;x++)for(let z=-8;z<=8;z++){
  broad.push(new THREE.Box3(new THREE.Vector3(x*24-10,-.1,z*24-10),new THREE.Vector3(x*24+34,5,z*24+34)));
  exact.push(new THREE.Box3(new THREE.Vector3(x*24-2,-.1,z*24-2),new THREE.Vector3(x*24+26,4,z*24+26)));
 }
 const tree=new CityVisibilityTree(broad),out=new Uint8Array(exact.length),camera=new THREE.PerspectiveCamera(65,1.2,.1,280),f=new THREE.Frustum(),m=new THREE.Matrix4();
 camera.position.set(0,5,0);
 for(let a=0;a<360;a+=5){const r=a*Math.PI/180;camera.lookAt(Math.sin(r)*40,1,Math.cos(r)*40);camera.updateMatrixWorld(true);f.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));tree.mark(f,out,exact);assert.deepEqual([...out],exact.map(b=>+f.intersectsBox(b)));}
});
test('SHOP has one deferred loading owner and observes complete product card',()=>{
 const source=readFileSync(new URL('../src/item-preview.js',import.meta.url),'utf8');
 assert.ok(source.includes("defer?'eager':'lazy'"));
 assert.ok(source.includes("img.closest('.shop-cell,.bag-cell')||img"));
 assert.ok(source.includes('state.observer.observe(target)'));
});
