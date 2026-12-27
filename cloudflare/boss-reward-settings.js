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
  // Featuring is a separate transaction. It never writes a reward selection,
  // and saving a reward never changes the featured BOSS (even for old clients).
  if(body.action==='feature'){
   if(typeof body.featured!=='boolean')return json({error:'Invalid BOSS selection'},400);
   if(body.expectedFeaturedId!==before.featuredBossId)return json({error:'Featured BOSS changed elsewhere; reopen settings'},409);
   if(body.featured&&!before.featureEligible)return json({error:'Enable this BOSS before featuring it'},409);
   if(!body.featured&&!before.featured)return json(before);
   world.entrySettings=updateEntrySettings(world.entrySettings,body.featured?{seasonBossId:body.bossId}:{seasonBossId:null,seasonBossDisabled:true});
   world.revision=(world.revision||0)+1;room.save(world);room.broadcastWorld(world);
   const committed=room.readWorld(),saved=bossRewardAdminView(committed,body.bossId),announced=bossSpotlightView(committed).boss;
   if(!saved||saved.featured!==body.featured||(body.featured?announced?.id!==body.bossId:announced!==null))return json({error:'Featured BOSS could not be verified; reopen settings'},409);
   return json(saved);
  }
  if(body.action!==undefined&&body.action!=='reward')return json({error:'Invalid BOSS settings action'},400);
  if(body.expectedRevision!==undefined&&before.rewardRevision!==body.expectedRevision)
   return json({error:'Reward settings changed elsewhere; reopen settings'},409);
  configureBossReward(world,body.bossId,body.selection);
  world.revision=(world.revision||0)+1;room.save(world);room.broadcastWorld(world);
  const committed=room.readWorld(),saved=bossRewardAdminView(committed,body.bossId);
  const expected=body.selection;
  if(!saved||(saved.selection?.kind!==expected?.kind||saved.selection?.id!==expected?.id)||
    expected&&(saved.effectiveIds.length!==1||saved.effectiveIds[0]!==expected.id))
   return json({error:'Reward selection could not be verified; reopen settings'},409);
  if(saved.featured){
   const announced=bossSpotlightView(committed).boss;
   if(announced?.id!==body.bossId||expected&&announced.reward?.id!==expected.id)return json({error:'Featured reward could not be verified; reopen settings'},409);
  }
  return json(saved);
 }catch(error){return json({error:error.message||'Invalid reward'},400);}
}
