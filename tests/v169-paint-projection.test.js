import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createVHS,paintScreenRay} from '../src/reletter-vhs.js';
import {CityWallPainter} from '../src/city-wall-painter.js';
import {CITY_LOTS,cityWallPoint,cityPaintHit,CITY_PAINT_DECAL_OUTSET} from '../src/shared/city-layout.js';
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+' != '+b);
test('room preparation links and reflects the live HalfFloat program before the first draw',async()=>{
 const room=new THREE.Scene(),view=new THREE.PerspectiveCamera(),mesh=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());
 room.add(mesh);
 const previous={},programs=[],properties=new Map(),reflected=[];
 let target=previous,finish;
 const program={getUniforms(){reflected.push('room');}};
 const renderer={info:{programs},properties,getContext:()=>({isContextLost:()=>false}),
  getRenderTarget:()=>target,setRenderTarget:value=>{target=value;},
  compileAsync(scene,camera){
   assert.equal(scene,room);assert.equal(camera,view);assert.equal(target.texture.type,THREE.HalfFloatType);
   programs.push(program);properties.set(mesh.material,{currentProgram:program});
   return new Promise(resolve=>{finish=resolve;});
  }};
 const prepared=createVHS(renderer).prepareWorld(room,view);
 assert.equal(target,previous);assert.deepEqual(reflected,[]);
 finish();await prepared;
 assert.deepEqual(reflected,['room']);
 mesh.material.dispose();mesh.geometry.dispose();
});
test('screen picking is independent of DPR, simulated viewport scale and translation, uses last rendered camera',()=>{
 const camera=new THREE.PerspectiveCamera(55,375/628,.1,1000);camera.position.set(3,5,12);camera.lookAt(0,2,0);camera.updateMatrixWorld(true);
 const frame={matrixWorld:camera.matrixWorld.clone(),projectionMatrixInverse:camera.projectionMatrixInverse.clone(),time:2.6,dizzy:0,intensity:1};
 const rect={left:50,top:80,width:375*.8,height:628*.8},u=.73,v=.28,event={clientX:rect.left+u*rect.width,clientY:rect.top+(1-v)*rect.height};
 const first=paintScreenRay(event,rect,frame);
 camera.position.set(100,80,10);camera.updateMatrixWorld(true);
 const second=paintScreenRay({clientX:u*750,clientY:(1-v)*1256},{left:0,top:0,width:750,height:1256},frame);
 first.direction.forEach((x,i)=>near(x,second.direction[i]));assert.deepEqual(first.origin,[3,5,12]);
 const restored=new THREE.Vector3(...first.origin).addScaledVector(new THREE.Vector3(...first.direction),10).applyMatrix4(frame.matrixWorld.clone().invert()).applyMatrix4(frame.projectionMatrixInverse.clone().invert());
 const wave=Math.sin(v*12+frame.time*2.5)*.0021+Math.sin(v*35+frame.time*4)*.0021+(Math.sin(frame.time*.7+v*3)>=.98?.0005:0);
 near(restored.x,(u+wave)*2-1);near(restored.y,(v+Math.sin(frame.time*13)*.0008)*2-1);
});
test('first touch retains the original hit across delayed gesture recognition and a moving camera',()=>{
 const calls=[],hit={lotId:'wall',wall:'front',u:.2,v:.3},p=Object.assign(Object.create(CityWallPainter.prototype),{active:true,mode3D:false,paintTouches:new Map(),touchCamera:false,touchDrawing:false,canvas:{setPointerCapture(){}},space:{pointer:null},pointer:null,pick:()=>hit,paintDown:(e,c,h)=>calls.push(h),paintMove(){}});
 const event=(x,type)=>({pointerId:1,pointerType:'touch',clientX:x,clientY:30,type,preventDefault(){},stopImmediatePropagation(){}});
 p.touchDown(event(20,'pointerdown'));p.pick=()=>({u:.9,v:.9});p.touchMove(event(30,'pointermove'));assert.equal(calls[0],hit);
});
test('facade ray and visible decal share the same outset at oblique incidence',()=>{
 const lot=CITY_LOTS[0],u=.37,v=.77,point=cityWallPoint(lot,'front',u,v,CITY_PAINT_DECAL_OUTSET),s=Math.sin(lot.yaw),c=Math.cos(lot.yaw);
 const origin=[point[0]+s*2+c*.4,point[1]+.2,point[2]+c*2-s*.4],dir=new THREE.Vector3(...point).sub(new THREE.Vector3(...origin)).normalize().toArray();
 const hit=cityPaintHit(origin,dir,18,{},18,CITY_PAINT_DECAL_OUTSET);assert.ok(hit);assert.equal(hit.lotId,lot.id);assert.equal(hit.wall,'front');near(hit.u,u);near(hit.v,v);
});
