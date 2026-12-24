import {bossRewardAdminView,configureBossReward} from '../src/shared/artist-market.js';
import {updateEntrySettings} from '../src/shared/entry-settings.js';
import {bossSpotlightView} from '../src/shared/boss-spotlight.js';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function bossRewardSettingsApi(room,request,session,url){
 const key=session?.profile_key;
 if(room.readWorld().profiles?.[key]?.admin!==true)return json({error:'GM only'},403);
 if(!room.consumeRate((url.searchParams.has('art')?'boss-reward-preview:':'boss-reward-settings:')+key,url.searchParams.has('art')?60:24,60000))return json({error:'Too many requests'},429);
 if(request.method==='GET'){
  const world=room.readWorld(),view=bossRewardAdminView(world,url.searchParams.get('id'));
  if(!view)return json({error:'BOSS not found'},404);
  if(url.searchParams.has('art')){
   const id=url.searchParams.get('art'),option=view.options.find(v=>v.id===id&&v.kind!=='monster');
   const item=option&&world.customWings?.find(v=>v.id===id);
   if(!item)return json({error:'Artwork not available'},404);
   // Only rendering inputs for this valid original item; no private account
   // keys, shop state, inventory or payment information in the preview.
   const art=Object.fromEntries(['id','name','design','updatedAt','createdAt','tier','color','accent','style','motif','specimen','patternVariant','visualComplexity','outline','contours','strokes','shape','scaleX','scaleY','offsetX','offsetY','shapes','layers','fillColor','backgroundColor'].filter(k=>Object.hasOwn(item,k)).map(k=>[k,item[k]]));
   return json({art});
  }
  return json(view);
 }
 if(request.method!=='POST')return json({error:'Method not allowed'},405);
 try{
  const reader=request.body?.getReader();if(!reader)throw Error('Missing settings');
  const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();return json({error:'Settings too large'},413);}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  const body=JSON.parse(new TextDecoder().decode(bytes)),world=room.world();
  if(world.profiles?.[key]?.admin!==true)return json({error:'GM only'},403);
  const before=bossRewardAdminView(world,body.bossId);
  if(!before)return json({error:'BOSS not found'},404);
  if(body.expectedRevision!==undefined&&before.rewardRevision!==body.expectedRevision)
   return json({error:'Reward settings changed elsewhere; reopen settings'},409);
  if(body.feature===true&&!before.featureEligible)return json({error:'Enable this BOSS before featuring it'},409);
  configureBossReward(world,body.bossId,body.selection);
  // Keep the featured BOSS and reward in one durable save. Editing a
  // different BOSS can still be intentional (feature:false).
  if(body.feature===true)world.entrySettings=updateEntrySettings(world.entrySettings,{seasonBossId:body.bossId});
  world.revision=(world.revision||0)+1;room.save(world);room.broadcastWorld(world);
  // Report success only after the exact selection survives a fresh durable
  // read, and is in the same effective set used by the defeat resolver.
  const committed=room.readWorld(),saved=bossRewardAdminView(committed,body.bossId);
  const expected=body.selection;
  if(!saved||(saved.selection?.kind!==expected?.kind||saved.selection?.id!==expected?.id)||
    expected&&(saved.effectiveIds.length!==1||saved.effectiveIds[0]!==expected.id))
   return json({error:'Reward selection could not be verified; reopen settings'},409);
  if(body.feature===true){const announced=bossSpotlightView(committed).boss;if(!saved.featured||announced?.id!==body.bossId||expected&&announced.reward?.id!==expected.id)return json({error:'Featured BOSS could not be verified; reopen settings'},409);}
  return json(saved);
 }catch(error){return json({error:error.message||'Invalid reward'},400);}
}
