import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {bindGmCursorToggle} from '../src/gm-mobile-preview.js';
import {ArtworkThrow} from '../src/artwork-throw.js';
import {DisplayPlatforms,originalDiscMaterial,mapDiscAtlas,discBakeSurface,gradeDiscAtlas} from '../src/display-platforms.js';

function setup(){
 const state={holder:'p',availableAt:0,throwEvent:null},scene=new THREE.Scene();
 const arena={world:{artworks:{art1:state}},groundHeight:()=>0};
 const effects=[],sounds=[];let finish;
 const wait=new Promise(resolve=>{finish=resolve;});
 const thrower=new ArtworkThrow({scene,arena,holderKey:()=> 'p',
  controller:()=>({root:{position:new THREE.Vector3()},aimDirection:()=>[1,0,0]}),
  send:()=>wait,bursts:{play:(position,id)=>effects.push({position,id})},audio:{play:id=>sounds.push(id)}});
 thrower.begin();const release=thrower.release(),local=arena.localArtworkFlights.get('art1');
 return {state,arena,thrower,local,effects,sounds,finish,release};
}
for(const early of [true,false])test('one local landing burst with '+(early?'early':'late')+' server acknowledgement',async t=>{
 const x=setup(),{event,landing}=x.local,at=event.time+landing.time*1000;
 const server={...event,id:'server-event',time:event.time+700};
 let now=at-1;t.mock.method(Date,'now',()=>now);
 if(early)x.thrower.queue(server);
 x.thrower.update();assert.equal(x.effects.length,0);
 now=at+1;x.thrower.update();assert.deepEqual(x.effects.map(e=>e.position),[landing.position]);assert.deepEqual(x.sounds,['explosion']);
 x.thrower.queue(server);x.finish({throwEvent:server});await x.release;
 now=at+1000;x.thrower.update();assert.equal(x.effects.length,1);assert.equal(x.thrower.pending.size,0);assert.equal(x.thrower.localBursts.size,0);
});
test('rejection before landing cancels the pending local burst',async t=>{
 const x=setup();x.finish(null);await x.release;
 t.mock.method(Date,'now',()=>x.local.event.time+x.local.landing.time*1000+1);
 x.thrower.update();assert.equal(x.effects.length,0);assert.equal(x.thrower.pending.size,0);assert.equal(x.thrower.localBursts.size,0);assert.equal(x.state.holder,'p');
});
test('remote throw still plays once at its own landing',t=>{
 const x=setup(),event={...x.local.event,id:'remote-event',platformId:'art2',owner:'other'};
 x.thrower.queue(event);x.thrower.queue(event);
 let now=event.time+x.local.landing.time*1000+1;t.mock.method(Date,'now',()=>now);
 x.thrower.update();assert.equal(x.effects.filter(e=>e.id==='remote-event').length,1);
 x.thrower.update();assert.equal(x.effects.filter(e=>e.id==='remote-event').length,1);x.finish(null);
});
test('disc bake retains exact original PBR fallback and cone material',()=>{
 const p=new DisplayPlatforms({scene:new THREE.Scene()});
 const m=originalDiscMaterial();assert.equal(p.material.isMeshPhysicalMaterial,true);assert.equal(m.color.getHexString(),'e84887');
 assert.equal(m.roughness,.25);assert.equal(m.metalness,.1);assert.equal(m.clearcoat,.8);assert.equal(m.iridescence,.6);assert.equal(m.emissiveIntensity,.06);
 assert.equal(p.coneMaterial.isMeshStandardMaterial,true);
});
test('disc atlas changes UVs only and keeps three surface tiles disjoint',()=>{
 const g=new THREE.CylinderGeometry(1,1.06,.4,48),before=g.clone();
 mapDiscAtlas(g);
 for(const a of ['position','normal'])assert.deepEqual(g.attributes[a].array,before.attributes[a].array);
 assert.deepEqual(g.index.array,before.index.array);assert.deepEqual(g.groups,before.groups);
 for(const group of g.groups){
  const part=group.materialIndex,[x,y]=[[0,0],[1,0],[0,1]][part];
  for(let i=group.start;i<group.start+group.count;i++){
   const j=g.index.getX(i),u=g.attributes.uv.getX(j),v=g.attributes.uv.getY(j);
   assert.ok(u>x/2&&u<(x+1)/2&&v>y/2&&v<(y+1)/2);
  }
 }
 const bake=discBakeSurface();for(const attr of ['position','normal','discBakeUv'])assert.ok(bake.attributes[attr].array.every(Number.isFinite));
 g.dispose();before.dispose();bake.dispose();
});
test('pending artwork flights alone activate existing authoritative combat scheduler',()=>{
 const worker=readFileSync(new URL('../cloudflare/worker.js',import.meta.url),'utf8');
 const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 const scheduler=worker.slice(worker.indexOf('  scheduleCombatTick(){'),worker.indexOf('  async tick(fromState=false)'));
 assert.match(scheduler,/\(w\.pendingArtworkFlights\|\|\[\]\)\.length/);
 assert.match(scheduler,/if\(!active\)return/);
 assert.match(worker,/e\.kind==='art-explosion'\)\?\{deadUntil:p\.deadUntil\|\|0\}/);
 assert.match(main,/if\(Number\.isFinite\(value\.deadUntil\)\)root\.userData\.deadUntil=value\.deadUntil/);
});

test('GM ESC toggles cursor only when idle, ignores repeat and preserves normal ESC',()=>{
 const host=new EventTarget(),classes=new Set(),root={classList:{remove:k=>classes.delete(k),toggle:k=>classes.has(k)?classes.delete(k):classes.add(k)}};
 let allowed=false,blocked=false;
 const cursor=bindGmCursorToggle({host,root,allowed:()=>allowed,blocked:()=>blocked});
 const key=(props={})=>{const e=new Event('keydown',{cancelable:true});Object.assign(e,{code:'Escape',...props});host.dispatchEvent(e);return e;};
 const hidden=()=>classes.has('gm-cursor-hidden');
 assert.equal(key().defaultPrevented,false);assert.equal(hidden(),false);
 allowed=true;assert.equal(key().defaultPrevented,true);assert.equal(hidden(),true);
 assert.equal(key({repeat:true}).defaultPrevented,false);assert.equal(hidden(),true);
 blocked=true;assert.equal(key().defaultPrevented,false);assert.equal(hidden(),true);
 blocked=false;assert.equal(key().defaultPrevented,true);assert.equal(hidden(),false);
 key();allowed=false;cursor.sync();assert.equal(hidden(),false);
});

test('pink disc grading retains bake shading on every face and never changes alpha',()=>{
 const pixels=new Uint8Array(512*512*4);
 for(const [x,y] of [[0,0],[1,0],[0,1]])for(let v=0;v<256;v++)for(let u=0;u<256;u++){
  const i=((y*256+v)*512+x*256+u)*4,c=40+Math.floor(u/4);
  pixels.set([c,c,c,255],i);
 }
 assert.equal(gradeDiscAtlas(pixels),pixels);
 for(const [x,y] of [[0,0],[1,0],[0,1]]){
  const a=((y*256+128)*512+x*256+16)*4,b=a+224*4;
  for(const i of [a,b]){assert.ok(pixels[i]>pixels[i+2]&&pixels[i+2]>pixels[i+1]);assert.equal(pixels[i+3],255);}
  assert.ok(pixels[b]>pixels[a]);assert.ok(pixels[b+2]>pixels[a+2]);
 }
});
