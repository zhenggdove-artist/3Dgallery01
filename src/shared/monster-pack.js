import {MONSTER_SPAWNS,ARENA_RADIUS,insideArtSanctuary,insideArena} from './arena.js';
import {ISLAND_ENEMIES,ENEMY_HEIGHT,ENEMY_RADIUS} from './island-combat.js';
const rngInt=(rng,n)=>Math.min(n-1,Math.floor(Math.max(0,Math.min(.999999,rng()))*n));
export const MONSTER_PACK_SIZE=10;
export const MONSTER_SCALE=6;
export const WILD_MIN_SECONDS=10,WILD_MAX_SECONDS=86400;
// Existing managed drawings retain their configured interval. Only newly
// created drawings and records lacking a valid interval use the type default.
export function wildRespawnSeconds(record){
 const seconds=Number(record?.respawnSeconds);
 return Number.isInteger(seconds)&&seconds>=WILD_MIN_SECONDS&&seconds<=WILD_MAX_SECONDS?seconds:record?.boss===true?300:60;
}

// These live test entities have no spawn slots or respawn schedule.
export const MAX_GM_TEST_MONSTERS=10;
export function spawnGmTestMonster(world,position,now=Date.now(),{guardian=false}={}){
 if(!insideArena(position))return {error:'Invalid GM position'};
 const mobs=world.monsters??=[];
 // Guard callers already enforce the per-owner cap. The unrelated GM test
 // budget must not deny someone their own guardian because others summoned.
 if(!guardian&&mobs.filter(m=>m?.gmTest===true&&!m.wildSpawnId&&!m.paperBrain?.owner&&m.active).length>=MAX_GM_TEST_MONSTERS)return {error:'GM test Art Master limit reached'};
 const model=ISLAND_ENEMIES[0],maxHp=350;
 const monster={id:crypto.randomUUID(),gmTest:true,active:true,model,variant:model,position:[...position],hp:maxHp,maxHp,skills:[],generation:1,spawnedAt:now,nextAttackAt:now+1800,attackStyles:true,level:1,bodyHeight:ENEMY_HEIGHT,bodyRadius:ENEMY_RADIUS,attackRadius:4.5,damage:10};
 mobs.push(monster);return {monster};
}
export function monsterPosition(rng=Math.random,others=[]){
 for(let t=0;t<64;t++){
  const angle=rng()*Math.PI*2,distance=63+Math.sqrt(rng())*25;
  const p=[Math.cos(angle)*distance,0,Math.sin(angle)*distance];
  if(!insideArtSanctuary(p)&&Math.hypot(p[0],p[2])<=ARENA_RADIUS-2&&others.every(m=>Math.hypot(p[0]-m.position[0],p[2]-m.position[2])>12))return p;
 }
 // Deterministic recovery for repeated or constrained RNG: ten groups
 // must not stack on the same site even when the random sampler fails.
 for(let ring=0;ring<3;ring++){
  const r=76+ring*4,slots=MONSTER_PACK_SIZE*3;
  for(let offset=0;offset<slots;offset++){
   const a=(others.length+offset)*Math.PI*2/slots;
   const p=[Math.cos(a)*r,0,Math.sin(a)*r];
   if(!insideArtSanctuary(p)&&Math.hypot(p[0],p[2])<=ARENA_RADIUS-2&&
      others.every(m=>Math.hypot(p[0]-m.position[0],p[2]-m.position[2])>12))return p;
  }
 }
 const a=others.length*Math.PI*2/MONSTER_PACK_SIZE,r=76;
 return [Math.cos(a)*r,0,Math.sin(a)*r];
}
export function spawnMonsterPack(world,now=Date.now(),rng=Math.random){
 world.monsters??=[];let changed=false;
 // A command can precede the first natural tick. Move an early test suffix
 // aside only in that case; normal full packs retain the original hot path.
 const lastRegularIndex=Math.min(world.monsters.length,MONSTER_PACK_SIZE)-1;
 const earlyTest=world.monsters[lastRegularIndex]?.gmTest===true?world.monsters.findIndex(m=>m?.gmTest===true):-1;
 const extras=earlyTest>=0?world.monsters.splice(earlyTest):null;
 for(let i=0;i<MONSTER_PACK_SIZE;i++){
  const old=world.monsters[i];
  // Persisted Durable Object rooms may still contain animals or auntie from
  // older deployments. Convert those active slots in place on the next tick.
  if(old?.active){
   // Reject invalid persisted coordinates instead of hiding an entire slot indefinitely.
   if(!Array.isArray(old.position)||old.position.length!==3||!old.position.every(Number.isFinite)){
    old.active=false;changed=true;
   }else{
   const model=ISLAND_ENEMIES[i%ISLAND_ENEMIES.length];
   if(!ISLAND_ENEMIES.includes(old.model)||old.model!==model||old.variant!==model){
    old.model=model;old.variant=model;old.skills=[];old.patrolTarget=null;changed=true;
   }
   continue;
   }
  }
  // Respawn a fallen creature at another safe perimeter position. Each slot
  // retains its model identity to avoid loading duplicate 6x asset variants.
  const peers=world.monsters.filter((m,n)=>n!==i&&m?.active);
  const position=monsterPosition(rng,peers),model=ISLAND_ENEMIES[i%ISLAND_ENEMIES.length];
  const generation=(old?.generation||0)+1,maxHp=350+45*(i%5);
  world.monsters[i]={
   id:crypto.randomUUID(),slot:i,active:true,model,variant:model,position,
   hp:maxHp,maxHp,skills:[],generation,spawnedAt:now,
   nextAttackAt:now+1800+(i%5)*230,nextSpawnAt:now,attackStyles:true,
   level:Math.max(1,Math.floor(generation/4)+1),bodyHeight:ENEMY_HEIGHT,
   bodyRadius:ENEMY_RADIUS,attackRadius:4.5,damage:10+(i%5)*2
  };
  changed=true;
 }
 if(world.monsters.length>MONSTER_PACK_SIZE&&!world.monsters[MONSTER_PACK_SIZE]?.gmTest){world.monsters.length=MONSTER_PACK_SIZE;changed=true;}
 if(extras){world.monsters.push(...extras);changed=true;}
 return changed;
}
