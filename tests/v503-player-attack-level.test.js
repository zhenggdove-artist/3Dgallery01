import test from 'node:test';
import assert from 'node:assert/strict';
import {playerAttackLevelScale,levelAttributeScale,playerStats,refreshStats,equipmentStatRows} from '../src/shared/player-stats.js';
import {createInitialWorld,ensureProfile,applyAction,advanceCombatContacts,damagePlayer,worldProfileView} from '../src/shared/temple-rules.js';

const T=100000000;
const actor=(key,position)=>({key,name:key,color:'#abcdef',role:'fighter',position,admin:false});
const near=(actual,expected,tol=.02)=>assert.ok(Math.abs(actual-expected)<=tol,actual+' != '+expected);
function fixture(level,targetLevel=null,weapon='ember-3'){
 const w=createInitialWorld(T),a=actor('caster',[75,0,0]),p=ensureProfile(w,a.key,a.name,a.color,T);
 p.level=level;p.equipment.weapon=weapon;p.inventory.push(weapon);
 const players=[a];
 let target,initialHp;
 if(targetLevel===null){
  w.monster={id:'target',active:true,position:[75,0,3],hp:10000,maxHp:10000,bodyRadius:1,bodyHeight:2.5,skills:[],nextAttackAt:T+100000};
  target=w.monster;initialHp=target.hp;
 }else{
  w.monster.active=false;
  const b=actor('victim',[75,0,3]);players.push(b);
  target=ensureProfile(w,b.key,b.name,b.color,T);target.level=targetLevel;refreshStats(w,target,T);target.hp=target.maxHp;initialHp=target.hp;
 }
 const shot=applyAction(w,a,{action:'attack',direction:[0,0,1],charge:0},{now:T+1000,actors:players,rng:()=>.99});
 assert.ok(shot.attackEvent,shot.error);
 assert.equal(target.hp,initialHp,'no hit before contact');
 advanceCombatContacts(w,players,T+1240,()=>.99);
 const loss=initialHp-target.hp;assert.ok(loss>0,'real contact must debit HP');
 return {loss,attack:playerStats(w,p,T).attack,view:worldProfileView(w,p.key,T),maxHp:target.maxHp,remaining:target.hp};
}
test('level one stays neutral, every level through 999 raises attack, and synthetic casters keep the old curve',()=>{
 const w=createInitialWorld(T),p=ensureProfile(w,'p','P','#abcdef',T);
 assert.equal(playerAttackLevelScale(1),1);
 for(let l=1;l<999;l++)assert.ok(playerAttackLevelScale(l+1)>playerAttackLevelScale(l));
 assert.equal(playerAttackLevelScale(10),1.09);
 assert.equal(playerAttackLevelScale(100),1.99);
 assert.equal(playerAttackLevelScale(999),10.98);
 assert.equal(playerAttackLevelScale(1500),10.98);
 p.level=999;const real=playerStats(w,p,T);p.ambientNpc=true;const npc=playerStats(w,p,T);
 near(real.attack/npc.attack,playerAttackLevelScale(999)/levelAttributeScale(999),1e-10);
 for(const k of ['speed','jump','defense','maxHp','maxMana','manaRegen'])assert.equal(real[k],npc[k],k);
});
test('Lv10 and Lv999 actual same-weapon attacks debit monster and player HP at the new ratio',()=>{
 for(const targetLevel of [null,999]){
  const low=fixture(10,targetLevel),high=fixture(999,targetLevel);
  near(high.loss/low.loss,10.98/1.09,.15);
  assert.equal(high.view.stats.attackLevelScale,10.98);
  assert.equal(equipmentStatRows(high.view).find(r=>r.label==='ATK').level,998);
  console.log('actual HP loss target='+ (targetLevel??'monster')+': Lv10='+low.loss.toFixed(2)+' Lv999='+high.loss.toFixed(2));
 }
});
test('new level bonus cannot alone one-shot a fresh low-level PvP target, artwork and existing headshots unaffected',()=>{
 const low=fixture(999,1);assert.ok(low.loss<=low.maxHp*.65+1e-6&&low.remaining>0);
 const w=createInitialWorld(T),a=actor('caster',[75,0,0]),b=actor('victim',[75,0,3]);
 const p=ensureProfile(w,a.key,a.name,a.color,T),v=ensureProfile(w,b.key,b.name,b.color,T);
 p.level=999;v.level=1;refreshStats(w,v,T);v.hp=v.maxHp;
 const hit=damagePlayer(w,p,b,100,T+1000,'pvp',a.position);
 assert.ok(hit.damage<=v.maxHp*.65+1e-6&&v.hp>0);
 v.hp=v.maxHp;
 const artwork=damagePlayer(w,p,b,20,T+2000,'artwork',a.position);
 assert.ok(artwork.damage>0);
 v.hp=v.maxHp;const headshot=damagePlayer(w,p,b,1,T+3000,'pvp',a.position,'headshot',null,true);
 assert.equal(headshot.defeated,true);
});
