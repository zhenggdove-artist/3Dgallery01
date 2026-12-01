import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,worldView,artworkWorkDamageRatio,damagePlayer} from '../src/shared/temple-rules.js';
import {RenderMemoryManager} from '../src/render-residency.js';
test('V224 GM edit damage setting is validated, persisted and defaults to immune',()=>{
 const world=createInitialWorld(),now=Date.now(),gm={key:'gm',name:'GM',color:'#abcdef',admin:true,role:'fighter'},player={key:'p',name:'P',color:'#abcdef',admin:false,role:'fighter'};
 ensureProfile(world,gm.key,gm.name,gm.color,now,true);ensureProfile(world,player.key,player.name,player.color,now,false);
 assert.equal(worldView(world,player.key).artworkEditDamagePercent,0);
 assert.ok(applyAction(world,player,{action:'gm-artwork-edit-damage',percent:50}).error);
 for(const percent of [-1,101,2.5,'50',NaN])assert.ok(applyAction(world,gm,{action:'gm-artwork-edit-damage',percent}).error);
 assert.ok(!applyAction(world,gm,{action:'gm-artwork-edit-damage',percent:50}).error);
 assert.equal(worldView(world,player.key).artworkEditDamagePercent,50);
 const p=world.profiles[player.key];p.artworkWork={mode:'edit',until:now+10000};
 assert.equal(artworkWorkDamageRatio(world,p,now),.5);
 p.artworkWork.mode='upload';assert.equal(artworkWorkDamageRatio(world,p,now),0);
 p.artworkWork.until=now-1;assert.equal(artworkWorkDamageRatio(world,p,now),1);
});
test('V224 authoritative damage pipeline scales only edit protection; independent immunity and shields retained',()=>{
 const now=Date.now(),world=createInitialWorld(),actor={key:'p',name:'P',color:'#abcdef',role:'fighter',admin:false,position:[30,0,0]};
 ensureProfile(world,actor.key,actor.name,actor.color,now,false);
 const p=world.profiles.p,reset=()=>{p.hp=p.maxHp=100;p.deadUntil=0;p.spawnProtectedUntil=0;p.artworkWork={mode:'edit',until:now+10000};delete p.shield;};
 const hit=(amount,force=false,fixed=true)=>damagePlayer(world,null,actor,amount,now,'monster',actor.position,'normal',null,force,false,fixed);
 for(const percent of [0,25,50,100]){reset();world.artworkEditDamagePercent=percent;const result=hit(40);assert.equal(result.damage,40*percent/100);assert.equal(p.hp,100-40*percent/100);}
 reset();world.artworkEditDamagePercent=50;p.artworkWork.mode='upload';assert.equal(hit(40).immune,true);assert.equal(p.hp,100);
 reset();p.spawnProtectedUntil=now+1000;assert.equal(hit(40).immune,true);
 reset();world.artworkEditDamagePercent=25;assert.equal(hit(100,true,false).damage,25);assert.equal(p.hp,75);
 reset();world.artworkEditDamagePercent=100;assert.equal(hit(100,true,false).defeated,true);
});
test('V224 reobserved retirement entries keep order without reallocation and stale candidates are pruned',()=>{
 const manager=new RenderMemoryManager({mobile:true,deferSceneRetirement:true});manager.maintenanceMs=Infinity;
 const a={},b={},c={},released=[],queue=(key,label)=>manager.queueSceneRetirement(key,'test',()=>released.push(label),()=>true);
 manager.beginVisibilityPass();queue(a,'a');queue(b,'b');manager.endVisibilityPass();const first=manager.sceneRetirements.get(a);
 for(let i=0;i<1800;i++){manager.beginFrame();manager.beginVisibilityPass();queue(b,'b');queue(a,'a');manager.endVisibilityPass();}
 assert.equal(manager.sceneRetirements.get(a),first);assert.equal(manager.retirementQueued,2);
 manager.beginVisibilityPass();queue(a,'a');queue(c,'c');manager.endVisibilityPass();
 assert.equal(manager.sceneRetirements.has(b),false);assert.equal(manager.advanceSceneRetirement(1),1);assert.deepEqual(released,['a']);
 manager.beginFrame();assert.equal(manager.advanceSceneRetirement(1),1);assert.deepEqual(released,['a','c']);
});
