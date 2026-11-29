// Social membership is persisted separately; combat consumes an invalidated in-memory snapshot.
import {playerStats} from '../src/shared/player-stats.js';
const combatMembership=new WeakMap();
export function teamMembershipMap(room){let map=combatMembership.get(room);if(!map){map=new Map(room.sql.exec('SELECT member,team_id FROM social_team_members').toArray().map(v=>[v.member,v.team_id]));combatMembership.set(room,map);}return map;}
function invalidateTeams(room){combatMembership.delete(room);}
const TEAM_LIMIT=4,FRIEND_LIMIT=200,INVITE_MS=15000;
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const rows=(room,sql,...args)=>room.sql.exec(sql,...args).toArray();
const first=(room,sql,...args)=>rows(room,sql,...args)[0];
export function initializePlayerSocial(sql){
 sql.exec('CREATE TABLE IF NOT EXISTS social_friends (owner TEXT NOT NULL, target TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(owner,target))');
 sql.exec('CREATE TABLE IF NOT EXISTS social_team_members (member TEXT PRIMARY KEY, team_id TEXT NOT NULL, joined_at INTEGER NOT NULL)');
 sql.exec('CREATE INDEX IF NOT EXISTS social_team_members_team ON social_team_members(team_id)');
 sql.exec('CREATE TABLE IF NOT EXISTS social_team_invites (id TEXT PRIMARY KEY, sender TEXT NOT NULL, target TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL)');
 sql.exec('CREATE INDEX IF NOT EXISTS social_team_invites_sender ON social_team_invites(sender)');
}
const membership=(r,k)=>first(r,'SELECT team_id FROM social_team_members WHERE member=?',k)?.team_id||null;
const members=(r,t)=>t?rows(r,'SELECT member FROM social_team_members WHERE team_id=? ORDER BY joined_at,member',t).map(v=>v.member):[];
const online=(r,k,now=Date.now())=>!!first(r,'SELECT id FROM sessions WHERE profile_key=? AND expires>? LIMIT 1',k,now);
const activeKeys=(r,now)=>new Set(rows(r,'SELECT DISTINCT profile_key FROM sessions WHERE expires>?',now).map(v=>v.profile_key));
function playerInfo(world,key,active){
 const p=world.profiles?.[key];if(!p)return null;
 const w=p.wanted&&!p.wanted.hidden?p.wanted:null;
 return {key,name:p.name,color:p.color,level:p.level||1,kills:p.wantedKills||0,deaths:p.wantedDeaths||0,online:active.has(key),wanted:w?{name:w.name,website:w.website,quote:w.quote,avatar:w.avatar,crop:w.crop}:null};
}
function equipmentInfo(world,key){const p=world.profiles?.[key];if(!p)return null;const equipment={...p.equipment},fusion={};for(const id of Object.values(equipment)){if(id&&p.fusion?.[id])fusion[id]=p.fusion[id];}return {equipment,fusion,level:p.level||1,xp:p.xp||0,maxHp:p.maxHp,stats:playerStats(world,p)};}
function signal(r,keys){
 const packet=JSON.stringify({type:'player-social-changed',data:{}});
 for(const key of new Set(keys.filter(Boolean)))for(const s of rows(r,'SELECT id FROM sessions WHERE profile_key=? AND expires>?',key,Date.now()))for(const ws of r.ctx.getWebSockets(s.id))if(ws.readyState===1)try{ws.send(packet);}catch{}
}
function pruneInvites(r,now){r.sql.exec('DELETE FROM social_team_invites WHERE expires_at<=?',now);}
function snapshot(r,key,target=null){
 const now=Date.now(),world=r.readWorld(),active=activeKeys(r,now);pruneInvites(r,now);
 const info=k=>playerInfo(world,k,active);
 const team=membership(r,key),teamMembers=members(r,team),incoming=first(r,'SELECT id,sender,expires_at FROM social_team_invites WHERE target=?',key);
 return {serverNow:now,friends:rows(r,'SELECT target FROM social_friends WHERE owner=? ORDER BY created_at DESC,target',key).map(v=>info(v.target)).filter(Boolean),team:team?{id:team,leaderKey:teamMembers[0]||null,members:teamMembers.map(info).filter(Boolean)}:null,
 incoming:incoming?{id:incoming.id,sender:info(incoming.sender),expiresAt:incoming.expires_at}:null,
 outgoing:rows(r,'SELECT id,target,expires_at FROM social_team_invites WHERE sender=? ORDER BY expires_at',key).map(v=>({id:v.id,target:info(v.target),expiresAt:v.expires_at})),
 ...(target?{character:{...info(target),equip:equipmentInfo(world,target)}}:{})};
}
function leave(r,key){
 const t=membership(r,key),affected=members(r,t);
 r.sql.exec('DELETE FROM social_team_members WHERE member=?',key);
 if(t&&members(r,t).length<=1)r.sql.exec('DELETE FROM social_team_members WHERE team_id=?',t);
 return affected;
}
export function disconnectPlayerSocial(r,key){
 if(!key||online(r,key))return;
 const affected=r.ctx.storage.transactionSync(()=>{const list=leave(r,key),invites=rows(r,'SELECT sender,target FROM social_team_invites WHERE sender=? OR target=?',key,key);
 r.sql.exec('DELETE FROM social_team_invites WHERE sender=? OR target=?',key,key);return [...list,...invites.flatMap(i=>[i.sender,i.target])];});
 if(affected?.length){invalidateTeams(r);signal(r,affected);}
}
export async function playerSocialApi(r,request,session,url){
 const key=session.profile_key;
 if(!r.consumeRate('player-social:'+key+':'+request.method,request.method==='POST'?24:90,60000))return json({error:'Too many social requests'},429);
 if(request.method==='GET'){
  const target=url.searchParams.get('key');if(target&&(target.length>128||!r.readWorld().profiles?.[target]))return json({error:'Character unavailable'},404);
  return json(snapshot(r,key,target));
 }
 // Bound body bytes before parsing, independently of gameplay actions.
 const reader=request.body?.getReader();if(!reader)return json({error:'Missing social action'},400);
 const chunks=[];let size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();return json({error:'Social request too large'},413);}chunks.push(value);}}finally{reader.releaseLock();}
 let b;try{b=JSON.parse(await new Blob(chunks).text());}catch{return json({error:'Invalid social action'},400);}
 if(!b||typeof b!=='object')return json({error:'Invalid social action'},400);
 const now=Date.now(),target=typeof b.target==='string'?b.target:'',world=r.readWorld();
 const validTarget=target&&target.length<=128&&target!==key&&!!world.profiles?.[target];
 const affected=new Set([key]);let error=null;
 r.ctx.storage.transactionSync(()=>{
  pruneInvites(r,now);
  switch(b.action){
   case 'friend-add':{
    if(!validTarget){error='Character unavailable';break;}
    if(first(r,'SELECT target FROM social_friends WHERE owner=? AND target=?',key,target))break;
    if(Number(first(r,'SELECT COUNT(*) AS n FROM social_friends WHERE owner=?',key).n)>=FRIEND_LIMIT){error='Friend list full (200)';break;}
    r.sql.exec('INSERT INTO social_friends VALUES(?,?,?)',key,target,now);break;
   }
   case 'friend-remove':if(validTarget)r.sql.exec('DELETE FROM social_friends WHERE owner=? AND target=?',key,target);else error='Character unavailable';break;
   case 'team-invite':{
    if(!validTarget||!online(r,target,now)){error='Player is offline';break;}
    if(!online(r,key,now)){error='Session expired';break;}
    if(membership(r,target)){error='Player already has a team';break;}
    if(members(r,membership(r,key)).length>=TEAM_LIMIT){error='Team is full (4)';break;}
    if(first(r,'SELECT id FROM social_team_invites WHERE target=?',target)){error='Player already has a pending invitation';break;}
    if(first(r,'SELECT id FROM social_team_invites WHERE sender=? AND target=?',target,key)){error='Respond to the existing invitation first';break;}
    r.sql.exec('INSERT INTO social_team_invites VALUES(?,?,?,?)',crypto.randomUUID(),key,target,now+INVITE_MS);affected.add(target);break;
   }
   case 'team-accept':case 'team-reject':{
    const invite=typeof b.id==='string'&&first(r,'SELECT * FROM social_team_invites WHERE id=? AND target=?',b.id,key);
    if(!invite){error='Invitation expired or unavailable';break;}
    affected.add(invite.sender);
    r.sql.exec('DELETE FROM social_team_invites WHERE id=?',invite.id);
    if(b.action==='team-reject')break;
    if(membership(r,key)||!online(r,invite.sender,now)){error='Invitation no longer available';break;}
    let t=membership(r,invite.sender);const list=members(r,t);
    if(list.length>=TEAM_LIMIT){error='Team is full (4)';break;}
    if(!t){t=crypto.randomUUID();r.sql.exec('INSERT INTO social_team_members VALUES(?,?,?)',invite.sender,t,now);}
    r.sql.exec('INSERT INTO social_team_members VALUES(?,?,?)',key,t,Math.max(now,(Number(first(r,'SELECT MAX(joined_at) AS n FROM social_team_members WHERE team_id=?',t)?.n)||0)+1));
    for(const member of members(r,t))affected.add(member);
    const stale=rows(r,'SELECT target FROM social_team_invites WHERE sender=?',key);
    r.sql.exec('DELETE FROM social_team_invites WHERE sender=?',key);for(const v of stale)affected.add(v.target);
    break;
   }
   case 'team-leave':{
    for(const member of leave(r,key))affected.add(member);
    for(const v of rows(r,'SELECT sender,target FROM social_team_invites WHERE sender=? OR target=?',key,key)){affected.add(v.sender);affected.add(v.target);}
    r.sql.exec('DELETE FROM social_team_invites WHERE sender=? OR target=?',key,key);break;
   }
   default:error='Unknown social action';
  }
 });
 if(b.action==='team-accept'||b.action==='team-leave')invalidateTeams(r);signal(r,[...affected]);if(error)return json({error},409);
 return json(snapshot(r,key,validTarget?target:null));
}
