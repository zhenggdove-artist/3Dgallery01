import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {ArtworkThrow} from '../src/artwork-throw.js';
import {DisplayPlatforms} from '../src/display-platforms.js';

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
test('all shared disc instances use unlit material; cone material stays lit',()=>{
 const p=new DisplayPlatforms({scene:new THREE.Scene()});
 assert.equal(p.material.isMeshBasicMaterial,true);assert.equal(p.material.color.getHexString(),'e84887');
 assert.equal(p.coneMaterial.isMeshStandardMaterial,true);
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
