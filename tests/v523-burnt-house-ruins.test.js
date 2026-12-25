import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {stuffBatch, seededParts, poseHome, ruinedHouseTint} from '../src/stuff-house.js';
import {stuffPlan} from '../src/shared/arena.js';
import {recordRuin,pendingRuins,readRuin} from '../src/shared/ruin-record.js';
import {RuinView} from '../src/ruin-view.js';
import {PLAYER_RUIN_BAY,houseTileTexture,playerRuinTexture,stuffMaterial} from '../src/build-style.js';
const house=y=>({kind:'house',stuff:true,id:'fixture',seed:777,position:[70,y,0],rotation:0,hp:220,maxHp:220});
const pixel=(mesh,index)=>Array.from(mesh.instanceColor.array.slice(index*3,index*3+3));
const close=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1e-6);

test('final lower and raised remnants have identical live/archive burnt tones on every surviving part',()=>{
 for(const y of [0,7.2]){
  const s=house(y),w={};recordRuin(w,s);
  const bytes=pendingRuins(w)[0],view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),record=readRuin(view,0,0);
  const live=stuffBatch([s],()=>0),lot=live.userData.homes.get(s.id);lot.mesh=live;lot.ordinal=0;
  const pristine=live.instanceMatrix.array.slice(),colors=live.instanceColor.array.slice(),geometryAttrs=Object.keys(live.geometry.attributes),bay=live.geometry.getAttribute('bay'),pristineBay=bay.array.slice(),bayVersion=bay.version;
  live.userData.pristineMatrices=Array.from({length:live.count},(_,i)=>{const m=new T.Matrix4();live.getMatrixAt(i,m);return m;});
  live.userData.baseMatrices=live.userData.pristineMatrices.map(m=>m.clone());
  poseHome(lot,0);assert.deepEqual(live.instanceMatrix.array,pristine);assert.deepEqual(live.instanceColor.array,colors);
  const before=live.instanceColor.version;
  poseHome(lot,9);assert.equal(live.instanceColor.version,before);assert.deepEqual(live.instanceColor.array,colors);assert.equal(bay.version,bayVersion);assert.deepEqual(bay.array,pristineBay);
  poseHome(lot,10);assert.equal(live.instanceColor.version,before+1);assert.equal(bay.version,bayVersion+1);assert.ok(bay.array.every(x=>x===PLAYER_RUIN_BAY));
  const finalVersion=live.instanceColor.version,finalMatrix=live.instanceMatrix.array.slice();
  poseHome(lot,10);assert.equal(live.instanceColor.version,finalVersion);assert.equal(bay.version,bayVersion+1);assert.deepEqual(live.instanceMatrix.array,finalMatrix);
  const scene=new T.Scene(),ruins=new RuinView(scene);ruins.append(view);
  assert.equal(scene.children.length,1);const archived=scene.children[0];
  assert.equal(archived.isInstancedMesh,true);assert.deepEqual(Object.keys(live.geometry.attributes),geometryAttrs);assert.deepEqual(Object.keys(archived.geometry.attributes),geometryAttrs);assert.ok(archived.geometry.attributes.bay.array.every(x=>x===PLAYER_RUIN_BAY));assert.equal(live.material.map,archived.material.map);
  const visible=live.userData.parts.map((p,i)=>({p,i})).filter(({p})=>p.keep&(1<<record.form));
  assert.equal(archived.count,visible.length);
  for(let j=0;j<visible.length;j++){
   const {p,i}=visible[j],actual=pixel(live,i),old=Array.from(colors.slice(i*3,i*3+3));
   assert.ok(close(actual,pixel(archived,j)),'same archived and live soot tint');
   assert.ok(actual.reduce((a,b)=>a+b)<old.reduce((a,b)=>a+b),'final fragment is darker than pristine');
   const expected=ruinedHouseTint(new T.Color(),p).toArray();
   assert.ok(close(actual,expected));
  }
  poseHome(lot,0);assert.deepEqual(live.instanceColor.array,colors,'revert restores authored intact colors');assert.deepEqual(bay.array,pristineBay,'revert restores exact intact surface slots');assert.equal(bay.version,bayVersion+2);
 }
});
test('all four fracture variants keep their original authored geometry and deterministic color treatment',()=>{
 const tint=new T.Color();
 for(let form=0;form<4;form++)for(const seed of [0,1,11,777,99999]){
  const parts=seededParts({...house(0),seed,ruin:true,form},stuffPlan(seed));
  assert.ok(parts.length>0);
  const original=JSON.stringify(parts),a=parts.map(p=>ruinedHouseTint(tint,p).toArray());
  const b=parts.map(p=>ruinedHouseTint(tint,p).toArray());
  assert.deepEqual(a,b);assert.equal(JSON.stringify(parts),original);
 }
});

test('one pre-baked shared 128px distressed surface, existing atlas and material routes unchanged for intact houses',()=>{
 const surface=playerRuinTexture(),original=houseTileTexture(),a=stuffMaterial(),b=stuffMaterial();
 assert.equal(surface,playerRuinTexture());assert.equal(a.map,original);assert.equal(b.map,original);
 assert.notEqual(surface,original);assert.equal(surface.image.width,128);assert.equal(surface.image.height,128);assert.equal(surface.image.data.length,128*128*4);
 assert.equal(surface.generateMipmaps,true);assert.equal(surface.wrapS,T.RepeatWrapping);assert.equal(surface.wrapT,T.RepeatWrapping);
 const values=[];for(let i=0;i<surface.image.data.length;i+=4){const [r,g,b,a]=surface.image.data.subarray(i,i+4);assert.ok(r>=g&&g>=b);assert.equal(a,255);values.push(r);}
 values.sort((a,b)=>a-b);assert.ok(values[14745]-values[1638]>70,'strong irregular dirt/soot patches rather than flat grey');
 const compile=material=>{const shader={uniforms:{},vertexShader:'#include <uv_vertex>',fragmentShader:'#include <map_fragment>\n#include <lights_fragment_begin>\n#include <lights_fragment_end>'};material.onBeforeCompile(shader);return shader;};
 const sa=compile(a),sb=compile(b);assert.equal(sa.uniforms.uPlayerRuin.value,surface);assert.equal(sb.uniforms.uPlayerRuin.value,surface);
 assert.match(sa.vertexShader,/bay> -1\. && bay<0\./);assert.match(sa.fragmentShader,/if\(vStuffTone>=4\.\)\{diffuseColor\.rgb\*=texture2D\(uPlayerRuin,vMapUv\)\.rgb;\}else/);
 assert.match(sa.fragmentShader,/vStuffTone<0\.\?texel\.b:vStuffTone>2\.\?texel\.g:texel\.r/);assert.match(sa.fragmentShader,/if\(vStuffTone!=0\.&&vStuffTone<4\.\)/);
});
