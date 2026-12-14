import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {stuffPlan,gmHouseBlocked} from '../src/shared/arena.js';
import {createInitialWorld,ensureProfile,applyAction,worldView} from '../src/shared/temple-rules.js';
import {recordRuin,readRuin,pendingRuins} from '../src/shared/ruin-record.js';
import {seededParts,stuffBatch} from '../src/stuff-house.js';
import {RuinView} from '../src/ruin-view.js';
import {CityFireField} from '../src/city-fire-field.js';

const home=(seed=0)=>({kind:'house',stuff:true,id:'a',seed,rotation:0,position:[70,0,0],hp:220,maxHp:220});
test('Seeded houses have reproducible geometry, rotated footprints and bounded size',()=>{
 const levels=new Set(),widths=new Set(),plans=new Set();
 for(let seed=0;seed<1000;seed++){
  const s=home(seed),p=stuffPlan(seed),parts=seededParts(s);
  levels.add(p.floors);widths.add(p.width);plans.add(p.layout);
  assert.ok(parts.length<=44);
  for(const b of parts){
   assert.ok(Math.abs(b.x)+(b.yaw?b.d:b.w)/2<=p.width/2+.001);
   assert.ok(Math.abs(b.z)+(b.yaw?b.w:b.d)/2<=p.depth/2+.001);
   assert.ok(b.y+b.h/2<=p.height+.001);
  }
  s.rotation=Math.PI/2;
  assert.ok(gmHouseBlocked([s],70,0,p.height-.4));
  assert.ok(!gmHouseBlocked([s],70,0,p.height-.265));
  assert.ok(!gmHouseBlocked([s],70+p.depth/2+.4,0,0));
 }
 assert.deepEqual([levels.size,widths.size,plans.size],[3,4,3]);
 const a=stuffBatch([home(777)],()=>0),b=stuffBatch([{...home(777),id:'b'}],()=>999);
 assert.deepEqual(a.instanceMatrix.array,b.instanceMatrix.array);
 assert.deepEqual(a.instanceColor.array,b.instanceColor.array);
});
test('Real build validation, repeated destruction and incremental binary archive',()=>{
 const now=1e9,w=createInitialWorld(now),actor={key:'p',name:'P',role:'fighter',position:[65,0,0],color:'#43b59a'};
 const profile=ensureProfile(w,'p','P',actor.color,now);profile.wallet=12000;
 let t=now;
 const act=body=>applyAction(w,actor,body,{now:t+=5000,actors:[]});
 const put=seed=>act({action:'build',stuff:true,kind:'house',position:[70,0,0],rotation:0,seed});
 for(const bad of [-1,1.1,1e9,'3',null])assert.ok(put(bad).error);
 assert.equal(profile.wallet,12000);
 for(let i=0;i<20;i++){
  const res=put(0);assert.ok(res.structure,res.error);assert.equal(res.structure.seed,0);
  let broken;
  for(let j=0;j<40&&!broken;j++)broken=act({action:'destroy',structureId:res.structure.id}).structureDestroyed;
  assert.equal(broken.seed,0);assert.equal(w.ruinCount,i+1);
 }
 assert.equal(worldView(w,actor.key,t).ruinCount,20);
 assert.equal(w.structures.length,0);
 const blob=Buffer.concat(pendingRuins(w));assert.equal(blob.length,200);
 const view=new DataView(blob.buffer,blob.byteOffset,blob.byteLength);
 const scene=new T.Scene(),ruins=new RuinView(scene);
 ruins.append(new DataView(view.buffer,view.byteOffset,10));const initial=scene.children[0].count;
 ruins.append(new DataView(view.buffer,view.byteOffset+10,190));
 assert.ok(scene.children[0].count>initial);assert.equal(ruins.count,20);
 assert.equal(scene.children.length,1);
 assert.equal(new Set([0,1,2,3].map(i=>readRuin(view,i,i).form)).size,4);
 const w2={};recordRuin(w2,{...home(999999999),position:[-200.34,0,202.56],rotation:-2.345});
 const r=readRuin(new DataView(pendingRuins(w2)[0].buffer),0,0);
 assert.deepEqual([r.seed,r.position,r.rotation],[999999999,[-200.34,0,202.56],-2.345]);
});
test('Stuff smoke and fire reuse two layers, respond to HP and fade on destruction',()=>{
 const root=new T.Group(),fire=new CityFireField(root,[],{smoke:new T.Texture(),flame:new T.Texture()},true,80);
 const s=home(20);
 fire.syncHomes([s]);assert.equal(fire.layers[0].geometry.drawRange.count,0);
 s.hp=150;fire.syncHomes([s]);const first=fire.layers[0].burn[0];assert.ok(first>0);
 assert.ok(fire.layers[0].positions[0]>65);
 s.hp=20;fire.syncHomes([s]);assert.equal(fire.layers[0].burn[0],1);
 fire.update(20);fire.syncHomes([]);assert.equal(fire.layers[0].burn[2],1);
 assert.equal(root.children.length,2);
 fire.update(30);fire.syncHomes([]);assert.equal(fire.layers[0].geometry.drawRange.count,0);
 fire.finalHome({...home(8),id:'one-blow'});
 assert.equal(fire.layers[0].burn[2],1);assert.equal(fire.layers[0].burn[0],1);
 assert.ok(fire.layers[0].geometry.drawRange.count>0);
 fire.dispose();assert.equal(root.children.length,0);
});
