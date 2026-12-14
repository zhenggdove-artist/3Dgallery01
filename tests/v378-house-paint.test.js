import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createInitialWorld,ensureProfile,applyAction,migrateWorld,worldView} from '../src/shared/temple-rules.js';
import {houseBuildY,walkableHouse} from '../src/shared/arena.js';
import {structurePaintLot,cityWallPoint} from '../src/shared/city-layout.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';
import {pickHomeWall} from '../src/house-wall.js';
import {CityWallPaint} from '../src/city-wall-paint.js';
import {CityWallPainter} from '../src/city-wall-painter.js';
globalThis.matchMedia??=()=>({matches:false});
const {TempleArena}=await import('../src/arena-view.js');

const actor={key:'a',name:'A',color:'#ababff',position:[65,0,0],role:'fighter'};
const brush=(lotId,wall)=>({action:'paint-building',stroke:{lotId,wall,tool:'brush',color:'#ffccee',size:.14,points:[[.37,.7],[.6,.72]]}});
function stack(){
 let now=1e8;
 const world=createInitialWorld(now);
 ensureProfile(world,actor.key,actor.name,actor.color,now).wallet=1000;
 const act=(body,who=actor,w=world)=>applyAction(w,who,body,{now:now+=5000,actors:[]});
 function build(seed){
  const r=act({action:'build',kind:'house',stuff:true,position:[70,houseBuildY(world,70,0),0],seed,rotation:.61});
  assert.ok(r.structure,r.error);return r.structure;
 }
 const lower=build(24),upper=build(0);
 return {world,lower,upper,act};
}
function view(world){
 const a=Object.assign(Object.create(TempleArena.prototype),{world,structureGroup:new THREE.Group(),outerCity:{damage:{}},artworkRenderDefinitions:()=>[]});
 a.outerCity.wallPaint=new CityWallPaint(new THREE.Group(),a.outerCity);
 a.syncStructures();return a;
}
function aim(s,wall,u=.36){
 const lot=structurePaintLot(s,walkableHouse(s)),v=1-.85/lot.height;
 const origin=cityWallPoint(lot,wall,u,v,3),end=cityWallPoint(lot,wall,u,v);
 return {origin,direction:end.map((x,i)=>(x-origin[i])/3)};
}
test('paint-building authorizes live Stuff walls, persists through rejoin and prunes only the retired house',()=>{
 const {world,lower,upper,act}=stack();
 for(const wall of ['front','back','left','right']){
  const r=act(brush(upper.id,wall));assert.ok(r.paintStroke,r.error);
 }
 const eraser=brush(upper.id,'front');eraser.stroke.tool='eraser';
 ensureProfile(world,'b','B',actor.color,1e8);
 assert.match(act(eraser,{...actor,key:'b',name:'B'}).error,/own/);
 assert.ok(act(eraser).paintStroke.eraseOwn);
 assert.ok(act(brush(lower.id,'front')).paintStroke);
 assert.ok(act(brush(lower.id,'top')).error);
 assert.ok(act(brush(upper.id,'front'),{...actor,position:[0,0,0]}).error);
 assert.ok(act(brush(upper.id,'front'),{...actor,position:[70,30,0]}).error);
 assert.ok(act(brush(upper.id,'front'),{...actor,role:'spectator'}).error);
 const rejoined=migrateWorld(JSON.parse(JSON.stringify(world)));
 assert.deepEqual(worldView(rejoined,actor.key).wallPaint,world.wallPaint);
 const snapshot=encodeCombatWorld(world),next=forkCombatWorld(snapshot);
 const removed=act({action:'remove-structure',structureId:lower.id},actor,next);
 assert.ok(removed.structureDestroyed,removed.error);
 assert.equal(next.wallPaintRevision,world.wallPaintRevision+1);
 assert.ok(world.wallPaint[lower.id]);assert.ok(!next.wallPaint[lower.id]);
 assert.deepEqual(next.wallPaint[upper.id],world.wallPaint[upper.id]);
 assert.ok(act(brush(lower.id,'front'),actor,next).error);
 for(const fake of [{kind:'cube'},{stuff:false},{hp:0}]){
  next.structures=[{...lower,...fake}];assert.ok(act(brush(lower.id,'front'),actor,next).error);
 }
});
test('picker and real recessed panel UVs match across rotated stacked houses, legacy kits and all sides',()=>{
 const {world,lower,upper}=stack();
 const legacy={...lower,id:'legacy',seed:undefined,position:[89,0,0]};world.structures.push(legacy);
 const arena=view(world),paint=arena.outerCity.wallPaint;
 assert.equal(paint.surfaces.size,0);
 const picker=Object.assign(Object.create(CityWallPainter.prototype),{arena,controller:()=>({root:{position:new THREE.Vector3(...actor.position)}}),
  canvas:{getBoundingClientRect:()=>({width:800,height:400})},screenRay:e=>e,space:{pickSurface:()=>null}});
 for(const s of [lower,upper,legacy])for(const wall of ['front','back','right','left']){
  const ray=aim(s,wall),hit=picker.pick(ray);
  assert.equal(hit?.lotId,s.id,wall);assert.equal(hit.wall,wall);
  assert.ok(Math.abs(hit.u-.36)<.0001);
  const slot=paint.slot(s.id,wall),caster=new THREE.Raycaster(new THREE.Vector3(...ray.origin),new THREE.Vector3(...ray.direction));
  const [actual]=caster.intersectObject(slot.mesh);
  assert.ok(actual&&Math.abs(actual.distance-hit.distance)<.0001);
  assert.ok(Math.abs(actual.uv.x-hit.u)<.0001&&Math.abs(actual.uv.y+hit.v-1)<.0001);
  if(wall==='front')assert.ok(actual.distance>3.1,'shopfront must be recessed');
 }
 assert.equal(pickHomeWall(paint.homes,[70,14,0],[0,-1,0]),null);
});
test('paint follows panel damage, settlement and instance rebatching without allocating a new raster',()=>{
 const {world,lower,upper,act}=stack();
 const {paintStroke}=act(brush(upper.id,'back'));
 const a=view(world),p=a.outerCity.wallPaint;
 p.sync(world.wallPaint,world.wallPaintRevision,world.structures);
 const slot=p.surfaces.get(upper.id+'/back'),geometry=slot.mesh.geometry;
 assert.equal(slot.strokes[0].id,paintStroke.id);
 const pos=geometry.attributes.position,start=pos.array.slice(),uv=geometry.attributes.uv.array.slice();
 upper.hp=110;a.syncStructures();
 assert.notDeepEqual(pos.array,start);assert.deepEqual(geometry.attributes.uv.array,uv);
 p.resetBuildings();assert.notDeepEqual(pos.array,start);
 const old=slot.lot;
 act({action:'remove-structure',structureId:lower.id});a.syncStructures();
 assert.equal(upper.position[1],0);assert.equal(old.paintWalls.size,0);
 assert.equal(slot.mesh.geometry,geometry);assert.equal(slot.lot.y,0);
 assert.ok(geometry.boundingSphere.center.y<upper.position[1]+slot.lot.height);
 act({action:'remove-structure',structureId:upper.id});a.syncStructures();
 assert.equal(p.surfaces.size,0);assert.equal(slot.lot.paintWalls.size,0);
});
