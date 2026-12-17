import test from 'node:test';import assert from 'node:assert/strict';
import {grantWelcomeWing} from '../src/shared/collect-reward.js';
import {normalizeEntrySettings,normalizeGuideFormats,replaceGuideFormat,adjustGuideFormats,updateEntrySettings} from '../src/shared/entry-settings.js';
import {validControlLayout} from '../src/shared/control-layout.js';
import {readFileSync} from 'node:fs';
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
 const r={x:.6,y:.3,w:.1,h:.1};assert.ok(validControlLayout({guide:r,photo:r,graphics:r,wingGift:r,artistGift:r,mail:r}));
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
