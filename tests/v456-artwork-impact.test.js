import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createInitialWorld,ensureProfile,applyAction,tickArtworkFlights} from '../src/shared/temple-rules.js';
import {collectorOffer,tickCollector} from '../src/shared/collector.js';
import {artworkRenderFlight} from '../src/shared/artwork-flight.js';
import {ArtworkThrow} from '../src/artwork-throw.js';
import {GoldenBursts} from '../src/golden-burst.js';
import {ARTWORK_BLAST_RADIUS} from '../src/shared/art-bomb.js';

const now=25000000;
function fixture(){
 const w=createInitialWorld(now);
 // Isolate the throw in open arena so existing gallery objects cannot
 // accidentally stand in for either of the explicit collision fixtures.
 w.structures=[];w.monsters=[];w.monster.active=false;
 for(const art of Object.values(w.artworks))art.availableAt=now+999999;
 const actor={key:'p',name:'P',role:'fighter',position:[75,0,0],color:'#abcdef'};
 const target=(key,z)=>({key,name:key,role:'fighter',position:[75,0,z],color:'#abcdef'});
 const first=target('first',12),second=target('second',12+ARTWORK_BLAST_RADIUS+18);
 for(const a of [actor,first,second]){const p=ensureProfile(w,a.key,a.name,a.color,now);p.hp=p.maxHp=100000;p.spawnProtectedUntil=0;}
 w.customArtworks=[{id:'test-art',bomb:true,owner:'p',position:[75,1.4,0],type:'image',mediaId:'fixture'}];
 w.artworks['test-art']={holder:null,availableAt:0,throwEvent:null};
 w.artworkLayout['test-art']={position:[75,1.4,0],rotation:[0,0,0],scale:[1,1,1]};
 const actors=[actor,first,second],context={now,rng:()=>.5,collectorCommentCount:id=>id==='test-art'?2:0,actors};
 const pickup=()=>applyAction(w,actor,{action:'pickup-artwork',platformId:'test-art'},context);
 const fire=()=>applyAction(w,actor,{action:'throw-artwork',direction:[0,0,1],power:1,saleValue:99999999},context).throwEvent;
 return {w,actor,first,second,actors,context,pickup,fire};
}
test('same carried artwork has the same Collector value and 10% damage; first collision terminates flight',()=>{
 const {w,actor,first,second,actors,pickup,fire}=fixture();assert.ok(!pickup().error);
 const sale=structuredClone(w);sale.collector={active:true,position:actor.position,insideKeys:{},shots:[]};
 assert.ok(tickCollector(sale,[actor],now,()=>.9,null,()=>2));const saleValue=sale.lastCollectorSale.price;
 assert.equal(saleValue,collectorOffer(.5,2));
 const e=fire();assert.equal(e.saleValue,saleValue);assert.equal(e.authoritativeImpact,true);
 const afterLaunch=w.profiles[first.key].hp;tickArtworkFlights(w,actors,now+100,()=>.95);
 assert.equal(w.profiles[first.key].hp,afterLaunch);assert.equal(w.pendingArtworkFlights.length,1);
 tickArtworkFlights(w,actors,now+500,()=>.95);
 assert.equal(w.pendingArtworkFlights.length,0);
 const impact=w.artworks['test-art'].throwEvent.impact;
 assert.equal(impact.id,e.id);assert.ok(impact.time<now+500);assert.ok(impact.position[2]<first.position[2]);
 const firstHits=w.damageEvents.filter(h=>h.target===first.key);assert.equal(firstHits.length,1);assert.ok(firstHits[0].amount>0);
 assert.equal(w.profiles[second.key].hp,100000);
 tickArtworkFlights(w,actors,now+3000,()=>.95);
 assert.equal(w.damageEvents.filter(h=>h.target===first.key).length,1);assert.equal(w.profiles[second.key].hp,100000);
 assert.equal(w.pendingArtworkVisualEvents.filter(h=>h.kind==='artwork-impact').length,1);
});
test('first solid building or fixed artwork stops flight even before distant opponent; building gets 10% base',()=>{
 for(const kind of ['structure','artwork']){
  const {w,actor,first,second,actors,pickup,fire}=fixture();first.position[2]=ARTWORK_BLAST_RADIUS+35;second.position[2]=first.position[2]+20;
  if(kind==='structure')w.structures=[{id:'wall',kind:'cube',position:[75,0,10],hp:100000,maxHp:100000,owner:'another'}];
  else{
   w.customArtworks.push({id:'fixed',position:[75,2,10],type:'image'});
   w.artworks.fixed={holder:null,availableAt:0,throwEvent:null};w.artworkLayout.fixed={position:[75,2.5,10],scale:[2,2,2]};
  }
  assert.ok(!pickup().error);const e=fire();tickArtworkFlights(w,actors,now+500,()=>.9);
  assert.equal(w.pendingArtworkFlights.length,0,kind);
  assert.ok(w.artworks['test-art'].throwEvent.impact.position[2]<10,kind);
  assert.equal(w.profiles[first.key].hp,100000,kind);
  if(kind==='structure')assert.ok(Math.abs(w.structures[0].hp-(100000-e.saleValue/10))<.001);
  else assert.ok(w.artworks.fixed.availableAt===0);
 }
});
test('authoritative early hit cancels predicted visual, hides artwork and plays one burst only',async t=>{
 const state={holder:'p',availableAt:0,throwEvent:null},root={visible:true};const arena={world:{artworks:{art1:state}},groundHeight:()=>0,artworks:new Map([['art1',root]])};
 const bursts=[],sounds=[];let resolve;const pending=new Promise(r=>resolve=r);
 const thrower=new ArtworkThrow({scene:new THREE.Scene(),arena,holderKey:()=> 'p',controller:()=>({root:{position:new THREE.Vector3()},aimDirection:()=>[1,0,0]}),send:()=>pending,bursts:{play:(p,id)=>bursts.push({p,id})},audio:{play:s=>sounds.push(s)},serverImpact:true});
 thrower.begin();const promise=thrower.release(),local=arena.localArtworkFlights.get('art1'),e={...local.event,id:'actual',authoritativeImpact:true};
 resolve({throwEvent:e});await promise;
 const hit={id:e.id,platformId:e.platformId,owner:e.owner,launchTime:e.time,time:e.time+150,position:[5,2,0]};
 let clock=hit.time;t.mock.method(Date,'now',()=>clock);
 thrower.impact(hit);thrower.impact(hit);assert.equal(bursts.length,1);assert.equal(sounds.length,1);
 assert.equal(root.visible,false);assert.equal(arena.localArtworkFlights.size,0);
 assert.equal(artworkRenderFlight(state,local,clock).waiting,true);
 clock=e.time+5000;thrower.update();assert.equal(bursts.length,1);
});

test('late live server collision restores original burst and audio despite clock skew, then ignores replay', async t=>{
 const state={holder:'p',availableAt:0,throwEvent:null},root={visible:true};
 const arena={world:{artworks:{art1:state}},groundHeight:()=>0,artworks:new Map([['art1',root]])};
 const effects=[],sounds=[];let resolve;
 const thrower=new ArtworkThrow({scene:new THREE.Scene(),arena,holderKey:()=> 'p',controller:()=>({root:{position:new THREE.Vector3()},aimDirection:()=>[1,0,0]}),send:()=>new Promise(r=>{resolve=r;}),bursts:{play:(position,id)=>effects.push({position,id})},audio:{play:id=>sounds.push(id)},serverImpact:true});
 thrower.begin();const sent=thrower.release(),local=arena.localArtworkFlights.get('art1');
 // Server and phone clocks differ, and the server receipt arrives late.
 const actual={...local.event,id:'actual-skew',time:local.event.time-10000,authoritativeImpact:true};
 thrower.queue(actual);resolve({throwEvent:actual});await sent;
 const receipt={id:actual.id,platformId:actual.platformId,owner:actual.owner,launchTime:actual.time,time:actual.time+150,resolvedAt:actual.time+180,position:[5,2,0]};
 t.mock.method(Date,'now',()=>local.event.time+2500);
 thrower.impact(receipt,{live:true});
 thrower.impact(receipt);thrower.queue(actual);thrower.update();
 assert.deepEqual(effects,[{position:receipt.position,id:actual.id}]);assert.deepEqual(sounds,['explosion']);
 assert.equal(root.visible,false);assert.equal(arena.localArtworkFlights.size,0);assert.equal(thrower.pending.size,0);
});
test('a historical snapshot on join cannot replay a long-expired explosion',t=>{
 const thrower=new ArtworkThrow({scene:new THREE.Scene(),arena:{world:{artworks:{}}},controller:()=>null,send:()=>null,bursts:{play:()=>assert.fail('old burst')},audio:{play:()=>assert.fail('old sound')},serverImpact:true});
 t.mock.method(Date,'now',()=>100000);
 thrower.impact({id:'old',platformId:'old-art',owner:'other',launchTime:80000,time:80500,resolvedAt:80510,position:[0,0,0]});
 assert.equal(thrower.seenImpacts.size,0);
});

test('live impact creates the original 22,000-point GPU effect at the exact contact location',()=>{
 const scene=new THREE.Scene(),bursts=new GoldenBursts(scene),audio=[];
 const thrower=new ArtworkThrow({scene,arena:{world:{artworks:{}}},controller:()=>null,send:()=>null,bursts,audio:{play:s=>audio.push(s)},serverImpact:true});
 const receipt={id:'contact-particles',platformId:'art',owner:'p',launchTime:1,time:2,position:[3,4,5]};
 thrower.impact(receipt,{live:true});thrower.impact(receipt,{live:true});
 assert.equal(bursts.active.length,1);assert.equal(bursts.active[0].mesh.geometry.attributes.position.count,22000);assert.deepEqual(bursts.active[0].mesh.position.toArray(),receipt.position);assert.deepEqual(audio,['explosion']);
 bursts.update(.1,720);assert.equal(bursts.active[0].mesh.material.uniforms.age.value,.1);bursts.update(6,720);assert.equal(bursts.active.length,0);bursts.geometry.dispose();
});
