import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {artworkRenderClass,ART_RANGE,ART_SURFACE,ART_LABEL,artworkOccluders,setArtworkOcclusion,restoreArtworkOcclusion,orderArtworkEntry} from '../src/artwork-visibility.js';
import {terrainStyle,setTerrainStyle} from '../src/shared/terrain-style.js';
test('V338 artwork range independent of fog, authorized GM, atomic validation',()=>{const w={environment:{terrain:{fogDistance:180}},revision:1};assert.equal(terrainStyle(w.environment).artworkRenderDistance,60);assert.ok(setTerrainStyle(w,false,{artworkRenderDistance:25}).error);assert.ok(setTerrainStyle(w,true,{artworkRenderDistance:9}).error);assert.equal(w.revision,1);assert.equal(setTerrainStyle(w,true,{artworkRenderDistance:25}).environment.terrain.artworkRenderDistance,25);assert.equal(w.environment.terrain.fogDistance,180);});
test('V338 conservative flat culling preserves root visibility, geometry and edit override',()=>{const root=new T.Group(),mesh=new T.Mesh(new T.PlaneGeometry(3,3),new T.MeshBasicMaterial());root.add(mesh);root.userData.depthParts={front:mesh,back:null,side:null};const camera=new T.PerspectiveCamera(60,1,.1,180);const view={eye:camera.position,frustum:new T.Frustum()};const look=(x,y,z)=>{camera.lookAt(x,y,z);camera.updateMatrixWorld(true);view.frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));};root.position.z=-20;look(0,0,-20);assert.equal(artworkRenderClass(root,view,60),ART_RANGE|ART_SURFACE);look(0,0,20);assert.equal(artworkRenderClass(root,view,60),ART_RANGE);assert.equal(root.visible,true);look(0,0,-20);assert.equal(artworkRenderClass(root,view,10),0);assert.equal(root.visible,true);root.userData.editing=true;assert.equal(artworkRenderClass(root,view,10),ART_RANGE|ART_SURFACE|ART_LABEL);root.userData.editing=false;root.visible=false;assert.equal(artworkRenderClass(root,view,60),0);mesh.geometry.dispose();mesh.material.dispose();});

test('one-time jump occlusion excludes target, off-axis and behind-target works and restores exact material state',()=>{
 const make=(x,z)=>{const r=new T.Group(),m=new T.Mesh(new T.BoxGeometry(2,2,.2),new T.MeshBasicMaterial({opacity:.8}));r.add(m);r.position.set(x,0,z);return r;};
 const target=make(0,-10),blocker=make(0,-4),off=make(4,-4),behind=make(0,-14),artworks=new Map([['target',target],['blocker',blocker],['off',off],['behind',behind]]);
 const hits=artworkOccluders(artworks,'target',new T.Vector3(),new T.Vector3(0,0,-10));
 assert.deepEqual(hits,[blocker]);const originals=new Map(),m=blocker.children[0].material;
 setArtworkOcclusion(hits,.25,originals);assert.equal(m.opacity,.2);assert.equal(m.transparent,true);assert.equal(m.depthWrite,false);
 setArtworkOcclusion(hits,.5,originals);assert.equal(m.opacity,.4);
 assert.equal(target.children[0].material.opacity,.8);
 restoreArtworkOcclusion(originals);assert.equal(m.opacity,.8);assert.equal(m.transparent,false);assert.equal(m.depthWrite,true);assert.equal(originals.size,0);
 for(const root of artworks.values()){root.children[0].geometry.dispose();root.children[0].material.dispose();}
});

test('desktop entry loads nearby artwork first using placed positions without mutating the manifest',()=>{
 const far=Object.freeze({id:'far',position:[100,0,0]});
 const moved=Object.freeze({id:'moved',position:[200,0,0]});
 const peer=Object.freeze({id:'peer',position:[-2,0,0]});
 const unknown=Object.freeze({id:'unknown'});
 const records=Object.freeze([far,moved,peer,unknown]);
 const layouts={moved:{position:[2,0,0]}};
 assert.deepEqual(orderArtworkEntry(records,layouts,{x:0,y:0,z:0}),[moved,peer,far,unknown]);
 assert.deepEqual(records,[far,moved,peer,unknown]);
 assert.equal(orderArtworkEntry(records,layouts,null),records);
});
