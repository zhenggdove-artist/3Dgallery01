import {monsterCatalogueApi} from './monster-catalogue.js';
import {initializeAiReviews,aiReviewApi,verifiedActionCritique} from './ai-art-review.js';
import {reviewKind} from '../src/shared/ai-art-review.js';
import {bossRewardSettingsApi} from './boss-reward-settings.js';
import {bossSpotlightView,bossRewardArtView} from '../src/shared/boss-spotlight.js';
import {persistRuins,readRuins} from './ruins.js';
import {ARTIST_MARKET_ACTIONS,guardMarketPage,migrateDrawingArtists} from '../src/shared/artist-market.js';
import {grantWelcomeWing,grantWelcomeMonster,grantWelcomeMask} from '../src/shared/collect-reward.js';
import {initializePlayerSocial,playerSocialApi,disconnectPlayerSocial,teamMembershipMap} from './player-social.js';
import {initializeCollect,collectApi,newCollectSales,prepareCollectSales,persistCollectSales} from './collect.js';
import {getCollectThumbnail,uploadCollectThumbnail} from './collect-thumbnail.js';
import {initializeArtworkComments,artworkCommentsApi,initializeMonsterComments,monsterCommentsApi,removeArtworkComments,artworkCreditCount} from './artwork-comments.js';
import {GIF_MAX_BYTES,GIF_MAX_EDGE,GIF_MAX_FRAMES,GIF_MAX_PIXELS} from '../src/shared/artwork-gif.js';
import {initializeEntryMedia,publicEntrySettings,repairApprovedBossFoil,entryBackgroundResponse,entrySettingsApi,monsterDrawingReviewsApi} from './entry-settings.js';
import {initializeWanted,wantedApi,wantedMedia} from './wanted-api.js';
import {initializeSpacePaintCheckpoints,readSpacePaintCheckpoint,readSpacePaintCheckpointOwners,verifySpacePaintCheckpoint,prepareSpacePaintCheckpoints,commitSpacePaintCheckpoints} from './space-paint-checkpoints.js';
import {initializeArtMedia,uploadArtMedia,getArtMedia,deleteArtMedia,artMediaHealth,artworkRenderInfo,artworkRenderInfoBatch,getArtworkRender,uploadArtworkRender} from './art-media.js';
import {initializeWingOrders,wingPaymentStatus,wingCheckoutApi,wingOrderStatus,wingNotifyApi,paymentMode} from './ecpay-wing-payments.js';
import {verifyFirebaseIdToken,firebaseWebConfig,firebaseProfileKey,isFirebaseGm} from './firebase-auth.js';
import {recoverArtworks} from '../src/shared/artwork-recovery.js';
import {resetPlayerArtworks} from '../src/shared/art-bomb.js';
import {DurableObject} from 'cloudflare:workers';
import {reconcileGuardPresence,guardDetails,applyAction,createInitialWorld,ensureProfile,grantWelcomeRestoratives,prepareStarterChoice,migrateWorld,publicProfile,releasePlayerWorldState,tickWorld,tickArtworkFlights,advanceCombatContacts,setCombatTeams,validateState,isLiveStaffChannel,validColor,validName,worldView,worldProfileView,wildMonsterAdminView,gmDrawnMonsterView,worldReferencesMedia,MAX_FIGHTERS,MAX_SPECTATORS} from '../src/shared/temple-rules.js';
import {PLAYER_SPAWNS} from '../src/shared/arena.js';
import {availableRoleSeat} from '../src/shared/spectator-seats.js';
import {playerStats} from '../src/shared/player-stats.js';
import {SHOP_CATALOG_REVISION,SHOP_CATALOG_IDS,registerCustomWings} from '../src/shared/catalog.js';
import {CITY_LAYOUT_SIGNATURE,CITY_BUILDING_COUNT} from '../src/shared/city-layout.js';
import {changedWorldFields,createWorldPatch} from '../src/shared/world-patch.js';
import {isRealtimeAction} from '../src/shared/realtime-actions.js';
import {encodeCombatWorld,forkCombatWorld} from './combat-world-cache.js';
import {combatRows,writeCombatDelta,restoreCombatOverlay,writeWorldCheckpoint,quietCombatCheckpointDue} from './combat-persistence.js';
import {SpacePaintArchiveStore,externalPaintCheckpoint} from './space-paint-archive.js';
import {SPACE_PAINT_ACTIONS,suspendSpacePaint,canSpacePaint} from '../src/shared/space-paint.js';
import {initializeLargeReceipts,readActionReceipt,writeActionReceipt} from './large-action-receipts.js';
import {readLegacyGuardRecovery,legacyGuardRecoveryStatus} from './legacy-guard-recovery.js';
import {initializeIphoneDiagnostic,iphoneDiagnosticApi} from './iphone-diagnostic.js';
import {initializeIphoneCapture,iphoneCaptureApi} from './iphone-capture.js';
import {isAmbientKey,ambientActors,ambientProfile,ambientSnapshot,attachAmbientProfiles,detachAmbientProfiles,prepareAmbientNpcs,stepAmbientNpcs} from './ambient-npcs.js';

const MUSIC_CHUNK_BYTES=512*1024,MAX_GM_MUSIC_BYTES=7_500_000;
const ROOM_ID='temple-main-v1',SESSION_MS=24*60*60*1000,SAVE_ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// Public entity IDs stay distinct from unguessable private session credentials.
const newSessionBearer=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join('');
const sessionBearerHash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),byte=>byte.toString(16).padStart(2,'0')).join('');

export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname==='/health')return withCors(request,json({ok:true,service:'Temple',room:ROOM_ID,database:'durable-object-sqlite',realtime:'websocket',apiVersion:7,inventoryCapacity:3000,shopCatalogIds:SHOP_CATALOG_IDS,cityLayoutSignature:CITY_LAYOUT_SIGNATURE,cityBuildingCount:CITY_BUILDING_COUNT,features:{loginCheckpointV532:true,aiArtReviewV509:typeof env.AI?.run==='function',exhibitionBossScrollV506:true,maskGiftV484:true,maskDrawingV483:true,monsterCommentsV445:true,guardianCapV445:true,ambientNpcsV405:true,ambientNpcsV404:true,ambientNpcsV403:true,starterWeaponChoiceV361:true,starterWeaponChoiceV360:true,artworkCreditV348:true,houseContactV347:true,artworkRenderV309:true,wantedCreditLinkV205:true,playerSocialV174:true,socialWindowsV172:true,artworkOnlyBuildV171:true,wantedUploadGateV170:true,gmArtworkManagerV168:true,artworkPipelineV166:true,artworkGifDeleteV164:true,bilingualGuideV163:true,entryPresentationV160:true,combatBuildingV082:true,castAlignmentV081:true,contextualSignArtV080:true,portraitSignsV079:true,signArtPaintV077:true,rooftopPaintV100:true,spacePaintV102:true,spacePaintV103:true,spacePaintHistoryV104:true,spacePaintAccessV105:true,spacePaintUnlimitedV106:true,paintOwnershipV115:true,paintOwnershipSyncV117:true,paintArchiveV118:true,paintArchiveDeployV119:true,paintFlight2DV120:true,pickupHotPathV124:true,instantPickupV125:true,levelGrowthV126:true,authoritativeEquipV127:true,combatAttributesV128:true,shopAssetRemovalV131:true,shopGroupRemovalV132:true,performancePassV135:true,interactiveMeadowV136:true,meadowSoilChatV137:true,renderMemoryV138:true,fogResidencyV139:true,losslessResidencyV140:true,spacePaintSuspensionV141:true,fogColorMemoryV142:true,fluidMemoryV144:true,colaTranslucencyV145:true,wearableLifecycleV146:true,webkitResidencyV147:true,textureLifecycleV148:true,unifiedRenderOwnersV149:true,staffBalanceV150:true,streetPropsV151:true,fullNoodleBowlV152:true,gmGiftV153:true,foodPropsV154:true,operationPromptV101:true,houseSignAllClearanceV075:true,houseSignClearanceV074:true,houseSignsV073:true,gmHouseV070:true,shopRelistV069:true,sessionChatV067:true,gmChatArchiveV067:true,artworkPromptPositionV067:true,shopRecallV066:true,discGraffitiV066:true,pickupAscensionV066:true,streetOutfitsV065:true,wantedPerimeterV062:true,terrainStyleV061:true,wantedStyleV060:true,wantedListV059:true,wantedBackgroundCropV058:true,wantedListV057:true,wantedListV056:true,bagStableDomV055:true,chatThreeStageV054:true,sustainedSpellBalanceV053:true,fireChannelContactV052:true,normalOnlySniperV051:true,scopeOnlySniperV050:true,restorativeGroundDropV049:true,qualitySkillScaling:true,muttonSignOutfit:true,linkedQualityTuning:true,independentRestorativeCooldowns:true,ultimateManaTuning:true,equipmentTuning:true,exponentialShotgun:true,multiWingContours:true,offlineWingGift:true,wingSaveReceipt:true,mana:true,shotgunDistanceFalloff:true,gmPlayerLevel:true,gmWingCanvas:true,restorativeCooldown:true,artMediaUpload:true,artBombPlace:true,gmReset:true,worldPatch:true,compactCombat:true,combatSocketActions:true,fastActionsV087:true,fastCastV089:true,instantAttackV090:true,v35CombatV091:true,combatLatencyV092:true,contactFastV093:true,v35ContactV094:true,impactFeedbackV095:true,contactLedgerV097:true,motionAuthority:true,guestLogin:true,artworkCoordinateRecovery:true,fighterOverflow:false,freeFighterJoinV394:true,bossNearbySpawnV449:true,gmWildControlsV451:true,gmMonsterAdminV476:true,drawnKillerNameV452:true,bossLootV453:true,artworkFirstImpactV456:true,artworkFastV457:true,spectatorWrite:true,gmSpectatorPreview:true,bulkSell:true,gmCollectorRepeatSales:true,wingScaleHandles:true,wingMultiAbility:true,personalWingDust:true,wearableCatalog:SHOP_CATALOG_REVISION,supportCheckout:paymentMode(env)==='production'}}),env);
    if(url.pathname.startsWith('/api/wing-pay/'))return env.TEMPLE_ROOM.getByName(ROOM_ID).fetch(request);
    if(url.pathname.startsWith('/api/'))return env.TEMPLE_ROOM.getByName(ROOM_ID).fetch(request);
    return env.ASSETS.fetch(request);
  }
};

export class TempleRoom extends DurableObject{
  constructor(ctx,env){
    super(ctx,env);this.ctx=ctx;this.env=env;this.sql=ctx.storage.sql;this.closed=new WeakSet();this.lastTick=0;this.worldBaselines=new WeakMap();
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS ruin_pages(page INTEGER PRIMARY KEY,data BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS world_state (id INTEGER PRIMARY KEY, payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS monster_catalogue_hidden (entry_key TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS combat_world_overlay (key TEXT PRIMARY KEY, payload TEXT);
      CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, profile_key TEXT NOT NULL, name TEXT NOT NULL, color TEXT NOT NULL, role TEXT NOT NULL, seat INTEGER NOT NULL, expires INTEGER NOT NULL, state TEXT, save_code TEXT, last_code_at INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS save_codes (code TEXT PRIMARY KEY, profile_key TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, last_used INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS chat_messages (id TEXT PRIMARY KEY, profile_key TEXT NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, time INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS presence_events (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, role TEXT NOT NULL, event TEXT NOT NULL, time INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS request_receipts (session_id TEXT NOT NULL, request_id TEXT NOT NULL, response TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(session_id,request_id));
      CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, attempts INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS request_receipts_created_at_idx ON request_receipts(created_at);
      CREATE INDEX IF NOT EXISTS rate_limits_window_start_idx ON rate_limits(window_start);
      CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions(expires);
      CREATE TABLE IF NOT EXISTS plant_media (id TEXT PRIMARY KEY, owner TEXT NOT NULL, type TEXT NOT NULL, data BLOB NOT NULL, created_at INTEGER NOT NULL);
       CREATE TABLE IF NOT EXISTS gm_music_meta (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, bytes INTEGER NOT NULL, chunks INTEGER NOT NULL);
       CREATE TABLE IF NOT EXISTS gm_music_chunks (version INTEGER NOT NULL, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(version,part));
    `);
         // SQLite Durable Objects already deployed before this schema extension
     // receive a nullable fighter-seat reservation for GM spectator testing.
     if(!this.sql.exec('PRAGMA table_info(sessions)').toArray().some(c=>c.name==='preview_seat'))
       this.sql.exec('ALTER TABLE sessions ADD COLUMN preview_seat INTEGER');
     if(!this.sql.exec('PRAGMA table_info(sessions)').toArray().some(c=>c.name==='auth_token_hash'))
       this.sql.exec('ALTER TABLE sessions ADD COLUMN auth_token_hash TEXT');
     this.sql.exec('CREATE UNIQUE INDEX IF NOT EXISTS sessions_auth_token_hash_idx ON sessions(auth_token_hash)');
     // Never grandfather public IDs as credentials. On cold start any old
     // session row is immediately revoked; profile/artwork data stays intact.
     this.legacySessionCleanupPending=this.sql.exec('SELECT 1 FROM sessions WHERE auth_token_hash IS NULL LIMIT 1').toArray().length>0;
     const revokeLegacy=this.legacySessionCleanupPending&&this.sql.exec('SELECT 1 FROM sessions WHERE auth_token_hash IS NULL AND expires<>0 LIMIT 1').toArray().length>0;
     if(revokeLegacy)this.sql.exec('UPDATE sessions SET expires=0 WHERE auth_token_hash IS NULL AND expires<>0');
     if(revokeLegacy)for(const ws of ctx.getWebSockets()){
      const id=ws.deserializeAttachment()?.sessionId;
      if(id&&!this.session(id)){
       this.closed.add(ws);
       try{ws.send(JSON.stringify({type:'session-renewal',data:{}}));}catch{}
       try{ws.close(4004,'Sign-in renewal required');}catch{}
      }
     }
     if(this.legacySessionCleanupPending)void ctx.storage.setAlarm(Date.now()+1000);
     initializeIphoneCapture(this.sql);initializeIphoneDiagnostic(this.sql);initializeArtMedia(this.sql);initializeWanted(this.sql);initializeEntryMedia(this.sql);initializeArtworkComments(this.sql);initializeMonsterComments(this.sql);initializeCollect(this.sql);initializePlayerSocial(this.sql);
     initializeWingOrders(this.sql);initializeSpacePaintCheckpoints(this.sql);this.paintArchiveStore=new SpacePaintArchiveStore(this.sql);initializeLargeReceipts(this.sql);initializeAiReviews(this.sql);
    if(!this.sql.exec('SELECT id FROM world_state WHERE id=1').toArray().length)this.sql.exec('INSERT INTO world_state VALUES(1,?)',JSON.stringify(createInitialWorld()));
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'));
    if(String(env.SPACE_PAINT_SUSPENDED)==='true')this.suspendSpacePaintOnce();
  }

  suspendSpacePaintOnce(){
   // Read the durable overlay, but do not restore the discarded large archive.
   const raw=JSON.parse(this.sql.exec('SELECT payload FROM world_state WHERE id=1').toArray()[0].payload);
   const world=restoreCombatOverlay(raw,this.sql.exec('SELECT key,payload FROM combat_world_overlay').toArray());
   if(!suspendSpacePaint(world))return;
   this.ctx.storage.transactionSync(()=>{
    this.sql.exec('DELETE FROM space_paint_checkpoint_parts');
    this.sql.exec('DELETE FROM space_paint_checkpoints');
    this.sql.exec('DELETE FROM space_paint_archive_rows');this.paintArchiveStore.cache=null;
    this.paintArchiveStore.write(world);
    writeWorldCheckpoint(this.sql,externalPaintCheckpoint(world));
   });
   this.paintExternal=true;this.readSnapshot=null;
   this.broadcastWorld(this.readWorld(),true);
  }
  persistedWorld(){
   const base=JSON.parse(this.committedPayload??this.sql.exec('SELECT payload FROM world_state WHERE id=1').toArray()[0]?.payload??'{}');
   const world=restoreCombatOverlay(base,this.sql.exec('SELECT key,payload FROM combat_world_overlay').toArray());
   this.paintExternal=world.spacePaintExternalV118===true;
   return this.paintExternal?this.paintArchiveStore.restore(world):world;
  }
  migrateDrawingWorld(raw){
   const world=migrateWorld(raw);
   if(migrateDrawingArtists(world,media=>this.sql.exec('SELECT owner FROM plant_media WHERE id=?',media).toArray()[0]?.owner))registerCustomWings(world.customWings);
   return world;
  }
  world(){return this.migrateDrawingWorld(this.combatStateCache?JSON.parse(this.combatStateCache.payload):this.persistedWorld());}
  readWorld(){return this.readSnapshot??=this.world();}
  // Only payloads committed by this instance are eligible; cold starts and
  // noncombat mutations still go through the full versioned repair path.
  combatWorld(){
   if(this.combatStateCache)return forkCombatWorld(this.combatStateCache);
   const persisted=this.persistedWorld();
   // Capture the exact durable baseline BEFORE migration/attack mutations.
   // The first contact after a pickup or cold restart can use the delta too.
   this.combatRows=combatRows(persisted,null,true);
   return this.migrateDrawingWorld(persisted);
  }
  save(world,encodedPayload=null){
   const payload=encodedPayload??externalPaintCheckpoint(world);
   let checkpoint;
   this.ctx.storage.transactionSync(()=>{persistRuins(this.sql,world);this.paintArchiveStore.write(world);checkpoint=writeWorldCheckpoint(this.sql,payload);});this.paintExternal=true;
   this.readSnapshot=null;this.committedPayload=null;this.combatStateCache=null;this.combatRows=null;this.lastFullCheckpointAt=Date.now();return checkpoint;
  }
  // Damage and request receipts remain durably committed together. A large
  // gallery or thousands of offline inventory records no longer force every
  // projectile tick through a multi-megabyte SQLite row/output gate.
  saveCombat(world,encoded,rows){
   if(!this.combatRows||!this.paintExternal){this.save(world,encoded.checkpointPayload);return;}
   if(!this.combatStateCache||encoded.records.get('spacePaint')!==this.combatStateCache.records.get('spacePaint')||encoded.records.get('spacePaintSurface')!==this.combatStateCache.records.get('spacePaintSurface'))this.paintArchiveStore.write(world);
   persistRuins(this.sql,world);
   this.lastCombatWrite=writeCombatDelta(this.sql,this.combatRows,rows);
  }
  installCombat(world,encoded,rows){this.committedPayload=null;this.combatStateCache=encoded;this.combatRows=rows;this.readSnapshot=world;}
  // Internal routing uses public IDs only after transport authentication.
  session(id){if(!id)return null;return this.sql.exec('SELECT * FROM sessions WHERE id=? AND auth_token_hash IS NOT NULL AND expires>?',id,Date.now()).toArray()[0]||null;}
  async authSession(bearer){
    if(typeof bearer!=='string'||!/^[0-9a-f]{64}$/.test(bearer))return null;
    const hash=await sessionBearerHash(bearer);
    return this.sql.exec('SELECT * FROM sessions WHERE auth_token_hash=? AND expires>?',hash,Date.now()).toArray()[0]||null;
  }
  token(request,url){return request.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]||(url.pathname==='/api/socket'?url.searchParams.get('token'):'')||'';}
  sockets(){return this.ctx.getWebSockets().filter(ws=>ws.readyState===1&&!this.closed.has(ws));}
  allowed(request){return originAllowed(request,this.env);}

  async fetch(request){
    const url=new URL(request.url),path=url.pathname;
    if(request.method==='OPTIONS')return withCors(request,new Response(null,{status:204}),this.env);
    if(!this.allowed(request))return withCors(request,json({error:'Origin is not allowed'},403),this.env);
    try{
      if(path==='/api/wing-pay/notify')return withCors(request,await wingNotifyApi(this,request),this.env);
      if(path==='/api/firebase/config'&&request.method==='GET')
       return withCors(request,json(firebaseWebConfig(this.env)),this.env);
      if(path==='/api/firebase/profile'&&request.method==='POST'){
       let account;try{
        account=await verifyFirebaseIdToken(this.token(request,url),this.env);
       }catch(error){return withCors(request,json({error:'Google 登入驗證失敗：'+error.message},401),this.env);}
       const profile=this.readWorld().profiles[firebaseProfileKey(account)];
       return withCors(request,json({
        existing:!!profile,profile:profile?{name:profile.name,color:profile.color}:null
       }),this.env);
      }
      if(path==='/health')return withCors(request,json({ok:true,service:'TempleRoom',database:'sqlite',players:this.roster().length,apiVersion:3,features:{artMediaUpload:true,artBombPlace:true,gmReset:true}}),this.env);
      if(path==='/api/space-paint-status'&&request.method==='GET'){
       const world=this.readWorld(),count=table=>Number(this.sql.exec('SELECT COUNT(*) AS n FROM '+table).toArray()[0].n);
       return withCors(request,json({suspended:world.environment?.spacePaintSuspended===true,strokes:world.spacePaint?.length||0,surfaces:Object.keys(world.spacePaintSurface||{}).length,archiveRows:Number(this.sql.exec("SELECT COUNT(*) AS n FROM space_paint_archive_rows WHERE key!='meta'").toArray()[0].n),checkpoints:count('space_paint_checkpoints'),checkpointParts:count('space_paint_checkpoint_parts'),geometryRevision:world.spacePaintRevision||0,surfaceRevision:world.spacePaintSurfaceRevision||0}),this.env);
      }
      if(path==='/api/social-capabilities'&&request.method==='GET')return withCors(request,json({playerSocialV174:true,socialWindowsV172:true,artworkComments:true,monsterComments:true,artistBroadcastMailV295:true,previewGmAuthRevision:2,preview:this.env.TEMPLE_PREVIEW==='true',commit:this.env.TEMPLE_PREVIEW==='true'?String(this.env.PREVIEW_SHA||''):null}),this.env);
      if(path==='/api/artwork-capabilities'&&request.method==='GET')return withCors(request,json({gmArtworkManagerV168:true,pipelineV166:true,deleteOwnArtwork:true,artworkPublishIdempotentV189:true,artworkWorkV191:true,wantedArtworkPickerV194:true,wantedArtworkOrderV200:true,wantedCreditLinkV205:true,unlimitedArtworkCountV290:true,maxArtworkScale:20,artworkScaleV291:true,artworkResizeSaveV292:true,artworkCompactSaveV293:true,writeLandingNavigationV294:true,galleryMediaManifestV297:true,gif:{maxBytes:GIF_MAX_BYTES,maxEdge:GIF_MAX_EDGE,maxFrames:GIF_MAX_FRAMES,maxPixels:GIF_MAX_PIXELS,roomLimit:null}}),this.env);
      if(path==='/api/gallery-media-manifest'&&request.method==='GET'){
       // Only already-public, published media identifiers; no account or profile data.
       const world=this.readWorld(),removed=new Set(world.removedArtworkIds||[]);
       const visible=(world.customArtworks||[]).filter(a=>!removed.has(a.id)&&typeof a.mediaId==='string'&&a.mediaId);
       const info=artworkRenderInfoBatch(this.sql,visible.filter(a=>!(this.env.TEMPLE_PREVIEW==='true'&&a.previewCollectFixture)).map(a=>a.mediaId));
       const renderInfo=a=>this.env.TEMPLE_PREVIEW==='true'&&a.previewCollectFixture?(a.lodV1?{lodV1:true}:{}):info.get(a.mediaId)||{};
       if(url.searchParams.get('prepare')==='1'){
        // Public exhibit properties only. Never expose account IDs or owners.
        return withCors(request,json({preparationV299:true,artworks:visible.map(({id,mediaId,type,mime,title,author,position,audioEnabled,previewCollectFixture,lodV1})=>({id,mediaId,type,mime,title,author,position,audioEnabled:audioEnabled===true,...renderInfo({mediaId,previewCollectFixture,lodV1})})),layouts:Object.fromEntries(visible.map(a=>{const l=world.artworkLayout?.[a.id]||{};return [a.id,{position:l.position||a.position,rotation:l.rotation||[0,0,0],scale:l.scale||[1,1,1],appearance:l.appearance,title:l.title,author:l.author}];}))}),this.env);
       }
       const artworks=visible.map(a=>({mediaId:a.mediaId,...renderInfo(a)}));
       return withCors(request,Response.json({artworks},{headers:{'Cache-Control':'no-store'}}),this.env);
      }
      if(path.startsWith('/api/iphone-capture/'))return withCors(request,await iphoneCaptureApi(this,request,path.slice('/api/iphone-capture/'.length)),this.env);
      if(path.startsWith('/api/iphone-diagnostic/'))return withCors(request,await iphoneDiagnosticApi(this,request,path.slice('/api/iphone-diagnostic/'.length)),this.env);
      if(path==='/api/entry-settings'&&request.method==='GET'){repairApprovedBossFoil(this);return withCors(request,json(publicEntrySettings(this.readWorld())),this.env);}
      if(path.startsWith('/api/entry-background/')&&request.method==='GET')return withCors(request,entryBackgroundResponse(this.sql,path.slice('/api/entry-background/'.length)),this.env);
      if(path==='/api/shop-assets'&&request.method==='GET')return withCors(request,json({removedShopAssets:this.readWorld().removedShopAssets||{}}),this.env);
      if(path==='/api/join'&&request.method==='POST')return withCors(request,await this.join(request),this.env);
       if(path==='/api/gm/music'&&['GET','HEAD'].includes(request.method))return withCors(request,this.gmMusicResponse(request,url),this.env);
      if(path.startsWith('/api/art-lod/')&&['GET','HEAD'].includes(request.method))return withCors(request,getArtworkRender(this.sql,path.slice(13),request,'lod'),this.env);
      if(path.startsWith('/api/art-bake/')&&['GET','HEAD'].includes(request.method))return withCors(request,getArtworkRender(this.sql,path.slice(14),request,true),this.env);
      if(path.startsWith('/api/art-render/')&&['GET','HEAD'].includes(request.method))return withCors(request,getArtworkRender(this.sql,path.slice(16),request),this.env);
      if(path.startsWith('/api/art-media/')&&['GET','HEAD'].includes(request.method))return withCors(request,getArtMedia(this.sql,path.slice(15),request),this.env);
      if(path.startsWith('/api/media/')&&request.method==='GET'){
        const media=this.sql.exec('SELECT type,data FROM plant_media WHERE id=?',path.slice(11)).toArray()[0];
        return withCors(request,media?new Response(media.data,{headers:{'Content-Type':media.type,'X-Content-Type-Options':'nosniff','Cache-Control':'public,max-age=31536000,immutable'}}):json({error:'Media missing'},404),this.env);
      }
      if(path.startsWith('/api/wanted/media/')&&request.method==='GET')return withCors(request,wantedMedia(this.sql,path.slice(18)),this.env);
      if(path.startsWith('/api/collect-thumb/')&&request.method==='GET')return withCors(request,await getCollectThumbnail(this,path.slice(19)),this.env);
      const token=this.token(request,url),session=await this.authSession(token);if(!session)return withCors(request,json({error:'Session expired',reauthRequired:true},401),this.env);
      if(path==='/api/session-status'&&request.method==='GET')return withCors(request,json({ok:true}),this.env);
      if(path==='/api/drawing-review'||path==='/api/gm/drawing-review')return withCors(request,await aiReviewApi(this,request,session,path.startsWith('/api/gm/')),this.env);
      if(path==='/api/gm/boss-reward'&&['GET','POST'].includes(request.method))return withCors(request,await bossRewardSettingsApi(this,request,session,url),this.env);
      if(path==='/api/boss-spotlight'&&request.method==='GET'){
       if(!this.consumeRate('boss-spotlight:'+session.profile_key,16,60000))return withCors(request,json({error:'Too many requests'},429),this.env);
       if(url.searchParams.has('rewardId')){
        const raw=url.searchParams.get('artRevision'),revision=raw!==null&&/^\d+$/.test(raw)?Number(raw):NaN;
        const item=bossRewardArtView(this.readWorld(),url.searchParams.get('rewardId'),revision);
        return withCors(request,Response.json(item?{item}:{error:'Selected reward art unavailable'},{status:item?200:404,headers:{'Cache-Control':'no-store'}}),this.env);
       }
       repairApprovedBossFoil(this);return withCors(request,Response.json(bossSpotlightView(this.readWorld()),{headers:{'Cache-Control':'no-store'}}),this.env);
      }
      if(path==='/api/gm/drawn-monsters'&&request.method==='GET'){
       const world=this.readWorld();
       if(world.profiles?.[session.profile_key]?.admin!==true)return withCors(request,json({error:'GM only'},403),this.env);
       const id=url.searchParams.get('id'),kind=url.searchParams.get('kind');
       if(id&&(!['wild','legacy','guard'].includes(kind)||id.length>128))return withCors(request,json({error:'Invalid monster identity'},400),this.env);
       const result=gmDrawnMonsterView(world,{id,kind,page:Number(url.searchParams.get('page')),q:url.searchParams.get('q')||''});
       return withCors(request,result?json(result):json({error:'Monster unavailable'},404),this.env);
      }
      if(path==='/api/guard-detail'&&request.method==='GET'){
       const detail=guardDetails(this.readWorld(),session.profile_key,url.searchParams.get('id'),url.searchParams.get('offer'));
       return withCors(request,detail?json(detail):json({error:'找不到怪物'},404),this.env);
      }
      if(path==='/api/guard-market'&&request.method==='GET')
       return withCors(request,json(guardMarketPage(this.readWorld(),session.profile_key,Number(url.searchParams.get('page')))),this.env);
      if(path==='/api/ruins'&&request.method==='GET')return withCors(request,readRuins(this.sql,url,this.readWorld().ruinCount||0),this.env);
      if(path==='/api/player-social'&&['GET','POST'].includes(request.method))return withCors(request,await playerSocialApi(this,request,session,url),this.env);
      if(path==='/api/monster-catalogue'&&request.method==='GET')return withCors(request,await monsterCatalogueApi(this,request,session,url),this.env);
      if(path==='/api/gm/monster-catalogue'&&['GET','POST'].includes(request.method))return withCors(request,await monsterCatalogueApi(this,request,session,url,true),this.env);
      if(path==='/api/collect'&&['GET','POST'].includes(request.method))return withCors(request,collectApi(this,request,session,url),this.env);
      if(path.startsWith('/api/collect-thumb/')&&request.method==='POST')return withCors(request,await uploadCollectThumbnail(this,request,session,path.slice(19)),this.env);
      if(path==='/api/artwork-comments'&&['GET','POST'].includes(request.method))return withCors(request,await artworkCommentsApi(this,request,session,url),this.env);
      if(path==='/api/monster-comments'&&['GET','POST'].includes(request.method))return withCors(request,await monsterCommentsApi(this,request,session,url),this.env);
      if(path==='/api/gm/monster-drawing-reviews'&&['GET','POST'].includes(request.method))return withCors(request,await monsterDrawingReviewsApi(this,request,session),this.env);
      if((path==='/api/gm/entry-settings'||path==='/api/gm/entry-background')&&request.method==='POST')return withCors(request,await entrySettingsApi(this,request,session,url),this.env);
      if((path==='/api/wanted'||path==='/api/wanted/media')&&['GET','POST'].includes(request.method))return withCors(request,await wantedApi(this,request,session,url),this.env);
      if(path==='/api/wing-pay/status'&&request.method==='GET'){
       const profile=this.world().profiles[session.profile_key];
       return withCors(request,json(wingPaymentStatus(this.env,!!profile?.admin)),this.env);
      }
      if(path==='/api/wing-pay/checkout'&&request.method==='POST')return withCors(request,await wingCheckoutApi(this,request,session),this.env);
      if(path==='/api/wing-pay/order'&&request.method==='GET')return withCors(request,wingOrderStatus(this,request,session),this.env);
      if(path==='/api/gm/artwork-health'&&request.method==='GET'){if(this.world().profiles?.[session.profile_key]?.admin!==true)return withCors(request,json({error:'GM only'},403),this.env);return withCors(request,json(artMediaHealth(this.sql)),this.env);}
      if(path.startsWith('/api/art-lod/')&&request.method==='POST')return withCors(request,await uploadArtworkRender(request,session,this,path.slice(13),'lod'),this.env);
      if(path.startsWith('/api/art-bake/')&&request.method==='POST')return withCors(request,await uploadArtworkRender(request,session,this,path.slice(14),true),this.env);
      if(path.startsWith('/api/art-render/')&&request.method==='POST')return withCors(request,await uploadArtworkRender(request,session,this,path.slice(16)),this.env);
      if(path==='/api/art-media'&&request.method==='POST')return withCors(request,await uploadArtMedia(request,session,this),this.env);
      if(path.startsWith('/api/space-paint-raster/')&&request.method==='GET'){
       const bytes=readSpacePaintCheckpoint(this.sql,path.slice('/api/space-paint-raster/'.length));
       return withCors(request,bytes?new Response(bytes,{headers:{'Content-Type':'application/octet-stream','Cache-Control':'private,max-age=31536000,immutable'}}):json({error:'Surface checkpoint missing'},404),this.env);
      }
      if(path==='/api/socket')return this.connect(request,session,token);
      if(path==='/api/media'&&request.method==='POST')return withCors(request,await this.uploadMedia(request,session),this.env);
       if(path==='/api/gm/music'&&request.method==='POST')return withCors(request,await this.uploadGmMusic(request,session),this.env);
      if(path==='/api/world'&&request.method==='GET')return withCors(request,json({world:worldView(this.world(),session.profile_key),players:this.roster(),self:this.self(session)}),this.env);
      if(path==='/api/gm/presence'&&request.method==='GET')return withCors(request,this.gmPresence(session),this.env);
      if(path==='/api/gm/kick'&&request.method==='POST')return withCors(request,await this.gmKick(request,session),this.env);
      if(path==='/api/action'&&request.method==='POST')return withCors(request,await this.action(request,session),this.env);
      if(path==='/api/role'&&request.method==='POST')return withCors(request,await this.changeRole(request,session),this.env);
      if(path==='/api/save-code'&&request.method==='POST')return withCors(request,await this.saveCode(session),this.env);
      if(path==='/api/chat'&&request.method==='GET')return withCors(request,json([]),this.env);
      if(path==='/api/gm/chat'&&request.method==='GET')return withCors(request,this.gmChatArchive(session,url),this.env);
      if(path==='/api/chat'&&request.method==='POST')return withCors(request,await this.chat(request,session),this.env);
      if(path==='/api/disconnect'&&request.method==='POST'){this.disconnectSession(session.id);if(this.hasLiveOwnerGuard(session.profile_key))await this.tick();return withCors(request,json({ok:true}),this.env);}
      return withCors(request,json({error:'API not found'},404),this.env);
    }catch(error){console.error('TempleRoom',error?.stack||error);return withCors(request,json({error:'Request failed'},500),this.env);}
  }

  async join(request){
    const clientKey=request.headers.get('CF-Connecting-IP')||
      request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim()||'local';
    const firebaseEnabled=!!this.env.FIREBASE_PROJECT_ID;
    const localHost=/^(localhost|127\.0\.0\.1)$/.test(new URL(request.url).hostname);
    if(!firebaseEnabled&&!localHost&&this.env.TEMPLE_PREVIEW!=='true')
      return json({error:'Firebase Google 登入尚未設定，暫停公開登入'},503);
    if(!this.consumeRate('join:'+clientKey,firebaseEnabled?40:240,60_000))
      return json({error:'Too many join attempts'},429);
    const body=await readBody(request,8_000);
    if(firebaseEnabled&&body.sessionCredentialsV527!==true)return json({error:'Game updated. Reload before signing in.'},409);
    const presentedToken=this.token(request,new URL(request.url));
    const guestRequested=body.mode==='guest';
    let identity=null;
    if(firebaseEnabled){
      // Only an explicit guest choice can bypass Google authentication.
      // A supplied but invalid Firebase token must never silently fall back to guest.
      if(presentedToken){
        try{identity=await verifyFirebaseIdToken(presentedToken,this.env);}
        catch(error){return json({error:'Google account verification failed: '+error.message},401);}
      }else if(!guestRequested)return json({error:'Choose Google or guest sign-in'},401);
      if(guestRequested&&!identity&&!this.consumeRate('guest-join:'+clientKey,12,60_000))
        return json({error:'Too many guest join attempts'},429);
    }
    // Public guests always receive fresh, unprivileged identities. Legacy
    // admin/save-code access remains available only in local no-Firebase tests.
    // Preview GM authentication is separate from legacy save-code recovery.
    // Never pass a failed administrator credential into a save-code lookup.
    const previewMode=this.env.TEMPLE_PREVIEW==='true';
    if(previewMode&&(firebaseEnabled||!guestRequested||presentedToken))return json({error:'Preview requires isolated guest sign-in'},400);
    const previewGuest=previewMode;
    const suppliedPreviewKey=body.previewGmKey??body.memoryCode;
    const previewKey=previewGuest&&typeof suppliedPreviewKey==='string'?suppliedPreviewKey:'';
    const previewGmAttempt=previewGuest&&(previewKey.length>0||String(body.name||'').trim().toLowerCase()==='ely');
    let previewAdmin=false;
    if(previewGmAttempt){
      if(!this.consumeRate('preview-gm:'+clientKey,12,60_000))
        return json({error:'Too many Preview GM sign-in attempts'},429);
      if(body.name!=='Ely')return json({error:'Preview GM character name must be Ely'},400);
      const expected=String(this.env.TEMPLE_ADMIN_KEY||'');
      if(!expected)return json({error:'Preview GM key is not configured on the Worker'},503);
      if(!previewKey)return json({error:'Enter the Preview GM key'},401);
      previewAdmin=constantTime(previewKey,expected)||constantTime(previewKey.trim(),expected);
      if(!previewAdmin)return json({error:'Incorrect Preview GM key'},401);
    }
    const memory=identity||firebaseEnabled||previewMode?'':String(body.memoryCode||body.saveCode||'').trim();
    const admin=identity?isFirebaseGm(identity,this.env):
      previewGuest?previewAdmin:
      !firebaseEnabled&&body.name==='Ely'&&memory.length>0&&
      constantTime(memory,String(this.env.TEMPLE_ADMIN_KEY||''));
    const saveCode=identity||admin?'':normalizeCode(memory);
    if(!identity&&saveCode==='INVALID')return json({error:'Invalid legacy save code'},400);
    const saved=saveCode?this.sql.exec('SELECT * FROM save_codes WHERE code=?',saveCode).toArray()[0]:null;
    if(saveCode&&!saved){
      if(!this.consumeRate('save:'+clientKey,8,60_000))
        return json({error:'Too many save-code attempts'},429);
      return json({error:'Save code not found'},404);
    }
    const profileKey=identity?firebaseProfileKey(identity):
      saved?.profile_key||'guest:'+crypto.randomUUID();
    // Generate/hash before loading a mutable world snapshot. This preserves
    // the existing synchronous profile transaction after authentication.
    const bearer=newSessionBearer(),authTokenHash=await sessionBearerHash(bearer);
    this.prune();
    for(const row of this.sql.exec('SELECT id FROM sessions WHERE profile_key=? AND auth_token_hash IS NULL',profileKey).toArray())this.disconnectSession(row.id,false);
    const world=this.world();
    // Public visitors cannot mint a new session while GM has closed guest entry.
    // Isolated preview and localhost legacy fixtures are not public entry routes.
    // An already-issued Temple session may reconnect for normal session lifetime.
    if(firebaseEnabled&&!identity&&guestRequested&&world.entrySettings?.guestLoginEnabled!==true)
      return json({error:'Guest entry is temporarily closed. Please sign in with Google.'},403);
    let existing=world.profiles?.[profileKey];
    // Preserve the original GM inventory/works/progression when the securely
    // configured Firebase GM UID logs in for the first time. Keep source copy.
    if(identity&&admin&&!existing?.admin){
      const oldEntry=Object.entries(world.profiles||{}).find(([key,p])=>
        key!==profileKey&&p?.admin===true&&p?.name==='Ely');
      if(oldEntry){
        world.profiles[profileKey]={...structuredClone(oldEntry[1]),key:profileKey,admin:true};
        existing=world.profiles[profileKey];
      }
    }
    const pendingStarter=body.chooseStarterAfterEntry===true;
    const name=existing?.wanted?.useName?existing.wanted.name:admin?'Ely':existing?.name||body.name;
    const color=existing?.color||body.color;
    if(!validName(name)||!validColor(color))
      return json({error:'首次登入請先設定角色名稱和顏色'},400);
    if(!admin&&name.trim().toLowerCase()==='ely')
      return json({error:'This name is reserved for the GM'},403);
    const now=Date.now(),occupied=this.sql.exec(
      'SELECT role,seat,preview_seat FROM sessions WHERE expires>? ORDER BY seat',now).toArray();
    const role='fighter',seat=availableRoleSeat(occupied,role,MAX_FIGHTERS,MAX_SPECTATORS);
    const id=crypto.randomUUID(),expires=now+SESSION_MS;
    const profile=ensureProfile(world,profileKey,existing?null:name,
      existing?null:color,now,admin,pendingStarter);
    if(pendingStarter)prepareStarterChoice(profile);
    grantWelcomeRestoratives(profile); // One-time, including returning and guest profiles.
    grantWelcomeWing(profile,now); // Persisted atomically with the authenticated join below.
    grantWelcomeMonster(profile,!existing&&!saved);
    grantWelcomeMask(profile,!existing&&!saved);
    if(admin&&!profile.wanted?.useName)profile.name='Ely';
    for(const row of this.sql.exec('SELECT id FROM sessions WHERE profile_key=?',profileKey).toArray())
      this.disconnectSession(row.id,false);
    // First spawn and welcome grants belong to the same durable join, so a
    // failed second checkpoint cannot leave a half-created login session.
    if(role==='fighter')tickWorld(world,{now,activeFighters:1,actors:[],maskScrollDrops:true});
    this.ctx.storage.transactionSync(()=>{
      this.save(world);
      this.sql.exec(
       'INSERT INTO sessions(id,profile_key,name,color,role,seat,expires,state,save_code,last_code_at,auth_token_hash) VALUES(?,?,?,?,?,?,?,?,?,0,?)',
       id,profileKey,profile.name,profile.color,role,seat,expires,null,saveCode||null,authTokenHash);
      if(saved)this.sql.exec('UPDATE save_codes SET last_used=? WHERE code=?',now,saveCode);
    });
    this.recordPresence({name:profile.name,role},'online',now);
    this.broadcastRoster();await this.armAlarm();
    return json({
      ok:true,token:bearer,role,seat,saveCode:saveCode||null,
      authMode:identity?'firebase':firebaseEnabled?'guest':'legacy',paintOwnershipV115:true,paintArchiveV118:true,
      self:this.self(this.session(id)),world:worldView(world,profileKey),players:this.roster()
    });
  }

  connect(request,session,token){
    if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return json({error:'WebSocket required'},426);
    for(const ws of this.ctx.getWebSockets(session.id)){this.closed.add(ws);try{ws.close(1000,'Reconnected');}catch{}}
    const [client,server]=Object.values(new WebSocketPair()),protocol=new URL(request.url).searchParams.get('patch'),compact=protocol==='2',patch=compact||protocol==='1';this.ctx.acceptWebSocket(server,[session.id]);server.serializeAttachment({sessionId:session.id,profileKey:session.profile_key,role:session.role,seat:session.seat,lastStateAt:0,patch,compact,surfaceDelta:new URL(request.url).searchParams.get('surfaceDelta')==='1',paintDelta:new URL(request.url).searchParams.get('paintDelta')==='1',monsterDelta:new URL(request.url).searchParams.get('monsterDelta')==='1',stateReceipt:new URL(request.url).searchParams.get('stateReceipt')==='1',ambientSupport:new URL(request.url).searchParams.get('ambientNpcs')==='1'});this.ambientCheckAt=0;
    const view=worldView(this.readWorld(),session.profile_key);if(patch)this.worldBaselines.set(server,view);
    server.send(JSON.stringify({type:'welcome',data:{paintOwnershipV115:true,paintArchiveV118:true,self:this.self(session),players:this.roster(),world:view,compactCombat:compact,combatSocketActions:compact,fastActionsV087:compact,fastCastV089:compact,contactFastV093:compact,artworkFastV457:compact,guardFastV474:compact}}));this.broadcastRoster();this.armAlarm();
    return new Response(null,{status:101,webSocket:client});
  }

     async changeRole(request,session){
     const body=await readBody(request,2_000),target=body.role;
     if(!['fighter','spectator'].includes(target))return json({error:'Choose fighter or spectator'},400);
     const gmPreview=body.gmPreview===true;
     if(gmPreview&&this.world().profiles?.[session.profile_key]?.admin!==true)
       return json({error:'GM spectator testing requires GM authorization'},403);
     if(target===session.role)return json({ok:true,role:session.role,seat:session.seat,self:this.self(session),players:this.roster(),world:worldView(this.world(),session.profile_key)});
     const occupied=this.sql.exec('SELECT role,seat,preview_seat FROM sessions WHERE expires>? AND id<>?',Date.now(),session.id).toArray();
     let seat,previewSeat=null;
     if(target==='spectator'){
       seat=availableRoleSeat(occupied,'spectator',MAX_FIGHTERS,MAX_SPECTATORS);
       if(gmPreview&&session.role==='fighter')previewSeat=session.seat;
     }else if(gmPreview&&session.role==='spectator'&&Number.isInteger(session.preview_seat)){
       // Only the owner of this reservation may reclaim the slot.
       seat=session.preview_seat;
       if(occupied.some(row=>row.role==='fighter'&&row.seat===seat))
         return json({error:'Reserved GM fighter seat unexpectedly occupied'},409);
     }else{
       seat=availableRoleSeat(occupied,'fighter',MAX_FIGHTERS,MAX_SPECTATORS);
     }
     if(seat===undefined)return json({error:target==='fighter'?'All fighter seats are occupied':'All spectator seats are occupied'},409);
     this.sql.exec('UPDATE sessions SET role=?,seat=?,state=NULL,preview_seat=?,expires=? WHERE id=?',
       target,seat,previewSeat,Date.now()+SESSION_MS,session.id);
     for(const ws of this.ctx.getWebSockets(session.id)){
       const meta=ws.deserializeAttachment()||{};
       ws.serializeAttachment({...meta,role:target,seat});
     }
     if(session.role==='fighter'){
       const world=this.world();
       if(releasePlayerWorldState(world,session.profile_key)){this.save(world);this.broadcastWorld(world);}
     }
     const updated=this.session(session.id);
     this.broadcastRoster();
     return json({ok:true,role:target,seat,self:this.self(updated),players:this.roster(),world:worldView(this.world(),updated.profile_key)});
   }

  async webSocketMessage(ws,message){
    const meta=ws.deserializeAttachment();if(!meta||this.closed.has(ws))return;const session=this.session(meta.sessionId);if(!session){this.closed.add(ws);ws.close(4001,'Session expired');return;}
    let event;const raw=String(message);if(raw.length>320000)return;try{event=JSON.parse(raw);}catch{return;}
    if(event?.type==='ambient-ready'){
     if(meta.ambientSupport&&!meta.ambientReadyAt){meta.ambientReadyAt=Date.now()+3000;ws.serializeAttachment(meta);this.ambientCheckAt=0;await this.armAlarm();}
     return;
    }
    if(event?.type==='combat-action'){
     // Only the negotiated, authenticated fighter socket can submit attacks.
     // All existing action validation, receipts and persistence are shared.
     const body=event.data,requestId=String(body?.requestId||'');
     if(!meta.compact||body?.action!=='attack'&&!(body?.fastActionV087===true&&isRealtimeAction(body.action))||!(/^[A-Za-z0-9:_-]{8,100}$/.test(requestId)))return;
     let response;try{response=await this.action(null,session,{...body,compactCombat:true});}
     catch(error){response=json({error:'Combat action failed'},500);console.error('Combat action failed',error);}
     const result=await response.text();
     try{ws.send('{"type":"combat-result","data":{"requestId":'+JSON.stringify(requestId)+',"status":'+response.status+',"result":'+result+'}}');}catch{this.closed.add(ws);}
     return;
    }
    if(event?.type!=='state')return;
    // Spectators move their free camera locally; only four fighters send
    // authoritative pose streams. Do not fan out up to 100 viewer cameras.
    if(session.role!=='fighter')return;
    const now=Date.now();
    // When delayed frames arrive together the 70ms admission rule deliberately
    // ignores intermediate replaceable poses. Tell negotiated clients which
    // sequence was discarded; it is NOT an authoritative accepted position.
    const seq=Number.isSafeInteger(event.data?.seq)&&event.data.seq>0?event.data.seq:0;
    const skipPose=()=>{if(meta.stateReceipt&&seq)ws.send(JSON.stringify({type:'state-skipped',data:{seq}}));};
    if(now-meta.lastStateAt<70){skipPose();return;}
    if(meta.wantedJumpUntil>now&&Array.isArray(meta.wantedJumpPosition)){const pos=event.data?.position;if(!Array.isArray(pos)||Math.hypot(pos[0]-meta.wantedJumpPosition[0],pos[2]-meta.wantedJumpPosition[2])>8){skipPose();return;}delete meta.wantedJumpUntil;delete meta.wantedJumpPosition;ws.serializeAttachment(meta);}
    const previous=session.state?JSON.parse(session.state):null,world=this.readWorld(),profile=world.profiles[session.profile_key],mobility=profile?{stats:playerStats(world,profile,now),channeling:isLiveStaffChannel(profile,now),effects:profile.effects,hitReaction:profile.hitReaction,impulse:profile.impulse,lastRespawnAt:profile.lastRespawnAt,lastWriteLanding:profile.lastWriteLanding,lastWriteLandingAt:profile.lastWriteLandingAt,cityDamage:world.cityDamage,structures:world.structures,spacePaint:world.spacePaint,admin:profile.admin===true,spacePaintEnabled:profile.spacePaintEnabled===true,spacePaintSuspended:world.environment?.spacePaintSuspended===true}:null,result=validateState(previous,event.data,now-meta.lastStateAt,session.role,PLAYER_SPAWNS[session.seat%PLAYER_SPAWNS.length],profile?.writeJourney,now,mobility);
    if(result.error){
      // Reject the specific input sample, not an unspecified older pose:
      // delayed responses otherwise snap a player back every few strides.
      ws.send(JSON.stringify({type:'state-rejected',data:{error:result.error,state:result.state||previous||null,seq,serverTime:now}}));
      return;
    }
    meta.lastStateAt=now;ws.serializeAttachment(meta);this.sql.exec('UPDATE sessions SET state=?,expires=? WHERE id=?',JSON.stringify(result.state),now+SESSION_MS,session.id);
    // Send a lightweight acknowledgement directly to this fighter. The
    // normal state broadcast still excludes its sender, as before.
    if(seq)ws.send(JSON.stringify({type:'state-ack',data:{seq,serverTime:now,
      corrected:Array.isArray(result.state?.position)&&Array.isArray(event.data?.position)&&
      Math.hypot(...result.state.position.map((v,i)=>v-event.data.position[i]))>.18,
      position:result.state.position,authority:result.authority}}));
    this.broadcast('state',{id:session.id,key:session.profile_key,name:session.name,color:session.color,role:session.role,seat:session.seat,state:result.state},ws);await this.tick(true);
  }
  webSocketClose(ws,code,reason){this.releaseClosedSocket(ws);if(ws.readyState===2)try{ws.close(code,reason);}catch{}this.broadcastRoster();}
  webSocketError(ws){this.releaseClosedSocket(ws);try{ws.close(1011,'Socket error');}catch{}this.broadcastRoster();}

  hasLiveOwnerGuard(key){return !!key&&!!this.readWorld().monsters?.some(m=>m?.active&&m.hp>0&&m.paperBrain?.owner===key);}
  releaseClosedSocket(ws){
    this.ambientCheckAt=0;
    const meta=ws.deserializeAttachment(),alreadyClosed=this.closed.has(ws);this.closed.add(ws);if(alreadyClosed||!meta?.sessionId)return;
    const replacement=this.ctx.getWebSockets(meta.sessionId).some(other=>other!==ws&&other.readyState===1&&!this.closed.has(other));
    if(!replacement){this.sql.exec('UPDATE sessions SET expires=MIN(expires,?) WHERE id=?',Date.now()+45_000,meta.sessionId);
     if(this.hasLiveOwnerGuard(meta.profileKey))void this.tick().catch(error=>console.error('Guard presence reconciliation failed',error));
    }
  }

  async action(request,session,parsedBody=null){
    const body=parsedBody??await readBody(request,320_000),requestId=String(body.requestId||'');if(!/^[A-Za-z0-9:_-]{8,100}$/.test(requestId))return json({error:'Valid requestId required'},400);
    const receivedAt=Date.now();
    if(body.action==='attack'||body.action==='throw-artwork')this.lastCombatActivityAt=receivedAt;
    if(body.action==='build'&&(!['cube','house'].includes(body.kind)||body.surface!=null))return json({error:'Block building only supports plain blocks and houses'},403);
    if(body.action==='build')body.stuff=true;
    if(SPACE_PAINT_ACTIONS.includes(body.action)&&this.readWorld().environment?.spacePaintSuspended===true)return json({error:'3D PAINT temporarily disabled'},403);
    const receipt=this.sql.exec('SELECT response FROM request_receipts WHERE session_id=? AND request_id=?',session.id,requestId).toArray()[0];if(receipt){const result=JSON.parse(readActionReceipt(this.sql,session.id,requestId,receipt.response));if(this.readWorld().environment?.spacePaintSuspended===true){if(result.world){result.world.spacePaint=[];result.world.spacePaintSurface={};result.world.environment={...result.world.environment,spacePaintSuspended:true};if(result.world.profile)result.world.profile.spacePaintEnabled=false;}if(result.profile)result.profile.spacePaintEnabled=false;}return json(result);}
     if(['guard-command-attack','guard-command-back'].includes(body.action)&&!this.consumeRate('guard-command:'+session.profile_key+':'+body.action,5,1000))return json({error:'Please wait before sending again'},429);
     if(['gm-paint-3d','gm-erase-3d','gm-edit-3d'].includes(body.action)&&!this.consumeRate('paint3d:'+session.profile_key,120,60_000))return json({error:'3D painting rate limit reached'},429);
     if(['paint-building','paint-space-surface'].includes(body.action)&&!this.consumeRate('paint:'+session.profile_key,180,60_000))return json({error:'Painting rate limit reached'},429);
     // No AI inference runs inside the authoritative game action.
     let drawingReview=null;
     if(reviewKind(body.action)){
      drawingReview=await verifiedActionCritique(this,session,body);
      const replay=this.sql.exec('SELECT response FROM request_receipts WHERE session_id=? AND request_id=?',session.id,requestId).toArray()[0];if(replay)return json(JSON.parse(readActionReceipt(this.sql,session.id,requestId,replay.response)));
     }
    const state=session.state?JSON.parse(session.state):null;
     const spectatorWrite=session.role==='spectator'&&body.action==='plant';
     // Public spectators do not transmit a player pose. Only WRITE is allowed
     // to use the fixed central plant position, never combat or BUILD actions.
     const noPoseAction=['choose-starter','entry-drawing-guide','delete-own-artwork','buy','equip','unequip','sell','sell-bulk','inspect-item','assign-consumable','swap-inventory','gm-shop-price','gm-shop-delist','gm-shop-relist','gm-shop-remove-asset','gm-create-house','gm-update-house','gm-delete-house','gm-equipment-tuning','gm-chat-default','gm-control-layout','gm-artwork-prompt-position','gm-operation-prompt-layout','gm-player-level','gm-guard-heal-flash-color','gm-wild-monster-settings','gm-wild-monster-respawn','gm-wild-monster-recall','gm-boss-hp-multiplier','gm-boss-scroll','gm-drawn-monster-return','gm-drawn-monster-rig','gm-drawn-monster-delete','gm-staged-drawn-monster-return','gm-wing-canvas','gm-monster-scroll','gm-mask-scroll','gm-gift-item','gm-gift-coins','gm-space-paint-access','gm-space-paint-clear','gm-terrain-style','gm-video-audio','focus-mode',...ARTIST_MARKET_ACTIONS].includes(body.action);
     if(!state?.position&&!spectatorWrite&&!noPoseAction)return json({error:'Connect and enter the Temple first'},409);
     const artworkSave=body.action==='set-artwork-layout',compactArtworkSave=artworkSave&&body.artworkSaveV293===true;
     const monsterAdminMutation=['gm-drawn-monster-rig','gm-drawn-monster-delete'].includes(body.action);
     const gmWildMutation=['gm-boss-hp-multiplier','gm-wild-monster-settings','gm-wild-monster-respawn','gm-wild-monster-recall'].includes(body.action),compactGmWild=(gmWildMutation||monsterAdminMutation)&&body.gmWildControlsV451===true;
     const paintMutation=['gm-paint-3d','gm-erase-3d','gm-edit-3d','paint-space-surface'].includes(body.action),deltaMutation=artworkSave||paintMutation||gmWildMutation||isRealtimeAction(body.action),world=deltaMutation?this.combatWorld():this.world(),actor={key:session.profile_key,name:session.name,color:session.color,role:session.role,admin:!!world.profiles[session.profile_key]?.admin,position:spectatorWrite||!state?.position?[0,0,0]:state.position,rotation:state?.rotation},actors=this.actors();
     // Synthetic actors are visible only to combat/build rules, never to account/GM/shop APIs.
     const ambientCombat=['attack','throw-artwork'].includes(body.action)&&world.ambientNpcs&&this.ambientInterest(receivedAt);
     if(ambientCombat){attachAmbientProfiles(world);actors.push(...ambientActors(world));}
     else if(body.action==='build'&&world.ambientNpcs&&this.ambientInterest(receivedAt))actors.push(...ambientActors(world));
     // The delta cache shares frozen gallery data. Copy only the containers
     // and selected record/history that setArtworkLayout can mutate.
     if(artworkSave){
      const id=body.platformId;
      world.artworkLayout={...world.artworkLayout};
      world.artworkLayoutHistory={...world.artworkLayoutHistory};
      if(Array.isArray(world.artworkLayoutHistory[id]))world.artworkLayoutHistory[id]=[...world.artworkLayoutHistory[id]];
      world.customArtworks=(world.customArtworks||[]).map(a=>a.id===id?{...a}:a);
     }
     setCombatTeams(world,teamMembershipMap(this));
    if(body.action==='publish-art-bomb'&&!world.profiles[session.profile_key]?.wanted?.name)return json({error:'Register in the Wanted List before uploading artwork.'},403);
    delete body.verifiedArtMedia;if(body.action==='add-artwork'||body.action==='publish-art-bomb'){const media=this.sql.exec('SELECT id,type,owner FROM art_media WHERE id=?',String(body.artwork?.mediaId||'')).toArray()[0];if(!media||media.owner!==session.profile_key||body.action==='add-artwork'&&!actor.admin||body.action==='publish-art-bomb'&&session.role!=='fighter')return json({error:'Upload your own validated artwork with the required role first'},403);body.verifiedArtMedia={id:media.id,type:media.type};
     // A validated media ID is a single upload operation. Retries (even with a
     // new request ID/session) return the same existing work; deliberate new
     // uploads have independent media IDs, even when file bytes are identical.
     const existing=(world.customArtworks||[]).find(a=>a.owner===session.profile_key&&a.mediaId===media.id);
     if(existing){const response={ok:true,artwork:existing,worldRevision:world.revision,notice:'Artwork already published'};
      // The GM editor immediately selects the published model from its world
      // snapshot; preserve that response contract after a lost acknowledgement.
      if(body.action==='add-artwork')response.world=worldView(world,session.profile_key,Date.now());
      return json(response);
     }
    }
    if(body.media||body.surface){const mediaId=body.media?.id||body.surface,media=this.sql.exec('SELECT id,type,owner FROM plant_media WHERE id=?',mediaId).toArray()[0];if(!media||media.owner!==session.profile_key||body.surface&&!media.type.startsWith('image/'))return json({error:'Upload your own media first'},400);if(body.media)body.media={id:media.id,type:media.type};}
    if(body.action==='redeem-monster-scroll'||body.action==='redeem-boss-scroll'||body.action==='gm-enemy-spawn'&&body.paper||body.action==='gm-drawn-monster-rig'){
     if(!body.media?.id)return json({error:'Missing paper atlas'},400);
     const head=this.sql.exec('SELECT substr(data,1,32) AS header FROM plant_media WHERE id=?',body.media.id).toArray()[0]?.header;
     if(!validPaperAtlas(head,body.media.type))return json({error:'Invalid paper atlas'},400);
    }
    let replacementAtlasOwner=null;
    const stagedMedia=monsterAdminMutation?new Set(readLegacyGuardRecovery(this.env.TEMPLE_LEGACY_GUARD_RECOVERY_V1).map(entry=>entry.monster?.paper?.media).filter(Boolean)):null;
    if(monsterAdminMutation&&actor.admin!==true)return json({error:'GM only'},403);
    if(body.action==='gm-drawn-monster-rig'){
     // The uploaded atlas is a newly encoded copy made by this GM. Keep the
     // original artist's ownership and never overwrite a shared/staged asset.
     replacementAtlasOwner=this.sql.exec('SELECT owner FROM plant_media WHERE id=?',String(body.expectedMedia||'')).toArray()[0]?.owner;
     if(!replacementAtlasOwner||stagedMedia.has(body.media?.id))return json({error:'Original atlas unavailable or replacement is reserved'},400);
    }
    const previousRespawnAt=world.profiles[session.profile_key]?.lastRespawnAt||0;
    const previousDamageSequence=world.damageSequence||0;
    const surfaceAction=['paint-space-surface','gm-edit-3d','gm-erase-3d','gm-space-paint-clear'].includes(body.action),previousSurfaces=surfaceAction?world.spacePaintSurface:null;
    const result=applyAction(world,actor,body,{now:['attack','throw-artwork'].includes(body.action)?receivedAt:Date.now(),actors,seatIndex:session.seat,drawingReview,...(body.action==='throw-artwork'?{collectorCommentCount:id=>artworkCreditCount(this.sql,id)}:{}),...(actor.admin&&body.action==='gm-staged-drawn-monster-return'?{stagedLegacyGuard:id=>this.stagedLegacyGuard(world,id)}:{}),...(body.action==='gm-drawn-monster-return'?{paperAtlasOwner:mediaId=>this.sql.exec('SELECT owner FROM plant_media WHERE id=?',mediaId).toArray()[0]?.owner}:{}),...(actor.admin&&body.allPlayers===true&&['gm-gift-item','gm-wing-canvas','gm-monster-scroll','gm-mask-scroll'].includes(body.action)?
     {activeProfileKeys:new Set(this.sql.exec('SELECT profile_key FROM sessions WHERE expires>? UNION ALL SELECT profile_key FROM save_codes',Date.now()).toArray().map(row=>row.profile_key))}:
     ['gm-gift-item','gm-gift-coins','gm-mask-scroll'].includes(body.action)&&actor.admin?{activeProfileKeys:new Set(this.sql.exec('SELECT profile_key FROM sessions WHERE expires>?',Date.now()).toArray().map(row=>row.profile_key))}:{}),...(body.action==='gm-edit-3d'?{verifySurfaceCheckpoint:(strokeId,id)=>verifySpacePaintCheckpoint(this.sql,strokeId,id),surfaceCheckpointOwners:(strokeId,id)=>readSpacePaintCheckpointOwners(this.sql,strokeId,id)}:{})});if(result.error)return json({error:result.error},400);
    if(result.guardCommandUnchanged)return json({ok:true,notice:result.notice});
    if(world.environment?.spacePaintSuspended===true&&result.profile)result.profile.spacePaintEnabled=false;
    const surfaceWrites=surfaceAction?prepareSpacePaintCheckpoints(this.sql,world,body.action,body):[];
    // Account only for actual server elapsed time during action processing;
    // do not trust client clocks or jump a projectile to its final target.
    if(result.attackEvent)advanceCombatContacts(world,actors,Math.max(receivedAt,Date.now()));
    if(result.throwEvent)tickArtworkFlights(world,actors,Math.max(receivedAt,Date.now()));
    if(ambientCombat)detachAmbientProfiles(world);
    const contactVisuals=world.pendingArtworkVisualEvents?.splice(0)||[];
    // Handle explicit or login-time revivals during an HTTP action too.
    const newProfile=world.profiles[session.profile_key];
    const didRespawn=(newProfile?.lastRespawnAt||0)>previousRespawnAt;
    if(didRespawn){
     const next={position:[...newProfile.respawnPosition],rotation:0,animation:'idle',visible:true};
     this.sql.exec('UPDATE sessions SET state=? WHERE id=?',JSON.stringify(next),session.id);
    }
    const compact=(body.action==='attack'&&body.compactCombat===true||parsedBody&&body.fastActionV087===true&&isRealtimeAction(body.action))&&
      this.ctx.getWebSockets(session.id).some(ws=>ws.readyState===1&&!this.closed.has(ws)&&ws.deserializeAttachment()?.compact&&
       (body.action==='attack'||ws.deserializeAttachment()?.role==='fighter'));
    // Attack results still contain hit events and the original success/error
    // fields, but the room patch already carries the new authority revision.
    // Do not encode, persist and retransmit a full gallery for every pulse.
    const contactDamage=body.action==='attack'?this.damagePacket(world,previousDamageSequence):null;
    const contactStructures=body.action==='attack'?this.structurePacket([...(result.structureHits||(result.structureHit?[result.structureHit]:[])),...contactVisuals.filter(v=>v.kind==='structure-hit').map(v=>v.event)],[...(result.structureDestroyedEvents||(result.structureDestroyed?[result.structureDestroyed]:[])),...contactVisuals.filter(v=>v.kind==='structure-destroyed').map(v=>v.event)],world):null;
    const response={ok:true,...result,...(contactDamage?{contactDamage}:{}),...(contactStructures&&(contactStructures.hits.length||contactStructures.broken.length)?{contactStructures}:{}),...(compactGmWild?{worldRevision:world.revision,gmWildControls:{wildMonsterSpawns:wildMonsterAdminView(world),bossHpMultiplier:Number.isFinite(world.bossHpMultiplier)?world.bossHpMultiplier:3}}:(compactArtworkSave||compact||body.action==='paint-space-surface'||paintMutation&&body.paintDeltaV118===true)?{worldRevision:world.revision}:
      {world:worldView(world,session.profile_key,Date.now(),['gm-wing-publish','gm-wing-update','gm-wing-remove','gm-wing-set-rate','redeem-wing-design','create-preview-mask'].includes(body.action),deltaMutation)})};
    // Reuse the exact paint revision the caller already has, without changing other response fields.
    if(response.world&&body.paintDeltaV118===true){if(Number.isFinite(body.paintGeometryRevision)&&body.paintGeometryRevision===world.spacePaintRevision)delete response.world.spacePaint;if(Number.isFinite(body.paintSurfaceRevision)&&body.paintSurfaceRevision===world.spacePaintSurfaceRevision)delete response.world.spacePaintSurface;}
    if(result.artistListedWingId&&response.world)response.world.customWings=world.customWings.filter(w=>w.id===result.artistListedWingId);
     const responseText=JSON.stringify(response);
    const encoded=deltaMutation?encodeCombatWorld(world,this.combatStateCache):null,rows=encoded?combatRows(world,encoded,true):null;
    let committedPayload;
    this.ctx.storage.transactionSync(()=>{
      if(encoded)this.saveCombat(world,encoded,rows);else committedPayload=this.save(world);
      if(surfaceAction)commitSpacePaintCheckpoints(this.sql,previousSurfaces,world.spacePaintSurface,surfaceWrites,body.action);
      if(['reset-player-artworks','gm-remove-artworks','delete-own-artwork'].includes(body.action)&&Array.isArray(result.removedArtworkMediaIds)){
        for(const mediaId of result.removedArtworkMediaIds){
          deleteArtMedia(this.sql,mediaId);
        }
      }
      if(monsterAdminMutation){
       if(result.replacedMonsterMedia)this.sql.exec('UPDATE plant_media SET owner=? WHERE id=?',replacementAtlasOwner,result.replacedMonsterMedia.new);
       const media=result.replacedMonsterMedia?.old||result.removedMonsterMedia;
       // All state references (also non-monster uses), plus private staged
       // recovery originals, must be absent before reclaiming SQL bytes.
       if(media&&!stagedMedia.has(media)&&!worldReferencesMedia(world,media))this.sql.exec('DELETE FROM plant_media WHERE id=?',media);
       for(const id of result.removedMonsterIds||[])this.sql.exec('DELETE FROM monster_comments WHERE monster_id=?',id);
      }
      if(result.removedArtworkIds)removeArtworkComments(this.sql,result.removedArtworkIds);
      if(drawingReview)this.sql.exec('UPDATE ai_review_requests SET state=? WHERE profile=? AND request_id=?','consumed',session.profile_key,requestId);
      writeActionReceipt(this.sql,session.id,requestId,responseText,Date.now());
      this.sql.exec('DELETE FROM request_receipts WHERE created_at<?',Date.now()-86_400_000);
    });
    // The committed snapshot is already available; the next movement ACK
    // need not reload and migrate the complete SQLite world again.
    if(encoded)this.installCombat(world,encoded,rows);else{this.committedPayload=committedPayload;this.readSnapshot=world;}
    if(result.resetMessages){
      this.sql.exec('DELETE FROM chat_messages');
      // Reset must remove prior messages from *every* connected client's UI.
      this.broadcast('chat-reset',{time:Date.now()});
    }
    if(result.artistListedWingId)this.broadcast('wing-catalog',{revision:world.revision,wings:world.customWings.filter(w=>w.id===result.artistListedWingId)});
     else if(result.personalMaskId)this.broadcast('wing-catalog',{revision:world.revision,wings:world.customWings.filter(w=>w.id===result.personalMaskId)});
     else if(result.publishedWingId||result.unpublishedWingId||result.updatedWingId||result.personalWingId)
      this.broadcast('wing-catalog',{revision:world.revision,wings:world.customWings||[]});
    // Attack presentation is independent of the heavyweight world patch.
    // Deliver the authoritative event first; never predict damage locally.
    this.broadcastNewDamage(world,previousDamageSequence);
    this.broadcastStructureEvents([...(result.structureHits||(result.structureHit?[result.structureHit]:[])),...contactVisuals.filter(v=>v.kind==='structure-hit').map(v=>v.event)],[...(result.structureDestroyedEvents||(result.structureDestroyed?[result.structureDestroyed]:[])),...contactVisuals.filter(v=>v.kind==='structure-destroyed').map(v=>v.event)],world);
    if(result.attackEvent)this.broadcast('attack',result.attackEvent);if(result.channelStopped)this.broadcast('channel-stop',result.channelStopped);if(result.throwEvent)this.broadcast('artwork-throw',result.throwEvent);
    for(const stopped of result.guardStops||[])this.broadcast('channel-stop',stopped);
    for(const v of contactVisuals)if(v.kind==='artwork-impact')this.broadcast('artwork-impact',v.event);
    this.scheduleCombatTick();
    if((body.action==='attack'||body.action==='throw-artwork')&&compact&&!didRespawn)this.scheduleCombatWorld();else if(['gm-paint-3d','gm-erase-3d','gm-edit-3d','paint-space-surface','gm-space-paint-access','gm-space-paint-clear','gm-gift-item','gm-gift-coins','gm-monster-scroll','gm-mask-scroll','gm-boss-scroll','gm-wing-canvas',...ARTIST_MARKET_ACTIONS].includes(body.action))this.broadcastWorld(world,true);else this.broadcastWorld(world);if(didRespawn||result.delistedItemId||body.action==='gm-space-paint-access'||body.action==='focus-mode')this.broadcastRoster();await this.armAlarm();return new Response(responseText,{status:200,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
  }

  async saveCode(session){
    const now=Date.now();if(session.save_code)return json({ok:true,code:session.save_code});if(now-session.last_code_at<60_000)return json({error:'Wait before requesting another code'},429);
    let code;for(let attempt=0;attempt<64;attempt++){code=randomCode();if(!this.sql.exec('SELECT code FROM save_codes WHERE code=?',code).toArray().length)break;code=null;}if(!code)return json({error:'Could not allocate a save code'},503);
    this.ctx.storage.transactionSync(()=>{this.sql.exec('INSERT INTO save_codes VALUES(?,?,?,?)',code,session.profile_key,now,now);this.sql.exec('UPDATE sessions SET save_code=?,last_code_at=? WHERE id=?',code,now,session.id);});return json({ok:true,code});
  }

  gmMusicResponse(request,url){
    const meta=this.sql.exec('SELECT version,bytes,chunks FROM gm_music_meta WHERE id=1').toArray()[0];
    if(!meta)return json({error:'GM soundtrack has not been uploaded'},404);
    const size=Number(meta.bytes),range=request.headers.get('Range');
    let start=0,end=size-1,status=200;
    if(range){
      const match=/^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if(!match||(!match[1]&&!match[2]))
        return new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`}});
      if(!match[1]){const suffix=Number(match[2]);start=Math.max(0,size-suffix);}
      else {start=Number(match[1]);if(match[2])end=Math.min(size-1,Number(match[2]));}
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||start>end)
        return new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`}});
      status=206;
    }
    const headers=new Headers({'Content-Type':'audio/mpeg','Accept-Ranges':'bytes',
      'Content-Length':String(end-start+1),'X-Content-Type-Options':'nosniff',
      'Cache-Control':url.searchParams.get('v')===String(meta.version)?
        'public,max-age=31536000,immutable':'no-store'});
    if(status===206)headers.set('Content-Range',`bytes ${start}-${end}/${size}`);
    if(request.method==='HEAD')return new Response(null,{status,headers});
    const out=new Uint8Array(end-start+1),first=Math.floor(start/MUSIC_CHUNK_BYTES),last=Math.floor(end/MUSIC_CHUNK_BYTES);
    const records=this.sql.exec(
      'SELECT part,data FROM gm_music_chunks WHERE version=? AND part>=? AND part<=? ORDER BY part',
      meta.version,first,last).toArray();
    if(records.length!==last-first+1)return json({error:'Soundtrack storage incomplete'},503);
    for(const record of records){
      const data=record.data instanceof Uint8Array?record.data:new Uint8Array(record.data),base=record.part*MUSIC_CHUNK_BYTES;
      const a=Math.max(start,base),b=Math.min(end+1,base+data.length);
      out.set(data.subarray(a-base,b-base),a-start);
    }
    return new Response(out,{status,headers});
  }
  async uploadGmMusic(request,session){
    const world=this.world();
    if(!world.profiles?.[session.profile_key]?.admin)return json({error:'GM only'},403);
    if(!this.consumeRate('gm-music:'+session.profile_key,3,60_000))
      return json({error:'Upload limit reached'},429);
    const mime=(request.headers.get('Content-Type')||'').split(';')[0].toLowerCase();
    if(!['audio/mpeg','audio/mp3','application/octet-stream'].includes(mime))
      return json({error:'Only MP3 files are supported'},415);
    const reader=request.body?.getReader();if(!reader)return json({error:'Empty upload'},400);
    const chunks=[];let bytes=0;
    for(;;){const {done,value}=await reader.read();if(done)break;
      bytes+=value.byteLength;if(bytes>MAX_GM_MUSIC_BYTES){
        await reader.cancel();return json({error:'MP3 file exceeds 7.5 MB'},413);
      }chunks.push(value);
    }
    if(bytes<1024)return json({error:'MP3 file is empty or too small'},400);
    const music=new Uint8Array(bytes);let offset=0;
    for(const chunk of chunks){music.set(chunk,offset);offset+=chunk.length;}
    if(!(music[0]===73&&music[1]===68&&music[2]===51)&&
       !(music[0]===255&&(music[1]&224)===224))
      return json({error:'File is not an MP3 stream'},415);
    const before=this.sql.exec('SELECT version FROM gm_music_meta WHERE id=1').toArray()[0];
    const version=Math.max(Date.now(),Number(before?.version||0)+1);
    const partCount=Math.ceil(bytes/MUSIC_CHUNK_BYTES);
    this.ctx.storage.transactionSync(()=>{
      for(let part=0;part<partCount;part++)
        this.sql.exec('INSERT INTO gm_music_chunks(version,part,data) VALUES(?,?,?)',
          version,part,music.slice(part*MUSIC_CHUNK_BYTES,(part+1)*MUSIC_CHUNK_BYTES));
      this.sql.exec('INSERT OR REPLACE INTO gm_music_meta(id,version,bytes,chunks) VALUES(1,?,?,?)',
        version,bytes,partCount);
      this.sql.exec('DELETE FROM gm_music_chunks WHERE version<>?',version);
    });
    world.musicVersion=version;world.revision=(world.revision||0)+1;
    this.save(world);this.broadcastWorld(world);
    return json({ok:true,version,bytes});
  }
  async uploadMedia(request,session){
    if(!['fighter','spectator'].includes(session.role))return json({error:'Invalid role for WRITE upload'},403);
    if(!this.consumeRate('media:'+session.profile_key,12,60_000))return json({error:'Upload limit reached'},429);
    const type=(request.headers.get('Content-Type')||'').split(';')[0];
    if(!['image/png','image/jpeg','image/webp','audio/mpeg','audio/ogg','audio/webm','video/webm','video/mp4'].includes(type))return json({error:'Unsupported media type'},400);
    const reader=request.body?.getReader(),chunks=[];let length=0;
    if(!reader)return json({error:'Empty upload'},400);
    for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>1_500_000){await reader.cancel();return json({error:'Maximum file size is 1.5 MB'},413);}chunks.push(value);}
    if(!length)return json({error:'Empty upload'},400);
    const data=new Uint8Array(length);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
    const id=crypto.randomUUID();this.sql.exec('INSERT INTO plant_media VALUES(?,?,?,?,?)',id,session.profile_key,type,data,Date.now());return json({id,type});
  }

  consumeRate(key,limit,windowMs){
    const now=Date.now(),row=this.sql.exec('SELECT window_start,attempts FROM rate_limits WHERE key=?',key).toArray()[0];if(!row||now-row.window_start>=windowMs){this.sql.exec('INSERT OR REPLACE INTO rate_limits VALUES(?,?,1)',key,now);return true;}if(row.attempts>=limit)return false;this.sql.exec('UPDATE rate_limits SET attempts=attempts+1 WHERE key=?',key);return true;
  }

  async chat(request,session){
    const body=await readBody(request,4_000),text=String(body.text||'').trim();if(!text||text.length>500)return json({error:'Message must contain 1–500 characters'},400);
    if(/^\/(?:attack|back)$/i.test(text))return json({error:'請使用守護怪物血條下方的攻擊／撤退按鈕 · Use the guardian ATTACK / RETREAT buttons'},400);
    // GM commands run on the server and are not stored or broadcast as chat messages.
    if(/^\/enemy\+1$/i.test(text))return this.action(request,session,{action:'gm-enemy-spawn',requestId:crypto.randomUUID()});
    if(text==='/recovery'){
      const world=this.world(),result=recoverArtworks(world,world.profiles?.[session.profile_key]?.admin===true);
      if(result.error)return json({error:result.error},403);
      if(result.recovered){this.save(world);this.broadcastWorld(world);}
      return json(result);
    }
    if(/^\/reset$/i.test(text)){
      const world=this.world(),result=resetPlayerArtworks(world,world.profiles?.[session.profile_key]?.admin===true);
      if(result.error)return json({error:result.error},403);
      if(result.removedArtworks){
        this.ctx.storage.transactionSync(()=>{
          this.save(world);removeArtworkComments(this.sql,result.removedArtworkIds||[]);
          for(const mediaId of result.removedArtworkMediaIds||[]){
            deleteArtMedia(this.sql,mediaId);
          }
        });
        this.broadcastWorld(world);
      }
      return json({ok:true,notice:result.notice,removedArtworks:result.removedArtworks});
    }
    if(/^\/(?:reset\s+(?:building|message)|clean\s+graffic|clean\s+graffiti)$/i.test(text)){
      const gm=this.world().profiles?.[session.profile_key]?.admin===true;
      if(!gm)return json({error:'GM only'},403);
      const world=this.world(),which=/^\/clean\s+(?:graffic|graffiti)$/i.test(text)?'clean-graffiti':/building$/i.test(text)?'reset-buildings':'reset-messages';
      const actor={key:session.profile_key,name:session.name,color:session.color,
       role:session.role,admin:true,position:JSON.parse(session.state||'{}').position||[0,0,0]};
      const result=applyAction(world,actor,{action:which},{now:Date.now(),actors:[]});
      if(result.error)return json({error:result.error},403);
      this.ctx.storage.transactionSync(()=>{
       this.save(world);
       if(result.resetMessages)this.sql.exec('DELETE FROM chat_messages');
      });
      if(result.resetMessages)this.broadcast('chat-reset',{time:Date.now()});
      this.broadcastWorld(world);return json({ok:true,...result});
    }
    const recent=this.sql.exec('SELECT time FROM chat_messages WHERE profile_key=? ORDER BY time DESC LIMIT 1',session.profile_key).toArray()[0];if(recent&&Date.now()-recent.time<500)return json({error:'Please wait before sending again'},429);
    const message={id:crypto.randomUUID(),profileKey:session.profile_key,name:session.name,text,time:Date.now()};this.sql.exec('INSERT INTO chat_messages VALUES(?,?,?,?,?)',message.id,message.profileKey,message.name,message.text,message.time);this.broadcast('chat',message);return json({ok:true,message});
  }

  recordPresence(session,event,time=Date.now()){
    this.sql.exec('INSERT INTO presence_events(name,role,event,time) VALUES(?,?,?,?)',session.name,session.role,event,time);
    this.sql.exec('DELETE FROM presence_events WHERE time<? OR id NOT IN (SELECT id FROM presence_events ORDER BY id DESC LIMIT 2000)',time-90*86_400_000);
  }
  gmChatArchive(session,url){
    if(this.world().profiles?.[session.profile_key]?.admin!==true)return json({error:'GM only'},403);
    const beforeTime=url.searchParams.get('beforeTime'),beforeId=url.searchParams.get('beforeId');
    if((beforeTime===null)!==(beforeId===null)||beforeTime!==null&&(!/^\d{1,16}$/.test(beforeTime)||!Number.isSafeInteger(Number(beforeTime))||!beforeId||beforeId.length>100))return json({error:'Invalid archive cursor'},400);
    const rows=beforeTime===null?this.sql.exec('SELECT id,name,text,time FROM chat_messages ORDER BY time DESC,id DESC LIMIT 101').toArray():this.sql.exec('SELECT id,name,text,time FROM chat_messages WHERE time<? OR (time=? AND id<?) ORDER BY time DESC,id DESC LIMIT 101',Number(beforeTime),Number(beforeTime),beforeId).toArray();
    const messages=rows.slice(0,100),last=messages.at(-1);
    return json({messages,next:rows.length>100&&last?{time:last.time,id:last.id}:null});
  }
  legacyGuardAtlasOwner(mediaId){return this.sql.exec("SELECT owner FROM plant_media WHERE id=? AND type IN ('image/webp','image/png')",mediaId).toArray()[0]?.owner;}
  stagedLegacyGuard(world,id){
    const entry=readLegacyGuardRecovery(this.env.TEMPLE_LEGACY_GUARD_RECOVERY_V1).find(r=>r.monster.id===id);
    return entry?{entry,status:legacyGuardRecoveryStatus(world,entry,m=>this.legacyGuardAtlasOwner(m))}:null;
  }
  async gmKick(request,session){
    if(this.readWorld().profiles?.[session.profile_key]?.admin!==true)return json({error:'GM only'},403);
    if(!this.consumeRate('gm-kick:'+session.profile_key,20,60_000))return json({error:'Too many requests'},429);
    const body=await readBody(request,20_000);
    // A production GM must prove the currently authenticated Google identity
    // as well as their room session. Never trust a roster ID or role alone.
    if(this.env.FIREBASE_PROJECT_ID){
      let identity;try{identity=await verifyFirebaseIdToken(body.gmIdentityToken,this.env);}catch{return json({error:'GM Google verification required'},403);}
      if(!isFirebaseGm(identity,this.env)||firebaseProfileKey(identity)!==session.profile_key)return json({error:'GM only'},403);
    }
    const activeGm=this.session(session.id),world=this.world();
    if(!activeGm||world.profiles?.[activeGm.profile_key]?.admin!==true)return json({error:'GM session ended'},403);
    const {targetKey,targetSessionId}=body;
    if(typeof targetKey!=='string'||targetKey.length>200||typeof targetSessionId!=='string'||targetSessionId.length>64||!targetKey||!targetSessionId)return json({error:'Invalid player selection'},400);
    const target=this.session(targetSessionId);
    if(!target||target.profile_key!==targetKey)return json({error:'Selected player session is no longer online. Refresh and select again.'},409);
    if(target.id===activeGm.id||target.profile_key===activeGm.profile_key||world.profiles?.[target.profile_key]?.admin===true)return json({error:'Cannot kick a GM'},403);
    // Remove only the exact selected live session; character data remains.
    const socketsClosed=this.disconnectSession(target.id,true,4003,'Removed by GM');
    if(this.hasLiveOwnerGuard(target.profile_key))await this.tick();
    return json({ok:true,name:target.name,socketsClosed});
  }
  gmPresence(session){
    // Authentication must be enforced on the server, not only by hiding the S button.
    if(this.world().profiles?.[session.profile_key]?.admin!==true)return json({error:'GM only'},403);
    this.prune();
    const events=this.sql.exec('SELECT name,role,event,time FROM presence_events ORDER BY id DESC LIMIT 200').toArray();
    const online=this.roster().map(({key,name,role,profile})=>({key,name,role,level:profile?.level||1}));
    const activeKeys=new Set(online.map(p=>p.key));
    const knownPlayers=Object.values(this.world().profiles||{}).filter(p=>p?.key&&p?.name).map(p=>({key:p.key,name:p.name,level:p.level||1,online:activeKeys.has(p.key),persistent:!p.key.startsWith('guest:'),spacePaintEnabled:canSpacePaint(p,this.readWorld().environment?.spacePaintSuspended===true),lastSeen:p.updatedAt||p.createdAt||0})).sort((a,b)=>Number(b.online)-Number(a.online)||b.lastSeen-a.lastSeen);
    const world=this.world(),legacyGuardRecovery=readLegacyGuardRecovery(this.env.TEMPLE_LEGACY_GUARD_RECOVERY_V1).map(entry=>({
      id:entry.monster.id,name:entry.monster.name,level:entry.monster.level,ownerName:world.profiles?.[entry.ownerKey]?.name||'',
      status:legacyGuardRecoveryStatus(world,entry,m=>this.legacyGuardAtlasOwner(m))
    }));
    return json({ok:true,online,events,knownPlayers,legacyGuardRecovery});
  }
  roster(){this.prune();const world=this.readWorld();return this.sql.exec('SELECT id,profile_key,name,color,role,seat,state FROM sessions WHERE expires>? ORDER BY seat',Date.now()).toArray().map(row=>({id:row.id,key:row.profile_key,name:row.name,color:row.color,role:row.role,seat:row.seat,state:row.state?JSON.parse(row.state):null,profile:world.profiles[row.profile_key]?publicProfile(world.profiles[row.profile_key],world.environment?.spacePaintSuspended===true):null}));}
  actors(){
   // Combat uses physical actors only, never a clone of public profiles or
   // spectators. The /players roster still performs its own expiry cleanup.
   const rows=this.sql.exec("SELECT id,profile_key,name,color,role,seat,state FROM sessions WHERE expires>? AND role='fighter' AND state IS NOT NULL ORDER BY seat",Date.now()).toArray();
   return rows.map(row=>({id:row.id,key:row.profile_key,name:row.name,color:row.color,role:row.role,
    seat:row.seat,position:JSON.parse(row.state).position})).filter(actor=>Array.isArray(actor.position));
  }
  self(session){const world=this.readWorld(),profile=world.profiles[session.profile_key];return {id:session.id,key:session.profile_key,name:session.name,color:session.color,role:session.role,seat:session.seat,gmSpectatorPreview:session.role==='spectator'&&Number.isInteger(session.preview_seat),saveCode:session.save_code||null,profile:profile?publicProfile(profile,world.environment?.spacePaintSuspended===true):null};}
  prune(){const now=Date.now();
    // Legacy credentials are already revoked; bounded cleanup keeps a large
    // old roster from blocking the first new login.
    if(this.legacySessionCleanupPending){const rows=this.sql.exec('SELECT id FROM sessions WHERE auth_token_hash IS NULL LIMIT 4').toArray();for(const row of rows)this.disconnectSession(row.id,false);if(rows.length<4)this.legacySessionCleanupPending=false;}
    for(const row of this.sql.exec('SELECT id FROM sessions WHERE auth_token_hash IS NOT NULL AND expires<=?',now).toArray())this.disconnectSession(row.id,false);
    this.sql.exec('DELETE FROM rate_limits WHERE window_start<?',now-3_600_000);
  }
  disconnectSession(id,broadcast=true,closeCode=1000,closeReason='Disconnected'){const row=this.sql.exec('SELECT profile_key,name,role FROM sessions WHERE id=?',id).toArray()[0];let sockets=this.ctx.getWebSockets(id),socketsClosed=0;
    // Moderation is rare: additionally match the hibernation attachment
    // exactly in case a recovered transport's runtime tag index differs.
    if(closeCode===4003&&!sockets.length)sockets=this.ctx.getWebSockets().filter(ws=>ws.deserializeAttachment()?.sessionId===id);
    for(const ws of sockets){this.closed.add(ws);try{if(closeCode===4003)ws.send(JSON.stringify({type:'gm-kicked',data:{reason:'Removed by GM'}}));}catch{}try{ws.close(closeCode,closeReason);socketsClosed++;}catch(error){if(closeCode===4003)console.warn('GM kick socket close failed',error?.name||'Error');}}this.sql.exec('DELETE FROM sessions WHERE id=?',id);if(row){disconnectPlayerSocial(this,row.profile_key);this.recordPresence(row,'offline');const world=this.world();if(releasePlayerWorldState(world,row.profile_key,Date.now())){this.save(world);this.broadcastWorld(world);}}if(broadcast)this.broadcastRoster();return socketsClosed;}
  broadcast(type,data,except){const text=JSON.stringify({type,data});for(const ws of this.sockets())if(ws!==except)try{ws.send(text);}catch{this.closed.add(ws);}}
  structurePacket(hits,broken,world){
   const decorate=event=>({...event,revision:world.revision,...(event.cityLotIndex===undefined?{structureRecord:world.structures?.find(s=>s.id===event.structureId)||null}:{})});
   return {hits:hits.map(decorate),broken:broken.map(decorate)};
  }
  broadcastStructureEvents(hits,broken,world=this.readWorld()){
   if(!hits.length&&!broken.length)return;
   ({hits,broken}=this.structurePacket(hits,broken,world));
   let batch,legacy;
   for(const ws of this.sockets())try{
    if(ws.deserializeAttachment()?.compact){
     batch??=JSON.stringify({type:'structure-events',data:{hits,broken}});ws.send(batch);
    }else{
     legacy??=[...hits.map(data=>JSON.stringify({type:'structure-hit',data})),
      ...broken.map(data=>JSON.stringify({type:'structure-destroyed',data}))];
     for(const packet of legacy)ws.send(packet);
    }
   }catch{this.closed.add(ws);}
  }
  broadcastRoster(){this.lastRosterAt=Date.now();this.broadcast('players',this.roster());}
  broadcastWorld(world=this.readWorld(),forceViewers=false){
    const now=Date.now(),updateViewers=forceViewers||now-(this.lastSpectatorWorldAt||0)>=350;
    const commonPatches=new Map(),profileViews=new Map(),cityRecordJSON=new Map();let common;
    // Only this synchronous broadcast shares serialization of the same cloned snapshot.
    const serializeCityRecord=(id,record)=>{if(!cityRecordJSON.has(id))cityRecordJSON.set(id,JSON.stringify(record));return cityRecordJSON.get(id);};
    for(const ws of this.sockets()){
      const meta=ws.deserializeAttachment();
      if(!meta||(meta.role==='spectator'&&!updateViewers))continue;
      try{
       const previous=meta.patch?this.worldBaselines.get(ws):null;
       if(previous?.revision>=world.revision)continue;
       common??=worldView(world,null,now,false,true);
       if(!profileViews.has(meta.profileKey))profileViews.set(meta.profileKey,worldProfileView(world,meta.profileKey,now));
       const profile=profileViews.get(meta.profileKey),next={...common,profile};
       if(previous){
        const baselineKey=previous.revision+':'+previous.serverTime+':'+Number(!!meta.surfaceDelta)+':'+Number(!!meta.paintDelta)+':'+Number(!!meta.monsterDelta);
        let patch=commonPatches.get(baselineKey);
        if(!patch){patch=createWorldPatch(previous,common,true,serializeCityRecord,meta.surfaceDelta===true,meta.paintDelta===true,meta.monsterDelta===true);commonPatches.set(baselineKey,patch);}
        const profileDelta=meta.compact&&previous.profile&&profile?
          changedWorldFields(previous.profile,profile):null;
        const fields=profileDelta||JSON.stringify(previous.profile)===JSON.stringify(profile)?patch.fields:{...patch.fields,profile};
        ws.send(JSON.stringify({type:'world-patch',data:{...patch,fields,
          ...(profileDelta&&Object.keys(profileDelta).length?{profile:profileDelta}:{})}}));
       }else ws.send(JSON.stringify({type:'world',data:next}));
       if(meta.patch)this.worldBaselines.set(ws,next);
      }
      catch{this.closed.add(ws);}
    }
    if(updateViewers)this.lastSpectatorWorldAt=now;
    // Fighter HP/name bars need timely updates, but not 104 copies of the
    // full roster on every 70ms weapon-effect tick.
    if(now-(this.lastRosterAt||0)>=800)this.broadcastRoster();
  }
  damagePacket(world,sequence){
   const events=(world.damageEvents||[]).filter(e=>e.id>sequence);
   if(!events.length)return;
   const keys=new Set(events.map(e=>e.target)),vitals=[];
   for(const key of keys){
    const p=world.profiles?.[key]||ambientProfile(world,key);
    const target=p||[world.monster,...(world.monsters||[])].find(m=>m?.id===key);
    if(target)vitals.push({key,hp:target.hp,maxHp:target.maxHp,player:!!p,...(p?{shield:p.shield,hitReaction:p.hitReaction,...(events.some(e=>e.target===key&&e.kind==='art-explosion')?{deadUntil:p.deadUntil||0}:{})}: {})});
   }
   return {revision:world.revision,events,vitals};
  }
  broadcastNewDamage(world,sequence){const packet=this.damagePacket(world,sequence);if(packet)this.broadcast('combat-damage',packet);}
  scheduleCombatWorld(delayMs=70){
   if(this.combatWorldTimer!=null)return;
   this.combatWorldTimer=setTimeout(()=>{this.combatWorldTimer=null;this.lastCombatWorldAt=Date.now();this.broadcastWorld(this.readWorld());},Math.max(8,delayMs));
  }
  scheduleCombatTick(){
   if(this.combatTimer!=null)return;
   const w=this.readWorld();
   const active=(w.persistentAttacks||[]).length||(w.pendingArtworkFlights||[]).length||Object.keys(w.prismLocks||{}).length||Object.keys(w.tidalLocks||{}).length||Object.values(w.profiles||{}).some(p=>p.channelWeapon);
   if(!active)return;
   // Independent of player movement/state packet delivery. One 50ms
   // authoritative contact clock; state callbacks share the same gate.
   const delay=Math.max(8,50-(Date.now()-this.lastTick));
   this.combatTimer=setTimeout(()=>{this.combatTimer=null;void this.tick(true).catch(error=>console.error('Combat tick failed',error)).finally(()=>this.scheduleCombatTick());},delay);
  }
  ambientInterest(now){
   if(now>=(this.ambientCheckAt||0)){
    this.ambientCheckAt=now+500;
    const live=this.sockets().map(ws=>({ws,meta:ws.deserializeAttachment()}));
    this.ambientReadySockets=live.filter(x=>x.meta?.ambientSupport&&x.meta.ambientReadyAt&&x.meta.ambientReadyAt<=now).map(x=>x.ws);
    this.ambientRealFighters=new Set(live.filter(x=>x.meta?.role==='fighter').map(x=>x.meta.profileKey||x.meta.sessionId).filter(Boolean)).size;
    // Older clients must not be hit by an actor they cannot see.
    this.ambientAllowed=this.ambientReadySockets.length>0&&!live.some(x=>x.meta?.role==='fighter'&&!x.meta.ambientSupport);
   }
   return this.ambientAllowed===true;
  }
  broadcastAmbientNpcs(world,now){
   if(!world.ambientNpcs&&!this.ambientSent)return;
   if(now-(this.lastAmbientAt||0)<500&&world.ambientNpcs)return;
   this.lastAmbientAt=now;this.ambientSent=!!world.ambientNpcs;
   const packet=JSON.stringify({type:'ambient-npcs',data:ambientSnapshot(world)});
   // No replay/backlog for replaceable movement packets. New socket receives
   // the latest sample even when the room state itself is unchanged.
   this.ambientPackets??=new WeakMap();
   for(const ws of this.ambientReadySockets||[])if(ws.readyState===1&&!this.closed.has(ws)&&this.ambientPackets.get(ws)!==packet)try{ws.send(packet);this.ambientPackets.set(ws,packet);}catch{this.closed.add(ws);}
  }
  async tick(fromState=false){
   const now=Date.now(),current=this.readWorld(),movingEffects=(current.persistentAttacks||[]).length>0||(current.pendingArtworkFlights||[]).length>0||Object.keys(current.prismLocks||{}).length>0||Object.keys(current.tidalLocks||{}).length>0||Object.values(current.profiles||{}).some(p=>p.tidalChannelStats||p.channelWeapon)||(current.monster?.tidePush!=null)||(current.monsters||[]).some(m=>m.tidePush);
   if(fromState&&now-this.lastTick<(movingEffects?50:500))return;
   if(movingEffects)this.lastCombatActivityAt=now;
   const world=this.combatWorld();
   const previousDamageSequence=world.damageSequence||0;
   this.lastTick=now;
   const realActors=this.actors();
   const guardPresenceRelevant=world.monsters?.some(m=>m?.active&&m.paperBrain?.owner)||realActors.some(actor=>world.profiles[actor.key]?.guardResumePending);
   const guardPresenceChanged=guardPresenceRelevant&&reconcileGuardPresence(world,realActors.filter(actor=>this.ctx.getWebSockets(actor.id).some(ws=>ws.readyState===1&&!this.closed.has(ws))),now);
   const ambientEnabled=this.ambientInterest(now);
   const ambientChanged=prepareAmbientNpcs(world,ambientEnabled,now,realActors,Math.random,this.ambientRealFighters);
   attachAmbientProfiles(world);
   const actors=world.ambientNpcs?realActors.concat(ambientActors(world)):realActors;
   setCombatTeams(world,teamMembershipMap(this));
   const previousRespawns=new Map(realActors.map(actor=>[actor.key,world.profiles[actor.key]?.lastRespawnAt||0]));
   const previousCollectSaleId=current.lastCollectorSale?.id;
   const ambientStep=stepAmbientNpcs(world,actors,now);
   let paperEvents;
   const worldChanged=tickWorld(world,{now:Date.now(),activeFighters:realActors.length,actors,alreadyMigrated:true,maskScrollDrops:true,emitPaperAttack:event=>(paperEvents??=[]).push(event),collectorCommentCount:id=>artworkCreditCount(this.sql,id)});
   detachAmbientProfiles(world);
   if(paperEvents?.length||ambientStep.attacks.length||(world.damageSequence||0)>previousDamageSequence)this.lastCombatActivityAt=now;
   if(worldChanged||ambientChanged||ambientStep.changed||guardPresenceChanged){
    // Artwork impacts are created by the authoritative time-stepped flight,
    // never by the initial throw action. Deliver shakes/collapse only now.
    const artworkVisualEvents=world.pendingArtworkVisualEvents?.splice(0)||[];
    // Do not leave remote replicas or the authoritative actor at the old
    // death location. Move every newly revived fighter into the WRITE hub.
    let respawned=false;
    for(const actor of realActors){
     const profile=world.profiles[actor.key];
     if(actor.role!=='fighter'||!profile?.lastRespawnAt||
        profile.lastRespawnAt<=(previousRespawns.get(actor.key)||0))continue;
     const position=profile.respawnPosition||PLAYER_SPAWNS[actor.seat%PLAYER_SPAWNS.length];
     const state={position:[...position],rotation:0,animation:'idle',visible:true};
     this.sql.exec('UPDATE sessions SET state=? WHERE id=?',JSON.stringify(state),actor.id);
     this.broadcast('state',{id:actor.id,key:actor.key,name:actor.name,color:actor.color,
      role:actor.role,seat:actor.seat,state});
     respawned=true;
    }
    let collectSales=newCollectSales(world,previousCollectSaleId,current.collectorSales||[]);
    if(collectSales.length)collectSales=collectSales.filter(s=>!isAmbientKey(s.buyer));
    if(collectSales.length)prepareCollectSales(world,collectSales);
    const encoded=encodeCombatWorld(world,this.combatStateCache),rows=combatRows(world,encoded,true);
    this.ctx.storage.transactionSync(()=>{this.saveCombat(world,encoded,rows);if(collectSales.length)persistCollectSales(this.sql,world,collectSales);});
    this.installCombat(world,encoded,rows);
    this.broadcastNewDamage(world,previousDamageSequence);
    for(const v of artworkVisualEvents)if(v.kind==='artwork-impact')this.broadcast('artwork-impact',v.event);
    if(paperEvents)for(const event of paperEvents)this.broadcast(event.stop?'channel-stop':'attack',event);
    for(const event of ambientStep.attacks)this.broadcast('attack',event);
    if(ambientStep.stop)this.broadcast('channel-stop',ambientStep.stop);
    if(ambientStep.throwEvent)this.broadcast('artwork-throw',ambientStep.throwEvent);
    if(ambientStep.chat)this.broadcast('chat',ambientStep.chat);
    this.broadcastAmbientNpcs(world,now);
    // Building impacts are authoritative contact events, not scene updates.
    // Send the complete batch before any large world/roster serialization.
    this.broadcastStructureEvents(artworkVisualEvents.filter(v=>v?.kind==='structure-hit').map(v=>v.event),artworkVisualEvents.filter(v=>v?.kind==='structure-destroyed').map(v=>v.event),world);
    // Full world views include persistent artwork, graffiti, 432-lot city HP,
    // profile inventories and active damage effects. Serializing that entire
    // JSON graph up to 14x/s during beam/building ticks blocks movement ACKs
    // in the same Durable Object and repeatedly stalls browser scene sync.
    // Keep the authoritative simulation at its independent contact cadence, but
    // send coalesced 180ms snapshots (no damage or detail is discarded).
    // Respawn state is always delivered immediately through the state stream.
    if(world.revision===current.revision){/* NPC movement has its own compact packet. */}
    else if(respawned||now-(this.lastCombatWorldAt||0)>=180){
     this.lastCombatWorldAt=now;
     this.broadcastWorld(world);
    }else this.scheduleCombatWorld(Math.max(8,180-(now-(this.lastCombatWorldAt||0))));
    if(respawned)this.broadcastRoster();
   }
   this.scheduleCombatTick();
   await this.armAlarm();
  }
  async alarm(){this.prune();await this.tick();
   // Periodic quiet checkpoint preserves the legacy full-row recovery format.
   // The journal itself is durable even if the room hibernates mid-fight.
   const world=this.readWorld();
   if(this.combatStateCache&&this.combatRows&&quietCombatCheckpointDue(world,Date.now(),this.lastFullCheckpointAt,this.lastCombatActivityAt,this.sockets().length)){
    // Checkpoint writes the exact already-committed state. Retain the live
    // cache and logical row baseline so the next tick does not reparse the
    // full offline inventory ledger and immediately recreate the cache.
    const encoded=this.combatStateCache,rows=this.combatRows;
    this.save(world,encoded.checkpointPayload);this.installCombat(world,encoded,rows);
   }
  }
  async armAlarm(){const now=Date.now();if(now-(this.lastArmAt||0)<500)return;if(this.legacySessionCleanupPending||this.sql.exec('SELECT 1 FROM sessions WHERE expires>? LIMIT 1',now).toArray().length){this.lastArmAt=now;await this.ctx.storage.setAlarm(now+1_000);}}
}

function json(value,status=200,headers={}){return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers}});}
// Verify the encoded dimensions before forwarding a user asset to every GPU.
function validPaperAtlas(header,type){
 if(!header)return false;
 const b=new Uint8Array(header);if(b.length<30)return false;
 const u16=i=>b[i]+256*b[i+1],u24=i=>u16(i)+65536*b[i+2];
 const tag=i=>String.fromCharCode(b[i],b[i+1],b[i+2],b[i+3]);
 if(type==='image/png'){
  const v=new DataView(b.buffer);
  return v.getUint32(0)===0x89504e47&&tag(12)==='IHDR'&&v.getUint32(16)===1024&&v.getUint32(20)===512;
 }
 if(type!=='image/webp'||tag(0)!=='RIFF'||tag(8)!=='WEBP')return false;
 switch(tag(12)){
  case 'VP8X':return !(b[20]&2)&&u24(24)===1023&&u24(27)===511;
  case 'VP8 ':return (u16(26)&16383)===1024&&(u16(28)&16383)===512;
  case 'VP8L':return b[20]===47&&(u16(21)&16383)===1023&&((u24(22)>>6)&16383)===511;
  default:return false;
 }
}
async function readBody(request,limit){const text=await request.text();if(text.length>limit)throw Error('Body too large');try{return JSON.parse(text||'{}');}catch{throw Error('Invalid JSON');}}
function normalizeCode(value){const code=String(value||'').trim().toUpperCase();return code?/^[A-Z2-9]{4}$/.test(code)?code:'INVALID':'';}
function randomCode(){let result='';const bytes=crypto.getRandomValues(new Uint8Array(4));for(const value of bytes)result+=SAVE_ALPHABET[value%SAVE_ALPHABET.length];return result;}
function constantTime(a,b){if(!b||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
function originAllowed(request,env){const origin=request.headers.get('Origin');if(!origin)return true;if(env.TEMPLE_PREVIEW==='true')return origin===new URL(request.url).origin;const configured=String(env.TEMPLE_ALLOWED_ORIGINS||'https://zhenggdove-artist.github.io,http://localhost:8000,http://127.0.0.1:8000,http://127.0.0.1:4173').split(',').map(s=>s.trim());return configured.some(allowed=>origin===allowed||origin.startsWith(allowed+'/')||allowed.endsWith('*')&&origin.startsWith(allowed.slice(0,-1)));}
function withCors(request,response,env){const origin=request.headers.get('Origin');if(origin&&originAllowed(request,env)){response.headers.set('Access-Control-Allow-Origin',origin);response.headers.set('Vary','Origin');response.headers.set('Access-Control-Allow-Headers','Authorization, Content-Type, Range');response.headers.set('Access-Control-Allow-Methods','GET, HEAD, POST, OPTIONS');response.headers.set('Access-Control-Expose-Headers','Content-Range, Accept-Ranges, Content-Length');response.headers.set('Access-Control-Max-Age','86400');}return response;}
