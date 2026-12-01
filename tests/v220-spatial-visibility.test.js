import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CityVisibilityTree} from '../src/city-visible-indices.js';
import {selectNearestPlants} from '../src/adventure-view.js';
import {reuseHttpSceneFields} from '../src/shared/world-patch.js';
import {farMesh,residencyView} from '../src/render-residency.js';
test('V220 city hierarchy produces exactly the original per-lot frustum results',()=>{
 const boxes=[];for(let x=-12;x<=12;x++)for(let z=-12;z<=12;z++)boxes.push(new T.Box3(new T.Vector3(x*17-6,-128,z*17-6),new T.Vector3(x*17+6,20+((x*z+200)%15),z*17+6)));
 const tree=new CityVisibilityTree(boxes),out=new Uint8Array(boxes.length),cam=new T.PerspectiveCamera(55,1.5,.1,130);let tests=0;
 for(let i=0;i<120;i++){const angle=i*Math.PI/60;cam.position.set(Math.sin(angle)*100,4,Math.cos(angle)*100);cam.lookAt(cam.position.x+Math.sin(angle)*40,2,cam.position.z+Math.cos(angle)*40);const {frustum,guardFrustum}=residencyView(cam);
 for(const f of [frustum,guardFrustum]){tests+=tree.mark(f,out);assert.deepEqual([...out],boxes.map(b=>+f.intersectsBox(b)));}}
 assert.ok(tests<boxes.length*240,'hierarchy must reduce total box intersection calls in representative rotations');
});
test('V220 nearest plant order is exact including tied distances and reuse',()=>{
 const rows=Array.from({length:1000},(_,i)=>({id:i,position:[i%41-20,i%5,i%37-18]})),out=[],distances=[];
 for(let i=0;i<80;i++){const x=i/3-14,y=2,z=19-i*.4;const expected=rows.map(p=>({p,d:(p.position[0]-x)**2+(p.position[1]-y)**2+(p.position[2]-z)**2})).sort((a,b)=>a.d-b.d).slice(0,24).map(e=>e.p);
 assert.equal(selectNearestPlants(rows,x,y,z,24,out,distances),out);assert.deepEqual(out,expected);}
 assert.deepEqual(selectNearestPlants(rows.slice(0,3),0,0,0,24,out,distances).length,3);
});
test('V220 identity reuse covers plants, removal lists and monster states',()=>{
 const old={plants:[{id:'p',position:[0,0,0]}],removedArtworkIds:['x'],pickupReceipts:[{id:'r'}],monster:{hp:100},monsters:[]};
 const fresh=JSON.parse(JSON.stringify(old));fresh.monster.hp=99;
 const result=reuseHttpSceneFields(old,fresh,new WeakMap());
 for(const k of ['plants','removedArtworkIds','pickupReceipts','monsters'])assert.equal(result[k],old[k]);
 assert.equal(result.monster,fresh.monster);
});
test('V220 prepared matrix residency equals ordinary ancestor updates',()=>{
 const scene=new T.Scene(),root=new T.Group(),mesh=new T.Mesh(new T.BoxGeometry(4,6,1));scene.add(root);root.add(mesh);
 const cam=new T.PerspectiveCamera(55,1.3,.1,200);cam.position.set(0,2,0);cam.lookAt(0,2,-100);const view=residencyView(cam,30);
 for(let i=0;i<60;i++){root.position.set(i*4,3,-i*2);root.rotation.y=i*.2;root.scale.set(1+i*.01,1,1);mesh.position.z=i*.1;
 const expected=farMesh(mesh,view);root.updateWorldMatrix(true,false);mesh.updateWorldMatrix(false,false);assert.equal(farMesh(mesh,view,12,true),expected);}
});
