// Room-owned actors: no sessions, accounts, private inventory or social records.
import {SHOP_ITEMS,attackStats,itemById} from '../src/shared/catalog.js';
import {isOfficialShopItem} from '../src/shared/artist-market.js';
import {isDelisted} from '../src/shared/shop-retirement.js';
import {createProfile,applyAction,canPlaceStuff,validateState,NPC_MAX_STANDING_HOUSES,npcMayRaid,recordNpcHouseBuilt} from '../src/shared/temple-rules.js';
import {isChannelStaff} from '../src/shared/weapon-abilities.js';
import {artworkPickupReach} from '../src/shared/artwork-library.js';
import {refreshStats} from '../src/shared/player-stats.js';
import {effectActive} from '../src/shared/combat-status.js';
import {ARENA_RADIUS,insideArena,insideSafeZone,nearbySnapshotRows,gmHouseBlocked,houseBuildY,PLATFORMS} from '../src/shared/arena.js';
import {CITY_LOTS,cityBlocked,cityWallPoint,paintPointInReach,cityStage,CITY_MAX_HP,cityCollisionCandidates} from '../src/shared/city-layout.js';

export const AMBIENT_PREFIX='ambient-npc:';
export const MAX_AMBIENT_NPCS=10,MAX_NPC_HOUSES=NPC_MAX_STANDING_HOUSES,MAX_NPC_STROKES=64;
const AMBIENT_SEAT_BUDGET=25;
export const ambientNpcLimit=realFighters=>Math.max(0,Math.min(MAX_AMBIENT_NPCS,AMBIENT_SEAT_BUDGET-Math.max(0,Math.floor(Number(realFighters)||0))));
const NAME_GROUPS=[
 ['阿宏','小孟','李沛','阿哲','郁婷','陳小安','王大仁','阿川','小美','家豪','筱庭','白先生'],
 ['nora','Mike','leo','Alex H','matt','Daniel','hana','Lina','Sophia','Milo','Jordan','Ivy','Frances','Tommy'],
 ['地瓜形上學','雞腿沒有靈魂','我忘了帶鑰匙','衛生紙大法師','隔壁的宇宙','這不是我的狗','今天不吃香菜','電鍋裡的鬼','阿嬤不在線','廢話資產','違章天使','免費空氣','走失的佛','失眠的土豆','誰偷走我的拖鞋'],
 ['yuki','Haruto','sora_','mikan','みず','夜ふかし','猫の手','하루','민준','달빛','유나','Noé','Lucía','Amélie','Luz','Mateo','Nikolai','Sasha','Anya'],
 ['_void','mon0','miu.exe','0x7f','qwerty','xX_Raven_Xx','toto','h3x','a_a','cat.jpg','lilbean','zZz','ooo','J1N','x_x','kiki'],
 ['UnpaidIntern','404 Angel','Museum Rat','Posthuman Kevin','Rotten JPEG','Soft Error','Wet Cement','Wrong Number','Grandma.exe','Public Static','No Signal','Half a Chair'],
 ['台北下雨了','無名氏','阿寶_77','我係阿明','路人甲','大叔','小宇宙','吃飽沒','小白兔','阿凱今天不在','我在找我朋友','三點半'],
 ['bluu','r1n','player','guest','K','A7','tin','haku','Yo','panda','chou','neo','momo','R']
];
export const AMBIENT_BEHAVIOR_VERSION=3;
function chooseName(i,r,names,style){
 // Distinct styles per room: common names, internet handles, multilingual,
 // local vernacular, surreal aliases, and short gamer names. Numeric
 // suffixes apply only to some handle types, never to the entire roster.
 const group=NAME_GROUPS[style??i%NAME_GROUPS.length],available=group.filter(n=>!names.has(n));
 let name=pick(available,r);
 if(style===7&&name&&r()<.65){const handle=name+Math.floor(between(r,10,9999));if(!names.has(handle))name=handle;}
 if(!name)name=NAME_GROUPS.flat().find(n=>!names.has(n));
 return name;
}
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

function freePosition(w,p,from=null,underDisc=false){
 if(!insideArena(p,-2)||insideSafeZone(p)||cityBlocked(p[0],p[2],p[1]+.01,w.cityDamage||{},.32))return false;
 const nearby=nearbySnapshotRows(w.structures||[],p[0],p[2],24);
 if(gmHouseBlocked(nearby,p[0],p[2],p[1],.32,from?.[0],from?.[2]))return false;
 if(nearby.some(s=>s.hp>0&&s.kind==='cube'&&dist2(p,s.position)<4))return false;
 if(!underDisc&&PLATFORMS.some(x=>dist2(p,x.position)<(Math.max(x.size[0],x.size[2])*.5+.7)**2))return false;
 return true;
}
function spawnPoint(w,i,r,actors=[],count=10,phase=0){
 // One sector per actor, across exhibition outskirts and the outer city.
 // No central-WRITE fallback. Keep the artist near façades and fighters
 // distributed across different annuli, not ten points on one small ring.
 const angle=phase+i*Math.PI*2/count+between(r,-.16,.16);
 const bands=[62,121,83,177,105,205,146,69,192,155],base=bands[i%bands.length];
 for(let k=0;k<40;k++){
  const a=angle+((k%5)-2)*.12,rad=Math.max(52,Math.min(ARENA_RADIUS-8,base+((Math.floor(k/5)%2?1:-1)*Math.floor(k/10)*13)+between(r,-6,6)));
  const p=[round(Math.cos(a)*rad),0,round(Math.sin(a)*rad)];
  if(freePosition(w,p)&&!actors.some(x=>dist2(x.position,p)<(x.npc||x.profile?.ambientNpc?26*26:12*12)))return p;
 }
 for(let k=0;k<48;k++){
  const a=angle+k*.37,rad=64+(k%7)*24,p=[round(Math.cos(a)*rad),0,round(Math.sin(a)*rad)];
  if(freePosition(w,p)&&!actors.some(x=>dist2(x.position,p)<(x.npc||x.profile?.ambientNpc?26*26:12*12)))return p;
 }
 return null;
}
function equipNpc(w,p,r){
 for(const slot of slots){const options=shopBySlot[slot].filter(i=>!isDelisted(w,i.id));p.equipment[slot]=pick(options,r)?.id||null;}
 p.inventory=Object.values(p.equipment).filter(Boolean);
 p.starterWeaponId=p.equipment.weapon;p.starterChoicePending=false;p.wallet=0;
}
function createAgent(w,i,now,r,names,actors,count,phase,style){
 const position=spawnPoint(w,i,r,actors,count,phase);if(!position)return null;
 const key=AMBIENT_PREFIX+i,name=chooseName(i,r,names,style),color=pick(colors,r);
 if(!name)return null;names.add(name);
 const profile=createProfile(key,name,color,now);profile.ambientNpc=true;
 equipNpc(w,profile,r);refreshStats(w,profile,now);profile.hp=profile.maxHp;
 return {key,profile,position,rotation:round(between(r,-Math.PI,Math.PI)),animation:'idle',personality:i%6,mode:'idle',goal:null,target:null,nextThink:now+between(r,100,1800),nextStep:now+between(r,0,500),nextAttack:now+between(r,600,2100),lastRespawnAt:0,spawnIndex:i,moveAt:now,home:position.slice()};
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
 return agentsOf(w).map(a=>{const p=a.profile;return {key:a.key,id:a.key,name:p.name,color:p.color,role:'fighter',npc:true,state:{position:a.position,rotation:a.rotation,animation:a.animation,sampleAt:a.poseAt||a.profile.createdAt||0,spawnAt:a.lastRespawnAt||p.createdAt||0},profile:{key:a.key,level:p.level,hp:p.hp,maxHp:p.maxHp,equipment:p.equipment,deadUntil:p.deadUntil,spawnProtectedUntil:p.spawnProtectedUntil||0,effects:p.effects||{},hitReaction:p.hitReaction||null,admin:false}};});
}
function releaseAmbientActors(w,dropped){
 const keys=new Set(dropped.map(a=>a.key));
 if(!keys.size)return;
 for(const a of dropped){
  if(w.artworks?.[a.artId]?.holder===a.key)w.artworks[a.artId].holder=null;
  if(w.profiles?.[a.key]===a.profile)delete w.profiles[a.key];
 }
 w.persistentAttacks=(w.persistentAttacks||[]).filter(a=>!keys.has(a.owner));
 for(const field of ['prismLocks','tidalLocks'])for(const key of Object.keys(w[field]||{}))if(keys.has(key))delete w[field][key];
 for(const p of Object.values(w.profiles||{}))for(const [key,e] of Object.entries(p.effects||{}))if(keys.has(e?.owner))delete p.effects[key];
 const room=w.ambientNpcs;
 if(keys.has(room.builderKey)){room.builderKey=null;room.builderUntil=0;}
 if(room.turn?.keys?.some(key=>keys.has(key)))room.turn=null;
}
// Bounded room record in the existing combat journal, not in real profiles.
export function prepareAmbientNpcs(w,enabled,now,realActors=[],r=Math.random,connectedCount=realActors.length){
 const limit=ambientNpcLimit(connectedCount);
 enabled=enabled&&limit>0;
 if(!enabled||(w.ambientNpcs&&w.ambientNpcs.behaviorVersion!==AMBIENT_BEHAVIOR_VERSION)){
  if(!w.ambientNpcs)return false;
  releaseAmbientActors(w,agentsOf(w));
  delete w.ambientNpcs;
  // Also clear owner references left by a different behavior version.
  w.persistentAttacks=(w.persistentAttacks||[]).filter(a=>!isAmbientKey(a.owner));
  for(const field of ['prismLocks','tidalLocks'])for(const key of Object.keys(w[field]||{}))if(isAmbientKey(key))delete w[field][key];
  for(const p of Object.values(w.profiles||{}))for(const [key,e] of Object.entries(p.effects||{}))if(isAmbientKey(e?.owner))delete p.effects[key];
  w.revision=(w.revision||0)+1;if(!enabled)return true;
 }
 if(w.ambientNpcs){
  const room=w.ambientNpcs;
  if(room.agents.length>limit){
   // Prefer retiring idle actors. Full rooms still release held artwork and
   // cancel timed combat owned by a retiring NPC, without touching buildings.
   const activity=a=>Number(!!(a.holding||a.cast||a.profile.channelWeapon||a.mode==='fight'||a.mode==='build'));
   const outgoing=[...room.agents].sort((a,b)=>activity(a)-activity(b)).slice(0,room.agents.length-limit);
   const keys=new Set(outgoing.map(a=>a.key));
   releaseAmbientActors(w,outgoing);
   room.agents=room.agents.filter(a=>!keys.has(a.key));room.vacancy=true;
   return true;
  }
  return rotate(w,room,realActors,now,r,limit);
 }
 const count=Math.min(limit,5+Math.min(5,Math.floor(r()*6))),names=new Set(realActors.map(a=>a.name)),agents=[],phase=between(r,-Math.PI,Math.PI);
 // Guarantee both Chinese and Latin names, while shuffling the remaining
 // distinct styles. No single naming pattern dominates the population.
 const styles=[2,1,5,3,4,0,6,7];for(let i=styles.length-1;i>3;i--){const j=3+Math.floor(r()*(i-2));[styles[i],styles[j]]=[styles[j],styles[i]];}
 for(let i=0;i<count;i++){const a=createAgent(w,i,now,r,names,realActors.concat(agents),count,phase,styles[i%styles.length]);if(a)agents.push(a);}
 if(!agents.length)return false;
 w.ambientNpcs={behaviorVersion:AMBIENT_BEHAVIOR_VERSION,agents,phase,serial:count,cursor:0,artAt:now+3000,chatAt:now+between(r,14000,30000),rotateAt:now+between(r,40000,80000),nextBuildAt:now+2500,nextPaintAt:now+1500,lastStepAt:0};
 return true;
}
function walk(w,a,goal,now){
 const dx=goal[0]-a.position[0],dz=goal[2]-a.position[2],d=Math.hypot(dx,dz);
 if(d<.6){a.animation='idle';return false;}
 const elapsed=Math.min(1,Math.max(.25,(now-(a.moveAt||now-500))/1000));
 const slow=Math.max(0,Math.min(.85,effectActive(a.profile,'slow',now)?.power||0));
 const speed=(3.6+(a.personality%3)*.4)*(1-slow),step=Math.min(d,speed*elapsed),heading=Math.atan2(dz,dx);
 for(const offset of [0,.55,-.55,1.1,-1.1]){
  const angle=heading+offset,c=Math.cos(angle),s=Math.sin(angle);
  const middle=[a.position[0]+c*step*.5,0,a.position[2]+s*step*.5],p=[round(a.position[0]+c*step),0,round(a.position[2]+s*step)];
  const under=a.mode==='fetch'||a.mode==='carry'||a.position[0]**2+a.position[2]**2<62**2;
  if(!freePosition(w,middle,a.position,under)||!freePosition(w,p,a.position,under))continue;
  const checked=validateState({position:a.position,rotation:a.rotation,animation:a.animation},{position:p,rotation:Math.atan2(c,s),animation:'walk'},elapsed*1000,'fighter',null,null,now,{cityDamage:w.cityDamage||{},structures:nearbySnapshotRows(w.structures||[],p[0],p[2],24),spacePaint:w.spacePaint,effects:a.profile.effects});
  if(checked.error||checked.authority?.kind==='immobilized')continue;
  a.position.splice(0,3,...p);a.rotation=round(Math.atan2(c,s));a.animation='walk';return true;
 }
 a.animation='idle';a.nextThink=Math.min(a.nextThink,now+500);return false;
}
function validTarget(w,a,t,now,range=52){
 if(!t||t.key===a.key||insideSafeZone(t.position))return false;
 const p=w.profiles[t.key];return !!p&&p.hp>0&&!p.focusMode&&!p.starterChoicePending&&!(p.admin&&p.gmInvincible!==false)&&!(p.spawnProtectedUntil>now)&&dist2(a.position,t.position)<=range*range&&Math.abs(t.position[1]-a.position[1])<18;
}
function nearbyTarget(w,a,actors,now){
 let best=null,score=-Infinity;
 for(const t of actors){
  if(!validTarget(w,a,t,now,a.personality===0?52:38))continue;
  const p=w.profiles[t.key],d=dist2(a.position,t.position);
  const value=55-Math.sqrt(d)+(t.npc?0:12)+(a.personality===3?18*(1-p.hp/Math.max(1,p.maxHp)):0);
  if(value>score){best=t;score=value;}
 }
 return best;
}
function retaliation(w,a,actors,now){
 const aggro=a.profile.ambientAggro;
 if(!aggro||now>=aggro.until)return null;
 return actors.find(t=>t.key===aggro.key&&validTarget(w,a,t,now,100))||null;
}
function paintGoal(w,a,r){
 // Select a few nearest buildings only on a paint decision (never per frame).
 const nearby=[],candidates=cityCollisionCandidates(a.position[0],a.position[2],44);
 for(const lot of candidates){if(cityStage(w.cityDamage?.[lot.id]?.hp??CITY_MAX_HP)===3)continue;
  const d=(lot.x-a.position[0])**2+(lot.z-a.position[2])**2;
  if(nearby.length===5&&d>=nearby[4].d)continue;
  nearby.push({lot,d});nearby.sort((x,y)=>x.d-y.d);if(nearby.length>5)nearby.pop();
 }
 let best=null,d=Infinity;
 for(const {lot} of nearby)for(const wall of ['front','back','left','right']){
  const v=Math.min(.9,Math.max(.6,1-1.7/lot.height)),u=between(r,.3,.7);
  const p=cityWallPoint(lot,wall,u,v,4);if(!p)continue;p[1]=0;
  const dd=dist2(a.position,p);if(dd<d&&freePosition(w,p)){d=dd;best={lotId:lot.id,wall,u,v,goal:p,aim:cityWallPoint(lot,wall,u,v)};}
 }
 return best;
}
// Grammar, not a dialogue deck. A turn stores the topic and two actors only.
// Openings are >=65s apart (>=14s even on a fresh room). Permute 14s
// slots with reversible xor shifts and odd multiplication modulo 2^24 with two extra random bits.
// Distinct slots select distinct syntax/verb/adjective/noun/location tuples
// for ~680 days, without storing transcripts or scanning past messages.
const qualities='wonky neon tiny cursed shiny crooked pink giant wobbly priceless haunted soggy floating dusty golden bootleg'.split(' ');
const objects='portrait canvas statue sketch mural frame painting sculpture print poster mask drawing collage bust masterpiece landscape'.split(' ');
const landmarks='shop roof gate wall door tower bench sign tree corner collector stage entrance window gallery garden'.split(' ');
const relations=['by','behind','near','just past','beside','opposite','past','not far from','next to','in front of','across from','right by','somewhere near','way past','close to','around'];
const intent='really seriously actually secretly just also personally finally maybe casually quietly boldly openly literally simply immediately'.split(' ');
const manner='secretly accidentally totally casually somehow proudly nearly barely actually just finally probably already immediately quietly deliberately'.split(' ');
const moves='hide sell grab move borrow yeet rescue paint trade steal dodge launch guard drop chase smash'.split(' ');
const past='hid sold grabbed moved borrowed yeeted rescued painted traded stole dodged launched guarded dropped chased smashed'.split(' ');
const subjects={fight:'target',paint:'tag',raid:'wall',build:'house',carry:'cargo',fetch:'prize'};
function compose(turn,other){
 const reply=turn.index===1,back=turn.index===2;
 let x=turn.seed^(turn.index*0x25ad39);
 x=Math.imul(x^(x>>>12),0x2c1b3d)&0xffffff;
 x=Math.imul(x^(x>>>9),0x297a2d)&0xffffff;
 x^=x>>>11;
 const action=x&15,verb=moves[action],done=past[action],adj=qualities[(x>>>4)&15];
 const n=(x>>>8)&15,place=landmarks[(x>>>12)&15],where=relations[(x>>>16)&15]+' the '+place;
 const form=(x>>>20)&3,style=x>>>22,goal=subjects[turn.mode];
 const address=style===1?other+', ':'',early=style===2;
 let subject,object,modal='',lead='',question=false,modifier='',tail='';
 if(!turn.index){
  turn.topic=objects[n];
  object='the '+adj+' '+turn.topic;
  subject=form===0?'who':form===1?'we':form===2?'i':'you';
  modal=form===1?'can':form===3?'did':'';
  question=form!==2;
  if(!question)lead=goal?'went for the '+goal+', ':'oops ';
  if(style===3)tail=question?' again':' by mistake';
 }else{
  // Answer with a correction, an excuse or a reversal of who did what.
  // Keep the referent across turns, even when the two speakers move.
  const topic=turn.topic;
  if(reply){
   subject=form===0?'i':form===1?'you':form===2?'someone':'the '+topic;
   lead=form===0?'nah ':form===1?'wait ':form===2?'lol ':'';
   if(form===1){modal='did';question=true;}
  }else if(back){
   subject=form===0?'nobody':form===1?'i':form===2?'we':'that '+topic;
   lead=form===0?'good, ':form===1?'fine, ':form===2?'ok but ':'bruh ';
   modal=form===1?'might':form===2?'should':'';
  }
  if(form===3){
   object='my '+adj+' '+objects[n];
  }else{
   modifier=(modal?intent:manner)[n];
   object='the '+adj+' '+topic;
  }
  if(style===3)tail=back?(modal?' next time':' anyway'):question?' too':' first';
 }
 const predicate=modal?verb:done;
 const clause=(question&&modal?[modal,subject]:[subject,modal]).concat(modifier,predicate,object).filter(Boolean).join(' ');
 return address+lead+(early?where+', ':'')+clause+(early?'':' '+where)+tail+(question?'?':'');
}
export function chatter(room,now,r){
 if(now<room.chatAt)return;
 const speakers=room.agents.filter(a=>a.profile.hp>0&&/^[a-z0-9_. ]+$/i.test(a.profile.name)&&/[a-z]/i.test(a.profile.name));
 let turn=room.turn;
 // Retire a V407 exchange without replaying any old indexed response.
 if(turn&&!Number.isInteger(turn.seed)){turn=null;delete room.lastLine;}

 if(!turn&&speakers.length>=2){
  const first=pick(speakers,r),second=pick(speakers.filter(a=>a!==first),r);
  const roll=r(),slot=Math.floor(now/14000)&0x3fffff;
  turn={keys:[first.key,second.key],seed:slot|(Math.floor(roll*4)<<22),mode:first.mode,index:0,count:roll<.30?3:2};
 }
 const speaker=turn&&speakers.find(a=>a.key===turn.keys[turn.index%2]);
 const other=turn&&speakers.find(a=>a.key===turn.keys[1-turn.index%2]);
 const text=speaker&&other&&compose(turn,other.profile.name);
 room.turn=text&&++turn.index<turn.count?turn:null;
 room.chatAt=now+(room.turn?between(r,2300,5400):between(r,65000,145000));
 if(text)return {id:crypto.randomUUID(),npc:true,profileKey:speaker.key,name:speaker.profile.name,text,time:now};
}
// Rotate before profiles are attached, so an outgoing actor never enters the tick.
function rotate(w,room,real,now,r,limit=MAX_AMBIENT_NPCS){
 if(now<room.rotateAt)return false;
 const list=room.agents;
 room.rotateAt=now+between(r,45000,100000);
 if(list.length<limit&&(list.length<=5||room.vacancy||r()<.45)){
  const actors=real.concat(list),names=new Set(real.map(t=>t.name));
  for(const a of list)names.add(a.profile.name);
  const i=room.serial++,style=list.filter(a=>/^[\x00-\x7f]+$/.test(a.profile.name)).length<2?1:i%NAME_GROUPS.length;
  const a=createAgent(w,i,now,r,names,actors,limit,room.phase,style);
  if(!a)return false;
  list.push(a);room.vacancy=false;
 }else{
  const a=pick(list.filter(t=>!t.holding&&!t.cast&&!t.profile.channelWeapon&&t.mode!=='fight'&&
   !(w.persistentAttacks||[]).some(f=>f.owner===t.key)),r);
  if(!a)return false;
  list.splice(list.indexOf(a),1);room.vacancy=true;room.rotateAt=now+between(r,9000,30000);
 }
 return true;
}
function nearestBuyer(w,a,position){
 let best=null,d=85**2;
 for(const c of [w.collector,...(w.collectorExtras||[])]){
  if(!c?.active||!c.position||a.profile.collectorSoldArtworks?.[a.artId])continue;
  const score=dist2(position,c.position);if(score<d){best=c.position;d=score;}
 }
 return best;
}
// One runner per room. Rotate a fixed-size sample of uploads, never scan the gallery to plan.
function planArt(w,a,now,r){
 const room=w.ambientNpcs,uploads=w.customArtworks||[];
 room.artAt=now+5000;
 let best=105**2;
 a.mode='idle';
 function consider(id,pos){
  const state=w.artworks[id];if(!state||state.holder||state.availableAt>now)return;
  const layout=w.artworkLayout?.[id],goal=layout?.position||pos;
  if(!goal||insideSafeZone(goal)||Math.abs(goal[1])>artworkPickupReach(layout).vertical)return;
  const d=dist2(a.position,goal);if(d>=best)return;
  best=d;a.artId=id;a.goal=goal;a.mode='fetch';
 }
 for(const p of PLATFORMS)consider(p.id,p.artPosition);
 for(let i=0;i<Math.min(12,uploads.length);i++){
  const item=uploads[room.cursor++%uploads.length];consider(item.id,item.position);
 }
 if(a.mode!=='fetch')return false;
 a.sell=room.sellNext??(r()<.6);room.sellNext=!a.sell;a.nextThink=now+35000;room.artAt=now+between(r,60000,95000);return true;
}
function runArt(w,a,actor,actors,now,r,out){
 const state=w.artworks[a.artId],ctx={now,actors,rng:r};
 if(a.mode==='fetch'&&state&&!state.holder&&state.availableAt<=now){
  const reach=artworkPickupReach(w.artworkLayout?.[a.artId]).horizontal+1;
  if(dist2(a.position,a.goal)>reach*reach){walk(w,a,a.goal,now);return;}
  if(!applyAction(w,actor,{action:'pickup-artwork',platformId:a.artId},ctx).error){
   a.holding=true;a.mode='carry';a.animation='idle';a.nextThink=now+24000;return;
  }
 }else if(a.holding&&state?.holder===a.key){
  const buyer=a.sell&&nearestBuyer(w,a,a.position);
  if(buyer&&now<a.nextThink&&!(a.profile.ambientAggro?.until>now)){
   if(dist2(a.position,buyer)>6&&walk(w,a,buyer,now))return;
   if(dist2(a.position,buyer)<=6)return; // tickCollectors settles the sale.
  }
  const t=nearbyTarget(w,a,actors,now);
  if(t)a.rotation=Math.atan2(t.position[0]-a.position[0],t.position[2]-a.position[2]);
  const result=applyAction(w,actor,{action:'throw-artwork',direction:[Math.sin(a.rotation),.16,Math.cos(a.rotation)]},ctx);
  if(!result.throwEvent)return;
  out.throwEvent=result.throwEvent;
 }
 a.holding=false;a.mode='idle';a.animation='idle';a.nextThink=now+500;
}
function decide(w,a,actors,now,r){
 const target=nearbyTarget(w,a,actors,now),chance=r(),p=a.personality;
 // Give the existing single construction slot first refusal on an idle
 // decision. Real retaliation, ongoing fights and art carries still run.
 if(startNpcBuild(w,a,actors,now,r))return;
 if(target&&(p===0||p===3||p===4||chance<.08)){
  a.mode='fight';a.target=target.key;a.goal=null;a.nextThink=now+between(r,2600,5400);return;
 }
 if(now>=w.ambientNpcs.artAt&&(p===0||p===4||p===1||chance<.25)&&planArt(w,a,now,r))return;
 if(npcMayRaid(w)&&(p===3||chance>.86)&&now>=(w.ambientNpcs.raidAt||0)){
  w.ambientNpcs.raidAt=now+25000;
  const wall=paintGoal(w,a,r);
  if(wall){
   a.mode='raid';a.goal=wall.goal;a.wall=wall;a.nextThink=now+30000;a.shots=3;return;
  }
 }
 if((p===1||chance<.12)&&now>=w.ambientNpcs.nextPaintAt){
  const paint=paintGoal(w,a,r);if(paint){a.mode='paint';a.paint=paint;a.goal=paint.goal;a.nextThink=now+45000;return;}
 }
 if(chance<.2){a.mode='idle';a.goal=null;a.animation='idle';a.nextThink=now+between(r,2500,6500);return;}
 const direction=between(r,-Math.PI,Math.PI),distance=between(r,9,30);
 const next=[a.position[0]+Math.cos(direction)*distance,0,a.position[2]+Math.sin(direction)*distance];
 // Idle wanderers keep their district instead of migrating toward WRITE.
 a.mode='wander';a.goal=Math.hypot(next[0],next[2])<35?a.home.slice():next;
 a.nextThink=now+between(r,4000,10000);
}

const NPC_BUILD_REACH=12;
const NPC_BUILD_SEARCH=42;
const NPC_STACK_CEILING=22;
const activeNpcHouses=w=>(w.structures||[]).filter(s=>s.kind==='house'&&s.hp>0&&isAmbientKey(s.owner));
function nearestNpcHouse(houses,position,max=NPC_BUILD_SEARCH){
 let best=null,d=max*max;
 for(const h of houses){const next=dist2(position,h.position);if(next<d){best=h;d=next;}}
 return best;
}
function startNpcBuild(w,a,actors,now,r){
 const room=w.ambientNpcs;
 if(now<room.nextBuildAt||room.builderKey&&room.builderKey!==a.key&&room.builderUntil>now)return false;
 if(a.buildRetryAt>now)return false;
 const houses=activeNpcHouses(w);room.houseAtCap=houses.length>=MAX_NPC_HOUSES;
 if(room.houseAtCap){room.nextBuildAt=now+6000;return false;}
 const overdue=now-room.nextBuildAt;let anchor=nearestNpcHouse(houses,a.position);
 // Grow an existing accessible cluster first. A new pocket starts only if
 // nobody is near one, or several local building sites proved unusable.
 if(!anchor&&overdue<13000&&(room.buildMisses||0)<3&&houses.length&&room.agents.some(other=>other!==a&&other.profile.hp>0&&other.mode!=='fight'&&nearestNpcHouse(houses,other.position,35)))return false;
 let goal=null;
 if(anchor&&dist2(anchor.position,a.position)>100){
  const [x,,z]=anchor.position,theta=Math.atan2(a.position[2]-z,a.position[0]-x);
  for(const turn of [0,.65,-.65,1.25,-1.25]){
   const p=[round(x+Math.cos(theta+turn)*8),0,round(z+Math.sin(theta+turn)*8)];
   if(freePosition(w,p,a.position)&&!actors.some(v=>v.key!==a.key&&dist2(v.position,p)<4)){goal=p;break;}
  }
  if(!goal){if(overdue<13000)return false;anchor=null;}
 }
 room.builderKey=a.key;room.builderUntil=now+16000;
 a.mode='build';a.goal=goal;a.buildAnchor=anchor?.id||null;a.nextThink=room.builderUntil;
 return true;
}
function finishNpcBuild(room,a,now,r){
 if(room.builderKey===a.key){room.builderKey=null;room.builderUntil=0;}
 a.mode='idle';a.goal=null;a.buildAnchor=null;a.animation='idle';a.nextThink=now+between(r,2500,5500);
}
function buildNpc(w,a,actors,now,r){
 const room=w.ambientNpcs,houses=activeNpcHouses(w);room.houseAtCap=houses.length>=MAX_NPC_HOUSES;
 if(room.houseAtCap){room.nextBuildAt=now+6000;return false;}
 const actor=actors.find(v=>v.key===a.key);if(!actor)return false;
 const local=houses.filter(h=>dist2(a.position,h.position)<=NPC_BUILD_REACH*NPC_BUILD_REACH);
 const anchor=local.find(h=>h.id===a.buildAnchor)||nearestNpcHouse(local,a.position);
 const trySite=(x,z,rotation,roof)=>{
  const p=[+x.toFixed(2),0,+z.toFixed(2)],seed=Math.floor(r()*1000000000);
  if(!insideArena(p,-3)||insideSafeZone(p)||dist2(a.position,p)>NPC_BUILD_REACH*NPC_BUILD_REACH)return false;
  // An elevated build must be supported by the existing construction rules.
  // Only cluster on NPC roofs. Do not pile onto somebody else's building.
  const nearby=nearbySnapshotRows(w.structures||[],p[0],p[2],9);
  if(roof){
   p[1]=houseBuildY(w,p[0],p[2]);
   if(p[1]<=0||p[1]>NPC_STACK_CEILING||nearby.some(h=>h.kind==='house'&&h.hp>0&&!isAmbientKey(h.owner)&&dist2(p,h.position)<25))return false;
  }else{
   if(!freePosition(w,p)||nearby.some(h=>h.hp>0&&dist2(p,h.position)<36)||houseBuildY(w,p[0],p[2])!==0)return false;
  }
  if(actors.some(v=>v.role==='fighter'&&Math.abs(v.position[1]-p[1])<3&&dist2(v.position,p)<30.25)||!canPlaceStuff(w,a.position,p,'house',actors,seed,rotation))return false;
  // The combat cache lends a frozen array. Copy only for a valid actual build.
  const stored=w.structures;w.structures=[...stored];
  const built=applyAction(w,actor,{action:'build',kind:'house',stuff:true,position:p,rotation,seed},{now,actors,rng:r});
  if(!built.structure){w.structures=stored;return false;}
  return true;
 };
 let built=false;
 // Alternate building upward with extending the footprint. Slight offsets
 // and varied rotations keep stacks and clusters irregular.
 if(local.length&&(r()<.55||(room.buildMisses||0)>0)){
  const top=local.filter(h=>h.position[1]<NPC_STACK_CEILING).sort((a,b)=>b.position[1]-a.position[1]).slice(0,4);
  for(const h of top){if(trySite(h.position[0]+between(r,-.55,.55),h.position[2]+between(r,-.55,.55),between(r,-Math.PI,Math.PI),true)){built=true;break;}}
 }
 if(!built){
  const [x,,z]=anchor?.position||a.position;
  for(let i=0;i<10;i++){
   const angle=between(r,-Math.PI,Math.PI),distance=anchor?between(r,6.3,12.3):between(r,7,11);
   if(trySite(x+Math.cos(angle)*distance,z+Math.sin(angle)*distance,angle,false)){built=true;break;}
  }
 }
 if(built){
  room.buildMisses=0;
  recordNpcHouseBuilt(w);room.houseAtCap=houses.length+1>=MAX_NPC_HOUSES;
  room.nextBuildAt=now+(houses.length<30?between(r,8000,12000):houses.length<55?between(r,13000,20000):between(r,20000,33000));
 }else{
  room.buildMisses=Math.min(4,(room.buildMisses||0)+1);room.nextBuildAt=now+between(r,2800,5000);
  a.buildRetryAt=now+7000;
 }
 return built;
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
// new attacks per half-second, and one low-frequency paint/build budget.
export function stepAmbientNpcs(w,actors,now,r=Math.random){
 const room=w.ambientNpcs;if(!room||now-room.lastStepAt<500)return {changed:false,attacks:[]};
 room.lastStepAt=now;const attacks=[],out={changed:true,attacks,chat:chatter(room,now,r)};let budget=2;
 for(const a of room.agents){
  if(now<a.nextStep)continue;a.nextStep=now+500;
  const oldX=a.position[0],oldY=a.position[1],oldZ=a.position[2],oldRotation=a.rotation,oldAnimation=a.animation;
  const p=a.profile;
  let keepCast=false;
  try{
  if(p.hp<=0||p.deadUntil>now){a.animation='idle';a.moveAt=now;continue;}
  if((p.lastRespawnAt||0)>a.lastRespawnAt){a.lastRespawnAt=p.lastRespawnAt;const spawn=spawnPoint(w,a.spawnIndex??Number(a.key.slice(AMBIENT_PREFIX.length)),r,actors.filter(t=>t.key!==a.key),room.agents.length,room.phase);if(spawn){a.position.splice(0,3,...spawn);a.home=spawn.slice();}delete p.ambientAggro;a.mode='idle';a.nextThink=now+900;a.nextAttack=now+1200;a.moveAt=now;}
  if(slots.some(slot=>p.equipment[slot]&&isDelisted(w,p.equipment[slot]))){equipNpc(w,p,r);refreshStats(w,p,now);}
  if(effectActive(p,'freeze',now)||effectActive(p,'stun',now)||effectActive(p,'root',now)){a.animation='idle';a.moveAt=now;continue;}
  const actor=actors.find(t=>t.key===a.key);if(!actor){delete a.cast;continue;}
  if(a.holding){runArt(w,a,actor,actors,now,r,out);a.moveAt=now;continue;}
  const counter=retaliation(w,a,actors,now);
  if(counter){
   if(a.mode==='build')finishNpcBuild(room,a,now,r);
   if(a.mode!=='fight'||a.target!==counter.key){a.nextAttack=Math.min(a.nextAttack,now+180);a.goal=null;}
   a.mode='fight';a.target=counter.key;a.nextThink=now+1500;
  }else if(!a.cast&&now>=a.nextThink)decide(w,a,actors,now,r);
  if(a.mode==='fetch')runArt(w,a,actor,actors,now,r,out);
  else if(a.mode==='fight'||a.mode==='raid'){
   const raid=a.mode==='raid',weapon=itemById(p.equipment.weapon);
   if(raid&&dist2(a.position,a.goal)>1){walk(w,a,a.goal,now);a.moveAt=now;continue;}
   const lot=raid&&a.wall;
   const target=raid?lot&&{key:lot.lotId,position:lot.aim}:actors.find(t=>t.key===a.target);
   if(!weapon||(raid?!target||cityStage(w.cityDamage?.[lot.lotId]?.hp??CITY_MAX_HP)===3:!validTarget(w,a,target,now,counter?100:65))){a.nextThink=now;a.animation='idle';a.moveAt=now;continue;}
   const range=Math.min(30,Math.max(1,attackStats(weapon,0).range||2))*.83,d=Math.sqrt(dist2(a.position,target.position));
   if(!raid&&!counter&&p.hp<p.maxHp*.18&&a.personality!==0&&d<8){
    const dx=a.position[0]-target.position[0],dz=a.position[2]-target.position[2];walk(w,a,[a.position[0]+dx,0,a.position[2]+dz],now);a.moveAt=now;continue;
   }
   if(!raid&&d>range){walk(w,a,target.position,now);a.moveAt=now;continue;}
   a.animation='idle';const dx=target.position[0]-a.position[0],dz=target.position[2]-a.position[2];a.rotation=round(Math.atan2(dx,dz));actor.rotation=a.rotation;
   if(effectActive(p,'paralysis',now)||(p.spawnProtectedUntil||0)>now)continue;
   if(a.cast){
    if(a.cast.key!==target.key||a.cast.weapon!==weapon.id||now>a.cast.end)continue;
    if(now<a.cast.ready||!budget){keepCast=true;continue;}
   }
   if(now>=a.nextAttack&&budget>0){
    if(!a.cast&&weapon.id!=='black-cat'&&now>=(room.skillAt||0)&&(a.basics||0)>0&&(a.basics>=3||r()<.55)){
     const hold=applyAction(w,actor,{action:'attack',phase:'charge'},{now,actors,rng:r});
     room.skillAt=now+1500;
     if(hold.charging){
      const ready=now+(weapon.chargeMs||1500);
      a.cast={key:target.key,weapon:weapon.id,ready,end:ready+1500};
      room.skillAt=ready+3500;keepCast=true;continue;
     }
    }
    const origin=[a.position[0],a.position[1]+1.16,a.position[2]],direction=[dx,target.position[1]+(raid?0:1.16)-origin[1],dz],length=Math.hypot(...direction);
    if(length>.01){
     // Normalization is required by the SAME weapon input gate as humans
     // (only vector lengths 0.5–1.5 accepted). V403 sent raw distances.
     const channel=a.cast&&isChannelStaff(weapon)&&weapon.family!=='ice';
     const result=applyAction(w,actor,{action:'attack',charge:a.cast?1:0,...(channel?{phase:'channel',startChannelV089:!p.channelWeapon}:{}),direction:direction.map(n=>n/length),origin,scoped:weapon.id==='black-cat',aimMode:weapon.id==='black-cat'?'scope':'shoulder'},{now,actors,rng:r});
     if(result.attackEvent){budget--;attacks.push(result.attackEvent);a.basics=a.cast?0:(a.basics||0)+1;
      if(raid&&--a.shots<=0){a.mode='idle';a.nextThink=now+3000;}
      if(channel&&a.mode!=='idle'&&now+500<=a.cast.end){keepCast=true;a.nextAttack=now+500;continue;}
      a.nextAttack=now+Math.max(weapon.cooldown||700,between(r,counter?700:1100,counter?1600:2600));}
     else a.nextAttack=now+500;
    }
   }
  }else if(a.mode==='build'){
   if(room.builderKey&&room.builderKey!==a.key&&room.builderUntil>now){finishNpcBuild(room,a,now,r);}
   else if(a.goal&&dist2(a.position,a.goal)>6.25){
    if(!walk(w,a,a.goal,now))finishNpcBuild(room,a,now,r);
   }else{
    if(now>=room.nextBuildAt)buildNpc(w,a,actors,now,r);
    finishNpcBuild(room,a,now,r);
   }
  }else if(a.mode==='paint'){
   if(now<room.nextPaintAt){a.nextThink=now;a.mode='idle';continue;}
   if(dist2(a.position,a.goal)>9)walk(w,a,a.goal,now);
   else{paintNpc(w,a,actors,now,r);a.animation='idle';a.mode='idle';a.nextThink=now+3000;}
  }else if(a.mode==='wander'&&a.goal){
   if(!walk(w,a,a.goal,now))a.nextThink=Math.min(a.nextThink,now+500);
  }else a.animation='idle';
  a.moveAt=now;
   }finally{
   if(a.cast&&!keepCast){
    if(p.channelWeapon){
     const result=applyAction(w,actors.find(t=>t.key===a.key),{action:'attack',phase:'channel-stop'},{now,actors,rng:r});
     if(result.channelStopped)out.stop=result.channelStopped;
    }
    p.chargeStartedAt=0;delete a.cast;
   }
   if(a.position[0]!==oldX||a.position[1]!==oldY||a.position[2]!==oldZ||a.rotation!==oldRotation||a.animation!==oldAnimation)a.poseAt=now;}
 }
 return out;
}
