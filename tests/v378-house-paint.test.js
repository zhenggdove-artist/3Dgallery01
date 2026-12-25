import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createInitialWorld,ensureProfile,applyAction,migrateWorld,worldView} from '../src/shared/temple-rules.js';
import {houseBuildY,walkableHouse} from '../src/shared/arena.js';
import {CITY_LOTS,cityPaintHit,roofPaintPoint,roofPaintSurface,structureSignPaintHit,structurePaintLot,cityWallPoint} from '../src/shared/city-layout.js';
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
 // The UV fixture visits three different houses, including a legacy kit
 // 24m away from the original server actor. Move the local character to
 // each facade so the geometry test also obeys the authoritative 19m reach.
 let playerPosition=new THREE.Vector3(...actor.position);
 const picker=Object.assign(Object.create(CityWallPainter.prototype),{arena,controller:()=>({root:{position:playerPosition}}),
  canvas:{getBoundingClientRect:()=>({width:800,height:400})},screenRay:e=>e,space:{pickSurface:()=>null}});
 for(const s of [lower,upper,legacy])for(const wall of ['front','back','right','left']){
  const ray=aim(s,wall);
  if(s===legacy&&wall==='front'){
   playerPosition.set(...actor.position);
   assert.equal(picker.pick(ray),null,'nearby camera must not bypass distant character reach');
  }
  playerPosition.set(...ray.origin);playerPosition.y-=1.4;
  const hit=picker.pick(ray);
  assert.equal(hit?.lotId,s.id,wall);assert.equal(hit.wall,wall);
  assert.ok(Math.abs(hit.u-.36)<.0001);
  const slot=paint.slot(s.id,wall),caster=new THREE.Raycaster(new THREE.Vector3(...ray.origin),new THREE.Vector3(...ray.direction));
  const [actual]=caster.intersectObject(slot.mesh);
  assert.ok(actual&&Math.abs(actual.distance-hit.distance)<.0001);
  assert.ok(Math.abs(actual.uv.x-hit.u)<.0001&&Math.abs(actual.uv.y+hit.v-1)<.0001);
  if(wall==='front')assert.ok(actual.distance>3.1,'shopfront must be recessed');
 }
 const top=pickHomeWall(paint.homes,[70,14,0],[0,-1,0]);
 assert.equal(top.wall,'roof');assert.equal(top.lotId,upper.id);
 assert.equal(pickHomeWall(paint.homes,[70,14,0],[0,1,0]),null);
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

test('V380 roof picks the live upper slab, replays on the same UVs and follows its support',()=>{
 const {world,lower,upper,act}=stack(),a=view(world),p=a.outerCity.wallPaint;
 const legacy={...lower,id:'legacy',seed:undefined,position:[89,0,0]};
 world.structures.push(legacy);a.syncStructures();
 for(const s of [upper,legacy]){
  const ref=cityWallPoint(structurePaintLot(s,walkableHouse(s)),'roof',.61,.65,2);
  const hit=pickHomeWall(p.homes,ref,[0,-1,0]);
  assert.equal(hit.lotId,s.id);assert.equal(hit.wall,'roof');
  assert.ok(Math.abs(hit.u-.61)<1e-5&&Math.abs(hit.v-.65)<1e-5);
  const slot=p.slot(s.id,'roof'),caster=new THREE.Raycaster(new THREE.Vector3(...ref),new THREE.Vector3(0,-1,0));
  const [actual]=caster.intersectObject(slot.mesh);
  assert.ok(actual&&Math.abs(actual.distance-hit.distance)<1e-5);
  assert.ok(Math.abs(actual.uv.x-hit.u)<1e-5&&Math.abs(actual.uv.y+hit.v-1)<1e-5);
 }
 const {paintStroke,error}=act(brush(upper.id,'roof'));assert.ok(paintStroke,error);
 const eraser=brush(upper.id,'roof');eraser.stroke.tool='eraser';
 ensureProfile(world,'b','B',actor.color,1e8);
 assert.match(act(eraser,{...actor,key:'b',name:'B'}).error,/own/);
 assert.ok(act(eraser).paintStroke.eraseOwn);
 assert.match(act(brush(upper.id,'roof'),{...actor,position:[0,0,0]}).error,/reach/);
 const copy=migrateWorld(JSON.parse(JSON.stringify(world)));
 p.sync(copy.wallPaint,copy.wallPaintRevision,world.structures);
 const slot=p.surfaces.get(upper.id+'/roof'),g=slot.mesh.geometry,start=g.attributes.position.array.slice();
 assert.equal(slot.strokes[0].id,paintStroke.id);
 upper.hp=110;a.syncStructures();assert.notDeepEqual(start,g.attributes.position.array);
 act({action:'remove-structure',structureId:lower.id});a.syncStructures();
 assert.equal(slot.mesh.geometry,g);assert.equal(slot.lot.y,0);
 act({action:'remove-structure',structureId:upper.id});a.syncStructures();
 assert.equal(p.surfaces.size,0);assert.ok(!world.wallPaint[upper.id]);
});
test('V380 district deck follows actual collapse triangles, including exposed foundation and reset',()=>{
 const lot=CITY_LOTS[0],city={damage:{},partsHidden:new Set(),renderedTiers:new Map()},p=new CityWallPaint(new THREE.Group(),city);
 const slot=p.slot(lot.id,'roof'),g=slot.mesh.geometry,start=g.attributes.position.array.slice();
 for(const tier of [0,5,8]){
  city.damage[lot.id]={hp:100-tier*10,maxHp:100,parts:{'sheets-roof':tier===8?0:1}};
  if(tier===8)city.partsHidden.add(lot.index+':sheets-roof');
  city.renderedTiers.set(lot.index,tier);p.deformTier(lot.index,tier);
  const ref=roofPaintPoint(roofPaintSurface(lot,tier,tier===8),.46,.61);
  const origin=[ref[0],ref[1]+1,ref[2]],hit=cityPaintHit(origin,[0,-1,0],18,city.damage);
  assert.equal(hit?.wall,'roof');assert.equal(hit.lotId,lot.id);
  assert.ok(Math.abs(hit.u-.46)<1e-5&&Math.abs(hit.v-.61)<1e-5);
  const [actual]=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(0,-1,0)).intersectObject(slot.mesh);
  assert.ok(actual&&Math.abs(actual.distance-hit.distance)<.0001&&Math.abs(actual.uv.y+hit.v-1)<.0001);
 }
 p.resetBuildings();assert.deepEqual(g.attributes.position.array,start);
 const {act}=stack(),point=cityWallPoint(lot,'roof',.5,.5);
 const result=act(brush(lot.id,'roof'),{...actor,position:point});
 assert.ok(result.paintStroke,result.error);
});
test('V380 GM deck and original sloped house roof use the same hit and mesh projection',()=>{
 for(const gmHouse of [true,false]){
  const s={id:'custom',kind:'house',gmHouse,rotation:.6,variant:2,house:{width:5,height:4,depth:6,floors:1,windows:1,signs:0},position:[60,3,0],hp:220};
  const lot=structurePaintLot(s),origin=cityWallPoint(lot,'roof',.35,.52,2);
  const hit=structureSignPaintHit([s],origin,[0,-1,0]);
  assert.equal(hit?.wall,'roof');assert.ok(Math.abs(hit.distance-2)<1e-6);
  const paint=new CityWallPaint(new THREE.Group(),{damage:{}});
  paint.structures=[s];const slot=paint.slot(s.id,'roof');
  const [actual]=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(0,-1,0)).intersectObject(slot.mesh);
  assert.ok(actual&&Math.abs(actual.distance-hit.distance)<.0001);
  const {world,act}=stack();world.structures.push(s);
  const result=act(brush(s.id,'roof'),{...actor,position:origin});assert.ok(result.paintStroke,result.error);
 }
});
