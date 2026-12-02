import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {DecalPaintRaster} from '../src/paint-texture-source.js';
import {CityWallPaint} from '../src/city-wall-paint.js';
import {DiscPaintView} from '../src/disc-paint-view.js';
import {CITY_LOTS} from '../src/shared/city-layout.js';
import {residencyView} from '../src/render-residency.js';

test('V225 shared raster preserves flipped RGBA, survives failed readback, releases and replays',()=>{
 const old=globalThis.document;let creations=0,fail=false;
 globalThis.document={createElement(){creations++;const c={width:0,height:0};const ctx={canvas:c,clearRect(){},getImageData(){if(fail)throw Error('lost');return {data:new Uint8ClampedArray([1,2,3,255,4,5,6,0,7,8,9,128,10,11,12,255])};}};c.getContext=()=>ctx;return c;}};
 try{
  const a=new DecalPaintRaster(THREE,2,2),b=new DecalPaintRaster(THREE,2);
  assert.equal(a.texture.minFilter,THREE.LinearMipmapLinearFilter);
  assert.equal(a.texture.anisotropy,2);assert.equal(a.texture.generateMipmaps,true);
  assert.equal(a.render(()=>{},0),true);assert.equal(b.render(()=>{},0),true);assert.equal(creations,1);
  const expected=[7,8,9,128,10,11,12,255,1,2,3,255,4,5,6,0];
  assert.deepEqual([...a.texture.image.data],expected);assert.deepEqual([...b.texture.image.data],expected);
  a.invalidate();fail=true;const version=a.texture.version;assert.equal(a.render(()=>{},10),true);
  assert.equal(a.dirty,true);assert.equal(a.texture.version,version);assert.deepEqual([...a.texture.image.data],expected);
  fail=false;assert.equal(a.render(()=>{},100),true);assert.equal(creations,1);a.render(()=>{},260);assert.equal(creations,2);assert.equal(a.dirty,false);
  a.release();assert.equal(a.texture.image.data,null);assert.equal(a.ready,false);assert.equal(a.render(()=>{},261),true);assert.deepEqual([...a.texture.image.data],expected);
  a.release();b.release();
 }finally{globalThis.document=old;}
});

test('V225 archived wall and disc decals recover on visibility without new server revisions',()=>{
 const old=globalThis.document;let available=false,draws=0,canvases=0;
 globalThis.document={createElement(){canvases++;const c={width:0,height:0};const ctx=new Proxy({canvas:c,clearRect(){},getImageData(){if(!available)throw Error('readback failed');const data=new Uint8ClampedArray(c.width*c.height*4);data[3]=255;return {data};},fill(){draws++;},stroke(){draws++;}},{get(o,k){return o[k]??(()=>{});},set(o,k,v){o[k]=v;return true;}});c.getContext=()=>available?ctx:null;return c;}};
 try{
  const lot=CITY_LOTS[0],root=new THREE.Group(),walls=new CityWallPaint(root,{damage:{}});
  const stroke={id:'one',lotId:lot.id,wall:'front',tool:'brush',color:'#ff0000',size:.2,points:[[.5,.5]]};
  const data={[lot.id]:{front:[stroke]}};walls.sync(data,1);
  const slot=walls.surfaces.get(lot.id+'/front');assert.ok(slot);assert.equal(canvases,0);
  const camera=new THREE.PerspectiveCamera(60,1,.1,100);
  camera.position.set(lot.x,10,lot.z+5);walls.updateResidency(residencyView(camera),0);
  assert.equal(slot.mesh.material.visible,false);assert.equal(slot.raster.dirty,true);
  available=true;walls.updateResidency(residencyView(camera),250);
  assert.equal(slot.mesh.material.visible,true);assert.equal(slot.raster.dirty,false);assert.ok(slot.raster.texture.image.data.some(v=>v));
  const first=draws;walls.sync(data,1);walls.updateResidency(residencyView(camera),251);assert.equal(draws,first);
  camera.position.set(lot.x+1000,10,lot.z+1000);walls.updateResidency(residencyView(camera),300);walls.updateResidency(residencyView(camera),15300);
  assert.equal(slot.raster.texture.image.data,null);assert.equal(slot.mesh.material.visible,false);
  camera.position.set(lot.x,10,lot.z+5);walls.updateResidency(residencyView(camera),15301);
  assert.equal(slot.mesh.material.visible,true);assert.ok(slot.raster.texture.image.data.some(v=>v));assert.ok(draws>first);
  walls.sync({},2);assert.equal(walls.surfaces.size,0);
  const platforms={discs:[{key:'disc',radius:2}],arena:{scene:root}},discs=new DiscPaintView(platforms);
  discs.sync({disc:[{...stroke,lotId:'disc',wall:'top'}]});
  const ds=discs.slots.get('disc');assert.ok(ds);assert.equal(ds.raster.ready,false);
  discs.transform('disc',new THREE.Vector3(lot.x,0,lot.z),2);discs.updateResidency(residencyView(camera),15302);
  assert.equal(ds.mesh.material.visible,true);assert.ok(ds.raster.texture.image.data.some(v=>v));
  discs.sync({});assert.equal(discs.slots.size,0);assert.equal(ds.raster.texture.image.data,null);
 }finally{globalThis.document=old;}
});
