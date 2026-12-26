import test from 'node:test';
import assert from 'node:assert/strict';
import {TempleNetwork} from '../src/network.js';
import {quietCombatCheckpointDue,combatRows,writeCombatDelta,restoreCombatOverlay,writeWorldCheckpoint} from '../cloudflare/combat-persistence.js';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';
import {DatabaseSync} from 'node:sqlite';
import {createInitialWorld,ensureProfile,tickWorld,moveMonster} from '../src/shared/temple-rules.js';

test('healthy motion keeps 90ms cadence, stalled authority receives bounded fresh samples and resumes on ACK',()=>{
 const original=globalThis.WebSocket;globalThis.WebSocket={OPEN:1};
 try{
  const n=new TempleNetwork({backendUrl:'https://example.test'}),sent=[];
  let closes=0;
  n.socket={readyState:1,bufferedAmount:0,send:v=>sent.push(JSON.parse(v)),close:()=>closes++};n.lastWireAt=performance.now();
  const state={position:[1,0,2],rotation:0};
  for(let i=0;i<30;i++){n.lastStateAt=performance.now()-91;n.sendState(state);assert.equal(sent.length,i+1);n.acknowledgeState({seq:n.stateSequence});}
  const start=n.stateSequence;
  for(let i=0;i<100;i++){n.lastStateAt=performance.now()-91;n.sendState({...state,position:[i,0,2]});}
  assert.equal(n.stateSequence,start+8);
  n.lastStateAt=performance.now()-1501;n.sendState({...state,position:[101,0,2]});
  assert.equal(n.stateSequence,start+9);assert.deepEqual(sent.at(-1).data.position,[101,0,2]);
  n.acknowledgeState({seq:n.stateSequence});n.lastStateAt=performance.now()-91;n.sendState(state);
  assert.equal(n.stateSequence,start+10);assert.equal(closes,0);
  n.settleState(n.stateSequence);assert.equal(n.sentStates.size,0); // authoritative rejection has the same flow-control effect
  for(let i=0;i<8;i++){n.lastStateAt=performance.now()-91;n.sendState(state);}
  n.lastWireAt=performance.now()-10001;n.combatPending.set('attack',{});n.lastStateAt=performance.now()-91;n.sendState(state);assert.equal(closes,0);
  n.combatPending.clear();n.sendState(state);assert.equal(closes,1);
 }finally{if(original===undefined)delete globalThis.WebSocket;else globalThis.WebSocket=original;}
});
test('checkpoint compaction waits for real quiet and preserves durable overlay and hot baseline',()=>{
 const now=100000,w=createInitialWorld(now);
 ensureProfile(w,'one','One','#fff',now,false);
 assert.equal(quietCombatCheckpointDue(w,now+14999,now,now),false);
 assert.equal(quietCombatCheckpointDue(w,now+15000,now,now),true);
 assert.equal(quietCombatCheckpointDue(w,now+15000,now,now,1),false);
 assert.equal(quietCombatCheckpointDue(w,now+20000,now,now+10000),false);
 assert.equal(quietCombatCheckpointDue({...w,pendingArtworkFlights:[{}]},now+20000,now,now),false);
 assert.equal(quietCombatCheckpointDue({...w,prismLocks:{x:{}}},now+20000,now,now),false);
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE world_state(id INTEGER PRIMARY KEY,payload TEXT);CREATE TABLE combat_world_overlay(key TEXT PRIMARY KEY,payload TEXT)');
 const sql={exec:(q,...args)=>{const stmt=db.prepare(q);return /^(SELECT|PRAGMA)/i.test(q)?{toArray:()=>stmt.all(...args)}:stmt.run(...args);}};
 const encoded=encodeCombatWorld(w),rows=combatRows(w,encoded,true);
 writeWorldCheckpoint(sql,encoded.checkpointPayload);
 const next=forkCombatWorld(encoded);next.profiles.one.hp=82;next.revision++;
 const after=encodeCombatWorld(next,encoded);writeCombatDelta(sql,rows,combatRows(next,after,true));
 const restored=restoreCombatOverlay(JSON.parse(db.prepare('SELECT payload FROM world_state WHERE id=1').get().payload),db.prepare('SELECT key,payload FROM combat_world_overlay').all());
 assert.equal(restored.profiles.one.hp,82);assert.equal(restored.revision,next.revision);
 db.close();
});
test('offline records keep exact serialized bytes while active combat mutations remain isolated, including scalar edits and lazy deletes',()=>{
 const now=100000,w=createInitialWorld(now);
 for(let i=0;i<50;i++){
  const p=ensureProfile(w,'p'+i,'P'+i,'#fff',now,false);
  p.inventory=Array(200).fill('saber-1');p.inventoryInstances=p.inventory.map((itemId,j)=>({uid:i+'-'+j,itemId}));p.extra={a:[1,2],b:null};p.note='藝術';p.flag=false;
 }
 const actor={key:'p0',name:'P0',role:'fighter',position:[60,0,0]};
 const before=encodeCombatWorld(w),copy=forkCombatWorld(before);
 copy.profiles.p0.extra.a.push(3);copy.profiles.p0.note='變更';delete copy.profiles.p0.flag;copy.profiles.p0.newScalar=123;
 tickWorld(copy,{now:now+500,actors:[actor],activeFighters:1,rng:()=>.5,alreadyMigrated:true});
 const encoded=encodeCombatWorld(copy,before);
 for(let i=1;i<50;i++)assert.equal(encoded.profiles.get('p'+i),before.profiles.get('p'+i));
 assert.deepEqual(JSON.parse(encoded.payload),JSON.parse(JSON.stringify(copy)));
 assert.deepEqual(w.profiles.p0.extra,{a:[1,2],b:null});
 assert.equal(JSON.parse(encoded.payload).profiles.p0.flag,undefined);
});

test('dense embedded monster recovery and swept movement exactly match the full house scan',async()=>{
 const {insideArena,distance2d,stuffPlan}=await import('../src/shared/arena.js');
 const {cityBlocked}=await import('../src/shared/city-layout.js');
 const w=createInitialWorld(1e9);
 w.structures=Array.from({length:200},(_,i)=>({id:'house'+i,kind:'house',stuff:true,seed:i,position:[Math.sin(i*13)*130,0,Math.cos(i*31)*130],hp:220}));
 // Reference fixture deliberately uses the former full scan for every sample.
 function fullScan(m,target,distance){
  const p=m.position,dx=target[0]-p[0],dz=target[2]-p[2];
  if(Math.hypot(dx,dz)<1e-6||distance<=0)return false;
  const angle=Math.atan2(dz,dx),radius=Math.max(.35,Math.min(1.2,(m.bodyRadius||.65)*.8));
  const valid=(x,z)=>insideArena([x,p[1]||0,z],-2)&&!cityBlocked(x,z,p[1]||0,w.cityDamage,radius)&&!w.structures.some(s=>distance2d([x,p[1]||0,z],s.position)<stuffPlan(s.seed).radius+1.1);
  const startX=p[0],startZ=p[2];
  if(!valid(startX,startZ)){
   for(let r=1;r<=18;r+=.75){
    let recovered=false;for(let a=0;a<16;a++){const theta=a*Math.PI/8,x=startX+Math.cos(theta)*r,z=startZ+Math.sin(theta)*r;if(valid(x,z)){p[0]=x;p[2]=z;recovered=true;break;}}
    if(recovered)break;
   }
   if(!valid(p[0],p[2]))return false;
  }
  for(const offset of [0,.68,-.68,1.2,-1.2,Math.PI]){
   const x=Math.cos(angle+offset),z=Math.sin(angle+offset),steps=Math.max(1,Math.ceil(distance/.5));let safe=true;
   for(let j=1;j<=steps;j++)if(!valid(p[0]+x*distance*j/steps,p[2]+z*distance*j/steps)){safe=false;break;}
   if(!safe)continue;p[0]+=x*distance;p[2]+=z*distance;return true;
  }
  return false;
 }
 for(let i=0;i<200;i++){
  const m={position:i%2?[...w.structures[i].position]:[Math.sin(i*12)*120,0,Math.cos(i*32)*120],bodyRadius:.65,paperBrain:{owner:'p0'}};
  const expected=structuredClone(m),target=[Math.sin(i*25)*120,0,Math.cos(i*31)*120],distance=1+i%4;
  assert.equal(moveMonster(w,m,target,distance),fullScan(expected,target,distance));
  assert.deepEqual(m.position,expected.position);
 }
});
