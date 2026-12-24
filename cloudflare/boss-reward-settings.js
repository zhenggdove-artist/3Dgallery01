import {bossRewardAdminView,configureBossReward} from '../src/shared/artist-market.js';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function bossRewardSettingsApi(room,request,session,url){
 const key=session?.profile_key;
 if(room.readWorld().profiles?.[key]?.admin!==true)return json({error:'GM only'},403);
 if(!room.consumeRate('boss-reward-settings:'+key,24,60000))return json({error:'Too many requests'},429);
 if(request.method==='GET'){
  const view=bossRewardAdminView(room.readWorld(),url.searchParams.get('id'));
  return view?json(view):json({error:'BOSS not found'},404);
 }
 if(request.method!=='POST')return json({error:'Method not allowed'},405);
 try{
  const reader=request.body?.getReader();if(!reader)throw Error('Missing settings');
  const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();return json({error:'Settings too large'},413);}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  const body=JSON.parse(new TextDecoder().decode(bytes)),world=room.world();
  if(world.profiles?.[key]?.admin!==true)return json({error:'GM only'},403);
  configureBossReward(world,body.bossId,body.selection);
  world.revision=(world.revision||0)+1;room.save(world);room.broadcastWorld(world);
  return json(bossRewardAdminView(world,body.bossId));
 }catch(error){return json({error:error.message||'Invalid reward'},400);}
}
