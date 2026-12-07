import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {ArtworkEditor} from '../src/artwork-editor.js';
import {ARTWORK_LAYOUT_BOUNDS,ARTWORK_MAX_SCALE,APPEARANCE_DEFAULTS} from '../src/shared/artwork-library.js';
import {setArtworkLayout} from '../src/shared/temple-rules.js';

function resizeFixture(position,initialScale,handle,hit,rotation=0){
 const selected=new THREE.Group();
 selected.position.fromArray(position);selected.scale.fromArray(initialScale);selected.rotation.y=rotation;selected.updateMatrixWorld(true);
 const box=new THREE.Box3(new THREE.Vector3(-1.5,-1.5,0),new THREE.Vector3(1.5,1.5,0));
 const context={selected,box,scaleMin:1,mode:'scale',raycast(){},ray:{ray:{intersectPlane:()=>hit.clone().applyMatrix4(selected.matrixWorld)}},status(){},updateFields(){}};
 context.point=ArtworkEditor.prototype.point;
 ArtworkEditor.prototype.beginResize.call(context,{target:{dataset:{handle:String(handle)},setPointerCapture(){}},pointerId:1,preventDefault(){}});
 ArtworkEditor.prototype.resize.call(context,{pointerId:1});
 return selected;
}
function save(root,admin=false){
 const id='fixture',actor={key:'owner',role:'fighter'},profile={admin,hp:100,deadUntil:0};
 const w={customArtworks:[{id,owner:'owner',bomb:true,title:'Artwork',position:[75,3,0]}],artworks:{[id]:{holder:null,availableAt:0}},artworkLayout:{[id]:{position:[75,3,0],rotation:[0,0,0],scale:[1,1,1],appearance:APPEARANCE_DEFAULTS,revision:1}},revision:1};
 const result=setArtworkLayout(w,profile,{platformId:id,expectedRevision:1,layout:{position:root.position.toArray(),rotation:[root.rotation.x,root.rotation.y,root.rotation.z],scale:root.scale.toArray(),appearance:APPEARANCE_DEFAULTS}},100,actor);
 assert.ok(result.artworkLayout,result.error);
 assert.deepEqual(result.artworkLayout.scale,root.scale.toArray());assert.deepEqual(result.artworkLayout.position,root.position.toArray());
}
test('ordinary corner resize keeps opposite handle fixed, persists 5x',()=>{
 const root=resizeFixture([75,10,0],[1,1,1],2,new THREE.Vector3(13.5,13.5,0));
 assert.deepEqual(root.scale.toArray(),[5,5,5]);assert.deepEqual(root.position.toArray(),[81,16,0]);save(root);save(root,true);
});
test('large corner resize at the ceiling remains at 20x and is accepted by authority',()=>{
 const root=resizeFixture([75,59,0],[1,1,1],2,new THREE.Vector3(90,90,0));
 assert.deepEqual(root.scale.toArray(),[ARTWORK_MAX_SCALE,ARTWORK_MAX_SCALE,ARTWORK_MAX_SCALE]);
 assert.equal(root.position.y,ARTWORK_LAYOUT_BOUNDS.maxY);save(root);
});
test('large rotated edge resize at arena boundary remains valid',()=>{
 const root=resizeFixture([248,10,0],[1,1,1],3,new THREE.Vector3(100,0,0),.2);
 assert.equal(root.scale.x,20);assert.ok(Math.hypot(root.position.x,root.position.z)<=ARTWORK_LAYOUT_BOUNDS.radius);save(root);
});
