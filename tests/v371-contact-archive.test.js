import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {houseVisualContact} from '../src/shared/temple-rules.js';
import {CITY_LOTS} from '../src/shared/city-layout.js';
import {recordRuin,pendingRuins} from '../src/shared/ruin-record.js';
import {stuffBatch,syncHomeTiers,poseHome} from '../src/stuff-house.js';
import {updateStructureInstanceBases} from '../src/structure-instance-visuals.js';
import {RuinView} from '../src/ruin-view.js';
import {actionFeedback} from '../src/action-feedback.js';

const house=seed=>({id:'placed',kind:'house',stuff:true,seed,position:[35,0,2],rotation:.25,hp:220,maxHp:220});

test('surface feedback follows travel, finds either type of house and writes no game state',()=>{
 const home=house(4),world={structures:[home]},saved=structuredClone(world);
 const visual={origin:[29,1,2],direction:[1,0,0],range:10,radius:.1,flightMs:250};
 const contact=houseVisualContact(world,visual);
 assert.equal(contact.structureId,home.id);assert.ok(contact.at>0&&contact.at<150);
 assert.equal(houseVisualContact(world,{...visual,direction:[-1,0,0]}),null);
 assert.deepEqual(world,saved);
 const lot=CITY_LOTS[0];
 const city=houseVisualContact({}, {...visual,origin:[lot.x,1,lot.z]});
 assert.equal(city.cityLotIndex,lot.index);
});

function visible(mesh){
 const out=[],m=new THREE.Matrix4(),c=new THREE.Color();
 for(let i=0;i<mesh.count;i++){
  mesh.getMatrixAt(i,m);mesh.getColorAt(i,c);
  if(m.elements[5])out.push([...m.elements,...c.toArray()].map(v=>Math.round(v*10000)));
 }
 return out;
}
test('all four terminal poses retain exactly the same original components, matrices and colours across GGR1 handoff',()=>{
 for(const seed of [0,20,24,981]){
  const forms=new Set();
  for(let ordinal=0;ordinal<4;ordinal++){
   const row=house(seed),mesh=stuffBatch([row],()=>0);
   updateStructureInstanceBases(mesh,()=>0);syncHomeTiers(mesh);
   const lot=mesh.userData.homes.get(row.id);lot.ordinal=ordinal;
   row.hp=0;updateStructureInstanceBases(mesh,()=>0);
   for(let n=1;n<=40;n++){
    poseHome(lot,n/4);assert.ok(visible(mesh).length>=1);
   }
   const world={},scene=new THREE.Scene(),archive=new RuinView(scene);
   recordRuin(world,row);archive.count=ordinal;
   archive.append(new DataView(pendingRuins(world)[0].buffer));
   const last=visible(mesh);forms.add(JSON.stringify(last));
   assert.deepEqual(visible(scene.children[0]),last);
   assert.equal(scene.children[0].material.customProgramCacheKey(),mesh.material.customProgramCacheKey());
  }
  assert.equal(forms.size,4);
 }
});

test('archive page arriving before the last frame defers its handoff',async t=>{
 const world={},motion={home:{ordinal:0},target:10};recordRuin(world,house(24));
 const arena={outerCity:{collapseAnimations:new Map([['placed',motion]])},stuffMesh:{},syncStructures(){this.synced=true;}};
 const view=new RuinView(new THREE.Scene(),arena);
 t.mock.method(globalThis,'fetch',async()=>new Response(pendingRuins(world)[0]));
 view.sync({base:'https://example.invalid'},1);
 await new Promise(r=>setImmediate(r));
 assert.equal(view.count,0);assert.equal(view.scene.children.length,0);
 motion.settled();await new Promise(r=>setImmediate(r));
 assert.equal(view.count,1);assert.ok(arena.synced);
});

test('save and place display distinct busy and confirmed states and reset after failure',()=>{
 for(const place of [true,false]){
  const b={textContent:'original',dataset:{},setAttribute(){},removeAttribute(){}};
  const confirm=actionFeedback(b,null,place);assert.equal(b.dataset.commit,'busy');
  confirm(true);assert.equal(b.dataset.commit,'done');assert.ok(b.textContent.startsWith('✓'));
  actionFeedback(b,null,place)(false);assert.equal(b.textContent,'original');assert.equal(b.dataset.commit,undefined);
 }
});
