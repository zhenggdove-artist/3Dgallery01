import test from 'node:test';import assert from 'node:assert/strict';
import {grantWelcomeWing,grantWelcomeMonster,grantWelcomeMask} from '../src/shared/collect-reward.js';
import {normalizeEntrySettings,normalizeGuideFormats,replaceGuideFormat,adjustGuideFormats,updateEntrySettings} from '../src/shared/entry-settings.js';
import {validControlLayout} from '../src/shared/control-layout.js';
import {readFileSync} from 'node:fs';
import {applyAction,createInitialWorld,ensureProfile,worldView} from '../src/shared/temple-rules.js';
test('welcome wing credit is per saved player and cannot replenish after consumption',()=>{
 for(const key of ['firebase:one','guest:one']){
  const p={key,wingDesignCredits:2};assert.equal(grantWelcomeWing(p,100),true);assert.equal(p.wingDesignCredits,3);assert.equal(p.lastWingCanvasGrant.source,'welcome');
  if(key.startsWith('guest:'))assert.equal(p.gmGuestWingCredits,1);
  const saved=JSON.parse(JSON.stringify(p));saved.wingDesignCredits=0;assert.equal(grantWelcomeWing(saved,200),false);assert.equal(saved.wingDesignCredits,0);
 }
});
test('HUD gift slots follow camera, settings and mail and are editable',()=>{
 const css=readFileSync(new URL('../wing-atelier.css',import.meta.url),'utf8');
 assert.match(css,/#map-cluster #wing-gift-button\{position:absolute;top:144px/);
 assert.match(css,/#map-cluster #artist-gift-button\{position:absolute;top:180px/);
 assert.match(css,/#map-cluster #mask-gift-button\{position:absolute;top:216px/);
 const r={x:.6,y:.3,w:.1,h:.1};assert.ok(validControlLayout({guide:r,photo:r,graphics:r,wingGift:r,artistGift:r,maskGift:r,mail:r}));
});
test('guide ranges are validated, split, remapped and persisted per language',()=>{
 const style={color:'#ff0000',background:'#ffee00',bold:true,italic:true};
 const a=replaceGuideFormat([],0,5,style,10);
 const b=replaceGuideFormat(a,1,3,null,10);assert.deepEqual(b.map(r=>[r.start,r.end]),[[0,1],[3,5]]);
 assert.deepEqual(adjustGuideFormats(a,'helloWORLD','++helloWORLD').map(r=>[r.start,r.end]),[[2,7]]);
 assert.deepEqual(normalizeGuideFormats([{start:0,end:2,color:'url(javascript:evil)'}],3),[]);
 const defaults=normalizeEntrySettings();const result=updateEntrySettings(defaults,{...defaults,guide:'helloWORLD',guideEn:'hello english',guideFormats:{guide:a,guideEn:[]}});
 assert.deepEqual(result.guideFormats.guide,a);assert.deepEqual(result.guideFormats.guideEn,[]);
});

test('new guest and account entrants receive each scroll once, including consumed balances and reconnect',()=>{
 for(const key of ['guest:one','firebase:one']){
  const fresh={key};
  assert.equal(grantWelcomeWing(fresh,100),true);
  assert.equal(grantWelcomeMonster(fresh,true),true);
  assert.equal(grantWelcomeMask(fresh,true),true);assert.equal(fresh.wingDesignCredits,1);assert.equal(fresh.monsterScrolls,3);assert.equal(fresh.maskScrolls,3);
  assert.equal(fresh.gmGuestWingCredits,key.startsWith('guest:')?1:undefined);
  const old=JSON.parse(JSON.stringify(fresh));old.wingDesignCredits=old.monsterScrolls=old.maskScrolls=0;
  assert.equal(grantWelcomeWing(old,200),false);assert.equal(grantWelcomeMonster(old,true),false);
  assert.equal(grantWelcomeMask(old,true),false);assert.equal(old.wingDesignCredits,0);assert.equal(old.monsterScrolls,0);assert.equal(old.maskScrolls,0);
 }
 const existing={key:'firebase:old',wingDesignCredits:2,monsterScrolls:4,welcomeWingGrantedV1:true};
 assert.equal(grantWelcomeMonster(existing,false),false);assert.equal(existing.monsterScrolls,4);assert.equal(grantWelcomeMask(existing,false),false);assert.equal(existing.maskScrolls,undefined);
});

test('new drawing tutorial is private, waits for weapon confirmation and saves each gesture separately',()=>{
 const now=15000,world=createInitialWorld(now),actor={key:'guest:new',name:'New',color:'#ffffff',role:'fighter',position:[65,0,0]};
 const other={...actor,key:'firebase:existing',name:'Returning'};
 const profile=ensureProfile(world,actor.key,actor.name,actor.color,now,false,true);
 ensureProfile(world,other.key,other.name,other.color,now,false,false);
 grantWelcomeWing(profile,now);grantWelcomeMonster(profile,true);
 const run=(kind,who=actor)=>applyAction(world,who,{action:'entry-drawing-guide',kind},{now});
 assert.equal(worldView(world,actor.key,now).profile.entryDrawingGuide,undefined);
 assert.ok(run('dismiss').error);
 assert.equal(applyAction(world,actor,{action:'choose-starter',itemId:'tide-2'},{now}).starterSelected,'tide-2');
 assert.deepEqual(worldView(world,actor.key,now).profile.entryDrawingGuide,{dismissed:false,wingClicked:false,monsterClicked:false,maskClicked:false});
 assert.equal(worldView(world,other.key,now).profile.entryDrawingGuide,undefined);
 assert.ok(run('dismiss',other).error);assert.ok(run('dismiss',{...actor,role:'spectator'}).error);assert.ok(run('bad').error);
 assert.equal(run('dismiss').drawingGuideAcknowledged,'dismiss');
 assert.equal(run('monster').drawingGuideAcknowledged,'monster');
 const revision=world.revision;
 assert.equal(run('monster').drawingGuideAcknowledged,'monster');assert.equal(world.revision,revision);
 assert.deepEqual(worldView(world,actor.key,now).profile.entryDrawingGuide,{dismissed:true,wingClicked:false,monsterClicked:true,maskClicked:false});
 assert.equal(run('wing').drawingGuideAcknowledged,'wing');
 assert.deepEqual(worldView(JSON.parse(JSON.stringify(world)),actor.key,now).profile.entryDrawingGuide,{dismissed:true,wingClicked:true,monsterClicked:true,maskClicked:false});
 assert.equal(run('mask').drawingGuideAcknowledged,'mask');
 assert.equal(worldView(JSON.parse(JSON.stringify(world)),actor.key,now).profile.entryDrawingGuide.maskClicked,true);
 assert.deepEqual([profile.wingDesignCredits,profile.monsterScrolls],[1,3]);
});
