import test from 'node:test';
import assert from 'node:assert/strict';
import {setCombatTeams,sameCombatTeam,createInitialWorld,ensureProfile,tickArtworkFlights,applyAction,artworkWorkProtected,releasePlayerWorldState} from '../src/shared/temple-rules.js';
test('team membership is snapshot scoped and never suppresses self damage or NPC damage',()=>{const w={},other={};setCombatTeams(w,new Map([['a','one'],['b','one'],['c','two']]));assert.equal(sameCombatTeam(w,'a','b'),true);assert.equal(sameCombatTeam(w,'a','a'),false);assert.equal(sameCombatTeam(w,'a','c'),false);assert.equal(sameCombatTeam(w,null,'a'),false);assert.equal(sameCombatTeam(other,'a','b'),false);setCombatTeams(w,new Map());assert.equal(sameCombatTeam(w,'a','b'),false);});

test('a real swept artwork flight bypasses teammate HP, shield, reaction and hit receipt but damages an outsider',()=>{
 const now=90000000,w=createInitialWorld(now);const actors=['a','b','c'].map((key,i)=>({key,name:key,color:'#abcdef',role:'fighter',position:[35,0,i===0?2:0]}));
 for(const a of actors){const p=ensureProfile(w,a.key,a.name,a.color,now);p.spawnProtectedUntil=0;p.deadUntil=0;}
 setCombatTeams(w,new Map([['a','one'],['b','one']]));
 const b=w.profiles.b,c=w.profiles.c,before=b.hp,enemyBefore=c.hp,shield=structuredClone(b.shield),reaction=structuredClone(b.hitReaction);
 const flight={event:{owner:'a',origin:[30,1,0],direction:[1,0,0],power:1,time:now},landing:{time:.1,position:[35,1.551,0]},lastAt:now};w.pendingArtworkFlights.push(flight);
 tickArtworkFlights(w,actors,now+100,()=>.9);
 assert.equal(b.hp,before);assert.deepEqual(b.shield,shield);assert.deepEqual(b.hitReaction,reaction);assert.ok(!flight.hitActors?.includes('b'));assert.ok(c.hp<enemyBefore);assert.ok(flight.hitActors.includes('c'));
});

test('focus protects regular fighters from actual swept impacts independently of artwork work expiry',()=>{
 const now=90000000,w=createInitialWorld(now);const actors=['a','b','c'].map((key,i)=>({key,name:key,color:'#abcdef',role:'fighter',position:[35,0,i===0?2:0]}));
 for(const a of actors){const p=ensureProfile(w,a.key,a.name,a.color,now);p.spawnProtectedUntil=0;p.deadUntil=0;}
 const b=w.profiles.b,c=w.profiles.c,before=b.hp,other=c.hp;
 b.artworkWork={id:'test-work',mode:'edit',until:now+1000};
 assert.equal(applyAction(w,actors[1],{action:'focus-mode',enabled:true},{now,actors}).focusMode,true);
 const shield=structuredClone(b.shield),reaction=structuredClone(b.hitReaction);
 const flight={event:{owner:'a',origin:[30,1,0],direction:[1,0,0],power:1,time:now},landing:{time:.1,position:[35,1.551,0]},lastAt:now};w.pendingArtworkFlights.push(flight);
 tickArtworkFlights(w,actors,now+100,()=>.9);assert.equal(b.hp,before);assert.deepEqual(b.shield,shield);assert.deepEqual(b.hitReaction,reaction);assert.ok(c.hp<other);
 assert.match(applyAction(w,actors[1],{action:'attack',direction:[0,0,1]},{now:now+200,actors}).error,/Focus mode/);
 assert.equal(artworkWorkProtected(b,now+1000),false);assert.equal(releasePlayerWorldState(w,'b',now+300),true);assert.equal(artworkWorkProtected(b,now+300),false);assert.equal(b.focusMode,true);
 assert.equal(applyAction(w,actors[1],{action:'focus-mode',enabled:false},{now:now+400,actors}).focusMode,false);
 b.hp=before;b.artworkWork={id:'test-work-2',mode:'edit',until:now+2000};const next={event:{...flight.event,time:now+400},landing:{...flight.landing},lastAt:now+400};w.pendingArtworkFlights.push(next);tickArtworkFlights(w,actors,now+500,()=>.9);assert.ok(b.hp<before);
});
