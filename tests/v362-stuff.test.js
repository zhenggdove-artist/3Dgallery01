import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createInitialWorld,ensureProfile,applyAction,canPlaceStuff} from '../src/shared/temple-rules.js';
import {CITY_LOTS} from '../src/shared/city-layout.js';
import {GrassField,grassPositions,MEADOW_COUNTS} from '../src/grass-field.js';
import {batchGeometry} from '../src/outer-city.js';
import {houseTileTexture} from '../src/build-style.js';
globalThis.matchMedia??=()=>({matches:false});
const {TempleArena}=await import('../src/arena-view.js');
const now=1e8,actor={key:'p',name:'P',color:'#ffffff',position:[65,0,0],role:'fighter'};
for(const [kind,hp,cost] of [['house',220,240],['cube',140,80]])test('Stuff '+kind+' respects guards, charges once and can break',()=>{
 const w=createInitialWorld(now),p=ensureProfile(w,'p','P',actor.color,now);
 p.wallet=cost;
 const action={action:'build',kind,position:[70,0,0],stuff:true,rotation:0};
 const put=(extra={},actors=[])=>applyAction(w,actor,{...action,...extra},{now,actors});
 for(const bad of [{position:[0,0,0]},{position:[70,1,0]},{position:[200,0,0]},{surface:'untrusted'},{rotation:Infinity}]){
  assert.ok(put(bad).error);
 }
 assert.equal(canPlaceStuff(w,actor.position,action.position,kind,[{position:action.position,role:'fighter'}],0),kind==='house');
 assert.ok(applyAction(w,{...actor,role:'spectator'},action,{now}).error);
 assert.equal(p.wallet,cost);
 const made=put();assert.ok(made.structure,made.error);assert.equal(p.wallet,0);
 const s=made.structure;assert.equal(s.hp,hp);assert.equal(s.variant,0);
 assert.ok(put().error);
 let broken;
 for(let i=1;i<=30&&!broken;i++){
  const hit=applyAction(w,actor,{action:'destroy',structureId:s.id},{now:now+i*5000});
  assert.ok(hit.structureHit,hit.error);broken=hit.structureDestroyed;
 }
 assert.ok(broken);assert.ok(!w.structures.includes(s));assert.ok(put().error);
 const lot=CITY_LOTS[0],pos=[lot.x,0,lot.z];
 assert.equal(canPlaceStuff(w,[lot.x+6,0,lot.z],pos,kind),kind==='house');
});
test('City inserts share the original tile, with no new vertices or paint surfaces',()=>{
 const t=houseTileTexture();assert.equal(t.image.data.byteLength,512*256*4);
 const mesh=batchGeometry(CITY_LOTS,true,true),g=mesh.geometry,flags=g.getAttribute('cityTileEnabled');
 const lots=new Set();
 for(let i=0;i<flags.count;i++)if(flags.getX(i)===2)lots.add(g.attributes.cityLotId.getX(i));
 assert.equal(lots.size,CITY_LOTS.length);assert.equal(g.groups.length,0);
 g.dispose();mesh.material.dispose();
});
test('Twelve mixed Stuff objects share one draw and release it on removal',()=>{
 const arena=Object.create(TempleArena.prototype);arena.structureGroup=new T.Group();
 arena.world=createInitialWorld(now);arena.syncStructures();const n=arena.structureGroup.children.length;
 const retained=arena.structureGroup.children.slice(),seed=arena.world.structures.slice();
 for(let i=0;i<12;i++)arena.world.structures.push({stuff:true,kind:i%2?'cube':'house',id:'new'+i,rotation:0,position:[70,0,i*9],hp:i%2?140:220});
 arena.syncStructures();assert.equal(arena.structureGroup.children.length,n+1);
 assert.ok(retained.every(m=>m.parent===arena.structureGroup));
 const mesh=arena.structureGroup.children.at(-1);
 assert.equal(new Set(mesh.userData.records.map(s=>s.id)).size,12);
 assert.ok(mesh.count>12&&mesh.count<320);
 const hp=arena.world.structures.find(s=>s.id==='new0');
 const intact=mesh.instanceMatrix.array.slice(),matrix=new T.Matrix4();let lost=0;
 for(const fraction of [.16,.38,.6,.8]){
  hp.hp=220*(1-fraction);arena.syncStructures();
  assert.equal(arena.structureGroup.children.at(-1),mesh);
  let gone=0;
  mesh.userData.records.forEach((r,i)=>{
   mesh.getMatrixAt(i,matrix);
   if(r.id==='new0'){if(!matrix.determinant())gone++;}
   else assert.deepEqual(mesh.instanceMatrix.array.slice(i*16,i*16+16),intact.slice(i*16,i*16+16));
  });
  assert.ok(gone>lost);lost=gone;
 }
 hp.hp=220;arena.syncStructures();assert.deepEqual(mesh.instanceMatrix.array,intact);
 arena.scene=new T.Scene();arena.collapsingShells=[];arena.startStructureCollapse(hp);
 assert.ok(arena.collapsingShells[0].children[0].isInstancedMesh);
 arena.world.structures=seed;arena.syncStructures();assert.equal(arena.structureGroup.children.length,n);
});
test('One-metre cells with no roots decline at equal inner meadow budgets',()=>{
 for(const n of [MEADOW_COUNTS.mobile,MEADOW_COUNTS.desktop]){
  function holes(stratified){
   const {points}=grassPositions(n,17331,11,90,stratified),cells=new Set();
   for(let i=0;i<points.length;i+=2)cells.add(Math.floor(points[i])*256+Math.floor(points[i+1]));
   let empty=0,total=0;
   for(let x=-89;x<=89;x++)for(let z=-89;z<=89;z++){
    const r=Math.hypot(x+.5,z+.5);if(r<12||r>89)continue;
    total++;if(!cells.has(x*256+z))empty++;
   }
   return {empty,total};
  }
  const before=holes(false),after=holes(true);
  console.log('meadow',n,before,after);assert.ok(after.empty<before.empty*.65);
 }
});

test('Dense ground uses one draw, preserves both layers and separate medium quality settings',()=>{
 const scene=new T.Scene(),field=new GrassField(scene,{mobile:true,denseGroundCover:true});
 try{
  const {canopy}=field,g=canopy.geometry;
  assert.equal(g.index.count,3*(128+384));
  assert.equal(g.attributes.position.count,130+386);
  assert.deepEqual(Object.keys(g.attributes),['position']);
  assert.equal(g.attributes.position.getZ(0),0);
  assert.ok(Math.abs(g.attributes.position.getZ(130)-.001)<1e-8);
  field.setSceneQuality({innerGrass:true,outerGrass:false,flowers:false});
  canopy.onBeforeRender();
  const u=canopy.material.uniforms;
  assert.equal(u.uGroundCoverBias.value,field.groundCoverBias);
  assert.equal(u.uOuterCover.value.x,field.originalGroundCoverBias);
 }finally{field.dispose();}
 assert.equal(scene.children.length,0);
});
