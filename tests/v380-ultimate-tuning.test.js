import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEMS,itemById} from '../src/shared/catalog.js';
import {createInitialWorld,ensureProfile,applyAction,tickPrismChannels,tickTidalChannels,tickWorld,migrateWorld} from '../src/shared/temple-rules.js';
import {channelInterval} from '../src/shared/weapon-abilities.js';
import {tuningVariant,tuningFields,tunedEquipment,linkedEquipmentTuning,equipmentTuning,tuningDamageRatio,weaponManaQuote} from '../src/shared/equipment-tuning.js';

const start=4e6;
function fixture(id){
 const world=createInitialWorld(start),gm={key:'gm',name:'GM',role:'fighter',position:[65,0,0],admin:true,color:'#ffffff'};
 const p=ensureProfile(world,gm.key,gm.name,gm.color,start,true);
 p.inventory.push(id);p.equipment.weapon=id;
 world.monster={id:'target',active:true,model:'uncle',variant:'uncle',position:[65,0,7],hp:50000,maxHp:50000,nextAttackAt:start+100000,skills:[]};
 const act=(time,body,actor=gm)=>applyAction(world,actor,body,{now:start+time,actors:[actor],rng:()=>.5});
 const tune=(values,actor=gm)=>act(0,{action:'gm-equipment-tuning',itemId:id,values},actor);
 const cast=channel=>{
  assert.ok(act(1000,{action:'attack',phase:'charge'}).charging);
  const r=act(4000,{action:'attack',direction:[0,0,1],charge:1,...(channel?{phase:'channel',startChannelV089:true}:{})});
  assert.ok(r.attackEvent,r.error);
  return r.attackEvent;
 };
 return {world,p,gm,tune,cast};
}
test('V380 each ultimate has one DPS control and GM interval edits keep normal cooldowns independent',()=>{
 for(const item of ITEMS.filter(i=>i.slot==='weapon')){
  const fields=tuningFields(item);
  const controls=fields.filter(f=>f.label.includes('DPS'));
  assert.equal(controls.length,item.id==='black-cat'?0:1,item.id);
  if(controls.length)assert.ok(Number.isFinite(controls[0].value),item.id);
 }
 const {world,tune,gm}=fixture('storm-3'),w=itemById('storm-3');
 for(const n of [0,-1,99,250.2,4001,NaN,'500'])assert.ok(tune({ultimateIntervalMs:n}).error);
 assert.match(tune({ultimateIntervalMs:250},{...gm,admin:false}).error,/GM/);
 assert.ok(!tune({ultimateIntervalMs:250,ultimateDamage:42}).error);
 const effective=tunedEquipment(world,w);
 assert.equal(effective.cooldown,w.cooldown);assert.equal(channelInterval(effective),250);
 assert.equal(equipmentTuning(world,itemById('storm-5')).ultimateIntervalMs,250);
 assert.equal(tuningDamageRatio(world,w,false),1);
 assert.equal(weaponManaQuote(world,w).pulse,3.25);
 const saved=migrateWorld(JSON.parse(JSON.stringify(world)));
 assert.equal(equipmentTuning(saved,w).ultimateIntervalMs,250);
 assert.ok(!tune(null).error);
 assert.equal(channelInterval(tunedEquipment(world,w)),w.cooldown);
 assert.equal(equipmentTuning(world,w).ultimateIntervalMs,undefined);
});
test('V380 derived charged DPS converts once, respects edited cadence and rejects ambiguous or invalid values',()=>{
 const item=tuningVariant('saber-3'),world=createInitialWorld(start);
 const overrides=linkedEquipmentTuning(world,item,{ultimateDps:150,chargeMs:1200}).overrides;
 const t=equipmentTuning({equipmentTuning:overrides},item);
 assert.equal(t.ultimateDamage,180);assert.equal(t.ultimateDps,undefined);
 assert.equal(tuningFields(item,{equipmentTuning:overrides}).find(f=>f.key==='ultimateDps').value,150);
 for(const values of [{ultimateDps:Infinity},{ultimateDps:-1},{ultimateDps:0,ultimateDamage:1},{ultimateDps:1e6,chargeMs:60000},{ultimateIntervalMs:300}])assert.throws(()=>linkedEquipmentTuning(world,item,values));
 assert.throws(()=>linkedEquipmentTuning(world,tuningVariant('black-cat'),{ultimateDps:1}));
});
test('V380 changing a discrete channel hit interval preserves the requested base DPS',()=>{
 for(const [id,ms] of [['ember-3',200],['nova-3',500],['storm-3',1500],['bloom-3',1650]]){
  const before=fixture(id),after=fixture(id);
  assert.ok(!after.tune({ultimateIntervalMs:ms/2}).error);
  const base=before.cast(true),changed=after.cast(true);
  assert.ok(Math.abs(base.damage-2*changed.damage)<.01,id);
  assert.equal(after.world.persistentAttacks.find(f=>f.weapon===id||id==='nova-3'&&f.kind==='vortex').gmTuning.ultimateIntervalMs,ms/2);
 }
});
test('V380 guided channels respect the configured first hit and per-second damage',()=>{
 for(const [id,tick] of [['tide-3',tickTidalChannels],['prism-3',tickPrismChannels]]){
  const {world,gm,tune,cast,p}=fixture(id);
  assert.ok(!tune({ultimateDamage:40,ultimateIntervalMs:125}).error);
  cast(true);
  const params=p.tidalChannelStats||p.prismChannelStats;
  assert.equal(params.intervalMs,125);
  const step=ms=>tick(world,[gm],start+4050+ms,()=>.5);
  step(0);const first=world.monster.hp;
  step(124);assert.equal(world.monster.hp,first);
  step(125);assert.ok(world.monster.hp<first,id);
  step(250);assert.ok(world.monster.hp<first,id);
 }
});
test('V380 palm uses the configured number of pulses without extending lifetime',()=>{
 const {world,gm,tune,cast}=fixture('palm-3');
 assert.ok(!tune({ultimateIntervalMs:500,ultimateDps:100}).error);
 assert.equal(equipmentTuning(world,itemById('palm-3')).ultimateDamage,50);
 cast(false);
 const fx=world.persistentAttacks.find(x=>x.weapon==='palm-3');
 for(let i=0;i<30;i++){
  tickWorld(world,{now:start+4000+i*100,actors:[gm],activeFighters:0,rng:()=>.5});
  assert.equal(fx.pulseCount,1+Math.floor(i/5));
 }
 assert.equal(fx.expiresAt-fx.createdAt,3000);
});
