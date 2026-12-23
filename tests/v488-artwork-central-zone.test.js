import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SAFE_ZONE} from '../src/shared/arena.js';
import {addArtwork,insideArtworkNoPlacementZone,ARTWORK_CENTRAL_ZONE_ERROR} from '../src/shared/artwork-library.js';
import {publishArtBomb} from '../src/shared/art-bomb.js';

const fixture=()=>({revision:0,customArtworks:[],artworks:{},artworkLayout:{}});
const profile={admin:true,name:'Artist'},actor={key:'tester',name:'Artist'};
const body=position=>({artwork:{position,title:'Exhibit'},verifiedArtMedia:{id:'media',type:'image/png'},size:1});
test('Both artwork creation paths reject the central circle and leave existing artworks untouched',()=>{
 for(const place of [addArtwork,publishArtBomb]){
  const world=fixture();
  const inside=body([SAFE_ZONE.radius-.01,10,0]);
  assert.deepEqual(place(world,profile,actor,inside,1),{error:ARTWORK_CENTRAL_ZONE_ERROR});
  assert.deepEqual(world,fixture());
  assert.ok(place(world,profile,actor,body([SAFE_ZONE.radius+.01,0,0]),1).artwork);
 }
 assert.equal(insideArtworkNoPlacementZone(undefined),false);
 assert.equal(insideArtworkNoPlacementZone([Infinity,0,0]),false);
});

test('Art editor rejects horizontal relocation into the circle but permits metadata edits to existing art',async()=>{
 const {setArtworkLayout}=await import('../src/shared/temple-rules.js');
 for(const admin of [false,true]){
  const id='bomb-existing',position=[0,2,0];
  const layout={position,rotation:[0,0,0],scale:[1,1,1],revision:1};
  const world={revision:1,customArtworks:[{id,owner:actor.key,position,bomb:true,title:'Original'}],artworks:{[id]:{availableAt:0,holder:null}},artworkLayout:{[id]:layout}};
  const save=position=>setArtworkLayout(world,{...profile,admin,hp:100,deadUntil:0},{platformId:id,expectedRevision:1,layout:{...layout,position,title:'Updated'}},20,{...actor,role:'fighter'});
  assert.deepEqual(save([1,2,1]),{error:ARTWORK_CENTRAL_ZONE_ERROR});
  assert.equal(world.artworkLayout[id].revision,1);
  assert.equal(save(position).artworkLayout.title,'Updated');
 }
});
