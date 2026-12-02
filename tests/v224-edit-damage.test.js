import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialWorld,ensureProfile,applyAction,worldView,artworkWorkDamageRatio,damagePlayer} from '../src/shared/temple-rules.js';
import {RenderMemoryManager} from '../src/render-residency.js';
test('V230 focus is private to the authenticated profile, removes GM edit scaling and defaults off',()=>{
 const world=createInitialWorld(),now=Date.now(),gm={key:'gm',name:'GM',color:'#abcdef',admin:true,role:'fighter',position:[30,0,0]},player={key:'p',name:'P',color:'#abcdef',admin:false,role:'fighter',position:[32,0,0]};
 ensureProfile(world,gm.key,gm.name,gm.color,now,true);ensureProfile(world,player.key,player.name,player.color,now,false);
 const p=world.profiles.p;world.artworkEditDamagePercent=0;
 assert.equal(worldView(world,player.key).profile.focusMode,false);assert.equal(worldView(world,player.key).artworkEditDamagePercent,undefined);
 assert.ok(applyAction(world,gm,{action:'gm-artwork-edit-damage',percent:50}).error);
 assert.ok(applyAction(world,player,{action:'focus-mode',enabled:'true'}).error);
 for(const mode of ['edit','upload']){p.artworkWork={mode,until:now+10000};assert.equal(artworkWorkDamageRatio(world,p,now),1);}
 assert.equal(applyAction(world,player,{action:'focus-mode',enabled:true,targetKey:'gm'},{now}).focusMode,true);
 assert.equal(world.profiles.gm.focusMode,false);assert.equal(world.profiles.gm.gmInvincible,true);
 assert.equal(worldView(world,player.key).profile.focusMode,true);assert.equal(artworkWorkDamageRatio(world,p,now),0);
 assert.equal(artworkWorkDamageRatio(world,p,now+20000),0);
 assert.equal(applyAction(world,player,{action:'focus-mode',enabled:false},{now}).focusMode,false);
 assert.equal(artworkWorkDamageRatio(world,p,now),1);
});
test('V230 both directions of authoritative damage, including lethal and fixed damage, are isolated without healing',()=>{
 const now=Date.now(),world=createInitialWorld(),actor={key:'p',name:'P',color:'#abcdef',role:'fighter',admin:false,position:[30,0,0]},other={...actor,key:'other',name:'Other',position:[32,0,0]};
 ensureProfile(world,actor.key,actor.name,actor.color,now,false);ensureProfile(world,other.key,other.name,other.color,now,false);
 const p=world.profiles.p,q=world.profiles.other;p.hp=70;q.hp=100;p.spawnProtectedUntil=q.spawnProtectedUntil=0;
 const hit=(source,target,amount,force=false,fixed=true)=>damagePlayer(world,source,target,amount,now,'monster',target.position,'normal',null,force,false,fixed);
 assert.equal(applyAction(world,actor,{action:'focus-mode',enabled:true},{now}).focusMode,true);
 assert.equal(p.hp,70);
 for(const [amount,force,fixed] of [[40,false,true],[100,true,false]]){assert.equal(hit(q,actor,amount,force,fixed).immune,true);assert.equal(hit(null,actor,amount,force,fixed).immune,true);assert.equal(hit(p,other,amount,force,fixed).immune,true);}
 assert.equal(p.hp,70);assert.equal(q.hp,100);
 for(const body of [{action:'attack'},{action:'attack',phase:'charge'},{action:'attack',phase:'channel-start'},{action:'throw-artwork'},{action:'pickup-artwork'},{action:'destroy'},{action:'monster-hit'}])assert.match(applyAction(world,actor,body,{now}).error,/Focus mode/);
 assert.equal(applyAction(world,actor,{action:'focus-mode',enabled:false},{now}).focusMode,false);
 assert.equal(hit(q,actor,40).damage,40);assert.equal(p.hp,30);
 p.hp=100;p.artworkWork={mode:'upload',until:now+1000};assert.equal(hit(q,actor,40).damage,40);
 p.spawnProtectedUntil=now+1000;assert.equal(hit(q,actor,40).immune,true);
});
test('V230 enabling focus clears active casts, damaging effects and carried artworks; existing throws stay harmless after exit',()=>{
 const now=Date.now(),world=createInitialWorld(),actor={key:'p',name:'P',color:'#abcdef',role:'fighter',admin:false,position:[30,0,0]},other={...actor,key:'other',name:'Other'};
 ensureProfile(world,actor.key,actor.name,actor.color,now,false);ensureProfile(world,other.key,other.name,other.color,now,false);
 const p=world.profiles.p,q=world.profiles.other;p.channelWeapon='water';p.chargeStartedAt=now-100;p.effects={freeze:{owner:'other',until:now+500}};p.hitReaction={time:now,stunMs:100};q.effects={burn:{owner:'p',until:now+1000},slow:{owner:'third',until:now+1000}};
 world.persistentAttacks=[{owner:'p',kind:'projectile'},{owner:'other',kind:'projectile'}];world.pendingArtworkFlights=[{event:{owner:'p'}},{event:{owner:'other'}}];world.artworks['platform-01'].holder='p';
 const result=applyAction(world,actor,{action:'focus-mode',enabled:true},{now});assert.equal(result.channelStopped.owner,'p');assert.equal(p.channelWeapon,null);assert.equal(p.chargeStartedAt,0);assert.deepEqual(p.effects,{});assert.equal(p.hitReaction,undefined);assert.equal(q.effects.burn,undefined);assert.ok(q.effects.slow);
 assert.deepEqual(world.persistentAttacks,[{owner:'other',kind:'projectile'}]);assert.equal(world.pendingArtworkFlights[0].focusHarmless,true);assert.equal(world.pendingArtworkFlights[1].focusHarmless,undefined);assert.equal(world.artworks['platform-01'].holder,null);
 applyAction(world,actor,{action:'focus-mode',enabled:false},{now});assert.equal(world.pendingArtworkFlights[0].focusHarmless,true);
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
