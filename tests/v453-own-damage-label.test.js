import test from 'node:test';
import assert from 'node:assert/strict';
import {outgoingDamageLabel,damageLabelScreen,isOwnOutgoingDamage} from '../src/reletter/damage-numbers.js';

test('local and owned guardian hits use upper-body label, while underlying contact stays untouched',()=>{
 const e={owner:'me',target:'boss',kind:'normal',position:[10,.1,5]},lookup=()=>({position:[10,0,5],height:14.5});
 assert.deepEqual(outgoingDamageLabel(e,'me',[],lookup),{keepVisible:true,position:[10,14.5,5]});
 assert.deepEqual(e.position,[10,.1,5]);
 const guard={...e,owner:'paper:guard'};
 assert.ok(isOwnOutgoingDamage(guard,'me',[{id:'guard',equipped:true}]));
 assert.equal(outgoingDamageLabel(guard,'me',[],lookup),null);
 assert.equal(outgoingDamageLabel({...e,kind:'heal'},'me',[],lookup),null);
 assert.equal(outgoingDamageLabel({...e,owner:'other'},'me',[],lookup),null);
 assert.deepEqual(outgoingDamageLabel(e,'me',[],()=>null),{keepVisible:true,position:e.position});
});
test('local damage is readable even beyond the top, bottom, side and behind the camera',()=>{
 for(const [w,h] of [[375,667],[667,375],[1920,1080]])for(const p of [{x:0,y:-5,z:.5},{x:1.4,y:4,z:.5},{x:-3,y:2,z:.5},{x:0,y:0,z:2}]){
  const label=damageLabelScreen(p,w,h,2,.7,true,true);
  assert.ok(label.x>=Math.min(w*.27,100)&&label.x<=w-Math.min(w*.27,100));
  assert.ok(label.y>=Math.min(h*.3,94)&&label.y<=h*.78);
  assert.equal(damageLabelScreen(p,w,h,2,.7,false),null);
 }
});

test('fresh and returning accounts with no guards can load active combat events',()=>{
 const player='new-player',event={owner:'paper:other-guard',target:'other-player',kind:'normal',position:[0,1,0]},lookup=()=>{throw Error('not an owned hit');};
 // worldView deliberately sends null for accounts that have never drawn a guardian.
 for(const guards of [null,undefined,[],[null],{}]){
  assert.equal(isOwnOutgoingDamage(event,player,guards),false);
  assert.equal(outgoingDamageLabel(event,player,guards,lookup),null);
  assert.equal(isOwnOutgoingDamage({...event,owner:player},player,guards),true);
 }
 assert.equal(isOwnOutgoingDamage(event,player,[{id:'other-guard'}]),true);
});
