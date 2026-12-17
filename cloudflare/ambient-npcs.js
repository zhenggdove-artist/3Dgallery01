// Room-owned actors: no sessions, accounts, private inventory or social records.
import {SHOP_ITEMS,attackStats,itemById} from '../src/shared/catalog.js';
import {isOfficialShopItem} from '../src/shared/artist-market.js';
import {isDelisted} from '../src/shared/shop-retirement.js';
import {createProfile,applyAction,canPlaceStuff,validateState} from '../src/shared/temple-rules.js';
import {refreshStats} from '../src/shared/player-stats.js';
import {effectActive} from '../src/shared/combat-status.js';
import {insideArena,insideSafeZone,nearbySnapshotRows,gmHouseBlocked,PLATFORMS} from '../src/shared/arena.js';
import {CITY_LOTS,cityBlocked,cityWallPoint,paintPointInReach,cityStage,CITY_MAX_HP} from '../src/shared/city-layout.js';

export const AMBIENT_PREFIX='ambient-npc:';
export const MAX_AMBIENT_NPCS=10,MAX_NPC_HOUSES=12,MAX_NPC_STROKES=64;
const namesEn=['UnpaidIntern','404 Angel','Museum Rat','Posthuman Kevin','Rotten JPEG','Soft Error','Fake Curator','Wet Cement','Offline God','Wrong Number','Grandma.exe','Public Static','Ghost Invoice','No Signal','Half a Chair'];
const namesZh=['地瓜形上學','雞腿沒有靈魂','衛生紙大法師','隔壁的宇宙','沒有插座的神','前任雕塑','電鍋裡的鬼','阿嬤不在線','野生策展人','廢話資產','違章天使','不是那隻貓','免費空氣','走失的佛','失眠的土豆'];
const colors=['#ca728d','#5b97ae','#d8bc64','#bca3d6','#75ab8b','#d88b55','#ac92d4','#b6b5a4'];
const slots=['weapon','head','outfit','wings'];
const shopBySlot=Object.fromEntries(slots.map(slot=>[slot,SHOP_ITEMS.filter(i=>i.slot===slot&&isOfficialShopItem(i))]));
const pick=(xs,r)=>xs[Math.min(xs.length-1,Math.floor(r()*xs.length))];
const between=(r,a,b)=>a+r()*(b-a);
const round=n=>+n.toFixed(3);
const dist2=(a,b)=>(a[0]-b[0])**2+(a[2]-b[2])**2;
export const isAmbientKey=key=>typeof key==='string'&&key.startsWith(AMBIENT_PREFIX);
const agentsOf=w=>w.ambientNpcs?.agents||[];
export const ambientProfile=(w,key)=>isAmbientKey(key)?agentsOf(w).find(a=>a.key===key)?.profile:undefined;

function freePosition(w,p,from=null){
 if(!insideArena(p,-2)||insideSafeZone(p)||cityBlocked(p[0],p[2],p[1]+.01,w.cityDamage||{},.32))return false;
 const nearby=nearbySnapshotRows(w.structures||[],p[0],p[2],64);
 if(gmHouseBlocked(nearby,p[0],p[2],p[1],.32,from?.[0],from?.[2]))return false;
 if(nearby.some(s=>s.hp>0&&s.kind==='cube'&&dist2(p,s.position)<4))return false;
 if(PLATFORMS.some(x=>dist2(p,x.position)<(Math.max(x.size[0],x.size[2])*.5+.7)**2))return false;
 return true;
}
function spawnPoint(w,i,r,actors=[]){
 const angle=i*Math.PI*2/10+between(r,-.2,.2),base=i%6===1?82:20;
 for(let k=0;k<16;k++){
  const a=angle+k*.41,rad=base+k*2.4;
  const p=[round(Math.cos(a)*rad),0,round(Math.sin(a)*rad)];
  if(freePosition(w,p)&&!actors.some(x=>dist2(x.position,p)<16))return p;
 }
 for(let k=0;k<16;k++){const a=angle+k*.41,p=[round(Math.cos(a)*74),0,round(Math.sin(a)*74)];if(freePosition(w,p)&&!actors.some(x=>dist2(x.position,p)<16))return p;}
 return null;
}
function equipNpc(w,p,r){
 for(const slot of slots){const options=shopBySlot[slot].filter(i=>!isDelisted(w,i.id));p.equipment[slot]=pick(options,r)?.id||null;}
 p.inventory=Object.values(p.equipment).filter(Boolean);
 p.starterWeaponId=p.equipment.weapon;p.starterChoicePending=false;p.wallet=0;
}
function createAgent(w,i,now,r,names,actors){
 const position=spawnPoint(w,i,r,actors);if(!position)return null;
 const key=AMBIENT_PREFIX+i,pool=(i%2===0?namesZh:namesEn).filter(n=>!names.has(n)),name=pick(pool,r),color=pick(colors,r);
 if(!name)return null;names.add(name);
 const profile=createProfile(key,name,color,now);profile.ambientNpc=true;
 equipNpc(w,profile,r);refreshStats(w,profile,now);profile.hp=profile.maxHp;
 return {key,profile,position,rotation:round(between(r,-Math.PI,Math.PI)),animation:'idle',personality:i%6,mode:'idle',goal:null,target:null,nextThink:now+between(r,1200,5500),nextStep:now+between(r,0,500),nextAttack:now+between(r,2500,6500),lastRespawnAt:0};
}
export function ambientActors(w){
 return agentsOf(w).map((a,i)=>({id:a.key,key:a.key,name:a.profile.name,color:a.profile.color,role:'fighter',seat:i,position:a.position,rotation:a.rotation,npc:true,admin:false}));
}
export function attachAmbientProfiles(w){
 for(const a of agentsOf(w))if(!Object.hasOwn(w.profiles,a.key))w.profiles[a.key]=a.profile;
}
export function detachAmbientProfiles(w){
 for(const a of agentsOf(w))if(w.profiles[a.key]===a.profile)delete w.profiles[a.key];
}
export function ambientSnapshot(w){
 return agentsOf(w).map(a=>{const p=a.profile;return {key:a.key,id:a.key,name:p.name,color:p.color,role:'fighter',npc:true,state:{position:a.position,rotation:a.rotation,animation:a.animation},profile:{key:a.key,level:p.level,hp:p.hp,maxHp:p.maxHp,equipment:p.equipment,deadUntil:p.deadUntil,spawnProtectedUntil:p.spawnProtectedUntil||0,effects:p.effects||{},hitReaction:p.hitReaction||null,admin:false}};});
}
// Bounded room record in the existing combat journal, not in real profiles.
export function prepareAmbientNpcs(w,enabled,now,realActors=[],r=Math.random){
 if(!enabled){
  if(!w.ambientNpcs)return false;
  detachAmbientProfiles(w);delete w.ambientNpcs;
  w.persistentAttacks=(w.persistentAttacks||[]).filter(a=>!isAmbientKey(a.owner));
  for(const field of ['prismLocks','tidalLocks'])for(const key of Object.keys(w[field]||{}))if(isAmbientKey(key))delete w[field][key];
  for(const p of Object.values(w.profiles||{}))for(const [key,e] of Object.entries(p.effects||{}))if(isAmbientKey(e?.owner))delete p.effects[key];
  w.revision=(w.revision||0)+1;return true;
 }
 if(w.ambientNpcs)return false;
 const count=5+Math.min(5,Math.floor(r()*6)),names=new Set(),agents=[];
 for(let i=0;i<count;i++){const a=createAgent(w,i,now,r,names,realActors.concat(agents));if(a)agents.push(a);}
 if(!agents.length)return false;
 w.ambientNpcs={agents,nextBuildAt:now+18000,nextPaintAt:now+12000,lastStepAt:0};
 return true;
}
function walk(w,a,goal,now){
 const dx=goal[0]-a.position[0],dz=goal[2]-a.position[2],d=Math.hypot(dx,dz);
 if(d<.6){a.animation='idle';return false;}
 const speed=3.6+(a.personality%3)*.4,step=Math.min(d,speed*.5),heading=Math.atan2(dz,dx);
 for(const offset of [0,.55,-.55,1.1,-1.1]){
  const angle=heading+offset,c=Math.cos(angle),s=Math.sin(angle);
  const middle=[a.position[0]+c*step*.5,0,a.position[2]+s*step*.5],p=[round(a.position[0]+c*step),0,round(a.position[2]+s*step)];
  if(!freePosition(w,middle,a.position)||!freePosition(w,p,a.position))continue;
  const checked=validateState({position:a.position,rotation:a.rotation,animation:a.animation},{position:p,rotation:Math.atan2(c,s),animation:'walk'},500,'fighter',null,null,now,{cityDamage:w.cityDamage||{},structures:nearbySnapshotRows(w.structures||[],p[0],p[2],64),spacePaint:w.spacePaint,effects:a.profile.effects});
  if(checked.error||checked.authority?.kind==='immobilized')continue;
  a.position.splice(0,3,...p);a.rotation=round(Math.atan2(c,s));a.animation='walk';return true;
 }
 a.animation='idle';a.nextThink=Math.min(a.nextThink,now+500);return false;
}
function nearbyTarget(w,a,actors,now){
 const lastHit=(w.damageEvents||[]).slice(-24).reverse().find(e=>e.target===a.key&&e.owner&&now-e.time<12000);
 let best=null,score=-Infinity;
 for(const t of actors){if(t.key===a.key||insideSafeZone(t.position))continue;
  const p=w.profiles[t.key];if(!p||p.hp<=0||p.focusMode===true||p.starterChoicePending||(p.admin&&p.gmInvincible!==false)||(p.spawnProtectedUntil||0)>now)continue;
  const d=dist2(a.position,t.position);if(d>38*38||Math.abs(t.position[1]-a.position[1])>4)continue;
  const value=40-Math.sqrt(d)+(lastHit?.owner===t.key?35:0)+(a.personality===3?12*(1-p.hp/Math.max(1,p.maxHp)):0);
  if(value>score){best=t;score=value;}
 }
 return best;
}
function paintGoal(w,a,r){
 // Select a few nearest buildings only on a paint decision (never per frame).
 const nearby=[];
 for(const lot of CITY_LOTS){if(cityStage(w.cityDamage?.[lot.id]?.hp??CITY_MAX_HP)===3)continue;
  const d=(lot.x-a.position[0])**2+(lot.z-a.position[2])**2;
  if(nearby.length===5&&d>=nearby[4].d)continue;
  nearby.push({lot,d});nearby.sort((x,y)=>x.d-y.d);if(nearby.length>5)nearby.pop();
 }
 let best=null,d=Infinity;
 for(const {lot} of nearby)for(const wall of ['front','back','left','right']){
  const v=Math.min(.9,Math.max(.6,1-1.7/lot.height)),u=between(r,.3,.7);
  const p=cityWallPoint(lot,wall,u,v,4);if(!p)continue;p[1]=0;
  const dd=dist2(a.position,p);if(dd<d&&freePosition(w,p)){d=dd;best={lotId:lot.id,wall,u,v,goal:p};}
 }
 return best;
}
function decide(w,a,actors,now,r){
 const target=nearbyTarget(w,a,actors,now),chance=r(),p=a.personality;
 if(target&&(p===0||p===3||p===4||chance<.28)){
  a.mode='fight';a.target=target.key;a.goal=null;a.nextThink=now+between(r,2000,4200);return;
 }
 if((p===1||chance<.12)&&now>=w.ambientNpcs.nextPaintAt){
  const paint=paintGoal(w,a,r);if(paint){a.mode='paint';a.paint=paint;a.goal=paint.goal;a.nextThink=now+45000;return;}
 }
 if((p===2||chance<.2)&&now>=w.ambientNpcs.nextBuildAt){
  a.mode='build';a.goal=null;a.nextThink=now+2500;return;
 }
 if(chance<.2){a.mode='idle';a.goal=null;a.animation='idle';a.nextThink=now+between(r,2500,6500);return;}
 const direction=between(r,-Math.PI,Math.PI),distance=between(r,6,24);
 a.mode='wander';a.goal=[a.position[0]+Math.cos(direction)*distance,0,a.position[2]+Math.sin(direction)*distance];
 a.nextThink=now+between(r,4000,10000);
}
function buildNpc(w,a,actors,now,r){
 w.ambientNpcs.nextBuildAt=now+between(r,60000,120000);
 if((w.structures||[]).filter(s=>isAmbientKey(s.owner)).length>=MAX_NPC_HOUSES)return false;
 for(let i=0;i<4;i++){
  const angle=between(r,0,Math.PI*2),d=between(r,7,10),p=[round(a.position[0]+Math.cos(angle)*d),0,round(a.position[2]+Math.sin(angle)*d)],seed=Math.floor(r()*1000000000);
  if(!freePosition(w,p)||actors.some(x=>dist2(x.position,p)<49)||nearbySnapshotRows(w.structures,p[0],p[2],64).some(s=>s.hp>0&&dist2(s.position,p)<64)||!canPlaceStuff(w,a.position,p,'house',actors,seed,angle))continue;
  w.structures=[...w.structures];
  const result=applyAction(w,actors.find(x=>x.key===a.key),{action:'build',kind:'house',stuff:true,position:p,rotation:angle,seed},{now,actors,rng:r});
  if(result.structure)return true;
 }
 return false;
}
function paintNpc(w,a,actors,now,r){
 const paint=a.paint,lot=CITY_LOTS.find(l=>l.id===paint?.lotId);if(!lot)return false;
 if(!paintPointInReach(a.position,cityWallPoint(lot,paint.wall,paint.u,paint.v),paint.wall))return false;
 w.ambientNpcs.nextPaintAt=now+between(r,30000,60000);
 let count=0;for(const walls of Object.values(w.wallPaint||{}))for(const strokes of Object.values(walls||{}))for(const s of strokes||[])if(isAmbientKey(s.owner))count++;
 if(count>=MAX_NPC_STROKES)return false;
 const {u,v,wall,lotId}=paint,points=[],style=Math.floor(r()*3);
 for(let i=0;i<11;i++){const t=i/10,x=style===0?u+(t-.5)*.28:u+Math.sin(t*Math.PI*(style===1?2:3))*.12,y=style===0?v+Math.sin(t*Math.PI*3)*.055:v+(t-.5)*.18;points.push([Math.max(.02,Math.min(.98,x)),Math.max(.03,Math.min(.97,y))]);}
 // Frozen combat-cache archive: copy only the edited containers.
 const old=w.wallPaint||{},oldLot=old[lotId]||{};w.wallPaint={...old,[lotId]:{...oldLot,[wall]:[...(oldLot[wall]||[])]}};
 const result=applyAction(w,actors.find(x=>x.key===a.key),{action:'paint-building',stroke:{lotId,wall,tool:'brush',color:pick(colors,r),size:.09,points}},{now,actors,rng:r});
 if(!result.paintStroke)w.wallPaint=old;
 return !!result.paintStroke;
}
// One existing room cadence: no timers or navigation mesh; at most two
// new normal attacks per half-second, and one low-frequency paint/build budget.
export function stepAmbientNpcs(w,actors,now,r=Math.random){
 const room=w.ambientNpcs;if(!room||now-room.lastStepAt<500)return {changed:false,attacks:[]};
 room.lastStepAt=now;const attacks=[];let budget=2;
 for(const a of room.agents){
  if(now<a.nextStep)continue;a.nextStep=now+500;
  const p=a.profile;if(p.hp<=0||p.deadUntil>now){a.animation='idle';continue;}
  if((p.lastRespawnAt||0)>a.lastRespawnAt){a.lastRespawnAt=p.lastRespawnAt;const spawn=spawnPoint(w,Number(a.key.slice(AMBIENT_PREFIX.length)),r,actors.filter(t=>t.key!==a.key));if(spawn)a.position.splice(0,3,...spawn);a.mode='idle';a.nextThink=now+2000;}
  if(slots.some(slot=>p.equipment[slot]&&isDelisted(w,p.equipment[slot]))){equipNpc(w,p,r);refreshStats(w,p,now);}
  if(effectActive(p,'freeze',now)||effectActive(p,'stun',now)||effectActive(p,'root',now)){a.animation='idle';continue;}
  if(now>=a.nextThink)decide(w,a,actors,now,r);
  const actor=actors.find(t=>t.key===a.key);if(!actor)continue;
  if(a.mode==='fight'){
   const target=actors.find(t=>t.key===a.target),tp=target&&w.profiles[target.key],weapon=itemById(p.equipment.weapon);
   if(!target||!tp||tp.hp<=0||tp.focusMode||insideSafeZone(target.position)||!weapon||dist2(a.position,target.position)>50*50){a.nextThink=now;a.animation='idle';continue;}
   const range=Math.min(24,Math.max(1,attackStats(weapon,0).range||2))*.78,d=Math.sqrt(dist2(a.position,target.position));
   if(p.hp<p.maxHp*.22&&a.personality!==0&&d<8){
    const dx=a.position[0]-target.position[0],dz=a.position[2]-target.position[2];walk(w,a,[a.position[0]+dx,0,a.position[2]+dz],now);continue;
   }
   if(d>range){walk(w,a,target.position,now);continue;}
   a.animation='idle';const dx=target.position[0]-a.position[0],dz=target.position[2]-a.position[2];a.rotation=round(Math.atan2(dx,dz));
   if(now>=a.nextAttack&&budget>0&&!effectActive(p,'paralysis',now)&&(p.spawnProtectedUntil||0)<=now){
    a.nextAttack=now+between(r,1500,3100);budget--;
    const origin=[a.position[0],a.position[1]+1.15,a.position[2]],direction=[dx,target.position[1]+1.15-origin[1],dz];
    if(Math.hypot(...direction)>.01){
     const result=applyAction(w,actor,{action:'attack',charge:0,direction,origin,scoped:weapon.id==='black-cat',aimMode:weapon.id==='black-cat'?'scope':'shoulder'},{now,actors,rng:r});
     if(result.attackEvent)attacks.push(result.attackEvent);
    }
   }
  }else if(a.mode==='build'){
   if(now>=room.nextBuildAt)buildNpc(w,a,actors,now,r);
   a.animation='idle';a.nextThink=now+between(r,1500,3500);a.mode='idle';
  }else if(a.mode==='paint'){
   if(now<room.nextPaintAt){a.nextThink=now;a.mode='idle';continue;}
   if(dist2(a.position,a.goal)>9)walk(w,a,a.goal,now);
   else{paintNpc(w,a,actors,now,r);a.animation='idle';a.mode='idle';a.nextThink=now+3000;}
  }else if(a.mode==='wander'&&a.goal){
   if(!walk(w,a,a.goal,now))a.nextThink=Math.min(a.nextThink,now+500);
  }else a.animation='idle';
 }
 return {changed:true,attacks};
}
