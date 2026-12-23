import {applyWeaponTraits,effectActive} from '../reletter/server/combat-effects.js';
import {originalEquipmentGame} from './fusion-adapter.js';
export {effectActive};
export function applyStatus(world,source,target,weapon,shot,now){
 if(!target||target.admin||target.hp<=0)return;
 const game={...originalEquipmentGame(source,world),boss:target,hits:{[source.key]:Math.max(0,(source.maxHp-source.hp)/10)}};
 const resolved={...shot,shooter:source.key,damage:shot.damage/10};
 const previous=Object.fromEntries(Object.entries(target.effects||{}).map(([key,value])=>[key,value.until]));
 applyWeaponTraits(game,{...weapon,damage:weapon.damage/10},resolved,now);
 // RELETTER's old 400ms lightning stun immobilises monsters. Temple's electric
 // effect MUST block attacks but never movement; replace that new stun.
 if((weapon.family==='lightning'||weapon.element==='electric')&&
    target.effects?.stun?.owner===source.key&&target.effects.stun.until<=now+400)
   delete target.effects.stun;
 // Rarity extends every newly inflicted debuff without multiplying older
 // stacks each time the same persistent fire or vine hits again.
 // Temple's six elemental responses are authoritative and generated only after a real hit.
 applyElementalHit(target,source,{...weapon,gmTuning:null,ultimateHit:!!shot.ultimate},now);
 const durationScale=Math.max(1,Math.min(2.4,Number(shot.qualityDuration)||1));
 for(const [key,effect] of Object.entries(target.effects||{})){
  if(effect.owner!==source.key)continue;
  // Legacy traits may replace the owner/power without extending duration.
  // Never leave an old BOSS marker on an ordinary player's status.
  if(['burn','poison','bleed'].includes(key)){
   if(source.bossCasterLevel>0)effect.drawnBossLevel=source.bossCasterLevel;else delete effect.drawnBossLevel;
   if(source.wildCasterLevel>0)effect.drawnWildLevel=source.wildCasterLevel;else delete effect.drawnWildLevel;
  }
  if(effect.until<=(previous[key]||0))continue;
  if(source.guard){effect.guardHit=true;effect.drawnOwner=source.guard.owner;}
  if(source.key?.startsWith('paper:')&&['burn','poison','bleed'].includes(key))effect.drawnName=source.name;
  const quality=['freeze','root','confuse','dazzle','soaked'].includes(key)?1:durationScale;
  const gm=weapon.gmTuning||{};effect.until=now+Math.round((effect.until-now)*quality*(gm.effectDuration??1));effect.power*=gm.effectPower??1;
 }
 // Fusion echoes are separate server-owned projectiles. Their actual contact
 // calls applyElementalHit(..., 0.2); never proc the ingredient's full-strength
 // legacy traits here on the primary weapon's hit.
 source.hp=Math.min(source.maxHp,source.maxHp-game.hits[source.key]*10);
 if(resolved.knockback)target.impulse={id:now,vector:resolved.knockback};
}
// Same original durations/tick schedule; 10x damage converts RELETTER HP to Temple HP.
export function tickStatus(target,now,deal){let changed=false;for(const [key,e]of Object.entries(target.effects||{})){
 if(['burn','poison','bleed'].includes(key)&&target.hp>0){const ticks=Math.max(0,Math.floor((Math.min(now,e.until)-e.next)/1000)+1);if(ticks){deal(e.owner,e.power*ticks*10,e.guardHit,e.drawnOwner,e.drawnName,e.drawnBossLevel,e.drawnWildLevel);e.next+=ticks*1000;changed=true;}}
 if(now>=e.until){delete target.effects[key];changed=true;}
 }return changed;}

// Independent of the legacy RELETTER traits, so the same status rules apply
// to both human fighters and enemy actors on server-authorised contact.
export function applyElementalHit(target,source,weapon,now,scale=1){
 if(!target||target.admin||target.hp<=0||!weapon)return null;
 target.effects??={};target.effectLocks??={};
 const e=target.effects,locks=target.effectLocks,owner=source?.key||'environment',strength=Math.max(.05,Math.min(1,Number(scale)||1));
 const powerScale=weapon.gmTuning?.effectPower??1,durationScale=weapon.gmTuning?.effectDuration??1;
 const put=(key,duration,power=0,cooldown=0)=>{duration=Math.max(0,Math.round(duration*strength*durationScale));power*=strength*powerScale;
  if(cooldown&&(locks[key]||0)>now)return null;
  e[key]={owner,power,...(owner.startsWith('paper:')&&['burn','poison','bleed'].includes(key)?{drawnName:source.name,...(source.bossCasterLevel>0?{drawnBossLevel:source.bossCasterLevel}:{}),...(source.wildCasterLevel>0?{drawnWildLevel:source.wildCasterLevel}:{})}:{}),...(source?.guard?{guardHit:true,drawnOwner:source.guard.owner}:{}),until:now+duration,next:now+1000};
  if(cooldown)locks[key]=now+cooldown;
  return key;
 };
 // Ice and plant are distinct: ice prevents every action, while vines only
 // restrain locomotion, leaving look and attacks available.
 const family=weapon.family;
 if(family==='lightning'||['electric','lightning','thunder'].includes(weapon.element))
   return put('paralysis',1500,0,5000);
 if(family==='ice'){
  if((locks.freeze||0)<=now){
   delete e.slow;
   return put('freeze',3000,0,6000);
  }
  // Freeze is a per-target 6s proc lock, NOT a 6s weapon cooldown.
  // Every other charged frost contact can still slow movement by 30%.
  e.slow={owner,power:.30*strength*powerScale,until:now+Math.round(3000*strength*durationScale),next:now+1000};
  return 'slow';
 }
 // Coconut palm ultimate binds legs for three seconds, independently
  // rate-limited to once per six seconds. The player can still aim and attack.
  if(family==='palm'&&weapon.id?.startsWith('palm-')&&weapon.ultimateHit)
   return put('root',3000,0,6000);
  if(['planter','petal','palm','whip'].includes(family)&&!weapon.exotic)
   return put('root',1000,0,5000);
 if(family==='fire'||weapon.element==='fire'){
  if(!e.burn||e.burn.until<=now)return put('burn',5000,1);
  return 'burn';
 }
 if(weapon.element==='water'||family==='water') {
  e.soaked={owner,power:.5*strength*powerScale,until:now+Math.round(5000*strength*durationScale),next:now+1000};
  return 'soaked';
 }
 if(weapon.element==='dark')return put('confuse',3000,0,10000);
 if(weapon.element==='light'||family==='saber'||family==='beam')return put('dazzle',3000,0,10000);
 return null;
}
