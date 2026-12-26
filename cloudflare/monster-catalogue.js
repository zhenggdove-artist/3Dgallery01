import {monsterCatalogueEntries,monsterCatalogueKey,monsterCatalogueView} from '../src/shared/temple-rules.js';
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
export async function monsterCatalogueApi(room,request,session,url,admin=false){
 const profile=()=>room.readWorld().profiles?.[session.profile_key];
 if(admin&&profile()?.admin!==true)return json({error:'GM only'},403);
 if(!room.consumeRate((admin?'gm-':'')+'monster-catalogue:'+session.profile_key,30,60000))return json({error:'Too many requests'},429);
 if(request.method==='POST'){
  if(!admin)return json({error:'GM only'},403);
  let body;try{body=await request.json();}catch{return json({error:'Invalid catalogue entry'},400);}
  // Recheck authorization after the asynchronous request read and resolve
  // the exact public catalogue identity, not a monster/ownership/media ID alone.
  const world=room.readWorld();
  if(world.profiles?.[session.profile_key]?.admin!==true)return json({error:'GM only'},403);
  if(!['remove','restore'].includes(body?.action)||typeof body.media!=='string'||typeof body.name!=='string'||typeof body.artistName!=='string'||body.name.length>32||body.artistName.length>64)return json({error:'Invalid catalogue entry'},400);
  const key=monsterCatalogueKey(body);
  if(!monsterCatalogueEntries(world).some(entry=>monsterCatalogueKey(entry)===key))return json({error:'Catalogue entry changed; refresh'},404);
  if(body.action==='remove')room.sql.exec('INSERT OR IGNORE INTO monster_catalogue_hidden (entry_key) VALUES (?)',key);
  else room.sql.exec('DELETE FROM monster_catalogue_hidden WHERE entry_key=?',key);
  return json({ok:true,hidden:body.action==='remove'});
 }
 if(request.method!=='GET')return json({error:'Method not allowed'},405);
 const hiddenKeys=new Set(room.sql.exec('SELECT entry_key FROM monster_catalogue_hidden').toArray().map(r=>r.entry_key));
 return json(monsterCatalogueView(room.readWorld(),Number(url.searchParams.get('page')),{hiddenKeys,admin}));
}
