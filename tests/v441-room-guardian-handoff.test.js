import test from 'node:test';
import assert from 'node:assert/strict';
import {awardGuardXp,createInitialWorld,ensureProfile} from '../src/shared/temple-rules.js';
import {spawnGmTestMonster} from '../src/shared/monster-pack.js';
import {levelXpRequired} from '../src/shared/player-stats.js';
import {parkRoomGuardians,resumeRoomGuardians} from '../cloudflare/room-guardian-handoff.js';

test('scoped live guardian handoff keeps V440 XP, learned skills, drawings and defeat cooldown',()=>{
 const source=createInitialWorld(100),dest=createInitialWorld(100);
 const profile='guest:owner',peer='guest:peer',actor={key:profile,position:[10,0,10],role:'fighter'};
 const p=ensureProfile(source,profile,'Owner','#123456',100);
 ensureProfile(source,peer,'Peer','#123456',100);
 function create(who,pos){
  const {monster:g}=spawnGmTestMonster(source,pos,100);
  Object.assign(g,{name:'Paper one',hp:177,xp:0,level:4,paper:{sx:1,sy:1,media:'drawing'},paperBrain:{owner:who,drive:.1,pace:.6,path:1,skills:[3],cursor:1}});
  return g;
 }
 const g=create(profile,actor.position),other=create(peer,[15,0,10]);
 p.guardStorage=[{id:'defeated',readyAt:60000,paper:{media:'stowed'}}];
 awardGuardXp(source,g,levelXpRequired(4)+13,170);
 assert.equal(g.level,5);assert.equal(g.xp,13);assert.equal(g.paperBrain.skills.length,2);
 assert.equal(p.guardSkillNotices.length,1);
 assert.equal(parkRoomGuardians(source,profile,200),true);
 assert.equal(parkRoomGuardians(source,profile,201),false);
 assert.ok(source.monsters.includes(other));
 assert.equal(source.monsters.some(m=>m.id===g.id),false);
 const canonical=ensureProfile(dest,profile,'Owner','#123456',100);
 // Represent only the isolated fixture's persisted guard fields; production
 // applies scoped guarded writes, it never clones a whole profile/world.
 canonical.guardStorage=structuredClone(p.guardStorage);
 canonical.guardResumePending=p.guardResumePending;
 canonical.guardSkillNotices=structuredClone(p.guardSkillNotices);
 assert.equal(resumeRoomGuardians(dest,{...actor,role:'spectator'},300),false);
 assert.equal(resumeRoomGuardians(dest,actor,300),true);
 assert.equal(resumeRoomGuardians(dest,actor,400),false);
 assert.equal(dest.monsters.filter(m=>m.id===g.id).length,1);
 const re=dest.monsters.find(m=>m.id===g.id);
 assert.deepEqual(re.paper,g.paper);assert.deepEqual(re.paperBrain.skills,g.paperBrain.skills);
 assert.equal(re.xp,13);assert.equal(re.level,5);assert.equal(canonical.guardSkillNotices.length,1);
 assert.equal(canonical.guardStorage[0].readyAt,60000);
});
