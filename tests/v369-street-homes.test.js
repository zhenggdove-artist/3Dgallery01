import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {canPlaceStuff,createInitialWorld,applyAction,ensureProfile} from '../src/shared/temple-rules.js';
import {CITY_LOTS,cityDamageTier,cityRoofHeightAtHp} from '../src/shared/city-layout.js';
import {PLATFORMS,gmHouseBlocked,stuffPlan,stuffHeight} from '../src/shared/arena.js';
import {OuterCity} from '../src/outer-city.js';
globalThis.matchMedia??=()=>({matches:false});
const {TempleArena}=await import('../src/arena-view.js');

test('House zones follow rotated walls, occupied exhibits and the central garden only',()=>{
 const w={structures:[],customArtworks:[],artworkLayout:{},removedArtworkIds:PLATFORMS.map(a=>a.id)};
 const can=(x,z=0,yaw=0)=>canPlaceStuff(w,[x-5,0,z],[x,0,z],'house',[{role:'fighter',position:[x,0,z]}],20,yaw);
 assert.equal(can(0),false);assert.equal(can(11.8),false);assert.ok(can(11.8,0,Math.PI/2));
 assert.ok(can(12.1));assert.ok(can(243));assert.equal(can(245),false);
 const lot=CITY_LOTS[0];assert.ok(can(lot.x,lot.z));
 w.structures.push({position:[70,0,0],kind:'house'});assert.ok(can(70));
 const a=PLATFORMS[1],x=a.artPosition[0],z=a.artPosition[2];
 assert.ok(can(x,z));w.removedArtworkIds=w.removedArtworkIds.filter(id=>id!==a.id);
 assert.equal(can(x,z),false);w.artworkLayout[a.id]={position:[75,8,9],scale:[1,1,1]};
 assert.ok(can(x,z));assert.equal(can(75,9),false);
 w.customArtworks.push({id:'new',position:[61,1,0]});assert.equal(can(61),false);
 w.artworkLayout.new={position:[55,1,0],scale:[2,2,2]};
 assert.ok(can(62));assert.equal(can(60.6),false);assert.ok(can(60.6,0,Math.PI/2));
});
test('The real build action permits overlap and an occupant can walk out',()=>{
 const now=1e8,w=createInitialWorld(now),actor={key:'p',name:'P',position:[65,0,0],role:'fighter',color:'#555555'};
 const p=ensureProfile(w,'p','P',actor.color,now);p.wallet=1000;
 const build=()=>applyAction(w,actor,{action:'build',stuff:true,kind:'house',position:[70,0,0],rotation:0,seed:20},{now,actors:[{role:'fighter',position:[70,0,0]}]});
 assert.ok(build().structure);assert.ok(build().structure);assert.equal(p.wallet,520);
 assert.ok(gmHouseBlocked(w.structures,70,0,0,.35,64,0));
 assert.equal(gmHouseBlocked(w.structures,71,0,0,.35,70,0),false);
 w.customArtworks=[{id:'saved',position:[70,2,0]}];
 assert.ok(build().error);assert.equal(p.wallet,520);
});
test('One street clock drives 10 tiers in place including the last blow without a shell',()=>{
 const a=Object.create(TempleArena.prototype),city=Object.create(OuterCity.prototype),steps=[];
 Object.assign(city,{collapseAnimations:new Map(),shakes:new Map(),renderedTiers:new Map(),lots:[],damage:{},flashes:[],scrapBatches:[],debris:[],
  expirePredictedContacts(){},queueNearbyBasis(){},impactPlumes:{update(){},spawn(){}},splinters:{burst(l,t){steps.push(t)},update(){}},
  processEjections(){return true},pruneDeformationBasis(){}});
 const tick=()=>city.update(1,.25,{});
 const home={id:'h',stuff:true,kind:'house',seed:24,position:[70,0,0],rotation:.23,hp:220,maxHp:220};
 Object.assign(a,{world:{structures:[home],ruinCount:0},outerCity:city,structureGroup:new T.Group(),destroyedEffects:new Set()});
 a.syncStructures();const mesh=a.stuffMesh,initial=mesh.instanceMatrix.array.slice();
 home.hp=110;a.syncStructures();assert.equal(city.collapseAnimations.size,1);
 for(let j=0;j<5;j++)tick();
 assert.equal(a.stuffMesh,mesh);assert.deepEqual(steps,[1,2,3,4,5]);assert.notDeepEqual(mesh.instanceMatrix.array,initial);
 assert.equal(stuffHeight(home)+.13,cityRoofHeightAtHp(stuffPlan(24),110,220));
 const half=mesh.instanceMatrix.array.slice();home.hp=109;a.syncStructures();
 assert.equal(cityDamageTier(109,220),5);assert.deepEqual(mesh.instanceMatrix.array,half);
 a.showStructureBreak({...home,ruined:true});a.world.structures=[];a.world.ruinCount++;a.syncStructures();
 for(let j=0;j<5;j++)tick();
 assert.deepEqual(steps,[1,2,3,4,5,6,7,8,9,10]);assert.equal(city.collapseAnimations.size,0);
 assert.equal(a.stuffMesh,mesh);assert.equal(a.structureGroup.children.length,1);
 assert.equal(mesh.instanceMatrix.array.every(Number.isFinite),true);
 assert.ok(mesh.instanceMatrix.array[0]>0,'footing stays visible through the final frame');a.syncStructures();assert.equal(a.structureGroup.children.length,0);
});
