import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CITY_LOTS,cityBlocked,cityGroundHeight,cityGuardianTraversalHeight} from '../src/shared/city-layout.js';
import {createInitialWorld,moveMonster} from '../src/shared/temple-rules.js';
import {IslandEnemies} from '../src/island-enemies.js';
import {OuterCity} from '../src/outer-city.js';
import {RenderMemoryManager,residencyView} from '../src/render-residency.js';
import {packedRubbleMaterial} from '../src/city-ruins-vfx.js';
const lot=CITY_LOTS[0], point=x=>[lot.x+x*Math.cos(lot.yaw),0,lot.z-x*Math.sin(lot.yaw)];
const damage=Object.fromEntries(CITY_LOTS.map(l=>[l.id,{hp:0,maxHp:240}]));
const radius=.52;
test('owned guardian crosses a real collapsed city footprint with server roof height; intact and damaged walls remain solid',()=>{
 const world=createInitialWorld(100000);world.structures=[];world.cityDamage=damage;
 const from=point(-lot.width/2-2),goal=point(lot.width/2+2);
 const guard={position:from.slice(),bodyRadius:.65,paperBrain:{owner:'p0'}};
 let climbed=false;
 for(let i=0;i<Math.ceil(Math.hypot(goal[0]-from[0],goal[2]-from[2])/.5);i++){
  const distance=Math.hypot(goal[0]-guard.position[0],goal[2]-guard.position[2]);
  if(distance<.001)break;
  assert.ok(moveMonster(world,guard,goal,Math.min(.5,distance)));
  if(guard.position[1])guard.position[1]=cityGroundHeight(guard.position[0],guard.position[2],guard.position[1],damage,radius);
  assert.equal(cityBlocked(guard.position[0],guard.position[2],guard.position[1],damage,radius),false);
  if(guard.position[1]>1)climbed=true;
 }
 assert.ok(climbed);assert.ok(Math.hypot(goal[0]-guard.position[0],goal[2]-guard.position[2])<1e-6);
 for(const hp of [1,120,240]){
  const intact={...damage,[lot.id]:{hp,maxHp:240}};
  assert.equal(cityGuardianTraversalHeight(lot.x,lot.z,0,intact,radius),null);
 }
 assert.ok(cityGuardianTraversalHeight(lot.x,lot.z,0,damage,radius)>0);
 // Ordinary monsters still hit the original solid ruined-house collider.
 assert.equal(cityBlocked(lot.x,lot.z,0,damage,radius),true);
});
test('client guardian pose can cross the ruin edge without waiting for a precise roof-height packet',()=>{
 const root=new THREE.Group(),from=point(-lot.width/2-1),goal=[lot.x,cityGuardianTraversalHeight(lot.x,lot.z,0,damage,radius),lot.z];
 root.position.fromArray(from);
 const enemy={cityDamage:damage},state={position:goal,bodyRadius:.65,paperBrain:{owner:'p0'}};
 for(let i=0;i<60;i++)IslandEnemies.prototype.placeModel.call(enemy,root,state,1/60,1000+i*16);
 assert.ok(Math.hypot(root.position.x-goal[0],root.position.z-goal[2])<.01);
 assert.ok(root.position.y>1);
});
test('severe pressure only advances already GPU-retired distant cold rubble, retains exact seed and cancels on return',()=>{
 const m=new RenderMemoryManager({mobile:true,deferSceneRetirement:true}),camera=new THREE.PerspectiveCamera(55,1,.1,250);
 camera.position.set(0,4,0);camera.lookAt(0,4,-10);
 const c=Object.assign(Object.create(OuterCity.prototype),{chunks:new Map(),preparedChunks:new Map(),preparingChunks:new Map(),chunkBuildQueue:[],root:new THREE.Group(),mobile:true,rubbleMaterial:packedRubbleMaterial(),ambientEnabled:false,visibilityBatches:[],memoryManager:m});
 const far={...lot,z:95,x:0,yaw:0};
 c.createChunks(far,3,false);for(let i=0;i<far.floors+5;i++)c.stepChunkPreparation();
 const effect=c.chunks.get(far.index);assert.ok(effect);const snapshot=()=>{const rows=[];c.chunks.get(far.index).root.traverse(o=>{if(o.geometry)rows.push({position:Array.from(o.geometry.attributes.position.array),index:Array.from(o.geometry.index.array),matrix:o.matrixWorld.toArray()});});return rows;};const expected=snapshot();
 effect.lastVisibleAt=effect.lastGuardAt=performance.now()-12000;
 function observe(severe){m.beginVisibilityPass();const v=residencyView(camera);c.prepareVisibility(camera,v,true,severe);m.rememberVisibilityView(v.matrix);m.endVisibilityPass();}
 observe(true);assert.equal(m.sceneRetirements.get(effect)?.kind,'rubble');assert.equal(m.retireAtPressureBoundary(1000,camera,true),1);
 observe(false);assert.equal(m.sceneRetirements.size,0);
 observe(true);assert.equal(m.sceneRetirements.get(effect)?.kind,'rubbleSeed');
 camera.lookAt(0,1,95);observe(true);assert.equal(m.sceneRetirements.size,0);assert.deepEqual(snapshot(),expected);
 camera.lookAt(0,4,-10);effect.lastVisibleAt=effect.lastGuardAt=performance.now()-12000;effect.gpuReleased=true;
 observe(true);assert.equal(m.retireAtPressureBoundary(1500,camera,true),1);assert.equal(c.chunks.size,0);assert.equal(c.preparingChunks.get(far.index).root,null);
 camera.lookAt(0,1,95);for(let i=0;i<far.floors+5;i++)c.stepChunkPreparation(camera,true);assert.deepEqual(snapshot(),expected);
 c.disposePreparedChunks(c.chunks.get(far.index));c.rubbleMaterial.dispose();
});
