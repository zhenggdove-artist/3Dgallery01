import test from 'node:test';
import assert from 'node:assert/strict';
import {Texture,Vector3} from 'three';
import {createPaperModel} from '../src/paper-model.js';

const points=[[128,88],[128,72],[109,64],[91,88],[165,88],[109,162],[147,162],[0,0]];
const hex=n=>n.toString(16).padStart(2,'0');
const rig={media:'v556-biped',quad:false,pivots:points.flat().map(hex).join(''),bounds:'0000ffff'.repeat(8)};
const height=9,scale=height/256;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} != ${b}`);
const create=(paper=rig)=>{
 const texture=new Texture();
 texture.contactEdges=points.map(()=>new Uint8Array([0,0,255,0,0,255,255,255]));
 return createPaperModel(paper,height,()=>texture);
};
const joint=(arr,i,point)=>{const u=point[0]/255,v=point[1]/255,j=i*12;return new Vector3(...[0,1,2].map(k=>arr[j+k]+(arr[j+3+k]-arr[j+k])*u+(arr[j+6+k]-arr[j+k])*v));};

test('V556 bipeds have one front arm and one rear arm in idle, walk, punch and stomp; no new meshes or vertices',()=>{
 const root=create(),{paperMesh:mesh,pivot}=root.userData,geo=mesh.geometry,pos=geo.attributes.position;
 const initial=pos.array.slice();
 const camera={position:new Vector3(10,8,-20)};
 const samples=[{}, {moving:true}, {moving:true,paperStrike:0}, {skills:[{motion:'stomp',phase:'warning',start:0,end:500}]}];
 for(const state of samples)for(const t of [0,100,250,450,800]){
  root.paperPose(state,t,camera);
  assert.equal(root.userData.paperMesh,mesh);assert.equal(mesh.geometry,geo);
  assert.equal(pivot.children.length,2);assert.equal(pos.count,28);assert.equal(geo.index.count,42);
  assert.ok([...pos.array].every(Number.isFinite));
  for(let k=0;k<4;k++){
   assert.ok(pos.getZ(12+k)>pos.getZ(k));assert.ok(pos.getZ(16+k)<pos.getZ(k));
   assert.ok(pos.getZ(12+k)>pos.getZ(8+k));
  }
  const min=Math.min(...Array.from({length:pos.count},(_,i)=>pos.getY(i)));
  const jump=state.skills?40*Math.sin(Math.min(1,t/500)*Math.PI)*scale:0;
  close(min+pivot.position.y,jump);
  const torsoJoint=joint(pos.array,0,points[0]),shoulder=joint(pos.array,3,points[3]);
  // Torso and shoulder rotate in the same parent space, regardless of arm swing.
  close(Math.hypot(shoulder.x-torsoJoint.x,shoulder.y-torsoJoint.y),37*scale);
 }
 root.paperPose({moving:true},100);
 assert.notDeepEqual(pos.array.slice(0,24),initial.slice(0,24));
 root.releasePaper();
});
test('V556 quadrupeds retain legacy pose/depth and biped legs retain authored walk angles',()=>{
 const root=create({...rig,media:'v556-quad',quad:true});
 const a=root.userData.paperMesh.geometry.attributes.position;
 const t=235,walk=Math.sin(t*.009);
 root.paperPose({moving:true},t);
 for(let i=0;i<8;i++){
  const angle=i===7?.25*Math.sin(t*.006):i>=3?(i===3||i===6?1:-1)*.25*walk:0;
  const c=Math.cos(angle),s=Math.sin(angle),[px,py]=points[i];
  for(let j=0;j<4;j++){
   const x=(j%2)*255-px,y=Math.floor(j/2)*255-py,k=i*4+j;
   close(a.getX(k),(px-128+c*x-s*y)*scale);
   close(a.getY(k),(256-py-s*x-c*y)*scale);close(a.getZ(k),i*.004);
  }
 }
 const biped=create();biped.paperPose({moving:true},t);const b=biped.userData.paperMesh.geometry.attributes.position;
 assert.deepEqual(b.array.slice(60,84),a.array.slice(60,84));
 root.releasePaper();biped.releasePaper();
});
