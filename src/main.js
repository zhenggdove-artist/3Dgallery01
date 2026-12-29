import {showMaskDrawingReview} from './mask-painter.js';
import {requestDrawingReview,showWingAiReview} from './ai-art-review-client.js';
import {bindGmBossRewards} from './gm-boss-rewards.js';
import {bindBossSpotlight} from './boss-spotlight.js';
import {insideArtworkNoPlacementZone,ARTWORK_CENTRAL_ZONE_ERROR} from './shared/artwork-library.js';
import {uiLanguage,drawingUiMessage} from './ui-language.js';
import {bindPaperEditorEntry} from './paper-editor-entry.js';
import {houseBuildY,BOOKSTORE_SEED,stuffPlan} from './shared/arena.js';
import {acceptAmbientSample,sampleAmbientMotion} from './ambient-motion.js';
import {actionFeedback,showCentralArtworkNotice as showCentralArtworkNoticeModal} from './action-feedback.js';
import {RuinView} from './ruin-view.js';
import {awaitNativeWarmGpu} from './weapon-vfx.js';
import {installGeometryCapture} from './geometry-capture.js';
import {settleEntryGalleryCache,prepareGalleryMedia} from './artwork-media-cache.js';
import {migrateArtworkLODs} from './artwork-lod.js';
import {installManagedShaderCompilation,recoverBootShaderStage} from './managed-shader-compilation.js';
import {installContextDisposalIsolation} from './context-disposal-isolation.js';
import {frameLimitGate,loadFrameLimit,applySceneQuality,graphicsPixelRatio,loadGraphicsQuality,normalizeGraphicsQuality} from './graphics-quality.js';
import {bindPlayerSocial} from './player-social.js';
import {bindArtworkComments} from './artwork-comments.js';
import {applyEntryPresentation,bindEntrySettings} from './entry-presentation.js';
import {viewWidth,viewHeight,gmMobilePreviewActive,portraitViewActive,gmEditingEnabled,gmPreviewBlocksAction,bindGmCursorToggle} from './gm-mobile-preview.js';
import {useStablePaintPixels} from './paint-texture-source.js';
import {PickupScheduler} from './auto-pickup.js';
import {residencyView,RenderMemoryManager} from './render-residency.js';
import {terrainStyle,TERRAIN_DEFAULTS} from './shared/terrain-style.js';
import {artworkOccluders,setArtworkOcclusion,restoreArtworkOcclusion,orderArtworkEntry} from './artwork-visibility.js';
import {bindCollect} from './collect.js';
import {bindWantedList,syncWantedButton,stopWantedFrame,clearIdleWantedAtlas} from './wanted-list.js';
import {tunedEquipment,weaponManaQuote,restorativeCooldown,equipmentTuning,bloomHealRate} from './shared/equipment-tuning.js';
import {equippedItem} from './shared/fusion-adapter.js';
import {mergeWingCatalog,createPresentedWingMerger,reuseHttpSceneFields} from './shared/world-patch.js';
import {registerCustomWings,SHOP_CATALOG_REVISION} from './shared/catalog.js';
import {ARTIST_MARKET_ACTIONS} from './shared/artist-market.js';
import {beginWingCheckout,resumeWingCheckout} from './wing-payment-client.js';
import {primeGoogleLogin,prepareFirebase,signInWithGoogle,existingGoogleToken} from './firebase-login.js';
import * as THREE from 'three';
import {WriteCinematic} from './write-cinematic.js';
import {ChargeTargetPreview} from './charge-target-preview.js';
import {bindPlantHover} from './plant-hover.js';
import {ENEMY_HEIGHT} from './shared/island-combat.js';
import {GoldenBursts} from './golden-burst.js';
import {LevelUpEffect,observeLevel} from './level-up-effect.js';
import {GameAudio} from './game-audio.js';
import {ArtworkThrow} from './artwork-throw.js';
import {EquipmentPortraitViewport} from './equipment-portrait-view.js';
import {CollectorView} from './collector-view.js';
import {ElementalStatusVisuals} from './elemental-status-visuals.js';
import {setHealthBar,faceHealthBar} from './health-bars.js';
import {attackDirection,cameraAimDirection} from './aiming.js';
import {castBaseOrigin} from './shared/charge-area.js';
import {lateralBeamInput,targetOnBeam} from './native-beam-curve.js';
import {isChannelStaff,isStaffTap,channelInterval,chargeProgress,STAFF_TAP_MAX_MS,CAST_MOVE_FACTOR,weaponQuality,normalCastRadius} from './shared/weapon-abilities.js';
import {uploadArtwork} from './artwork-upload.js';
import {createArtworkUploadProgress} from './artwork-upload-progress.js';
import {VitalModels} from './vital-models.js';
import {createVHS} from './reletter-vhs.js';
import {TempleArena,waitForEntryForeground} from './arena-view.js';
import {TempleNetwork,requestStaffChannelStop} from './network.js';
import {PlayerController,bindGameCanvasZoomGuard} from './player-controller.js';
import {normalMeleeFootprint} from './shared/melee-contact.js';
import {projectileFlightMs,SNIPER_RANGE} from './shared/combat-balance.js';
import {chargedVisualData} from './shared/charged-visual-data.js';
import {TempleUI} from './ui.js';
import {PLAYER_SPAWNS,insideSafeZone} from './shared/arena.js';
import {canPlaceBookstore,canPlaceStuff,canPlaceArtworkAt,previewImmediateBuildingDamage,houseVisualContact,previewActorContacts} from './shared/temple-rules.js';
import {updateHitFlash,markMonsterVitalFlash} from './hit-flash.js';
import {itemById,ITEMS,EQUIPPABLE_SLOTS,attackStats} from './shared/catalog.js';
import {bindStarterWeaponWindow,bindEntryDrawingGuide,bindGuardSkillNotice} from './starter-weapon-window.js';
import {warmItemPreviews,setOutfitPreviewCharacter,setRemovedPreviewAssets,previewMarkup,hydrateItemPreviews,releaseIdleItemPreviewRenderer,setItemPreviewGpuSuspended} from './item-preview.js';
import {GPUFrameQueue} from './gpu-frame-queue.js';
import {auxiliaryRendererDiagnostics} from './auxiliary-renderer.js';
import {ArtworkEditor} from './artwork-editor.js';
import {ARTWORK_MAX_SCALE} from './shared/artwork-library.js';
import {applyArtworkAppearance,setArtworkNearFade} from './artwork-surface.js';
import {PlatformDeleteEditor} from './platform-delete-editor.js';
import {uploadMedia} from './media-ui.js';

import {GunController} from './gun-controller.js';
import {Minimap} from './minimap.js';
import {CityWallPainter} from './city-wall-painter.js';
import {rebaseRejectedPose,shouldIgnoreRejection,keepPredictedMoveOnLatencyReject,needsFreshMotionSample} from './shared/state-reconciliation.js';
import {createDamageNumbers,isOwnOutgoingDamage,outgoingDamageLabel} from './reletter/damage-numbers.js';

const canvas=document.getElementById('game'),coarse=matchMedia('(pointer:coarse)').matches,settings=loadEditorSettings();
bindGameCanvasZoomGuard(canvas);
// Prevent iOS Safari gesture zoom, long-press selection, and browser callouts
// on game controls. Editable chat and form fields retain native text entry.
if(coarse){
  const editable=target=>!!target?.closest?.('input,textarea,select,[contenteditable="true"]');
  for(const type of ['gesturestart','gesturechange','gestureend'])
    document.addEventListener(type,event=>event.preventDefault(),{passive:false});
  document.addEventListener('touchmove',event=>{if(event.touches.length>1&&!editable(event.target))event.preventDefault();},{passive:false});
  for(const type of ['selectstart','contextmenu','dblclick'])
    document.addEventListener(type,event=>{if(!editable(event.target))event.preventDefault();},{passive:false});
}
// The canvas draws only the full-screen VHS pass; scene edges are already in its render target.
const iphoneDiag=window.templeIphoneDiag;
// Keep full profiling in explicit diagnostics and automated local fixtures.
const explicitProfileRender=!!iphoneDiag||/^(localhost|127\.0\.0\.1)$/.test(location.hostname)||new URLSearchParams(location.search).get('renderDiag')==='1';
let profileRender=explicitProfileRender;
iphoneDiag?.mark('renderer-start');
const renderer=new THREE.WebGLRenderer({canvas,antialias:!coarse,depth:false,stencil:false,powerPreference:'high-performance',alpha:false});
iphoneDiag?.mark('renderer-created');
const geometryCapture=iphoneDiag?installGeometryCapture(renderer,iphoneDiag):null;
installContextDisposalIsolation(renderer);
installManagedShaderCompilation(renderer);
const renderClock=frameLimitGate(loadFrameLimit());
let graphicsQuality=loadGraphicsQuality(),basePixelRatio=settings.pixelRatio||(coarse?1:1.35),graphicsResizePending=false;
renderer.setPixelRatio(graphicsPixelRatio(graphicsQuality,devicePixelRatio,basePixelRatio));renderer.setSize(viewWidth(),viewHeight(),false);iphoneDiag?.mark('renderer-route',Number(useStablePaintPixels()),Number(coarse),renderer.domElement.width,renderer.domElement.height,Number(renderer.capabilities.isWebGL2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.82;
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(55,viewWidth()/viewHeight(),.1,1000),arena=new TempleArena(scene,renderer),ui=new TempleUI(),network=new TempleNetwork();
// GPU warmup must see the scene from a real camera, not the default origin.
// Set it BEFORE the asynchronous VFX warm tasks are kicked off.
camera.position.set(0,13,30);camera.lookAt(0,2,0);camera.updateMatrixWorld(true);arena.artworkCamera=camera;
const vhs=createVHS(renderer),audio=new GameAudio(),bursts=new GoldenBursts(scene),chargePreview=new ChargeTargetPreview(scene);arena.gameAudio=audio;
// The gallery uses the same native render target and light context as live VHS.
arena.prepareArtworkShaders=root=>vhs.prepareWorld(root,camera,scene);
const levelUp=new LevelUpEffect(scene);
function syncLevel(root,profile){if(observeLevel(root,profile?.level)&&root.visible&&profile.hp>0&&!drawingEditorForeground()){levelUp.play(root);audio.play('level-up',root===localRoot?1:.38);}}
const artworkThrow=new ArtworkThrow({scene,arena,controller:()=>controller,holderKey:()=>self?.key,send:sendAction,bursts,audio,serverImpact:true});
const collectorView=new CollectorView(scene,arena,()=>audio.play('shot',.9));
const extraCollectorViews=Array.from({length:2},()=>new CollectorView(scene,arena,()=>audio.play('shot',.9)));
arena.artFloat=settings.artFloat??.17;

let lastAppliedRespawnAt=0;
let vitalModels=null;
let tunedWeaponBase=null,tunedWeaponFusion=null,tunedWeaponOverrides=null,tunedWeaponValue=null;
function currentTunedWeapon(){
 const p=world?.profile,base=itemById(p?.equipment?.weapon);if(!base||!p)return base;
 const fusion=p.fusion?.[base.id],overrides=world.equipmentTuning;
 if(base!==tunedWeaponBase||fusion!==tunedWeaponFusion||overrides!==tunedWeaponOverrides){
  tunedWeaponBase=base;tunedWeaponFusion=fusion;tunedWeaponOverrides=overrides;
  tunedWeaponValue=tunedEquipment(world,equippedItem(p,base));
 }
 return tunedWeaponValue;
}
let entryWarmFence=null;
let artBombUploading=false;let assetsReady=false,joined=false,roomSceneReady=false,self=null,world=null,players=[],controller=null,localRoot=null,wasDead=false,last=performance.now(),externalUntil=0,toastErrorAt=0,frameSamples=[],fps=0,fpsFrames=0,fpsAt=performance.now(),buildPlacement=null,spectatorFollowIndex=-1;
const gmCursor=bindGmCursorToggle({
 // Cursor visibility is presentation-only and is the sole GM preview exception.
 allowed:()=>joined&&roomSceneReady&&self?.profile?.admin===true,
 blocked:()=>!!(document.pointerLockElement||ui.panelName||ui.buildKind||gun.mode||artEditor.selected||wallPainter.active||writer.active||platformDelete.active||buildPlacement||artworkWork)
});
const roots=new Map(),remoteTargets=new Map(),effects=[];
// Compact authoritative records survive visibility changes; the expensive
// model is admitted only once, when its district is actually in view.
let ambientPlayers=[],ambientPending=null,nextAmbientModelAt=0;
const ambientRecords=new Map(),ambientRoots=new Map(),ambientCullSphere=new THREE.Sphere(new THREE.Vector3(),10);
const ambientKey=key=>typeof key==='string'&&key.startsWith('ambient-npc:');
function removeAmbientRoot(key){const root=ambientRoots.get(key);arena.presentation.vfx.stopChannel(root,key);if(!root)return;statusVisuals.clear(root);arena.removePlayer(root);ambientRoots.delete(key);roots.delete(key);remoteTargets.delete(key);}
function clearAmbientPlayers(){ambientPlayers=[];ambientPending=null;for(const key of ambientRecords.keys())removeAmbientRoot(key);ambientRecords.clear();ui.setAmbientPlayers([]);}
function sameAmbientRoster(a,b){return a.length===b.length&&a.every((x,i)=>x.key===b[i].key&&x.name===b[i].name&&x.profile.hp===b[i].profile.hp&&x.profile.maxHp===b[i].profile.maxHp);}
function syncAmbientPlayers(list,now=performance.now()){
 if(!roomSceneReady)return;
 const live=new Set();
 for(const player of list){
  live.add(player.key);let record=ambientRecords.get(player.key);
  if(record&&(record.player.name!==player.name||record.player.color!==player.color)){removeAmbientRoot(player.key);record=null;}
  if(!record){record={player,motion:null,position:player.state.position.slice(),dirty:true};ambientRecords.set(player.key,record);}
  const old=record.player.profile,p=player.profile;
  // Compare only the small visual projection; movement-only packets do not
  // repeat equipment/status work. Effects are a bounded active-status map.
  record.dirty=record.dirty||old.hp!==p.hp||old.maxHp!==p.maxHp||old.deadUntil!==p.deadUntil||old.level!==p.level||old.hitReaction?.id!==p.hitReaction?.id||['weapon','head','outfit','wings','shield'].some(k=>old.equipment?.[k]!==p.equipment?.[k])||JSON.stringify(old.effects||{})!==JSON.stringify(p.effects||{});
  record.player=player;record.motion=acceptAmbientSample(record.motion,player.state,now);
 }
 for(const key of ambientRecords.keys())if(!live.has(key)){removeAmbientRoot(key);ambientRecords.delete(key);}
 const rosterChanged=!sameAmbientRoster(ambientPlayers,list);ambientPlayers=list;if(rosterChanged)ui.setAmbientPlayers(list);
}
function ambientInView(position,view){ambientCullSphere.center.set(position[0],position[1]+2,position[2]);ambientCullSphere.radius=10;return view.guardFrustum.intersectsSphere(ambientCullSphere);}
// A fatal hit can clear channelWeapon on the server before the next AI
// step sends channel-stop. Resolve both damage and roster updates here,
// including an offscreen caster whose model has never been admitted.
function syncAmbientDeath(key,record,root,dead){
 if(dead){
  if(record.dead)return;
  record.dead=true;
  arena.presentation.vfx.stopChannel(root,key);
  if(root){root.userData.staffCastingUntil=0;statusVisuals.clear(root);}
  iphoneDiag?.rare('npc-death',+!!root,arena.presentation.vfx.numberedEffects.active.length,statusVisuals.entries.size,renderer.info.memory.textures,renderer.info.memory.geometries);
 }else if(record.dead){record.dead=false;record.dirty=true;}
}
function syncAmbientAppearance(root,record,visible,now){
 const p=record.player.profile;
 if(!visible){if(!root.userData.ambientOffscreen)statusVisuals.clear(root);if(p.hitReaction)root.userData.lastHitReaction=p.hitReaction.id;root.userData.ambientOffscreen=true;root.visible=false;return;}
 const entering=root.userData.ambientOffscreen===true;
 root.userData.ambientOffscreen=false;root.visible=!record.dead;
 if(record.dirty||entering){
  arena.setPlayerEquipment(root,p.equipment);syncLevel(root,p);root.userData.deadUntil=p.deadUntil||0;setHealthBar(root,p.hp,p.maxHp);
  if(!entering)applyHitReaction(root,p);else if(p.hitReaction)root.userData.lastHitReaction=p.hitReaction.id;
  if(!record.dead)statusVisuals.sync(root,p.effects);
  record.dirty=false;
 }
}
function updateAmbientPresentation(now){
 if(!ambientRecords.size)return;
 const view=residencyView(camera),wallNow=Date.now();ambientPending=null;let nearest=Infinity;
 for(const [key,record] of ambientRecords){
  const pose=record.motion;sampleAmbientMotion(pose,now,record.position);
  const root=ambientRoots.get(key),visible=ambientInView(record.position,view);
  const dead=record.player.profile.deadUntil>wallNow;
  if(dead||record.dead)syncAmbientDeath(key,record,root,dead);
  if(!root){if(visible&&!dead){const d=ambientCullSphere.center.distanceToSquared(view.eye);if(d<nearest){nearest=d;ambientPending=key;}}continue;}
  // Advance the data-only trajectory even offscreen, but do not update a
  // hidden skeleton, equipment, particles, status tint or its transform.
  if(visible){root.position.fromArray(record.position);root.rotation.y=pose.rotation;arena.setPlayerAnimation(root,pose.animation);}
  syncAmbientAppearance(root,record,visible,now);
 }
}
function admitAmbientModel(now){
 if(!ambientPending||now<nextAmbientModelAt||contextLost||gpuAuxSuspended||gpuFrames.pending.length>=gpuFrames.limit)return;
 const key=ambientPending,record=ambientRecords.get(key);ambientPending=null;
 if(!record||ambientRoots.has(key)||!ambientInView(record.position,residencyView(camera))||record.player.profile.deadUntil>Date.now())return;
 const p=record.player;nextAmbientModelAt=now+500;
 iphoneDiag?.rare('npc-model-begin',ambientRoots.size,renderer.info.memory.textures,renderer.info.memory.geometries,gpuFrames.pending.length);
 const root=arena.createPlayer(p.color,false,p.name);root.name='Player '+p.name;root.userData.ambientNpc=true;root.userData.mixer.templeAmbientRoot=root;
 root.userData.ambientOffscreen=true;root.position.fromArray(record.position);root.rotation.y=record.motion.rotation;
 scene.add(root);roots.set(key,root);ambientRoots.set(key,root);
 arena.setPlayerAnimation(root,record.motion.animation);syncAmbientAppearance(root,record,true,now);
 iphoneDiag?.rare('npc-model-ready',ambientRoots.size,renderer.info.memory.textures,renderer.info.memory.geometries);
}
function ambientAttackVisible(event){
 const origin=event.origin,direction=event.direction;
 if(!Array.isArray(origin)||!Array.isArray(direction)||!origin.every(Number.isFinite)||!direction.every(Number.isFinite))return true;
 // A projectile can enter the camera even if the caster is outside it.
 // Keep the complete existing effect when its conservative swept volume
 // intersects the view or threatens the local player; never gate damage.
 const range=Math.max(0,Number(event.range)||0),radius=Math.max(5,Number(event.radius)||0,Number(event.area?.radius)||0);
 ambientCullSphere.center.set(origin[0]+direction[0]*range*.5,origin[1]+direction[1]*range*.5,origin[2]+direction[2]*range*.5);
 ambientCullSphere.radius=range*.5+radius+5;
 return residencyView(camera).guardFrustum.intersectsSphere(ambientCullSphere)||!!localRoot&&ambientCullSphere.center.distanceToSquared(localRoot.position)<(ambientCullSphere.radius+10)**2;
}
function visibleDamageEvent(event){
 if(iphoneDiag&&((ambientKey(event.owner)&&event.target===self?.key)||(ambientKey(event.target)&&event.owner===self?.key)))
  iphoneDiag.rare('npc-hit',+(event.target===self?.key),arena.presentation.vfx.numberedEffects.active.length,statusVisuals.entries.size,renderer.info.memory.textures,renderer.info.memory.geometries);
 if(!ambientKey(event.owner)&&!ambientKey(event.target)||event.owner===self?.key||event.target===self?.key||isOwnOutgoingDamage(event,self?.key,world?.profile?.guards))return true;
 if(!Array.isArray(event.position))return true;
 ambientCullSphere.center.fromArray(event.position);ambientCullSphere.radius=3;return residencyView(camera).guardFrustum.intersectsSphere(ambientCullSphere);
}
const pickups=new PickupScheduler(PLATFORMS,submitPickup);
async function submitPickup(action,data,automatic){
 const profile=world?.profile,now=Date.now();
 const drop=action==='pickup-drop'?world?.groundDrops?.find(d=>d.id===data.dropId):null;
 const eligible=automatic&&joined&&network.spawnConfirmed&&self?.role==='fighter'&&profile?.hp>0&&!(profile.deadUntil>now)&&
  (!drop||(!(drop.expiresAt<=now)&&!(drop.owner===self.key&&now<drop.ownerLockedUntil)&&(!drop.itemId||profile.inventory.length<profile.inventoryCapacity)));
 let preview=null;
 // A local GPU/model failure must never block the actual pickup transaction.
 if(eligible)try{preview=arena.beginPickupPreview(action,data.dropId??data.platformId);}catch(error){console.warn('Pickup preview unavailable',error);}
 let result=null;
 try{result=await sendAction(action,data);return result;}
 finally{if(preview)try{arena.pickupPreviews.finish(preview,result,arena.world);}catch(error){console.warn('Pickup preview restoration',error);}}
}
let heldArtworkSource=null,heldArtworkOwner=null,heldArtworkCached=false;
function hasHeldArtwork(artworks,owner){
 if(heldArtworkSource!==artworks||heldArtworkOwner!==owner){heldArtworkSource=artworks;heldArtworkOwner=owner;heldArtworkCached=Object.values(artworks||{}).some(art=>art.holder===owner);}
 return heldArtworkCached;
}
function requestPickup(action,id,field){
 if(pickups.owner!==self?.key)pickups.reset(self?.key);
 void pickups.request(action,id,field);
}
const speechLayer=document.getElementById('chat-speech-layer'),speechBubbles=new Map(),speechPoint=new THREE.Vector3();
function showPlayerSpeech(message){
 const key=String(message?.profileKey||''),root=roots.get(key);if(!key||!root||!message?.text)return;
 let entry=speechBubbles.get(key);
 if(!entry){const element=document.createElement('div');element.className='player-chat-bubble';speechLayer.append(element);entry={element,expires:0};speechBubbles.set(key,entry);}
 entry.element.textContent=String(message.text);entry.expires=performance.now()+6000;
}
function updatePlayerSpeech(now=performance.now()){
 for(const [key,entry] of speechBubbles){
  const root=roots.get(key);if(now>=entry.expires||!root){entry.element.remove();speechBubbles.delete(key);continue;}
  if(!root.visible){entry.element.hidden=true;continue;}
  speechPoint.set(root.position.x,root.position.y+(root.userData.chatHeadY||2.8),root.position.z).project(camera);
  const visible=speechPoint.z>=-1&&speechPoint.z<=1&&Math.abs(speechPoint.x)<=1.25&&Math.abs(speechPoint.y)<=1.25;
  entry.element.hidden=!visible;
  if(visible){entry.element.style.left=((speechPoint.x+1)*overlaySize.x/2)+'px';entry.element.style.top=((1-speechPoint.y)*overlaySize.y/2-8)+'px';}
 }
 // SUPPORT is a fully opaque Win98 window. Keep socket/inputs responsive
 // without rendering the hidden 3D scene beneath it.
 if(ui.panelName==='wing-shop')return;
}
const minimap=new Minimap();minimap.ambientRecords=ambientRecords;
// Match the logical canvas size, including desktop portrait, without
// forcing a layout read immediately after health and HUD writes.
const overlaySize=new THREE.Vector2();
function damageLabelTarget(id){
 if(!id)return null;
 // Resolve once at hit receipt, not in the animation loop. The old live
 // state is still available even when a fatal hit removes the next snapshot.
 const m=world?.monster?.id===id?world.monster:world?.monsters?.find(v=>v.id===id)||
  arena.islandEnemies.testModels.get(id)?.state||arena.islandEnemies.extraLive.find(v=>v.state?.id===id)?.state;
 if(m?.position)return {position:m.position,height:(m.bodyHeight||ENEMY_HEIGHT)+.65};
 const root=roots.get(id);
 return root?{position:[root.position.x,root.position.y,root.position.z],height:2.15}:null;
}
const damageNumbers=createDamageNumbers(THREE,{labelPlacement:event=>outgoingDamageLabel(event,self?.key,world?.profile?.guards,damageLabelTarget)}),statusVisuals=new ElementalStatusVisuals();
function attackRoot(owner){
 return owner?.startsWith?.('paper:')?arena.islandEnemies.testModels.get(owner.slice(6))?.root:roots.get(owner);
}
arena.islandEnemies.onTestRemoved=root=>{
 if(root.paperPose)arena.presentation.vfx.stopChannel(root);
 statusVisuals.clear(root);
};
arena.islandEnemies.onTestAdded=(root,state)=>statusVisuals.sync(root,state.effects);
let healVisualSeq=0,lastHealVisualAt=0;
const performanceSamples={logic:[],submit:[],frame:[],submissionGap:[]};
let lastSuccessfulSubmissionAt=0;
let artworkGateStartedAt=0;
let lastCombatPresentationAt=-Infinity,combatSubmissionPending=false;
function combatPresentationPriority(now=performance.now()){return combatSubmissionPending&&now-lastCombatPresentationAt<1000;}
let chargeStarted=null,attackHoldStarted=null,chargeRequest=null,autoChargeBusy=false,attackHeld=false;
let pendingAInteraction=null,chargeDelayTimer=null,beamStartTimer=null,nextChargeRetryAt=0,normalOnPress=false;
// Begin charging after the 250ms tap threshold without relying on render FPS.
// After a stun/rejected request, retry only while the A/Q button is still held.
function clearChargeDelay(){
 if(chargeDelayTimer!==null)clearTimeout(chargeDelayTimer);
 chargeDelayTimer=null;
 if(beamStartTimer!==null)clearTimeout(beamStartTimer);
 beamStartTimer=null;
}
function scheduleBeamChannelStart(delay){
 if(beamStartTimer!==null)clearTimeout(beamStartTimer);
 const scheduledWeapon=world?.profile?.equipment?.weapon;
 beamStartTimer=setTimeout(()=>{
  beamStartTimer=null;
  beginStaffChannel();
  // A single missed browser timer (GPU compile or background throttling)
  // previously left the prism charged forever with NO active beam. Watch
  // until the authenticated channel has actually started, even without rAF.
  if(attackHeld&&chargeStarted!==null&&!staffChannel&&controller?.enabled&&
     scheduledWeapon===world?.profile?.equipment?.weapon&&
     ['lightning','beam'].includes(itemById(scheduledWeapon)?.family))
   scheduleBeamChannelStart(260);
 },Math.max(0,delay));
}
function stopInsufficientCharge(){
 attackHeld=false;attackHoldStarted=null;chargeStarted=null;chargeRequest=null;lastWarnedCast=null;clearChargeDelay();chargePreview.hide();
 if(localRoot){localRoot.userData.staffCasting=false;localRoot.userData.staffCastingUntil=0;}
 ui.toast('NOT ENOUGH MANA');
}
function startHeldCharge(){
 if(world?.profile?.focusMode===true||ui.focusModePending)return;
 if(!attackHeld||attackHoldStarted===null||chargeStarted!==null||chargeRequest||staffChannel||
    !controller?.enabled||performance.now()<nextChargeRetryAt)return;
 // Goldfish changes camera on a tap, but its original giant red fish
 // ultimate must remain chargeable ONLY before entering shoulder mode.
 if(currentTunedWeapon()?.id==='goldfish'&&gun.mode!==0)return;
 if(currentTunedWeapon()?.id==='black-cat')return;
 const item=currentTunedWeapon();
 if(!item||!world?.profile)return;
 const quote=weaponManaQuote(world,item,world.profile.fusion?.[item.id]);
 if(Number(world.profile.mana)+1e-6<quote.initial){stopInsufficientCharge();return;}
 const started=performance.now(),hold=attackHoldStarted;
 // The same local mana quote permits immediate cosmetic charge progress.
 // The server still validates charge start, elapsed time, mana and every hit.
 chargeStarted=started;
 chargeRequest=sendAction('attack',{phase:'charge'},{throwOnError:true}).then(result=>{
  if(!result?.charging&&attackHeld&&attackHoldStarted===hold){chargeStarted=null;chargeRequest=null;nextChargeRetryAt=performance.now()+350;}
  return result;
 }).catch(error=>{
  if(attackHeld&&attackHoldStarted===hold){
   if(/not enough mana/i.test(error.message||''))stopInsufficientCharge();
   else{chargeStarted=null;chargeRequest=null;nextChargeRetryAt=performance.now()+350;if(!/^Weapon is recovering$/i.test(error.message||''))ui.toast(error.message);}
  }
  return null;
 });
 audio.play('charge',.62);
 // Original vendor #08 and #29 now become visible on the FIRST channel pulse.
 // Do not wait for a future render frame to request that pulse: slow mobile
 // GPU compilation can starve the rAF-driven transition for several seconds.
 const weapon=currentTunedWeapon();
 if(isChannelStaff(weapon)&&weapon.family!=='ice')
  scheduleBeamChannelStart((Number(weapon.chargeMs)||1500)+75);
}
let staffChannel=null,staffChannelPromise=null,staffChannelBusy=false,staffChannelShotAt=0,staffChannelSerial=0;
function beginStaffChannel(){
 const item=currentTunedWeapon();
 const now=performance.now();
 if(!attackHeld||!chargeStarted||!isChannelStaff(item)||item?.family==='ice'||staffChannel||
    !controller?.enabled||self?.role!=='fighter'||ui.panelName||
    world?.profile?.effects?.paralysis?.until>Date.now()||now-(window._templeLastChannelAttempt||0)<=170)return;
 const elapsed=now-chargeStarted,chargeMs=Number(item?.chargeMs)||1500;
 if(elapsed<chargeMs)return;
 window._templeLastChannelAttempt=now;
 const serial=++staffChannelSerial,firstCast=captureReleasedCast(item,1);
 staffChannel={weapon:item.id,serial,ready:false};
 staffChannelShotAt=-Infinity;
 const pending=chargeRequest;
 const valid=()=>attackHeld&&staffChannel?.serial===serial;
 // Begin the actual visual at 100%, independently of the charge receipt.
 const first=network.fastCastV089?performAttack(1,'channel',firstCast,{startChannelV089:true},pending,valid):
  Promise.resolve(pending).then(result=>result?.charging&&valid()?sendAction('attack',{phase:'channel-start'}):null);
 staffChannelShotAt=performance.now();
 staffChannelPromise=Promise.resolve(first).catch(error=>{
  if(/not enough mana/i.test(error.message||'')&&staffChannel?.serial===serial)stopInsufficientCharge();
  return null;
 }).then(result=>{
  if(result?.channeling&&staffChannel?.serial===serial&&attackHeld){
   staffChannel.ready=true;
   // The player has ALREADY fully charged. Trigger one server-owned effect
   // now rather than rendering another empty frame before the next rAF.
   if(!result.attackEvent&&!staffChannelBusy){
    staffChannelShotAt=performance.now();
    staffChannelBusy=true;
    void Promise.resolve(performAttack(1,'channel',firstCast)).catch(error=>{if(/not enough mana|channel is not active/i.test(error.message||'')&&staffChannel){staffChannel=null;attackHeld=false;chargeStarted=null;arena.presentation.vfx.stopChannel(localRoot);ui.toast('NOT ENOUGH MANA');void sendAction('attack',{phase:'channel-stop'});}}).finally(()=>{staffChannelBusy=false;});
   }
  }else if(staffChannel?.serial===serial){
   staffChannel=null;
   // Server charge start can lag the client clock. Retry the actual state
   // transition without depending on rendering/fps; never fake an attack.
   if(Number(world?.profile?.mana)<weaponManaQuote(world,equippedItem(world.profile,itemById(item.id)||item),world?.profile?.fusion?.[item.id]).initial){attackHeld=false;chargeStarted=null;ui.toast('NOT ENOUGH MANA');void sendAction('attack',{phase:'channel-stop'});}
   else if(attackHeld)
    scheduleBeamChannelStart(260);
  }
  return result;
 });
}

const writer=new WriteCinematic({scene,controller:()=>controller,arena,ui,send:sendAction,audio,bursts,upload:file=>uploadMedia(network,file)});
const plantHover=bindPlantHover({canvas,camera,arena,controller:()=>controller,ui});
ui.addEventListener('write-start',()=>writer.begin());
const gun=new GunController({canvas,camera,controller:()=>controller,weapon:()=>currentTunedWeapon(),ui,attack:performAttack});
let artworkWork=null;
const artworkWorkApi=body=>network.request('/api/wanted',{method:'POST',body,timeoutMs:10000});
function endArtworkWork(work=artworkWork){
 if(!work||artworkWork!==work)return;
 artworkWork=null;clearTimeout(work.timer);
 void artworkWorkApi({action:'artwork-work',phase:'end',workId:work.id}).catch(error=>console.warn('Artwork editing session release:',error.message));
}
async function beginArtworkWork(mode,id=null){
 if(artworkWork)throw Error('Finish the current artwork operation first');
 const work={id:crypto.randomUUID(),mode,until:0,timer:null};artworkWork=work;
 const renew=async()=>{
  if(artworkWork!==work)return;
  try{const result=await artworkWorkApi({action:'artwork-work',phase:'renew',workId:work.id});if(artworkWork!==work)return;work.until=result.workUntil;work.timer=setTimeout(renew,30000);}
  catch(error){if(artworkWork!==work)return;ui.toast('Artwork editing session interrupted: '+error.message);if(Date.now()<work.until){work.timer=setTimeout(renew,5000);return;}if(work.mode==='edit'&&artEditor.selected)artEditor.close();else if(buildPlacement&&!buildPlacement.publishing)cancelBuildPlacement();endArtworkWork(work);}
 };
 try{
  const result=await artworkWorkApi(mode==='edit'?{action:'own-artwork-jump',id,workId:work.id}:{action:'artwork-work',phase:'upload',workId:work.id});
  if(artworkWork!==work){void artworkWorkApi({action:'artwork-work',phase:'end',workId:work.id}).catch(()=>{});throw Error('Artwork operation cancelled');}
  if(!(result.workUntil>Date.now()))throw Error('Server did not confirm artwork editing session');
  work.until=result.workUntil;work.timer=setTimeout(renew,30000);return result;
 }catch(error){endArtworkWork(work);throw error;}
}
const artEditor=new ArtworkEditor({scene,camera,canvas,arena,player:()=>localRoot,isGM:()=>gmEditingEnabled(self?.profile),ownerKey:()=>self?.key,onClose:()=>{if(artworkWork?.mode==='edit')endArtworkWork();},focusArtwork:root=>{if(!controller)return;controller.artworkEditTarget=root;if(root){controller.target.copy(root.position);controller.yaw=root.rotation.y;controller.pitch=.05;controller.updateCamera(1,true);camera.updateMatrixWorld(true);}},send:sendAction,control:enabled=>{if(controller){controller.setEnabled(enabled&&!ui.panelName&&!wasDead);controller.cameraLocked=!!artEditor.mode&&!['follow','replace'].includes(artEditor.mode);}},toast:text=>ui.toast(text)});
addEventListener('keydown',event=>{
 if(event.code!=='KeyA'||artEditor.mode!=='replace'||event.ctrlKey||event.altKey||event.metaKey||
    event.target?.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(event.target?.tagName))return;
 event.preventDefault();
 if(!event.repeat&&!artEditor.confirmingReplace)void artEditor.confirmReplace();
},true);
const platformDelete=new PlatformDeleteEditor({canvas,camera,arena,ui,editor:artEditor,isGM:()=>gmEditingEnabled(self?.profile),send:sendAction,controller:()=>controller,cancelBuild:cancelBuildPlacement});
const wallPainter=new CityWallPainter({canvas,camera,scene,arena,renderer,screenRay:(event,rect)=>vhs.screenRay(event,rect),controller:()=>controller,isGM:()=>gmEditingEnabled(world?.profile),can3D:()=>world?.environment?.spacePaintSuspended!==true&&(!gmMobilePreviewActive()||portraitViewActive())&&(world?.profile?.admin===true||world?.profile?.spacePaintEnabled===true),
 role:()=>self?.role,ownerKey:()=>self?.key,ui,loadRaster:id=>network.spacePaintRaster(id),send:(action,data)=>sendAction(action,data,{throwOnError:true}),
 beforeStart:()=>{gun.end();ui.emit('attack-cancel');}});

// Shared capture-phase MIDDLE-MOUSE orbit for player BUILD/PAINT and
// GM disc / artwork editing. Left-button picking, painting, and gizmos are
// untouched. Pointer capture continues the orbit beyond the canvas edge.
let editMiddleOrbit=null;
const canEditMiddleOrbit=()=>!!controller&&(
 !!(buildPlacement||wallPainter.active||ui.panelName==='build'||artEditor.selected)||
 (gmEditingEnabled(self?.profile)&&!!(platformDelete.active||artEditor.selected||
  ['gm','editor'].includes(ui.panelName))));
canvas.addEventListener('pointerdown',e=>{
 if(e.button!==1||!canEditMiddleOrbit())return;
 e.preventDefault();e.stopImmediatePropagation();
 editMiddleOrbit={id:e.pointerId,x:e.clientX,y:e.clientY};
 try{canvas.setPointerCapture(e.pointerId);}catch{}
},{capture:true});
canvas.addEventListener('pointermove',e=>{
 if(editMiddleOrbit?.id!==e.pointerId)return;
 e.preventDefault();e.stopImmediatePropagation();
 const dx=e.clientX-editMiddleOrbit.x,dy=e.clientY-editMiddleOrbit.y;
 editMiddleOrbit.x=e.clientX;editMiddleOrbit.y=e.clientY;
 controller?.orbitEditCamera(dx,dy);
},{capture:true});
const endGmOrbit=e=>{
 if(editMiddleOrbit?.id!==e.pointerId)return;
 e.preventDefault();e.stopImmediatePropagation();
 editMiddleOrbit=null;
 try{if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);}catch{}
};
canvas.addEventListener('pointerup',endGmOrbit,{capture:true});
canvas.addEventListener('pointercancel',endGmOrbit,{capture:true});
canvas.addEventListener('lostpointercapture',e=>{if(editMiddleOrbit?.id===e.pointerId)editMiddleOrbit=null;},{capture:true});
canvas.addEventListener('mousedown',e=>{if(e.button===1&&canEditMiddleOrbit())e.preventDefault();},{capture:true});
canvas.addEventListener('auxclick',e=>{if(e.button===1&&canEditMiddleOrbit())e.preventDefault();},{capture:true});

const portraitViewport=new EquipmentPortraitViewport();
function refreshEquipmentPortrait(){
 if(contextLost||gpuAuxSuspended||drawingEditorForeground())return;
 const own=ui.panelName==='bag'&&ui.bagCategory==='equipment';const inspected=own?null:playerSocial.portrait();let canvas=own?document.getElementById('bag-portrait'):inspected?.canvas;const root=own?localRoot:roots.get(inspected?.key);
 if(canvas?.dataset.portraitRetired){const replacement=canvas.cloneNode(false);delete replacement.dataset.portraitRetired;canvas.replaceWith(replacement);if(own)ui.bagPortraitCanvas=replacement;canvas=replacement;}
 if(!canvas?.isConnected||!root){if(portraitViewport.canvas)portraitViewport.close();return;}
 if(!assetsReady||!root?.userData?.model)return;
 const profile=own?self:players.find(p=>p.key===inspected?.key);const signature=JSON.stringify([profile?.key,profile?.color,own?world?.profile?.equipment:profile?.profile?.equipment,root.userData.equipmentSignature]);
 try{
  portraitViewport.sync(canvas,root,signature);
 }catch(error){
  portraitViewport.markFailure(canvas,signature,error);
  console.warn('EQUIP paper doll unavailable',error);
 }
}
let portraitRefreshFrame=null;
ui.addEventListener('equipment-portrait',()=>{
 if(portraitRefreshFrame===null)portraitRefreshFrame=requestAnimationFrame(()=>{portraitRefreshFrame=null;refreshEquipmentPortrait();});
});
boot();

async function warmPlayableScene(){
 const view=residencyView(camera,appleTouch?75:Infinity);
 arena.prepareCoinVisibility(view.frustum);
 arena.grass?.prepareVisibility(camera,view,renderer.domElement.height);
 arena.outerCity?.prepareVisibility(camera,view);
 await vhs.warm(scene,camera,performance.now()/1000,(gl,world,view)=>arena.presentation.vfx.numberedEffects.render(gl,world,view));
 // Account for the real warmup draw in the existing GPU submission queue.
 // Entry must not silently enqueue an extra full-resolution frame outside it.
 // This frame uses the live scene, not a disposable warmup asset. Its fence
 // belongs to the frame queue. Input must never wait on the 30s archive gate.
 if(gpuFrames.enabled){
  gpuFrames.canSubmit();gpuFrames.submitted();
  iphoneDiag?.mark('room-warm-submitted',gpuFrames.pending.length);
  return gpuFrames.pending.at(-1)||null;
 }
 // Fallback for low-peak clients without an active submission queue.
 if(lowPeakGalleryEntry()&&await awaitNativeWarmGpu(renderer))return;
}
function startEntryGallery(){
 entryWarmFence=null;
 iphoneDiag?.mark('room-gallery-start');
 const records=orderArtworkEntry(world.customArtworks,world.artworkLayout,localRoot?.position||camera.position);
 if(window.TEMPLE_CONFIG?.preview){arena.artworkRenderEnabled=false;arena.lodAvailability=new Map(records.filter(a=>typeof a.lodV1==='boolean').map(a=>[a.mediaId,a.lodV1]));}
 void arena.loadCustomArtworks(records,network.base,{background:true,layouts:world.artworkLayout}).catch(error=>ui.toast(error.message));
}
function lowPeakGalleryEntry(){return useStablePaintPixels()||matchMedia('(pointer:coarse)').matches;}
async function prepareInitialGallery(timings,{encodedOnly=false,start=.80,end=.90,report=ui.setLoading.bind(ui),signal=null}={}){
 const retry=document.getElementById('loading-gallery-retry');let progress=start;
 // Retry only this startup stage, never rebuild the already warmed game.
 for(;;){
  if(signal?.aborted)return;
  try{
   let manifest,lastFailure;const prepareMetadata=!encodedOnly||!!arena.largeArtworkUploads;
   for(let attempt=0;attempt<3;attempt++){
    if(signal?.aborted)return;
    report(progress,attempt?`Connecting to gallery · Retry ${attempt}/2…`:'Fetching gallery artwork list…');
    try{manifest=await network.request(prepareMetadata?'/api/gallery-media-manifest?prepare=1':'/api/gallery-media-manifest',{auth:false,timeoutMs:15000});if(!Array.isArray(manifest.artworks)||(prepareMetadata&&(manifest.preparationV299!==true||!manifest.layouts)))throw Error('Gallery manifest unavailable');lastFailure=null;break;}
    catch(error){lastFailure=error;if(attempt<2)await new Promise(resolve=>setTimeout(resolve,1500*(attempt+1)));}
   }
   if(signal?.aborted)return;
   if(lastFailure)throw lastFailure;
   let detail='';
   // One live native renderer. Legacy KTX2 is retained only as research;
   // offline baked candidates are not sampled until independently certified.
   arena.artworkRenderEnabled=false;arena.lodAvailability=new Map(manifest.artworks.map(a=>[a.mediaId,a.lodV1===true]));
   iphoneDiag?.mark('gallery-render-mode',0,manifest.artworks.length,0);
   const result=await prepareGalleryMedia(manifest.artworks,network.base,(done,total,active,failed,error)=>{
    progress=Math.max(progress,start+(end-start)*done/Math.max(1,total));detail=error||detail;
    report(progress,`Artworks downloaded ${done}/${total} · Downloading ${active}${failed?' · Failed '+failed:''}`);
   },undefined,undefined,{concurrency:lowPeakGalleryEntry()?2:3,signal});
   if(signal?.aborted)return;
   timings.galleryMedia=result;
   if(result.failed)throw Error(`Artworks downloaded ${result.cached}/${result.total} · Downloading 0 · Failed ${result.failed}${detail?' · '+detail:''}`);
   // Apple/mobile must not keep the entire decoded gallery resident while
   // Google's popup and account handoff allocate browser resources.
   if(encodedOnly&&arena.largeArtworkUploads){timings.nativeMipPrewarm=await arena.prepareNativeMipGallery(manifest.artworks,network.base,(done,total)=>report(end,`Preparing native artwork textures ${done}/${total}`));}
   if(encodedOnly){retry.hidden=true;return;}
   // Desktop retains the V299 render-preparation path. Built-in images are
   // already prepared by boot on all platforms.
   const previous=arena.world;arena.world={customArtworks:manifest.artworks,artworkLayout:manifest.layouts};
   try{
    arena.failedArtworkMedia?.clear();
    timings.galleryRender=await arena.loadCustomArtworks(manifest.artworks,network.base,{layouts:manifest.layouts,preparing:true,onProgress:(done,total,failed)=>{progress=Math.max(progress,.92+.07*(done+failed)/Math.max(1,total));report(progress,`Artworks downloaded ${result.cached}/${result.total} · Downloading 0 · Preparing ${done}/${total}${failed?' · Render unavailable '+failed:''}`);}});
   }finally{arena.world=previous;}
   retry.hidden=true;return;
  }catch(error){
   if(signal){iphoneDiag?.mark('entry-gallery-cache-deferred');retry.hidden=true;return;}
   console.warn('Gallery preparation paused',error);retry.hidden=false;report(progress,String(error?.message||error)+' · Retry downloads');
   await new Promise(resolve=>retry.addEventListener('click',resolve,{once:true}));retry.hidden=true;
  }
 }
}
async function boot(){
  const started=performance.now(),timings=window.templeLoadTimings={};let galleryAbort=null;iphoneDiag?.mark('boot-start');
  try{const lowPeak=lowPeakGalleryEntry();
  // Preserve the low-peak Apple/touch path. Desktop already streams full-quality
  // artworks after entry; prefetching the entire archive first only blocks login
  // on transfers, cache space and failed media unrelated to the playable scene.
  // Preview snapshots can contain an entire exhibition. Never let cold encoded
  // downloads block an isolated test login; the existing native artwork queue
  // installs the exact original media after room entry. Formal entry is unchanged.
  const prefetchGallery=lowPeak&&!window.TEMPLE_CONFIG?.preview;
  let media=0,assets=0,mediaLabel='',assetLabel='';
  const retry=document.getElementById('loading-gallery-retry');
  const showProgress=()=>ui.setLoading(prefetchGallery ? .40*media+.59*assets : .99*assets,
    prefetchGallery&&(!retry.hidden||assets===1||!assetLabel)?mediaLabel:assetLabel);
  const setBootProgress=(value,label)=>{assets=Math.max(assets,value);assetLabel=label;showProgress();};
  galleryAbort=prefetchGallery?new AbortController():null;
  const galleryReady=prefetchGallery?prepareInitialGallery(timings,{encodedOnly:true,start:0,end:1,signal:galleryAbort.signal,
   report:(value,label)=>{if(galleryAbort.signal.aborted)return;media=value;mediaLabel=label;showProgress();}
  }).then(()=>{timings.galleryMs=performance.now()-started;}):null;
  const removedAssetsRequest=network.request('/api/shop-assets',{auth:false,timeoutMs:5000}).catch(error=>{console.warn('Shop asset manifest unavailable',error);return null;});const [published,layout]=await Promise.all([fetch('./temple-layout.json').then(r=>r.ok?r.json():{}),fetch('./temple-artwork-layout.json').then(r=>r.json())]);Object.assign(settings,published.settings||{},loadEditorSettings());arena.defaultLayout=layout.artworkLayout||{};timings.configMs=performance.now()-started;const assetStart=performance.now();if(document.hidden){iphoneDiag?.mark('entry-foreground-wait');await waitForEntryForeground();iphoneDiag?.mark('entry-foreground-resumed');}iphoneDiag?.mark('assets-hud-start');await Promise.all([arena.load((value,label)=>setBootProgress(value,label)),document.fonts.load('bold 48px GoldenGirdle')]);if(document.hidden){iphoneDiag?.mark('entry-foreground-wait');await waitForEntryForeground();iphoneDiag?.mark('entry-foreground-resumed');}iphoneDiag?.mark('hud-context-start');vitalModels=new VitalModels(arena.coinMesh.geometry,arena.coinMesh.material);iphoneDiag?.mark('hud-context-created');try{await vitalModels.warm();}catch(error){console.warn('HUD shader preparation incomplete',error);}timings.assetsMs=performance.now()-assetStart;iphoneDiag?.mark('assets-hud-done',timings.assetsMs);setBootProgress(.9,'Preparing 00GameDevs weapon effects');const warmStart=performance.now();if(document.hidden){iphoneDiag?.mark('entry-foreground-wait');await waitForEntryForeground();iphoneDiag?.mark('entry-foreground-resumed');}iphoneDiag?.mark('vfx-warm-start');timings.effects=await arena.presentation.vfx.warm(renderer,camera);timings.effectsMs=performance.now()-warmStart;iphoneDiag?.mark('vfx-warm-done',timings.effectsMs);setBootProgress(.905,'Pre-rendering complete equipment for SHOP and BAG');setOutfitPreviewCharacter(arena.characterAsset?.scene);const assetManifest=await removedAssetsRequest;if(assetManifest?.removedShopAssets&&typeof assetManifest.removedShopAssets==='object')setRemovedPreviewAssets(assetManifest.removedShopAssets);if(document.hidden){iphoneDiag?.mark('entry-foreground-wait');await waitForEntryForeground();iphoneDiag?.mark('entry-foreground-resumed');}iphoneDiag?.mark('item-preview-start');timings.previews=await warmItemPreviews(ITEMS,(done,total)=>setBootProgress(.905+.032*done/Math.max(1,total),'Pre-rendering full equipment '+done+'/'+total));iphoneDiag?.mark('item-preview-done');setBootProgress(.94,'Prewarming all monster jump and dash animations');if(document.hidden){iphoneDiag?.mark('entry-foreground-wait');await waitForEntryForeground();iphoneDiag?.mark('entry-foreground-resumed');}try{timings.monsterRigs=await arena.islandEnemies.warmModels(renderer,camera,awaitNativeWarmGpu);}catch(error){console.warn('Monster rig prewarm incomplete',error);}iphoneDiag?.mark('monster-rigs-done');setBootProgress(.95,'Prewarming monster landing shockwaves');if(document.hidden){iphoneDiag?.mark('entry-foreground-wait');await waitForEntryForeground();iphoneDiag?.mark('entry-foreground-resumed');}try{await arena.islandEnemies.attackEffects.warm(renderer,camera,awaitNativeWarmGpu);}catch(error){console.warn('Monster VFX shader prewarm incomplete',error);}applyEditorSettings({pixelRatio:settings.pixelRatio||(coarse?1:1.35),fog:settings.fog??.0008,artFloat:settings.artFloat??.17});camera.position.set(0,13,30);camera.lookAt(0,2,0);arena.prepareRoomArtworks();if(document.hidden){iphoneDiag?.mark('entry-foreground-wait');await waitForEntryForeground();iphoneDiag?.mark('entry-foreground-resumed');}iphoneDiag?.mark('artwork-warm-start');setBootProgress(.98,'Preparing artwork textures');const warmEntryArtwork=async({check=()=>{}}={})=>{
    check();timings.artworkTextures=await arena.warmArtworkTextures();check();
    if(arena.pendingEntryImages?.length){
     const total=arena.pendingEntryImages.length;iphoneDiag?.mark('room-images-start',total);
     await arena.prepareEntryImages((done,count)=>{check();setBootProgress(.98+.009*done/Math.max(1,count),`Preparing built-in gallery ${done}/${count}`);});
     check();timings.artworkTextures+=total;arena.prepareRoomArtworks();iphoneDiag?.mark('room-images-ready',renderer.info.memory.textures);
    }
    check();
   };
   if(lowPeak)await recoverBootShaderStage(renderer,warmEntryArtwork,{onWait:()=>{iphoneDiag?.mark('boot-artwork-context-wait');setBootProgress(.98,'Restoring graphics context…');},onRetry:()=>{iphoneDiag?.mark('boot-artwork-context-retry');setBootProgress(.98,'Preparing artwork textures');}});
   else await warmEntryArtwork();
   iphoneDiag?.mark('artwork-warm-done');if(document.hidden){iphoneDiag?.mark('entry-foreground-wait');await waitForEntryForeground();iphoneDiag?.mark('entry-foreground-resumed');}setBootProgress(.99,'Preparing scene shaders');const compileStart=performance.now();iphoneDiag?.mark('scene-compile-start');const prepareBootShaders=async({attempt=0,check=()=>{}}={})=>{
 const foreground=async()=>{check();if(document.hidden){iphoneDiag?.mark('entry-foreground-wait');await waitForEntryForeground();iphoneDiag?.mark('entry-foreground-resumed');}check();};
 const optional=async(code,task,label)=>{await foreground();iphoneDiag?.mark('boot-shader-stage',code,0,attempt);try{await task();}catch(error){check();console.warn(label,error);}check();iphoneDiag?.mark('boot-shader-stage',code,1,attempt);};
 // A lost native generation invalidates already-warmed built-in textures.
 if(attempt){await foreground();iphoneDiag?.mark('boot-shader-restored-images-start');await arena.warmArtworkTextures();check();iphoneDiag?.mark('boot-shader-restored-images-ready');}
 const finishWallArchive=lowPeak?arena.outerCity?.trackWallAttributeUploads():null;
 try{
  await foreground();iphoneDiag?.mark('boot-shader-stage',1,0,attempt);
  if(lowPeak)await vhs.prepareBootWorld(scene,camera,{check,onBatch:(done,total)=>{if(done%96===0)iphoneDiag?.mark('boot-scene-compile-batch',done,total,attempt);}});else await vhs.prepareWorld(scene,camera);
  check();iphoneDiag?.mark('boot-shader-stage',1,1,attempt);
  await optional(2,()=>levelUp.warm(renderer,camera),'Level up shader warmup');
  await foreground();iphoneDiag?.mark('boot-shader-stage',3,0,attempt);await chargePreview.warm(renderer,camera);check();iphoneDiag?.mark('boot-shader-stage',3,1,attempt);
  await optional(4,()=>arena.warmGroundDropPrograms(renderer,camera),'Ground loot shader prewarm incomplete');
  await optional(5,()=>statusVisuals.warmModelTints(renderer,camera,scene,[...arena.islandEnemies.models.values(),arena.characterAsset.scene]),'Elemental filter shader prewarm incomplete');
  await foreground();iphoneDiag?.mark('boot-shader-stage',6,0,attempt);await arena.outerCity?.warmEffects(renderer,camera);check();iphoneDiag?.mark('boot-shader-stage',6,1,attempt);
 }finally{if(finishWallArchive)try{await finishWallArchive(renderer,awaitNativeWarmGpu);}catch(error){console.warn('City vertex archive unavailable',error);}}
 check();await foreground();
 if(lowPeak)await optional(7,()=>arena.outerCity?.archiveSignPixels(renderer,awaitNativeWarmGpu),'City atlas archive unavailable; original pixels retained');
 check();
 };if(lowPeak)await recoverBootShaderStage(renderer,prepareBootShaders,{onWait:()=>{iphoneDiag?.mark('boot-shader-context-wait');setBootProgress(.99,'Restoring graphics context…');},onRetry:()=>{iphoneDiag?.mark('boot-shader-context-retry');setBootProgress(.99,'Preparing scene shaders');}});else await prepareBootShaders();setBootProgress(.995,'Preparing live scene render buffers');const liveStart=performance.now();iphoneDiag?.mark('scene-compile-done');if(document.hidden){iphoneDiag?.mark('entry-foreground-wait');await waitForEntryForeground();iphoneDiag?.mark('entry-foreground-resumed');}if(!lowPeak){iphoneDiag?.mark('vhs-warm-start');await warmPlayableScene();timings.liveRenderWarmMs=performance.now()-liveStart;iphoneDiag?.mark('vhs-warm-done',timings.liveRenderWarmMs);}timings.sceneCompileMs=performance.now()-compileStart;setBootProgress(1,assetLabel);if(galleryReady)await settleEntryGalleryCache(galleryReady,galleryAbort);retry.hidden=true;timings.totalMs=performance.now()-started;ui.setLoading(1,timings.galleryRender?.failed?`100% · Ready · Render unavailable ${timings.galleryRender.failed}`:'100% · Ready');assetsReady=true;ui.ready();iphoneDiag?.mark('entry-ready',timings.totalMs);void initializeGoogleAuth();}
  catch(error){galleryAbort?.abort();iphoneDiag?.mark('boot-failed',error?.name==='RangeError'?1:error?.name==='TypeError'?2:error?.name==='AbortError'?3:error?.name==='OutOfMemoryError'?4:0);console.error(error);ui.setLoading(0,'Loading failed · reload to retry: '+error.message);ui.joinError(error.message);}
}

async function completeFirebaseLogin(firebaseIdToken){
  // The player explicitly requested Google's account chooser on this visit.
  // Preserve the previously proven profile->join flow for existing GM/players.
  // Never auto-join from an old stored Firebase session on page load.
  ui.setFirebaseLoginStatus(false,'Verifying Google account…');
  iphoneDiag?.mark('auth-profile-start',renderer.info.memory.textures,renderer.info.memory.geometries);
  const account=await network.firebaseProfile(firebaseIdToken);
  iphoneDiag?.mark('auth-profile-done',Number(!!account.existing),renderer.info.memory.textures);
  if(joined)return;
  if(account.existing&&account.profile){
    // Re-enable account selection in case joining fails, so the GM or any
    // other existing account can retry rather than remaining locked out.
    ui.setFirebaseLoginStatus(false,'Account verified. Loading your character…');
    ui.emit('join',{
      name:account.profile.name,color:account.profile.color,
      firebaseIdToken,backendUrl:network.base
    });
  }else ui.selectFirebaseAccount(firebaseIdToken);
}
async function initializeGoogleAuth(){
  try{
    network.setBackend(window.TEMPLE_CONFIG.backendUrl);
    iphoneDiag?.mark('auth-config-start');
    const config=await primeGoogleLogin(window.TEMPLE_CONFIG)||await network.firebaseConfig();
    iphoneDiag?.mark('auth-config-done',Number(config.enabled));
    if(!config.enabled){
      ui.setFirebaseLoginStatus(false,window.TEMPLE_CONFIG.preview?'Preview: use guest or the isolated GM key.':'Google sign-in is unavailable: Firebase project settings are missing.');
      return;
    }
    await prepareFirebase(config);
    iphoneDiag?.mark('auth-sdk-ready');
    ui.setFirebaseLoginStatus(true,'Choose an account to continue.');
  }catch(error){
    iphoneDiag?.mark('auth-init-failed');
    console.warn('Firebase Google login setup:',error);
    ui.setFirebaseLoginStatus(false,'Google sign-in initialization failed: '+(error?.message||'Unknown error'));
  }
}
ui.addEventListener('firebase-login',async()=>{
  try{
    // Firebase SDK is preloaded before clicking the button, keeping the popup
    // tied to the original user gesture on iOS Safari.
    // A failed game connection must not open another Google account chooser.
    iphoneDiag?.mark('auth-click',renderer.info.memory.textures,renderer.info.memory.geometries,arena.artworks.size);
    const token=ui.firebaseIdToken||await signInWithGoogle();
    iphoneDiag?.mark('auth-token-ready',renderer.info.memory.textures,renderer.info.memory.geometries);
     ui.confirmGoogleIdentity(token);
     await completeFirebaseLogin(token);
  }catch(error){
    const message=error?.code==='auth/popup-closed-by-user'?'Google sign-in window was closed':
      error?.code==='auth/popup-blocked'?'Allow your browser to open the Google sign-in window':
      error?.message||'Google sign-in failed';
    ui.joinError(message);
    ui.setFirebaseLoginStatus(true,message);
  }
});
bindEntrySettings(ui,network);
let pendingWantedRender=false;
let wantedOcclusionView=null,wantedOcclusionRoots=[],wantedOcclusionOpacity=1;
const wantedOcclusionOriginals=new Map();
function clearWantedOcclusion(){restoreArtworkOcclusion(wantedOcclusionOriginals);wantedOcclusionView=null;wantedOcclusionRoots=[];}
function syncWantedOcclusion(){if(wantedOcclusionView&&controller?.wantedArtworkView!==wantedOcclusionView)clearWantedOcclusion();}
async function navigateArtwork(destination){
 const finite3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
 if(!controller||!finite3(destination?.position)||!finite3(destination?.lookAt)||!Number.isFinite(destination.rotation))throw Error('Artwork navigation unavailable');
 ui.emit('wanted-memory-stage',{stage:'jump-bounds',name:'wanted'});
 const exhibit=arena.artworks.get(destination.id),bounds=new THREE.Box3();
 if(exhibit&&!destination.savedLocation&&exhibit.visible){
  // Box3 traverses descendants itself; do not repeat the entire model matrix walk.
  try{exhibit.updateWorldMatrix(true,false);bounds.setFromObject(exhibit);}catch(error){console.warn('Artwork framing bounds unavailable',error);bounds.makeEmpty();}
 }
 if(bounds.isEmpty()||![...bounds.min.toArray(),...bounds.max.toArray()].every(Number.isFinite)){
  const p=new THREE.Vector3(...destination.lookAt);bounds.set(p.clone().addScalar(-2),p.clone().addScalar(2));
 }
 const farJump=controller.root.position.distanceToSquared(new THREE.Vector3(...destination.position))>900;
 controller.setFollowTarget(null);controller.artworkEditTarget=null;controller.teleport(destination.position);controller.root.rotation.y=destination.rotation;controller.yaw=destination.rotation+Math.PI;controller.pitch=.2;controller.target.copy(controller.root.position);
 controller.frameWantedArtwork(bounds,destination.rotation);controller.updateCamera(1,true);
 clearWantedOcclusion();
 if(exhibit&&!destination.savedLocation&&controller.wantedArtworkView){wantedOcclusionView=controller.wantedArtworkView;wantedOcclusionRoots=artworkOccluders(arena.artworks,destination.id,camera.position,wantedOcclusionView.center);setArtworkOcclusion(wantedOcclusionRoots,wantedOcclusionOpacity,wantedOcclusionOriginals);}
 // Invalidate only obsolete outgoing media; do not tear down and restart
 // videos that are still required at the new camera. No forced GPU flush.
 if(farJump)arena.prepareArtworkNavigationMedia(camera,controller.root,residencyView(camera,appleTouch?75:Infinity));
 ui.emit('wanted-memory-stage',{stage:'jump-camera-ready',name:'wanted'});pendingWantedRender=true;
 // A failed/deferred custom install may have no scene root yet. A deliberate
 // navigation grants it urgent admission through the existing gallery queue,
 // without waiting for a decoder before showing the world.
 if(!exhibit&&!destination.savedLocation&&world?.customArtworks?.some(record=>record.id===destination.id)){
  const requestedView=controller.wantedArtworkView;
  setTimeout(()=>{if(!requestedView||controller?.wantedArtworkView!==requestedView||arena.artworks.has(destination.id))return;
   const records=world?.customArtworks;if(!records?.some(record=>record.id===destination.id))return;
   void arena.loadCustomArtworks(records,network.base,{onlyId:destination.id,layouts:world.artworkLayout,navigationDemand:true}).catch(error=>console.warn('Wanted artwork recovery unavailable',error));
  },0);
 }
 network.motionRefreshPending=false;network.lastCorrectedSequence=network.stateSequence;network.sentStates.clear();network.lastStateAt=0;if(self?.role==='fighter')network.sendState(controller.state());
}
ui.addEventListener('photo-request',()=>{
 if(!joined||!controller?.enabled||ui.photoMode||ui.panelName||artEditor.selected||writer.active||platformDelete.active||wallPainter.active||buildPlacement||artworkWork||artBombUploading||attackHeld||staffChannel||chargeRequest||artworkThrow.started!==null)return ui.toast('Finish the current action before entering Photo Mode.');
 gun.end();ui.setPhotoMode(true);
});
addEventListener('gm-mobile-preview-beforechange',event=>{
 if(artEditor.dirty||artEditor.saving||platformDelete.saving||artworkWork||artBombUploading||buildPlacement||wallPainter.active||writer.active){event.preventDefault();ui.toast('Finish or cancel the current operation before switching mobile preview.');return;}
 if(artEditor.selected)artEditor.close();if(platformDelete.active)platformDelete.cancel();
});
const playerSocial=bindPlayerSocial({canvas,camera,roots,arena,ui,network,previewMarkup,hydrateItemPreviews,canPick:()=>joined&&!ui.photoMode&&!ui.panelName&&!artEditor.mode&&!artEditor.dirty&&!writer.active&&!platformDelete.active&&!wallPainter.active&&!buildPlacement&&!gun.mode});
const artworkComments=bindArtworkComments({canvas,camera,arena,ui,network,canPick:()=>joined&&!ui.photoMode&&!ui.panelName&&!gmEditingEnabled(self?.profile)&&!artEditor.mode&&!writer.active&&!platformDelete.active&&!wallPainter.active&&!buildPlacement&&!gun.mode});
bindGmBossRewards(ui,network);
bindWantedList(ui,network,navigateArtwork,(action,data)=>sendAction(action,data,{throwOnError:true}));
bindCollect(ui,network,arena);
const starterWindow=bindStarterWeaponWindow({world:()=>world,choose:id=>sendAction('choose-starter',{itemId:id},{throwOnError:true}),lock:pending=>{if(controller)controller.setEnabled(!pending&&!ui.panelName&&!ui.paperEditorActive&&!wasDead&&!artEditor.mode&&!writer.active&&!platformDelete.active);}});
const bossSpotlight=bindBossSpotlight({ui,network,world:()=>world,
 ready:()=>joined&&roomSceneReady&&!!self,
 canOpen:()=>!world?.profile?.starterChoicePending&&!document.getElementById('starter-weapon-dialog').open&&document.getElementById('entry-drawing-guide')?.hidden===true&&!ui.photoMode&&!ui.panelName&&document.getElementById('guard-learning-notice')?.hidden!==false&&!wasDead&&!artEditor.mode&&!writer.active&&!platformDelete.active&&!wallPainter.active&&!buildPlacement&&!gun.mode&&!attackHeld,
 lock:pending=>{if(controller)controller.setEnabled(joined&&roomSceneReady&&!pending&&!wasDead&&!world?.profile?.starterChoicePending&&!ui.panelName&&!ui.paperEditorActive&&!artEditor.mode&&!writer.active&&!platformDelete.active);}});
const entryDrawingGuide=bindEntryDrawingGuide({profile:()=>world?.profile,active:()=>joined&&roomSceneReady&&self?.role==='fighter'&&!world?.profile?.starterChoicePending&&!document.getElementById('starter-weapon-dialog').open,
 send:kind=>sendAction('entry-drawing-guide',{kind},{silent:true}),settings:()=>world?.entrySettings?.drawingGuide,onDismiss:()=>bossSpotlight.sync()});
const guardSkillNotice=bindGuardSkillNotice({profile:()=>world?.profile,active:()=>joined&&roomSceneReady&&self?.role==='fighter'&&document.getElementById('entry-drawing-guide')?.hidden===true&&!world?.profile?.starterChoicePending&&!bossSpotlight.isOpen()});

ui.addEventListener('join',async event=>{
   if(event.detail?.mode==='guest'&&ui.googleAuthenticated)
     return ui.joinError('Google account already selected. Enter with Google instead.');
   if(joined||ui.joining)return;
   if(!assetsReady)return ui.joinError('Temple assets are still loading');iphoneDiag?.mark('join-start');audio.unlock(false);ui.joinBusy(true);try{network.setBackend(event.detail.backendUrl);
    if(event.detail.firebaseIdToken)ui.setFirebaseLoginStatus(false,'Account verified. Connecting to room…');
    const data=await network.join(event.detail);iphoneDiag?.mark('room-data',data.world?.customArtworks?.length||0,data.world?.plants?.length||0);registerCustomWings(data.world?.customWings);arena.world=data.world;self=data.self;world=data.world;players=data.players||[];lastAppliedRespawnAt=Number(world.profile?.lastRespawnAt)||0;wasDead=false;
    iphoneDiag?.mark('room-install-start');joined=true;lastHealVisualAt=0;ui.self=data.self;createLocalPlayer(data);iphoneDiag?.mark('room-local-player',renderer.info.memory.textures,renderer.info.memory.geometries);syncPlayers();iphoneDiag?.mark('room-players-ready',players.length,renderer.info.memory.textures);syncWorld();iphoneDiag?.mark('room-world-ready',renderer.info.memory.textures,renderer.info.memory.geometries);
    if(self?.role==='fighter'&&!network.spawnConfirmed)network.sendState(controller.state());
    if(event.detail.firebaseIdToken)ui.setFirebaseLoginStatus(false,'Account verified. Preparing room…');
    iphoneDiag?.mark('room-vhs-start');try{await arena.adventure.prepareEntryPlants(camera);arena.prepareRoomArtworks();entryWarmFence=await warmPlayableScene();iphoneDiag?.mark('room-prepared-attach');await arena.attachPreparedGallery(world.customArtworks,network.base,world.artworkLayout);}catch(error){iphoneDiag?.mark('room-vhs-failed');console.warn('Room shader preparation incomplete',error);}
    if(renderer.getContext().isContextLost())throw Error('Graphics context lost during room preparation; reload to recover');
    // Apply the newest queued authoritative world before exposing the entry.
    if(queuedWorld){const pending=queuedWorld;queuedWorld=null;acceptWorldView(pending);}
    iphoneDiag?.mark('room-render-ready',renderer.info.memory.textures,renderer.info.memory.geometries);ui.enter({...data,self,world,players});roomSceneReady=true;starterWindow.sync();entryDrawingGuide.sync();bossSpotlight.sync();guardSkillNotice.sync();network.sendAmbientReady();iphoneDiag?.mark('room-entered');stopWantedFrame(document.querySelector('#entry .temple-entry-card'));audio.startMusic();
    if(!entryWarmFence)startEntryGallery();
    void resumeWingCheckout(network,ui);
    // Chat starts empty on every login; only post-login realtime messages appear.
    }
  catch(error){
   if(!roomSceneReady){
    // joined is provisional until UI entry succeeds: socket callbacks need it
    // during room setup, but failure must not lock out the next attempt.
    joined=false;roomSceneReady=false;entryDrawingGuide.sync();bossSpotlight.sync();guardSkillNotice.hide();entryWarmFence=null;gmCursor.reset();
    if(network.token||network.socket){network.close();network.token='';network.joinData=null;}
    controller?.dispose();controller=null;
    clearAmbientPlayers();
    for(const root of new Set([...roots.values(),...(localRoot?[localRoot]:[])])){statusVisuals.clear(root);arena.removePlayer(root);}
    roots.clear();remoteTargets.clear();localRoot=null;self=null;world=null;players=[];queuedWorld=null;lastSyncedWorld=null;
    arena.world=null;arena.syncedWorld=null;arena.players=[];ui.self=null;ui.world=null;ui.players=[];ui.entry.hidden=false;ui.hud.hidden=true;
    if(event.detail.firebaseIdToken)ui.confirmGoogleIdentity(event.detail.firebaseIdToken);
   }
   ui.joinError(error.message);
  }
  finally{if(!roomSceneReady)iphoneDiag?.mark('join-failed');}
});

// The socket keeps its own authoritative patch baseline. Canonical identities
// are presentation-only, and weak aliases avoid rescanning the same immutable
// wire object after a full HTTP response interleaves with socket patches.
const worldSceneAliases=new WeakMap();
const mergePresentedWings=createPresentedWingMerger();
function acceptWorldView(next,httpSnapshot=false){
 if(!next||!joined)return false;
 network.notePresentedWorld(next);
 const existing=world?.customWings||[];
 const wings=mergePresentedWings(existing,Array.isArray(next.customWings)?next.customWings:[]);
 if(world&&Number.isFinite(world.revision)&&Number.isFinite(next.revision)&&next.revision<=world.revision){
  if(wings!==existing){registerCustomWings(wings);world={...world,customWings:wings};syncWorld();if(ui.panelName==='bag')ui.renderPanel();}
  return false;
 }
 if(wings!==existing)registerCustomWings(wings);next=reuseHttpSceneFields(world,next,worldSceneAliases);world={...next,customWings:wings};syncWorld();return true;
}
network.addEventListener('welcome',event=>{if(!joined)return;const data=event.detail;self={...self,...data.self};players=data.players;syncPlayers();acceptWorldView(data.world);});
// Coalesce high-frequency Worker snapshots: a busy attack can deliver many
// world packets between animation frames. Only the freshest revision needs a
// heavyweight UI/scene sync; the socket keeps receiving without blocking input.
let queuedWorld=null;
network.addEventListener('world',event=>{
 const next=event.detail;
 if(!next)return;
 if(!queuedWorld||!Number.isFinite(queuedWorld.revision)||
  !Number.isFinite(next.revision)||next.revision>=queuedWorld.revision)
  queuedWorld=next;
});
network.addEventListener('wing-catalog',event=>{
 if(!joined)return;
 const incoming=Array.isArray(event.detail?.wings)?event.detail.wings:[];
 const existing=world?.customWings||[];
 const wings=mergeWingCatalog(existing,incoming);
 if(queuedWorld){
  const queuedWings=queuedWorld.customWings||[];
  const merged=mergeWingCatalog(queuedWings,wings);
  if(merged!==queuedWings)queuedWorld={...queuedWorld,customWings:merged};
 }
 // A replayed catalog is not a scene mutation. Retain all existing
 // registered item identities and skip the full world/HUD sync.
 if(wings===existing)return;
 registerCustomWings(wings);
 if(world){world={...world,customWings:wings};syncWorld();
  if(['wing-manage','bag'].includes(ui.panelName)||ui.panelName==='shop'&&ui.shopTab==='artist')ui.renderPanel();}
});
network.addEventListener('wanted-settings',event=>{if(joined)syncWantedButton(event.detail,network.base);});
network.addEventListener('players',event=>{if(!joined)return;players=event.detail;syncPlayers();});
network.addEventListener('ambient-npcs',event=>{if(!joined||!roomSceneReady)return;const list=event.detail;if(!Array.isArray(list)||list.length>10)return;syncAmbientPlayers(list.filter(p=>p?.npc===true&&ambientKey(p.key)&&Array.isArray(p.state?.position)&&p.state.position.length===3&&p.state.position.every(Number.isFinite)&&p.profile?.equipment));});
network.addEventListener('state',event=>{const data=event.detail;if(!joined||data.key===self?.key)return;
 // Spectators have no rendered avatar or remote target. Their state packets
 // must not trigger a full rebuild of fighter equipment and the HUD roster.
 let target=remoteTargets.get(data.key);
 if(!target&&players.some(p=>p.key===data.key&&p.role==='fighter')){syncPlayers();target=remoteTargets.get(data.key);}
 if(target){target.position.fromArray(data.state.position);target.rotation=data.state.rotation;target.animation=data.state.animation;}
});
network.addEventListener('chat',event=>{if(!joined)return;ui.addChat(event.detail);showPlayerSpeech(event.detail);});
network.addEventListener('chat-reset',()=>{ui.clearChat();for(const entry of speechBubbles.values())entry.element.remove();speechBubbles.clear();});
network.addEventListener('artwork-throw',event=>showThrowPulse(event.detail));
network.addEventListener('artwork-impact',event=>artworkThrow.impact(event.detail,{live:true}));
network.addEventListener('attack',event=>showAttack(event.detail));
// Authoritative damage events bypass the heavyweight/coalesced world snapshot.
const combatVitals=new Map();
function combatVital(key,base){const fast=combatVitals.get(key);return fast&&fast.revision>(world?.revision??-1)?fast:base;}
function showFastLocalHealth(){
 const fast=combatVital(self?.key,null);if(!fast)return;
 const hp=document.getElementById('hp'),label=document.getElementById('hp-label');
 if(hp&&label){const max=fast.maxHp||100,value=fast.hp||0,text=Math.ceil(value)+'/'+fast.maxHp;if(hp.max!==max)hp.max=max;if(hp.value!==value)hp.value=value;if(label.textContent!==text)label.textContent=text;}
}
function receiveCombatDamage(packet){
 if(!joined||!packet)return;const events=packet.events||[];damageNumbers.receive(events,Date.now(),visibleDamageEvent);damageNumbers.update(camera,viewWidth(),viewHeight());
 for(const value of packet.vitals||[]){
  if(!Number.isFinite(packet.revision)||packet.revision<=(world?.revision??-1)||packet.revision<(combatVitals.get(value.key)?.revision??-1))continue;
  combatVitals.set(value.key,{...value,revision:packet.revision});
  if(ambientKey(value.key)){const record=ambientRecords.get(value.key);if(record){const old=record.player.profile;record.player.profile={...old,hp:value.hp,maxHp:value.maxHp,hitReaction:value.hitReaction||old.hitReaction,...(Number.isFinite(value.deadUntil)?{deadUntil:value.deadUntil}:{})};record.dirty=true;ui.setAmbientPlayers(ambientPlayers);}continue;}
  if(value.player){const root=roots.get(value.key);if(root){if(root!==localRoot)setHealthBar(root,value.hp,value.maxHp);if(Number.isFinite(value.deadUntil))root.userData.deadUntil=value.deadUntil;applyShieldHit(root,value);applyHitReaction(root,value);}}
  else if(arena.monster&&world?.monster?.id===value.key){setHealthBar(arena.monster,value.hp,value.maxHp,ENEMY_HEIGHT+.65);markMonsterVitalFlash(arena.monster,value.key,events,performance.now(),world?.guardHealFlashColor);}
  else for(const {root,state} of arena.islandEnemies.extraLive)if(state?.id===value.key){setHealthBar(root,value.hp,value.maxHp,(state.bodyHeight||ENEMY_HEIGHT)+.65);markMonsterVitalFlash(root,value.key,events,performance.now(),world?.guardHealFlashColor);}
 }
 showFastLocalHealth();
}
network.addEventListener('combat-damage',event=>receiveCombatDamage(event.detail));
network.addEventListener('channel-stop',event=>{
 const owner=event.detail.owner,root=attackRoot(owner);
 if(ambientKey(owner)||(!root&&owner?.startsWith?.('paper:')))arena.presentation.vfx.stopChannel(root,owner);
 else if(root)arena.presentation.vfx.stopChannel(root);
 if(root)root.userData.staffCastingUntil=0;
});
network.addEventListener('structure-destroyed',event=>arena.applyStructureEvents([],[event.detail]));
network.addEventListener('structure-hit',event=>arena.applyStructureEvents([event.detail],[]));
network.addEventListener('structure-events',event=>arena.applyStructureEvents(event.detail.hits,event.detail.broken));
network.addEventListener('state-ack',event=>{
 const ack=event.detail||{};
 if(!controller||ack.seq!==network.lastAcceptedSequence||ack.seq<=network.lastCorrectedSequence)return;
 if(controller&&ack.seq===network.lastAcceptedSequence&&!network.spawnConfirmed){
  network.spawnConfirmed=true;
  if(!ui.panelName&&!ui.paperEditorActive&&!artEditor.mode&&!writer.active&&!platformDelete.active&&!wasDead)controller.setEnabled(true);
 }
 // WRITE owns local cinematic motion. Its server pose is evaluated at a
 // different instant; treating the difference as a walking correction
 // double-applies the scripted travel (including after landing).
 if(ack.authority?.kind==='write')return;
 if(controller&&ack.authority?.kind==='immobilized'){
  const until=performance.now()+Math.max(0,ack.authority.until-ack.serverTime);
  controller.authorityHoldUntil=until;
 }else if(controller)controller.authorityHoldUntil=0;
 // Stun, root and server-scripted movement legitimately override prediction;
 // ordinary 3-decimal state rounding is below the correction threshold.
 if(!ack.corrected){network.motionRefreshPending=false;return;}
 if(!controller||!Array.isArray(ack.position)||
    ack.seq!==network.lastAcceptedSequence||ack.seq<=network.lastCorrectedSequence)return;
 const position=controller.root.position;
 const immobilized=ack.authority?.kind==='immobilized'||controller.status?.freeze||controller.status?.root||controller.vortexSpin;
 if(!immobilized&&needsFreshMotionSample(ack.seq,network.stateSequence,ack.submitted,position.toArray(),network.motionRefreshPending)){
  network.noteMotionError({kind:'refresh-stale-ack',seq:ack.seq,serverTime:ack.serverTime});network.refreshMotionSample();return;
 }
 network.motionRefreshPending=false;
 const recovered=!immobilized&&Array.isArray(ack.submitted)?
  rebaseRejectedPose(ack.position,ack.submitted,position.toArray(),
   (x,z,y)=>arena.blocked(x,z,y)):null;
 const corrected=recovered||ack.position;
 if(position.distanceToSquared(new THREE.Vector3(...corrected))>.36){
  network.noteMotionError({kind:'applied-ack',source:ack.authority?.kind||'correction',seq:ack.seq,serverTime:ack.serverTime,before:position.toArray(),submitted:ack.submitted,authoritative:ack.position,after:corrected});
  // Keep motion simulated after this ACK; do not rewind the newest frame.
  if(immobilized||!recovered)controller.teleport(corrected);
  else controller.root.position.fromArray(corrected);
 }
 network.lastCorrectedSequence=Math.max(network.lastCorrectedSequence,ack.seq||0);
});
network.addEventListener('state-rejected',event=>{
 const rejection=event.detail||{},seq=Number(rejection.seq)||0;
 if(shouldIgnoreRejection(seq,network.lastAcceptedSequence,network.lastCorrectedSequence))return;
 if(rejection.state?.position&&controller){
  const accepted=rejection.state.position,sent=network.sentStates.get(seq);
  const current=controller.root.position;
  if(network.spawnConfirmed&&!controller.status.freeze&&!controller.status.root&&!controller.vortexSpin&&
     ['Movement rejected','Invalid position','Spawn position rejected'].includes(rejection.error)&&
     needsFreshMotionSample(seq,network.stateSequence,sent?.position,current.toArray(),network.motionRefreshPending)){
   network.noteMotionError({kind:'refresh-stale-rejection',source:rejection.error,seq,serverTime:rejection.serverTime});network.refreshMotionSample();return;
  }
  network.motionRefreshPending=false;
  // Root cause of repeated step-back: a delayed speed-budget rejection was
  // treated as a new teleport even while the client had a valid newer
  // position. Do NOT discard several subsequent walking frames for this
  // transient case. Building collisions and invalid teleports still enforce
  // the authoritative location.
  if(sent&&!controller.status.freeze&&!controller.status.root&&!controller.vortexSpin&&
     keepPredictedMoveOnLatencyReject(rejection.error,accepted,sent.position,
      current.toArray(),(x,z,y)=>arena.blocked(x,z,y),{
       sampleAgeMs:performance.now()-sent.sentAt,
       authorityAgeMs:performance.now()-(network.lastAuthorityAt||sent.sentAt)
      })){
    network.lastCorrectedSequence=Math.max(network.lastCorrectedSequence,seq);
    network.lastStateAt=0;
    return;
  }
  const recovered=sent&&rejection.error!=='Invalid position'&&rejection.error!=='3D paint collision'?
   rebaseRejectedPose(accepted,sent.position,current.toArray(),(x,z,y)=>arena.blocked(x,z,y)):
   accepted;
  const corrected=recovered||accepted;
  const dx=current.x-corrected[0],dy=current.y-corrected[1],dz=current.z-corrected[2];
  // A correction is authoritative, but movement applied after the rejected
  // sample must not be wiped away by a delayed reply.
  if(dx*dx+dy*dy+dz*dz>.36||rejection.error==='3D paint collision'){
   network.noteMotionError({kind:'applied-rejection',source:rejection.error,seq,serverTime:rejection.serverTime,before:current.toArray(),submitted:sent?.position,authoritative:accepted,after:corrected});
   // Predicted step replay is not a teleport: do not erase walk speed,
   // airborne velocity or knockback each time the server responds.
   // A true invalid teleport or blocked replay still needs a hard reset.
   if(!sent||rejection.error==='Invalid position'||(corrected===accepted))
    controller.teleport(corrected);
   else controller.root.position.fromArray(corrected);
   controller.grounded=Math.abs(corrected[1]-arena.groundHeight(
    corrected[0],corrected[2],corrected[1]))<.5;
  }
  network.lastCorrectedSequence=Math.max(network.lastCorrectedSequence,seq);
  network.lastStateAt=0;
 }
 if(rejection.error!=='Movement rejected'&&performance.now()-toastErrorAt>1200){
  toastErrorAt=performance.now();ui.toast(rejection.error||'STATE REJECTED');
 }
});
network.addEventListener('gm-kicked',()=>window.location.reload());
network.addEventListener('session-renewal',()=>window.location.reload());
network.addEventListener('connection',event=>{if(event.detail.connected&&joined&&roomSceneReady)network.sendAmbientReady();if(!event.detail.connected&&(ambientPlayers.length||ambientRoots.size))clearAmbientPlayers();if(event.detail.connected&&joined&&!roomSceneReady&&self?.role==='fighter'&&controller&&!network.spawnConfirmed)network.sendState(controller.state());if(joined)ui.toast(event.detail.connected?'REALTIME CONNECTED':'RECONNECTING…');});

ui.addEventListener('attack',()=>performAttack());
ui.addEventListener('gun-fire',()=>{if(gun.mode)void performAttack(0);});
ui.addEventListener('create-platform',event=>sendAction('create-platform',event.detail));
ui.addEventListener('gm-platform-tool',event=>{
 if(!gmEditingEnabled(self?.profile))return;
 platformDelete.begin(event.detail.mode,event.detail.kind);
});
ui.addEventListener('gm-artwork-select',async event=>{
 if(!gmEditingEnabled(self?.profile)||!controller)return;
 const {id,repair}=event.detail;
 if(artEditor.dirty)return ui.toast('Save or cancel the current artwork edit first');
 if(repair){
  const position=controller.buildPosition(4);
  if(!position)return ui.toast('Could not locate a position in front of GM');
  position[1]=Math.max(0,position[1])+1.5;
  const result=await sendAction('repair-artwork',{platformId:id,position});
  if(!result)return;
 }
 ui.closePanel();
 let root=arena.artworks.get(id);
 if(!root){
  try{await arena.loadCustomArtworks(world?.customArtworks||[],network.base,{onlyId:id});}catch(error){ui.toast(error.message);return;}
  root=arena.artworks.get(id);
 }
 if(!root)return ui.toast('Artwork model not loaded: '+id);
 artEditor.select(root);
});
ui.addEventListener('own-artwork-delete',async event=>{const {id,button}=event.detail;try{if(!(world?.customArtworks||[]).some(a=>a.id===id&&a.owner===self?.key))return;const result=await sendAction('delete-own-artwork',{id});if(result?.removedArtworks&&ui.panelName==='build'&&ui.buildTab==='manage')ui.renderPanel();}finally{if(button?.isConnected)button.disabled=false;}});
ui.addEventListener('own-artwork-select',async event=>{
 if(self?.role!=='fighter'||!controller)return ui.toast('JOIN AS A FIGHTER TO EDIT');
 if(artworkWork||artBombUploading||buildPlacement)return ui.toast('Finish the current artwork operation first');
 const id=event.detail.id;if(!(world?.customArtworks||[]).some(a=>a.id===id&&a.owner===self.key))return;
 if(artEditor.dirty)return ui.toast('Save or cancel the current artwork edit first');
 if(artEditor.selected)artEditor.close();
 let work;
 try{
  const result=await beginArtworkWork('edit',id);work=artworkWork;
  await navigateArtwork(result.destination);
  let root=arena.artworks.get(id);
  if(!root){await arena.loadCustomArtworks(world.customArtworks,network.base,{onlyId:id});root=arena.artworks.get(id);}
  if(artworkWork!==work)throw Error('Artwork operation cancelled');
  if(!root)throw Error('Artwork not loaded');
  ui.closePanel();artEditor.select(root);
  if(artEditor.selected!==root)throw Error('Artwork is unavailable for editing');
 }catch(error){if(work)endArtworkWork(work);ui.toast(error.message);}
});
ui.addEventListener('art-bomb-resize',event=>sendAction('resize-art-bomb',event.detail));

ui.addEventListener('art-bomb-appearance-preview',event=>{
 const {id,appearance}=event.detail;
 const record=(world?.customArtworks||[]).find(a=>a.id===id&&a.bomb&&a.owner===self?.key);
 if(!record)return; // Other players' labels are never previewed or overridden.
 const root=arena.artworks.get(id);if(!root)return;
 root.userData.previewAppearance={...appearance};
 applyArtworkAppearance(root,world?.artworkLayout?.[id]?.appearance);
});
ui.addEventListener('apply-my-label-style',async event=>{
 const result=await sendAction('apply-my-artwork-label-style',event.detail);
 if(!result?.updatedCount)return;
 for(const form of ui.content.querySelectorAll('[data-form="art-bomb-appearance"]')){
  const id=form.querySelector('[name="id"]')?.value;
  const revision=result.revisions?.[id];
  if(Number.isFinite(revision))form.querySelector('[name="revision"]').value=String(revision);
 }
 ui.toast('Label style applied to '+result.updatedCount+' of your artworks');
});
ui.addEventListener('panel',event=>{
 if(event.detail?.open)return;
 // A dismissed player editor must roll back only its local unsaved previews.
 // Authoritatively saved colour is restored by the latest room snapshot.
 for(const root of arena.artworks.values()){
  if(root.userData.previewAppearance){
   delete root.userData.previewAppearance;
   applyArtworkAppearance(root,world?.artworkLayout?.[root.userData.platformId]?.appearance);
  }
 }
});

ui.addEventListener('art-bomb-appearance',async event=>{
 const formNode=Array.from(ui.content.querySelectorAll('[data-form="art-bomb-appearance"]')).find(f=>f.querySelector('[name="id"]')?.value===event.detail.id);
 const button=formNode?.querySelector('button[type="submit"]');
 if(button?.disabled)return;
 if(button)button.disabled=true;
 const feedback=actionFeedback(button);
 const saved=await sendAction('update-art-bomb-appearance',event.detail);
 if(button)button.disabled=false;
 feedback(!!saved?.artworkLayout);
 if(!saved?.artworkLayout)return;
 // The BUILD form stays open after a successful colour save; refresh its
 // authoritative revision for additional edits without forcing a panel
 // re-render or discarding the user's currently chosen colour.
 for(const form of ui.content.querySelectorAll('[data-form="art-bomb-appearance"]')){
  if(form.querySelector('[name="id"]')?.value!==event.detail.id)continue;
  const revision=form.querySelector('[name="revision"]');
  if(revision)revision.value=String(saved.artworkLayout.revision);
 }
});
ui.addEventListener('art-bomb-upload',async event=>{
 if(self?.role!=='fighter')return ui.toast('JOIN AS A FIGHTER TO PLACE ARTWORK');
 if(artBombUploading||artworkWork||buildPlacement)return;
 if(!ui.world?.profile?.wanted?.name)return ui.toast('Register in the Wanted List before uploading artwork.');
 const {files,size,title,author,labelBackground,audioEnabled}=event.detail;
 if(!title?.trim())return ui.toast('Enter an artwork title');
 if(!Number.isFinite(size)||size<1||size>ARTWORK_MAX_SCALE)return ui.toast(`Artwork size must be 1–${ARTWORK_MAX_SCALE}×`);
 artBombUploading=true;
 const button=ui.content.querySelector('[data-form="art-bomb-upload"] button[type="submit"]');
 if(button)button.disabled=true;
 const progress=createArtworkUploadProgress(document.documentElement.lang);
 try{
  await beginArtworkWork('upload');
  const work=artworkWork;
  const upload={...await uploadArtwork(network,files,{maxBytes:8*1024*1024,onProgress:progress.update}),title:title.trim().slice(0,100),author:String(author||'').slice(0,100),labelBackground,audioEnabled:audioEnabled===true};
  if(artworkWork!==work||work.until<=Date.now())throw Error('Artwork editing session expired');
  ui.closePanel();
  startBuildPlacement({...upload,size,previewFile:files.find(f=>f.type.startsWith('image/'))||null});
  arena.setBuildPreview('art-bomb',controller.buildPosition(3.2,true),controller.root.rotation.y,true,size,files.find(f=>f.type.startsWith('image/'))||null);
  arena.previewUploadedArtwork({...upload,size},network.base).catch(error=>ui.toast('Could not load preview: '+error.message));
  ui.toast('Upload saved · Move to position the artwork, then press PLACE');
 }catch(error){ui.toast(error.message);}
 finally{progress.close();artBombUploading=false;if(!buildPlacement&&artworkWork?.mode==='upload')endArtworkWork();if(button)button.disabled=false;}
});
ui.addEventListener('upload-artwork',async event=>{if(!gmEditingEnabled(self?.profile)||artBombUploading||buildPlacement?.publishing)return;if(insideArtworkNoPlacementZone(controller?.buildPosition(4)))return showCentralArtworkNotice();artBombUploading=true;const button=ui.content.querySelector('[data-upload-submit]');if(button)button.disabled=true;const progress=createArtworkUploadProgress(document.documentElement.lang);try{const upload={...await uploadArtwork(network,event.detail.files,{maxBytes:32*1024*1024,onProgress:progress.update}),title:event.detail.title.trim().slice(0,100),author:String(event.detail.author||'').slice(0,100),audioEnabled:event.detail.audioEnabled===true},position=controller.buildPosition(4);position[1]+=2;progress.update({stage:'publish'});const result=await sendAction('add-artwork',{artwork:{...upload,position,appearance:{labelBackground:event.detail.labelBackground||'#000000'}}});if(!result)throw Error('Artwork was not published. Retry after checking the connection.');await arena.loadCustomArtworks(world.customArtworks,network.base,{onlyId:result.artwork.id});ui.closePanel();artEditor.select(arena.artworks.get(result.artwork.id));ui.toast('Artwork published · Adjust position and appearance');}catch(error){ui.toast(error.message);const status=ui.content.querySelector('[data-upload-status]');if(status)status.textContent=error.message;}finally{progress.close();artBombUploading=false;if(button)button.disabled=false;}});
ui.addEventListener('use-item',event=>{const item=itemById(event.detail);if(item&&controller)ui.toast('Use this material in BAG → FUSION');});
ui.addEventListener('original-action',event=>sendAction(event.detail.action,event.detail));
// Safari's AudioContext must be resumed during the trusted jump touch gesture.
ui.addEventListener('jump',()=>{audio.unlock();controller?.jump();});
const pendingQuickUses=new Set();
ui.addEventListener('quick-use',event=>{
 const slot=event.detail?.slot;
 if(!Number.isInteger(slot)||slot<0||slot>2||pendingQuickUses.has(slot))return;
 if(!joined||self?.role!=='fighter'||!controller?.enabled||ui.panelName||document.body.classList.contains('chat-typing')||Date.now()<restorativeCooldown(world?.profile,itemById(world?.profile?.quickSlots?.[slot])))return;
 pendingQuickUses.add(slot);
 void sendAction('use-consumable',{slot}).finally(()=>pendingQuickUses.delete(slot));
});
// On-screen A/Q is the sole interaction/throw control on desktop and mobile.
// For firearms A ONLY switches
// camera: standard > shoulder > sniper scope > standard; canvas tap fires.
ui.addEventListener('attack-start',event=>{
 if(artEditor.mode==='replace'){void artEditor.confirmReplace();return;}
 if(artEditor.confirmingReplace)return;
 if(iphoneDiag)iphoneDiag.rare('attack-input',renderer.info.memory.textures,renderer.info.memory.geometries);
 if(wallPainter.active||!controller?.enabled||self?.role!=='fighter')return;
 if((coarse||gmMobilePreviewActive())&&buildPlacement){confirmBuildPlacement();return;}
 if(world?.profile?.focusMode===true||ui.focusModePending){ui.toast('Combat is disabled in Focus mode');return;}
 // A held artwork overrides the currently equipped firearm/camera mode.
 // Query the live world as holdingArt can lag behind a pickup response.
 const carryingArtwork=Object.values(world?.artworks||{}).some(art=>art.holder===self.key);
 // A previous sale/throw may have removed ownership while a charge preview
 // lingered. Do not let that stale preview block pickup of a respawned work.
 if(!carryingArtwork&&artworkThrow.started!==null)artworkThrow.cancel();
 if(carryingArtwork){
  clearChargeDelay();pendingAInteraction=null;attackHeld=false;
  attackHoldStarted=null;chargeStarted=null;chargeRequest=null;
  artworkThrow.begin();return;
 }
 if(attackHeld||staffChannel)return;
 const weapon=currentTunedWeapon();
 // Black Cat uses A/Q solely to toggle the scope (or interact with nearby items).
 pendingAInteraction=null;normalOnPress=false;
 if(!artworkThrow.started){
   const nearbyArt=arena.nearest(controller.root.position.toArray());
  if(nearbyArt?.type==='artwork')
   pendingAInteraction=nearbyArt;
 }
 attackHeld=true;
 lastWarnedCast=null;
 attackHoldStarted=performance.now();
 chargeStarted=null;chargeRequest=null;nextChargeRetryAt=0;
 clearChargeDelay();
 if(weapon?.id!=='black-cat')chargeDelayTimer=setTimeout(()=>{chargeDelayTimer=null;startHeldCharge();},STAFF_TAP_MAX_MS);
 // Fire on press; artwork interaction and camera-only controls are unchanged.
 if(!pendingAInteraction&&!weapon?.firstPerson&&weapon?.id!=='black-cat'){
  normalOnPress=true;void performAttack(0);
 }
 if(isChannelStaff(weapon)&&localRoot)localRoot.userData.staffCastingUntil=attackHoldStarted+1800;
});
ui.addEventListener('attack-release',async()=>{
 // This check must precede gun handling. The initial SMG previously left
 // artwork charging forever because the firearm early return skipped release.
 if(artworkThrow.started!==null){
  gun.held=false;attackHeld=false;clearChargeDelay();pendingAInteraction=null;
  chargeStarted=null;attackHoldStarted=null;chargeRequest=null;
  return artworkThrow.release();
 }
 gun.held=false;attackHeld=false;clearChargeDelay();
 const tapInteraction=pendingAInteraction;pendingAInteraction=null;
 if(staffChannel){
  const pending=staffChannelPromise,acknowledged=staffChannel.ready;
  staffChannel=null;++staffChannelSerial;
  arena.presentation.vfx.stopChannel(localRoot);localRoot.userData.staffCastingUntil=0;
  chargeStarted=null;attackHoldStarted=null;chargeRequest=null;
  void requestStaffChannelStop(acknowledged,pending,()=>sendAction('attack',{phase:'channel-stop'}));
  return;
 }
 if(attackHoldStarted===null)return;
 const weapon=currentTunedWeapon()||itemById('clam');
 const heldMs=performance.now()-attackHoldStarted;
 const pressedNormal=normalOnPress;normalOnPress=false;
 const charge=pressedNormal?(chargeStarted===null?0:Math.min(1,(performance.now()-chargeStarted)/(weapon?.chargeMs||1500))):chargeProgress(heldMs,weapon?.chargeMs||1500);
 const releaseAim=controller&&localRoot?captureReleasedCast(weapon,charge):null;
 lastWarnedCast=null;

 attackHoldStarted=null;chargeStarted=null;
 const pending=chargeRequest;chargeRequest=null;
 if(heldMs<STAFF_TAP_MAX_MS&&tapInteraction){
  performInteract(tapInteraction);return;
 }
 // Outside the scope Black Cat A/Q only changes cameras, even on long holds.
 // Fused weapons cannot turn this camera input into an ordinary or ultimate hit.
 if(weapon?.id==='goldfish'){
  if(gun.mode===1){gun.cycle();return;} // scoped A remains camera-only
  if(heldMs<STAFF_TAP_MAX_MS){gun.cycle();return;}
  if(charge>=1)await performAttack(1,null,releaseAim,{},pending); // original full-size red fish
  else void sendAction('attack',{phase:'channel-stop'}); // clear interrupted charge
  return;
 }
 if(weapon?.id==='black-cat'){if(heldMs<STAFF_TAP_MAX_MS)gun.cycle();return;}
 if(weapon?.firstPerson&&heldMs<STAFF_TAP_MAX_MS){gun.cycle();return;}
 if(pressedNormal){
  if(autoChargeBusy)return;
  if(charge<1){if(pending)void requestStaffChannelStop(false,pending,()=>sendAction('attack',{phase:'channel-stop'}));if(localRoot)localRoot.userData.staffCastingUntil=0;return;}
  if(world?.profile?.equipment?.weapon!==weapon.id)return;
  if(!isChannelStaff(weapon)||weapon.family==='ice')await performAttack(1,null,releaseAim,{},pending);
  else void sendAction('attack',{phase:'channel-stop'});
  return;
 }
 if(heldMs>=STAFF_TAP_MAX_MS&&charge<1&&pending&&!(await pending)?.charging)return;
 if(isChannelStaff(weapon)){
  if(isStaffTap(weapon,heldMs)){
   if(localRoot)localRoot.userData.staffCastingUntil=Infinity;
   if(world?.profile?.equipment?.weapon===weapon.id)await performAttack(0,null,releaseAim);
   if(localRoot)localRoot.userData.staffCastingUntil=performance.now()+200;
  }else if(weapon.family==='ice'&&charge>=1){
   // A charged frost staff is a RELEASE cast. Never start a continuous
   // channel or abort its ice circle when A is lifted.
   if(world?.profile?.equipment?.weapon===weapon.id)
    await performAttack(1,null,releaseAim,{},pending);
   if(localRoot)localRoot.userData.staffCastingUntil=performance.now()+200;
  }else if(localRoot)localRoot.userData.staffCastingUntil=0;
 }else{
  performAttack(heldMs<STAFF_TAP_MAX_MS?0:charge,null,releaseAim,{},charge>=1?pending:null);
 }
});
ui.addEventListener('attack-cancel',()=>{
 gun.held=false;
 attackHeld=false;chargeStarted=null;attackHoldStarted=null;chargeRequest=null;pendingAInteraction=null;clearChargeDelay();artworkThrow.cancel();
 if(localRoot)localRoot.userData.staffCastingUntil=0;
 if(staffChannel){
  const pending=staffChannelPromise,acknowledged=staffChannel.ready;
  staffChannel=null;++staffChannelSerial;
  arena.presentation.vfx.stopChannel(localRoot);localRoot.userData.staffCastingUntil=0;
  void requestStaffChannelStop(acknowledged,pending,()=>sendAction('attack',{phase:'channel-stop'}));
 }
});
async function confirmSavedWing(result,wingId){
 const snapshot=result.world;
 const receipt=snapshot?.profile;
 const catalog=snapshot?.customWings;
 // The HTTP receipt is authoritative even if a newer combat patch arrived first.
 // Preserve the latest profile; only merge the confirmed catalog entry.
 const saved=catalog?.find(w=>w.id===wingId)||result.savedWing;
 if(saved&&world&&!world.customWings?.some(w=>w.id===wingId)){
  const wings=[...(world.customWings||[]),saved];registerCustomWings(wings);world={...world,customWings:wings};syncWorld();
 }
 const ready=()=>world?.profile?.inventory?.includes(wingId)&&!!itemById(wingId);
 if(!ready()){
  const data=await network.world();acceptWorldView(data.world);
  if(!ready()&&data.world?.revision===world?.revision){const wings=mergeWingCatalog(world.customWings||[],data.world.customWings||[]);registerCustomWings(wings);world={...world,customWings:wings,profile:data.world.profile};syncWorld();}
 }
 if(!ready())throw Error(receipt?.inventory?.includes(wingId)?'翅膀已儲存，背包同步未完成；請重新開啟 BAG':'伺服器未確認背包內的翅膀');
}
ui.addEventListener('mask-save-request',async event=>{
 const {mask,requestId,resolve,reject,aiImage}=event.detail;
 try{
  if(aiImage)await requestDrawingReview(network,{kind:'mask',value:mask,requestId,image:aiImage,consent:true});
  const result=await sendAction('create-preview-mask',{mask,requestId},{throwOnError:true});
  if(!result?.personalMaskId)throw Error('Mask save was not confirmed');
  try{await confirmSavedWing(result,result.personalMaskId);
   ui.bagCategory='head';ui.openPanel('bag');
  }catch(error){showMaskDrawingReview(result,ui.world?.wantedSettings?.zalgo);throw error;}
  resolve(result);
 }catch(e){reject(e);}
});
ui.addEventListener('wing-publish-request',async event=>{
 const {wing,wingId,personal,resolve,reject,requestId,aiImage}=event.detail;
 if(!personal&&!gmEditingEnabled(self?.profile)){reject(new Error('僅 GM 可以上架翅膀'));return;}
 if(personal&&!world?.profile?.wingDesignCredits){reject(new Error('未取得已付款的翅膀繪卷'));return;}
 try{
  const updating=!!wingId&&!personal;
  if(personal&&aiImage)await requestDrawingReview(network,{kind:'wing',value:wing,requestId,image:aiImage,consent:true});
  const result=await sendAction(personal?'redeem-wing-design':updating?'gm-wing-update':'gm-wing-publish',{wing,wingId,...(requestId?{requestId}:{})},{throwOnError:true});
  if(personal){
   if(!result?.personalWingId||result.equippedWingId!==result.personalWingId)
    throw new Error('伺服器尚未確認個人翅膀已儲存');
   try{await confirmSavedWing(result,result.personalWingId);
    resolve({...result,wingName:wing.name});ui.wingPersonalDraft=null;ui.bagCategory='wings';ui.openPanel('bag');
   }finally{showWingAiReview(result,ui.world?.wantedSettings?.zalgo);}
   ui.toast((uiLanguage()==='zh-Hant'?'翅膀已存入背包並自動裝備：':'Wings saved to bag and equipped: ')+wing.name);return;
  }
  if(updating){
   if(result?.updatedWingId!==wingId)throw new Error('伺服器尚未確認原翅膀的編輯更新');
   resolve({...result,wingName:wing.name});ui.openPanel('wing-manage');
   ui.toast((uiLanguage()==='zh-Hant'?'翅膀已修改並重新上架：':'Wings updated and relisted: ')+wing.name);return;
  }
  if(!result?.publishedWingId||result.equippedWingId!==result.publishedWingId)
   throw new Error('伺服器沒有確認翅膀已上架並自動裝備');
  await confirmSavedWing(result,result.publishedWingId);
  resolve({...result,wingName:wing.name});
  ui.bagCategory='wings';
  ui.openPanel('bag');
  ui.toast((uiLanguage()==='zh-Hant'?'翅膀已上架、加入背包並自動裝備：':'Wings listed, added to bag and equipped: ')+wing.name);
 }catch(error){
  reject(error);
  ui.toast((uiLanguage()==='zh-Hant'?'儲存失敗：':'Save failed: ')+drawingUiMessage(error?.message));
 }
});
let wingStatusRequest=null;
ui.addEventListener('wing-payment-status-request',async()=>{
 const token=network.token,base=network.base;
 if(wingStatusRequest?.token===token&&wingStatusRequest.base===base)return;
 const request={token,base};wingStatusRequest=request;
 const current=()=>wingStatusRequest===request&&network.token===token&&network.base===base;
 try{const status=await network.request('/api/wing-pay/status',{timeoutMs:12000});if(current())ui.setWingPaymentStatus(status);}
 catch(error){if(current()){ui.setWingPaymentStatus({checkoutEnabled:false,checkoutMode:'disabled',requestFailed:true});if(ui.panelName==='wing-shop')ui.toast('Payment status unavailable.');}}
 finally{if(wingStatusRequest===request)wingStatusRequest=null;}
});
ui.addEventListener('wing-payment-checkout',async event=>{
 if(ui.wingCheckoutBusy)return;
 ui.wingCheckoutBusy=true;if(ui.panelName==='wing-shop')ui.renderPanel();
 let order=null;
 try{order=await beginWingCheckout(network,ui,event.detail);}
 finally{if(!order){ui.wingCheckoutBusy=false;if(ui.panelName==='wing-shop')ui.renderPanel();}}
});
ui.addEventListener('control-layout-save',async event=>{const {device,controls,complete}=event.detail;try{const result=await sendAction('gm-control-layout',{device,controls},{throwOnError:true});if(!result?.controlLayout)throw Error('伺服器未確認設定');complete(null,result.controlLayout);}catch(error){complete(error.message||'儲存失敗');}});
ui.addEventListener('operation-prompt-save',async event=>{const {device,layout,complete}=event.detail;try{const result=await sendAction('gm-operation-prompt-layout',{device,layout},{throwOnError:true});if(!result?.artworkPromptPositions)throw Error('伺服器未確認設定');complete();}catch(error){complete(error.message||'儲存失敗');}});
ui.addEventListener('guard-detail',({detail:{id,token,resolve,reject}})=>{
 const query=new URLSearchParams({id});
 if(token)query.set('offer',token);
 network.request('/api/guard-detail?'+query,{timeoutMs:8000}).then(resolve,reject);
});
ui.addEventListener('guard-market-page',async({detail})=>{
 const ticket=ui.guardFetch=Symbol();
 try{
  const data=await network.request('/api/guard-market?page='+detail.page,{timeoutMs:8000});
  if(ticket!==ui.guardFetch||ui.panelName!=='shop'||ui.shopTab!=='artist')return;
  ui.guardMarket=data;ui.renderPanel();
 }catch(err){if(ticket===ui.guardFetch&&ui.panelName==='shop'&&ui.shopTab==='artist')ui.toast(err.message);}
});
ui.addEventListener('artist-market-action',async event=>{const {action,data,resolve,reject}=event.detail;const request={...data,requestId:crypto.randomUUID()},token=network.token,base=network.base;try{let result;try{result=await sendAction(action,request,{throwOnError:true});}catch(error){if(network.token!==token||network.base!==base||network.closedByUser||!/Cannot reach the Temple server|伺服器回覆逾時/i.test(String(error?.message||'')))throw error;result=await sendAction(action,request,{throwOnError:true});}if(!result)throw Error('Transaction not confirmed');resolve(result);}catch(error){reject(error);}});
ui.addEventListener('server-action',event=>{const {action,...data}=event.detail;
 if(['gm-boss-hp-multiplier','gm-wild-monster-settings','gm-wild-monster-respawn','gm-wild-monster-recall'].includes(action)){
  if(ui.gmWildActionPending)return;
  ui.setGmWildActionState(true,'正在向伺服器儲存…',false,data.id??null);
  void sendAction(action,{...data,gmWildControlsV451:true},{throwOnError:true}).then(result=>{
   if(!result?.ok)throw Error('伺服器未確認操作');
   if(result.gmWildControls&&Number.isFinite(result.worldRevision))ui.gmWildControlReceipt={revision:result.worldRevision,controls:result.gmWildControls};
   ui.setGmWildActionState(false,result.notice||'操作已確認');
  }).catch(error=>ui.setGmWildActionState(false,error.message||'操作失敗',true));
 }else if(action==='guard-equip'||action==='guard-stow'){
  const {guardId,complete}=data,token=network.token,base=network.base;
  void sendAction(action,{guardId},{throwOnError:true}).then(result=>{
   if(!result?.ok||result.guardId!==guardId)throw Error('Guardian action not confirmed');
   // Compact receipts avoid full snapshots: use the already delivered
   // authoritative patch. If socket delivery was interrupted, recovery
   // is still a read, never another potentially committed toggle.
   if(Number.isFinite(result.worldRevision)&&!(world?.revision>=result.worldRevision)){
    const authoritative=network.wireWorld;
    if(authoritative?.revision>=result.worldRevision)acceptWorldView(authoritative);
    else return network.world().then(snapshot=>{if(network.token===token&&network.base===base)acceptWorldView(snapshot.world,true);});
   }
  }).then(()=>complete?.(null)).catch(error=>{
   if(network.token===token&&network.base===base&&!network.closedByUser){
    complete?.(error.message||'Guardian action failed');ui.toast(error.message||'Guardian action failed');
   }else complete?.(error.message);
  });
 }else if(action==='gm-staged-drawn-monster-return'){
  if(ui.gmStagedGuardPending)return;
  ui.gmStagedGuardPending=true;ui.refreshGmWildMonsters();
  void sendAction(action,data,{throwOnError:true}).then(result=>{
   if(!result?.guardId)throw Error('伺服器未確認歸還');
   const row=ui.gmLegacyGuardRecovery?.find(r=>r.id===result.guardId);
   if(row)row.status='restored';
  }).catch(error=>ui.toast(error.message||'歸還失敗')).finally(()=>{
   ui.gmStagedGuardPending=false;ui.refreshGmWildMonsters();ui.requestGmPresence();
  });
 }else if(action==='fuse'){
  if(ui.bagFusionPending)return;
  ui.bagFusionPending=true;
  void sendAction(action,data).finally(()=>{ui.bagFusionPending=false;});
 }else if(['gm-player-level','gm-wing-canvas','gm-monster-scroll','gm-mask-scroll','gm-boss-scroll','gm-gift-item','gm-gift-coins','gm-space-paint-access','gm-space-paint-clear'].includes(action)){
  if(ui.gmPlayerActionPending)return;
  ui.setGmPlayerActionState(true,'正在儲存…');
  void sendAction(action,data,{throwOnError:true}).then(result=>{
   if(!result)throw Error('伺服器未確認');
   ui.setGmPlayerActionState(false,result.distribution?result.notice:result.gift?(result.gift.targetName+' · 已贈送 '+(result.gift.itemName?result.gift.itemName+' ×'+result.gift.quantity:result.gift.amount.toLocaleString()+' 金幣')):action==='gm-player-level'?'等級已更新':action==='gm-boss-scroll'?'BOSS繪卷已贈送':action==='gm-mask-scroll'?'頭飾繪卷已贈送':action==='gm-monster-scroll'?'怪物繪卷已贈送':action==='gm-wing-canvas'?'翅膀繪卷已贈送':action==='gm-space-paint-clear'?'已移除 '+result.spacePaintCleared+' 段 3D 筆跡':result.spacePaintAccess?'已開通 3D 畫筆':'已回收 3D 畫筆');
   if(ui.panelName==='gm'){ui.renderGm();ui.refreshGmPlayerTargets();if(action.startsWith('gm-space-paint-')||action==='gm-player-level')ui.requestGmPresence();}
   if(action==='gm-gift-item'&&ui.panelName==='shop'&&ui.shopGift){ui.shopGift=null;ui.renderShop(world.profile);}
  }).catch(error=>{ui.setGmPlayerActionState(false,error.message||'操作失敗');ui.toast(error.message||'操作失敗');});
 }else if(['buy','sell','sell-bulk'].includes(action)){
  if(ui.shopPurchasePending)return;
  ui.setShopPurchasePending(true);
  if(action==='buy')ui.showPurchaseStatus('pending','PURCHASING…');
  void sendAction(action,data).then(result=>{if(action==='buy'&&!result)ui.showPurchaseStatus('error',ui.inventoryActionError||'PURCHASE NOT CONFIRMED');}).finally(()=>{ui.setShopPurchasePending(false);});
 }else void sendAction(action,data);
});
ui.addEventListener('build-rotate',()=>rotateBuildPlacement());ui.addEventListener('build-randomize',()=>randomizeBuildHouse());ui.addEventListener('build-random-continuous',({detail})=>{const draft=buildPlacement;if(draft?.kind==='house'&&!draft.bookstore&&!draft.publishing)draft.randomContinuous=detail.enabled===true;});ui.addEventListener('build-confirm',()=>confirmBuildPlacement());ui.addEventListener('build-cancel',()=>cancelBuildPlacement());
ui.addEventListener('chat',async event=>{const text=String(event.detail||'').trim();if(/^\/enemy\+1$/i.test(text)){if(!gmEditingEnabled(self?.profile))return ui.toast('GM only');await sendAction('gm-enemy-spawn');return;}if(text==='/recovery'){await sendAction('recover-artworks');return;}if(/^\/recoverposition$/i.test(text)){if(!gmEditingEnabled(self?.profile))return ui.toast('GM only');await sendAction('recover-misplaced-artwork');return;}if(/^\/reset$/i.test(text)){if(!gmEditingEnabled(self?.profile))return ui.toast('GM only');await sendAction('reset-player-artworks');return;}
 if(/^\/reset\s+building$/i.test(text)){if(!gmEditingEnabled(self?.profile))return ui.toast('GM only');await sendAction('reset-buildings');return;}
 if(/^\/clean\s+(?:graffic|graffiti)$/i.test(text)){if(!gmEditingEnabled(self?.profile))return ui.toast('GM only');await sendAction('clean-graffiti');return;}
 if(/^\/reset\s+message$/i.test(text)){if(!gmEditingEnabled(self?.profile))return ui.toast('GM only');await sendAction('reset-messages');return;}
 try{const result=await network.chat(text);if(result?.notice)ui.toast(result.notice);}catch(error){ui.toast(error.message);}});
ui.addEventListener('plant',async event=>{
  if(self?.role!=='spectator'&&!event.detail?.parentId){writer.submit(event.detail);return;}
  if(ui.spectatorPlantPending)return;
  ui.spectatorPlantPending=true;
  try{
   const {file,...data}=event.detail||{};
   if(file)data.media=await uploadMedia(network,file);
   const result=await sendAction('plant',{...data,position:[0,0,0]},{throwOnError:true});
   if(result?.plant){if(data.parentId){if(ui.panelName==='plant-list')ui.showPlantList(result.plant.id);ui.toast('REPLY · BRANCH PLANTED');}else{ui.closePanel();ui.toast('WRITE · MESSAGE PLANTED');}}
  }catch(error){ui.toast(error.message||'Spectator WRITE failed');}
  finally{ui.spectatorPlantPending=false;}
 });
ui.addEventListener('save-code',async()=>{try{const data=await network.createSaveCode();self.saveCode=data.code;ui.self=self;ui.showSaveCode(data.code);ui.toast('存檔代碼已產生 · 請保存');}catch(error){ui.toast(error.message);}});
ui.addEventListener('gm-chat-history-request',async event=>{if(!gmEditingEnabled(self?.profile))return;try{ui.setGmChatHistory(await network.gmChatHistory(event.detail),!!event.detail);}catch(error){ui.setGmChatHistoryError(error.message);}});
ui.addEventListener('gm-player-kick',async event=>{
 if(!gmEditingEnabled(self?.profile)||ui.gmPlayerActionPending)return;
 const zh=document.documentElement.lang==='zh-Hant';
 ui.setGmPlayerActionState(true,zh?'正在踢出玩家…':'Removing player…');
 try{
  const gmIdentityToken=window.TEMPLE_CONFIG.preview?'':await existingGoogleToken()||'';
  const result=await network.gmKick(event.detail.targetKey,event.detail.targetSessionId,gmIdentityToken);
  ui.setGmPlayerActionState(false,(zh?'已踢出：':'Removed: ')+result.name);
  ui.requestGmPresence();
 }catch(error){ui.setGmPlayerActionState(false,error.message);ui.requestGmPresence();}
});
ui.addEventListener('gm-presence-request',async()=>{if(!gmEditingEnabled(self?.profile))return;try{ui.setGmPresence(await network.gmPresence());}catch(error){ui.setGmPresenceError(error.message);}});
function applyRoleTransition(data){
   if(!data?.self||!data.world)throw Error('Role transition missing authoritative world');
   gun.end();
   network.spawnConfirmed=data.role==='fighter'&&self?.role==='fighter'&&network.spawnConfirmed;
   cancelBuildPlacement();
   endArtworkWork();if(artEditor.selected&&!gmEditingEnabled(self?.profile))artEditor.close();
   self={...self,...data.self,role:data.role,seat:data.seat};
   world=data.world;players=data.players;
   controller.seat=data.seat;controller.setFollowTarget(null);controller.setRole(data.role);
   controller.spectatorLift=0;
   if(data.role!=='fighter')wallPainter.stop();
   controller.teleport(PLAYER_SPAWNS[data.seat%PLAYER_SPAWNS.length]||PLAYER_SPAWNS[0]);
   ui.setSelf(self);syncPlayers();syncWorld();
   ui.toast(data.role==='fighter'?'FIGHTER SEAT READY':'SPECTATOR MODE · FREE CAMERA · WRITE / CHAT');
}
ui.addEventListener('role-change',async event=>{
 try{applyRoleTransition(await network.changeRole(event.detail));}
 catch(error){ui.toast(error.message);}
});
ui.addEventListener('gm-spectator-test',async()=>{
 if(!gmEditingEnabled(self?.profile)||ui.gmSpectatorBusy)return;
 if(writer.active||artEditor.mode||platformDelete.active)return ui.toast('請先結束 WRITE 或作品編輯模式');
 if(self.role==='spectator'&&!self.gmSpectatorPreview)return ui.toast('目前已是正式觀眾模式');
 ui.gmSpectatorBusy=true;
 try{
  const returning=!!self.gmSpectatorPreview;
  const data=await network.changeRole({role:returning?'fighter':'spectator',gmPreview:true});
  ui.closePanel();applyRoleTransition(data);
  ui.toast(returning?'GM 戰鬥席已恢復':'GM 觀眾測試：使用正式觀眾權限與操作');
 }catch(error){ui.toast(error.message);}
 finally{ui.gmSpectatorBusy=false;}
});
ui.addEventListener('spectator-lift',event=>{
 if(controller?.role==='spectator')controller.spectatorLift=Number(event.detail)||0;
});
ui.addEventListener('spectator-follow',event=>followSpectator(event.detail));ui.addEventListener('spectator-cycle',()=>cycleSpectator());
ui.addEventListener('panel',event=>{if(event.detail.open)wallPainter.stop();chargeStarted=null;attackHoldStarted=null;chargeRequest=null;pendingAInteraction=null;clearChargeDelay();if(event.detail.open){attackHeld=false;}if(event.detail.open&&staffChannel){arena.presentation.vfx.stopChannel(localRoot);localRoot.userData.staffCastingUntil=0;const pending=staffChannelPromise,acknowledged=staffChannel.ready;staffChannel=null;++staffChannelSerial;void requestStaffChannelStop(acknowledged,pending,()=>sendAction('attack',{phase:'channel-stop'}));}if(event.detail.open)artworkThrow.cancel();controller?.setEnabled(!world?.profile?.starterChoicePending&&!event.detail.open&&!ui.paperEditorActive&&!artEditor.mode&&!writer.active&&!platformDelete.active&&!wallPainter.active);if(!event.detail.open&&(writer.phase==='write'||writer.legacy))writer.cancel();});
let skyColorPreview=null;
const savedSkyColor=()=>world?.environment?.skyBaseColor||'#101b36';
const applySkyColor=color=>scene.userData.moonlitSky?.setBaseColor(color);
ui.addEventListener('sky-color-preview',event=>{if(!gmEditingEnabled(self?.profile))return;skyColorPreview=event.detail.color;applySkyColor(skyColorPreview);});
ui.addEventListener('sky-color-save',async event=>{
 if(!gmEditingEnabled(self?.profile))return;
 try{const result=await sendAction('gm-sky-color',{color:event.detail.color},{throwOnError:true});if(!result?.environment)throw Error('Server did not confirm sky color');skyColorPreview=null;applySkyColor(result.environment.skyBaseColor);ui.toast('星空底色已儲存');}catch(error){ui.toast(error.message);}
});
ui.addEventListener('panel',event=>{if(ui.panelName!=='sky-color'&&skyColorPreview!==null){skyColorPreview=null;applySkyColor(savedSkyColor());}});
let terrainPreview=null,terrainSaving=false,appliedTerrainKey='';
let localFogDensity=.0008,activeFogDistance=TERRAIN_DEFAULTS.fogDistance,activeFogColor=TERRAIN_DEFAULTS.fogColor;
function applyDistanceFog(distance,color=activeFogColor){
 activeFogDistance=distance;activeFogColor=color;
 if(camera.far!==distance){camera.far=distance;camera.updateProjectionMatrix();}
 // Keep existing atmospheric density and clipping; only edit the requested tint.
 // At the clip plane less than 0.1% of the unfogged scene remains.
 if(scene.fog){scene.fog.color.set(activeFogColor);scene.fog.density=Math.max(localFogDensity,Math.sqrt(Math.log(1000))/distance);arena.grass?.setDistanceFog(scene.fog);}
}
const savedTerrain=()=>terrainStyle(world?.environment);
function applyTerrain(style){
 setArtworkNearFade(style.artworkNearDistance,style.artworkNearOpacity);
 arena.artworkRenderDistance=style.artworkRenderDistance;
 if(wantedOcclusionOpacity!==style.artworkOccluderOpacity){wantedOcclusionOpacity=style.artworkOccluderOpacity;if(wantedOcclusionView)setArtworkOcclusion(wantedOcclusionRoots,wantedOcclusionOpacity,wantedOcclusionOriginals);}
 if(!arena.grass)return;const key=JSON.stringify(style);if(key===appliedTerrainKey)return;appliedTerrainKey=key;
 arena.grass.setTerrainStyle({terrain:style});arena.displayPlatforms?.setPalette(style);applyDistanceFog(style.fogDistance,style.fogColor);
 const ground=scene.userData.terrainGround?.material;
 if(ground){ground.color.set(style.floorColor);if(style.floorColor===TERRAIN_DEFAULTS.floorColor)ground.emissive.set('#0c302b');else ground.emissive.set(style.floorColor).multiplyScalar(.18);}
}
ui.addEventListener('terrain-preview',event=>{if(!gmEditingEnabled(self?.profile)||self.gmSpectatorPreview)return;terrainPreview=terrainStyle({terrain:event.detail});applyTerrain(terrainPreview);});
ui.addEventListener('terrain-save',async event=>{
 if(!gmEditingEnabled(self?.profile)||self.gmSpectatorPreview||terrainSaving)return;terrainSaving=true;
 const button=ui.content.querySelector('[data-terrain-save]'),status=ui.content.querySelector('[data-terrain-status]');if(button)button.disabled=true;if(status)status.textContent='儲存中…';
 const draft=terrainStyle({terrain:event.detail});
 try{const result=await sendAction('gm-terrain-style',{terrain:draft},{throwOnError:true});if(!result?.environment?.terrain||JSON.stringify(terrainStyle(result.environment))!==JSON.stringify(draft))throw Error('Server did not confirm terrain settings');terrainPreview=null;applyTerrain(terrainStyle(result.environment));if(status)status.textContent='已儲存並同步全服';ui.toast('草地環境已儲存');}
 catch(error){if(status)status.textContent=error.message;ui.toast(error.message);}finally{terrainSaving=false;if(button)button.disabled=false;}
});
ui.addEventListener('panel',()=>{if(ui.panelName!=='terrain-style'&&terrainPreview!==null){terrainPreview=null;applyTerrain(savedTerrain());}});
ui.addEventListener('gm-artwork-retry',()=>{if(!gmEditingEnabled(self?.profile))return;arena.failedArtworkMedia?.clear();void arena.loadCustomArtworks(world?.customArtworks||[],network.base,{background:true});ui.toast('Retrying failed artwork loads');});
ui.addEventListener('gm-artwork-jump',async event=>{const {id,button}=event.detail;try{if(!gmEditingEnabled(self?.profile)||!controller)return;if(artEditor.dirty)throw Error('Save or cancel the artwork edit first');if(artEditor.mode)artEditor.close();const result=await network.request('/api/wanted',{method:'POST',body:{action:'gm-artwork-jump',id},timeoutMs:8000});await navigateArtwork(result.destination);if(result.destination?.savedLocation)ui.toast('Artwork is held or unavailable · Moved to its saved exhibition position');}catch(error){ui.toast(error.message);}finally{if(button?.isConnected)button.disabled=false;}});
ui.addEventListener('gm-remove-artworks',async event=>{
 if(!gmEditingEnabled(self?.profile))return;
 if(artEditor.selected&&event.detail.ids.includes(artEditor.selected.userData.platformId))artEditor.close();
 try{const result=await sendAction('gm-remove-artworks',{ids:event.detail.ids},{throwOnError:true});if(result?.removedArtworks&&['editor','gm-artworks'].includes(ui.panelName))ui.renderPanel();}catch(error){ui.toast(error.message);}finally{if(event.detail.button?.isConnected)event.detail.button.disabled=false;}
});
ui.addEventListener('editor-settings',event=>{if(gmEditingEnabled(self?.profile))applyEditorSettings(event.detail);});
ui.graphicsQuality=graphicsQuality;
ui.addEventListener('frame-limit',event=>renderClock.set(event.detail.limit));
ui.addEventListener('graphics-quality',event=>{graphicsQuality=normalizeGraphicsQuality(event.detail.quality);graphicsResizePending=true;});
ui.addEventListener('focus-mode',async event=>{
 try{if(event.detail.enabled){ui.dispatchEvent(new CustomEvent('attack-cancel'));}await sendAction('focus-mode',event.detail);}
 finally{ui.focusModePending=false;ui.syncFocusMode();}
});
ui.addEventListener('gm-video-audio',event=>{if(gmEditingEnabled(self?.profile))void sendAction('gm-video-audio',event.detail);});
ui.addEventListener('gm-audio-setting',event=>{if(!gmEditingEnabled(self?.profile))return;audio.setVolumes({[event.detail.key]:event.detail.value});void sendAction('gm-audio-setting',event.detail);});
 ui.addEventListener('gm-fusion-chance',event=>{if(!gmEditingEnabled(self?.profile))return;void sendAction('gm-fusion-chance',event.detail);});
 ui.addEventListener('gm-invincible',event=>{if(!gmEditingEnabled(self?.profile))return;void sendAction('gm-invincible',event.detail);});
 ui.addEventListener('gm-music-upload',async event=>{
  if(!gmEditingEnabled(self?.profile))return;
  const file=event.detail;
  if(!file||file.size<1024||file.size>7_500_000||!/\.mp3$/i.test(file.name)){
   ui.toast('請選擇 7.5 MB 以內的 MP3');return;
  }
  ui.toast('背景音樂上傳中');
  try{
   const response=await fetch(network.base+'/api/gm/music',{method:'POST',
    headers:{Authorization:'Bearer '+network.token,'Content-Type':'audio/mpeg'},body:file});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'MP3 upload failed');
   audio.setUploadedMusic(network.base,result.version);
   audio.startMusic();
   if(world){world.musicVersion=result.version;ui.world=world;if(ui.panelName==='gm')ui.renderGm();}
   ui.toast('背景音樂已更新 · 所有玩家同步');
  }catch(error){ui.toast('背景音樂上傳失敗：'+(error.message||'連線錯誤'));}
 });

function createLocalPlayer(data){
   audio.unlock(false);audio.startMusic();
  controller?.dispose();
  if(localRoot){
   for(const [key,root] of roots)if(root===localRoot){roots.delete(key);remoteTargets.delete(key);break;}
   statusVisuals.clear(localRoot);
   arena.removePlayer(localRoot);
  }
  localRoot=arena.createPlayer(data.self.color,data.self.profile?.admin,data.self.name);scene.add(localRoot);roots.set(data.self.key,localRoot);controller=new PlayerController({camera,arena,canvas,root:localRoot,role:data.role,seat:data.seat,mobileStick:document.getElementById('mobile-stick')});controller.cameraInputBlocked=()=>!!gun.mode||wallPainter.active;arena.artworkResidencyAnchor=()=>controller?.role==='fighter'&&!controller.cameraLocked?localRoot?.position:camera.position;arena.artworkResidencyEnvelope=()=>{const c=controller;if(!c||c.role!=='fighter'||c.cameraLocked||c.wantedArtworkView||c.artworkEditTarget||c.followTarget)return null;const id=c.root.userData.weaponId||'',beam=id.startsWith('storm-')||id.startsWith('prism-');return {center:c.target,radius:Math.max(c.distance+(beam?2.6:0)+.25,c.target.distanceTo(camera.position))};};controller.setRole(data.role);controller.setEnabled(!data.world?.profile?.starterChoicePending);controller.onJump=()=>audio.play('jump',1.2);
}

function syncPlayers(){
  if(!self)return;const live=new Set([self.key]);for(const player of players){if(player.role!=='fighter')continue;live.add(player.key);if(player.key===self.key)continue;let root=roots.get(player.key);if(!root){root=arena.createPlayer(player.color,false,player.name);root.name=`Player ${player.name}`;scene.add(root);roots.set(player.key,root);remoteTargets.set(player.key,{position:new THREE.Vector3(),rotation:0,animation:'idle'});}if(player.state){const target=remoteTargets.get(player.key);target.position.fromArray(player.state.position);target.rotation=player.state.rotation;target.animation=player.state.animation;root.visible=player.role==='fighter';}else root.visible=false;}
  // The authoritative private world is the ONLY owner of local equipment,
  // effects and impulses. A delayed cached roster can contain older combat
  // state even after the matching HTTP/WS world has been applied.
  for(const player of players){if(player.role!=='fighter'||player.key===self.key)continue;const root=roots.get(player.key);if(root){syncLevel(root,player.profile);arena.setPlayerName(root,player.name,player.profile?.admin);arena.setPlayerEquipment(root,player.profile?.equipment);const vital=combatVital(player.key,player.profile);root.userData.isTeammate=!!ui.teamKeys?.has(player.key);setHealthBar(root,vital?.hp,vital?.maxHp);root.userData.deadUntil=vital?.deadUntil??player.profile?.deadUntil??0;applyShieldHit(root,player.profile);applyHitReaction(root,player.profile);statusVisuals.sync(root,player.profile?.effects);}}
  for(const [key,root] of roots)if(key!==self.key&&!root.userData.ambientNpc&&!live.has(key)){statusVisuals.clear(root);arena.removePlayer(root);roots.delete(key);remoteTargets.delete(key);}ui.setPlayers(players);
}
function applyShieldHit(root,profile){
 const shield=profile?.shield;
 if(!root||!shield?.hitId||root.userData.lastShieldHitId===shield.hitId)return;
 root.userData.lastShieldHitId=shield.hitId;
 if(Date.now()-Number(shield.lastHit||0)>1500)return; // No flash from stale reconnect snapshots.
 root.userData.shieldFlashUntil=performance.now()+1300;
}
function applyHitReaction(root,profile){const hit=profile?.hitReaction;if(!root||!hit||root.userData.lastHitReaction===hit.id||Date.now()-hit.time>2500)return;root.userData.lastHitReaction=hit.id;if(!drawingEditorForeground()){audio.play('hit',root===localRoot?1:.35);root.userData.hitFlashUntil=performance.now()+250;}
 if((hit.stunMs||0)>=900){const remaining=Math.max(0,hit.stunMs-(Date.now()-hit.time));root.userData.knockdown={start:performance.now(),duration:remaining};}if(root===localRoot){
  controller.stunUntil=hit.whipPull?0:performance.now()+(hit.knockbackDurationMs||100);
   if(hit.motion==='stomp')screenShakeUntil=performance.now()+350;
  if(hit.whipPull){
   controller.lastWhipPullId=hit.whipPull.id;
   controller.beginWhipPull(hit.whipPull);
  }else if(hit.panBlast&&Number(hit.knockbackDistance)>0){
   // Server-authored launch. The local physics controller takes over for
   // a complete parabola followed by three diminishing ground rebounds.
   controller.beginPanBlast(hit);
  }else if(Number(hit.knockbackDistance)>0){
   controller.knockback=new THREE.Vector3(...hit.vector).normalize();
   controller.knockbackRemaining=hit.knockbackDistance;
   controller.knockbackSpeed=hit.knockbackDurationMs?hit.knockbackDistance/(hit.knockbackDurationMs/1000):0;
  }else{
   controller.knockbackRemaining=0;
   controller.knockbackSpeed=0;
   controller.knockback=new THREE.Vector3(...hit.vector).multiplyScalar(hit.knockback||4);
  }
 }}
function updateKnockdowns(){
 const now=performance.now();
 for(const root of roots.values()){
  const model=root.userData.model;if(!model||root.userData.ambientOffscreen)continue;
  const kd=root.userData.knockdown;
  if(!kd){if(model.userData.knockdownBase!==undefined)model.rotation.z=model.userData.knockdownBase;continue;}
  model.userData.knockdownBase??=model.rotation.z;
  const elapsed=now-kd.start,duration=kd.duration;
  if(elapsed>=duration||duration<=0){model.rotation.z=model.userData.knockdownBase;delete root.userData.knockdown;continue;}
  const falling=Math.min(1,elapsed/130),rising=Math.min(1,Math.max(0,(elapsed-(duration-170))/170));
  const collapsed=falling*(1-rising);
  model.rotation.z=model.userData.knockdownBase-Math.PI*.39*collapsed;
 }
}
let lastSyncedWorld=null;
const ruinView=arena.ruins=new RuinView(scene,arena);
function syncWorld(){gmCursor.sync();if(!world)return;
 if(world.ruinCount>ruinView.count)ruinView.sync(network,world.ruinCount);
 iphoneDiag?.once('first-world-sync',world.customArtworks?.length||0,world.plants?.length||0);playerSocial.sync(world);artworkComments.sync(world);
 const previous=lastSyncedWorld;lastSyncedWorld=world;
 if(!previous||world.removedShopAssets!==previous.removedShopAssets)setRemovedPreviewAssets(world.removedShopAssets||{});
 if(skyColorPreview===null&&(!previous||world.environment!==previous.environment))applySkyColor(savedSkyColor());
 if(terrainPreview===null&&(!previous||world.environment!==previous.environment))applyTerrain(savedTerrain());
 if(artEditor.selected&&!world.artworks?.[artEditor.selected.userData.platformId])artEditor.close();
 if(!previous||world.audioSettings!==previous.audioSettings)audio.setVolumes(world.audioSettings||{});
 if(world.musicVersion&&world.musicVersion!==previous?.musicVersion)audio.setUploadedMusic(network.base,world.musicVersion);
 if(roomSceneReady&&!entryWarmFence&&(!previous||world.customArtworks!==previous.customArtworks))
  arena.loadCustomArtworks(world.customArtworks,network.base,{background:true,layouts:world.artworkLayout}).catch(error=>ui.toast(error.message));
 if(!previous||world.damageEvents!==previous.damageEvents)damageNumbers.receive(world.damageEvents,Date.now(),visibleDamageEvent);
 arena.sync(world,players);
 if(!previous||world.artworks!==previous.artworks)for(const state of Object.values(world.artworks||{}))if(state.throwEvent?.impact)artworkThrow.impact(state.throwEvent.impact);
 wallPainter.sync3D(world);
 if(!previous||world.collector!==previous.collector)collectorView.sync(world.collector);
 if(!previous||world.collectorExtras!==previous.collectorExtras)for(let i=0;i<extraCollectorViews.length;i++)extraCollectorViews[i].sync(world.collectorExtras?.[i]);
 if(!previous||world.entrySettings!==previous.entrySettings||world.wantedSettings!==previous.wantedSettings)applyEntryPresentation(world.entrySettings,network.base,world.wantedSettings?.zalgo);
 if(!previous||world.wantedSettings!==previous.wantedSettings)syncWantedButton(world.wantedSettings,network.base);ui.setWorld(world);ui.showCollectorSale(world.collectorSales?.find(s=>s.buyer===self?.key)||world.collectorSale,self?.key);ui.showKillEvents(world.killEvents);
  // Same authoritative death event and shared particle renderer. Real
  // BOSS defeats use the longer rainbow celebration; normal deaths stay gold.
  // Server-issued IDs prevent replay on sync/reconnect; no attack collider.
  if(!previous||world.monsterDeathEvents!==previous.monsterDeathEvents)
   for(const death of world.monsterDeathEvents||[])bursts.playMonsterDeath(death);
 if(arena.monster)statusVisuals.sync(arena.monster,world.monster?.effects);
 for(const {root,state} of arena.islandEnemies.extraLive){statusVisuals.sync(root,state?.effects);if(state?.drawn&&!state.wild)syncLevel(root,state);}const profile=world.profile,dead=Number(profile?.hp)<=0&&Number(profile?.deadUntil)>0;
// Follow the SERVER's revive timestamp and spawn instead of relying on
// wasDead: an iOS background tab may miss the five-second death overlay.
if(controller&&!dead&&Number(profile?.lastRespawnAt)>lastAppliedRespawnAt){
 iphoneDiag?.mark('local-respawn',renderer.info.memory.textures,renderer.info.memory.geometries,renderer.info.programs?.length||0);
 lastAppliedRespawnAt=Number(profile.lastRespawnAt);
 if(self?.role==='fighter'){
  const spawn=Array.isArray(profile.respawnPosition)&&profile.respawnPosition.length===3
   ?profile.respawnPosition:(PLAYER_SPAWNS[self?.seat%PLAYER_SPAWNS.length]||PLAYER_SPAWNS[0]);
  controller.teleport(spawn);
  // Drop pre-respawn position replies before sending the new spawn sample.
  network.motionRefreshPending=false;network.lastCorrectedSequence=network.stateSequence;network.sentStates.clear();
  // Flush the previous (dead-at-edge) client state immediately. The room
  // updates its own session position to the same hub coordinates on revival.
  network.lastStateAt=0;
  if(self?.role==='fighter')network.sendState(controller.state());
 }
}
if(localRoot&&profile){syncLevel(localRoot,profile);if(self.name!==profile.name){self.name=profile.name;ui.self.name=profile.name;document.getElementById('hud-name').textContent=profile.name;}arena.setPlayerName(localRoot,profile.name,profile.admin);arena.setPlayerEquipment(localRoot,profile.equipment);localRoot.userData.deadUntil=profile.deadUntil||0;applyShieldHit(localRoot,profile);applyHitReaction(localRoot,profile);
 if(profile.tidePush?.id&&profile.tidePush.id!==controller.lastTidePushId&&Date.now()-profile.tidePush.time<profile.tidePush.durationMs){
  controller.lastTidePushId=profile.tidePush.id;controller.tidePush={...profile.tidePush,progress:Math.max(0,(Date.now()-profile.tidePush.time)/profile.tidePush.durationMs)};
 }
 if(profile.whipPull?.id&&profile.whipPull.id!==controller.lastWhipPullId&&
    Date.now()-(profile.whipPull.time||0)<profile.whipPull.durationMs+400){
  // A new poison/bleed hit can replace hitReaction; the pull has its OWN
  // server-authored ID and must still reach the local physics controller.
  controller.lastWhipPullId=profile.whipPull.id;
  controller.stunUntil=0;controller.beginWhipPull(profile.whipPull);
 }
 if(profile.vortexSpin?.id&&profile.vortexSpin.id!==controller.lastVortexSpinId&&
    Date.now()-profile.vortexSpin.time<profile.vortexSpin.durationMs){
  controller.lastVortexSpinId=profile.vortexSpin.id;
  controller.beginVortexSpin(profile.vortexSpin);
 }
 controller.stats=profile.stats||{speed:1,jump:1,gravity:1};statusVisuals.sync(localRoot,profile.effects);if(profile.impulse&&controller.lastImpulse!==profile.impulse.id){controller.lastImpulse=profile.impulse.id;controller.knockback=new THREE.Vector3(...profile.impulse.vector).multiplyScalar(5);}}if(dead){if(artworkWork?.mode==='edit'){if(artEditor.selected)artEditor.close();endArtworkWork();}if(wallPainter.active)wallPainter.stop();if(!wasDead&&localRoot){iphoneDiag?.mark('local-death',renderer.info.memory.textures,renderer.info.memory.geometries,renderer.info.programs?.length||0);bursts.play(localRoot.position,'death-'+self.key+'-'+profile.deadUntil);audio.play('explosion');}wasDead=true;controller?.setEnabled(false);ui.death(profile.deadUntil,profile.lastKilledBy?.name||'');}else if(joined){if(wasDead&&controller){
 // The server respawn timestamp above is the sole teleport authority.
 wasDead=false;ui.toast('RESPAWNED · WRITE HUB');
}if(!profile?.starterChoicePending&&!bossSpotlight.isOpen()&&!ui.panelName&&!ui.paperEditorActive&&!artEditor.mode&&!writer.active&&!platformDelete.active)controller?.setEnabled(true);ui.death(0);}if(profile&&self)self.profile=profile;if(roomSceneReady){starterWindow.sync();entryDrawingGuide.sync();bossSpotlight.sync();guardSkillNotice.sync();}}

async function sendAction(action,data={},options={}){if(gmPreviewBlocksAction(action)){const error=new Error('GM tools are disabled in mobile preview');if(options.throwOnError)throw error;ui.toast(error.message);return null;}const inventoryAction=['buy','sell','sell-bulk','equip','unequip','inspect-item','assign-consumable','swap-inventory','gm-shop-price','gm-shop-delist','gm-shop-relist','gm-shop-remove-asset','gm-equipment-tuning','gm-player-level','gm-wing-canvas','gm-monster-scroll','gm-mask-scroll','gm-boss-scroll','gm-gift-item','gm-gift-coins','gm-space-paint-access','gm-space-paint-clear',...ARTIST_MARKET_ACTIONS].includes(action);const gmWildAction=['gm-boss-hp-multiplier','gm-wild-monster-settings','gm-wild-monster-respawn','gm-wild-monster-recall','gm-drawn-monster-rig','gm-drawn-monster-delete'].includes(action);if(!joined||!controller&&!inventoryAction&&!gmWildAction&&action!=='focus-mode'){if(options.throwOnError)throw Error('尚未連線至 Temple');if(inventoryAction)ui.toast('CONNECT TO TEMPLE FIRST');return null;}try{const result=await network.action(action,data,{preferHttp:action==='attack'&&!network.contactFastV093});if(result.contactDamage)receiveCombatDamage(result.contactDamage);if(result.contactStructures)arena.applyStructureEvents(result.contactStructures.hits,result.contactStructures.broken);if(result.purchased){const purchased=itemById(result.purchased.itemId);ui.purchaseNotice(purchased?.name||result.purchased.itemId,result.purchased.quantity);}if(inventoryAction){ui.inventoryActionError='';ui.inventoryActionNotice=result.sold?`SOLD ${result.sold.count} · BAG ${result.sold.remaining}/${result.sold.capacity}`:'';}if(action==='swap-inventory'&&result.inventoryReordered&&data.order)ui.bagSort='manual';if(result.world)acceptWorldView(result.world,true);else if(action!=='attack'&&action!=='set-artwork-layout'&&Number.isFinite(result.worldRevision)){const authoritative=network.wireWorld;if(authoritative?.revision>=result.worldRevision){if(queuedWorld?.revision<=authoritative.revision)queuedWorld=null;acceptWorldView(authoritative);}}if(inventoryAction&&['bag','shop','shop-prices'].includes(ui.panelName)){document.activeElement?.blur();if(ui.panelName==='bag'&&['equip','unequip','inspect-item'].includes(action))ui.refreshBagAfterAction();else ui.renderPanel();}if(!result.purchased&&result.notice)ui.toast(['redeem-monster-scroll','redeem-boss-scroll','gm-enemy-spawn','redeem-wing-design','gm-wing-publish','gm-wing-update'].includes(action)?drawingUiMessage(result.notice):result.notice);if(result.resetMessages)ui.clearChat();if(['gm-wing-draw','wing-draw'].includes(action)&&result.wingDraw)ui.showWingDraw(result.wingDraw);if(['gm-wing-remove','gm-wing-set-rate'].includes(action)&&ui.panelName==='wing-manage')ui.renderPanel();if(action==='fuse'&&result.fusion){ui.fusionFeedback(!!result.fusion.success,result.notice);audio.play(result.fusion.success?'fusion-success':'fusion-fail',1);}if(result.attackEvent)showAttack(result.attackEvent);if(result.throwEvent)showThrowPulse(result.throwEvent);if(action==='pickup-coin'||action==='pickup-drop')audio.play('coin');for(const hit of result.structureHits||(result.structureHit?[result.structureHit]:[]))arena.showStructureHit(hit);for(const broken of result.structureDestroyedEvents||(result.structureDestroyed?[result.structureDestroyed]:[]))arena.showStructureBreak(broken);if(result.hit?.defeated)ui.toast(`DEFEATED · ${result.hit.lostCoins} COINS DROPPED`);return result;}catch(error){if(['gm-wing-draw','wing-draw'].includes(action))ui.cancelWingDraw();if(error.message===ARTWORK_CENTRAL_ZONE_ERROR){showCentralArtworkNotice();if(!options.throwOnError)return null;}if(options.throwOnError)throw error;if(options.silent||/^Weapon is recovering$/i.test(error.message||''))return null;if(action==='fuse')ui.fusionFeedback(false,error.message);if(['buy','sell','sell-bulk','equip'].includes(action)){ui.inventoryActionNotice='';ui.inventoryActionError=String(error.message||'Transaction failed');const status=ui.content.querySelector('[data-inventory-error]');if(status){status.textContent=ui.inventoryActionError;status.hidden=false;}if(action==='buy'&&/item is not sold|invalid weapon quality|unknown action/i.test(ui.inventoryActionError)){void network.request('/health',{auth:false,timeoutMs:5000}).then(health=>{if(health?.features?.wearableCatalog!==SHOP_CATALOG_REVISION){ui.inventoryActionError='SERVER CATALOG OUT OF DATE · '+String(error.message);const node=ui.content.querySelector('[data-inventory-error]');if(node){node.textContent=ui.inventoryActionError;node.hidden=false;}}}).catch(()=>{});}}if((action==='pickup-artwork'||!/^Move closer to (?:the )?(?:artwork|coin|drop)/i.test(error.message||''))&&performance.now()-toastErrorAt>400){toastErrorAt=performance.now();ui.toast(error.message);}return null;}}

// A top-layer drawing dialog is the foreground application. Preserve the
// last world image under it and keep authoritative gameplay/network updates;
// do not fight Pencil input for WebGL submissions or media decoder time.
let lastPaperVisualAt=0,wingDrawingForeground=false;
function drawingEditorForeground(){return !!ui.paperEditorActive||wingDrawingForeground;}
ui.addEventListener('panel',({detail:{open,name}})=>{
 const active=!!(open&&ui.disposeWingPainter&&
  (name==='wing-painter'||name==='wing-personal-painter'||name==='wing-player-preview'||name==='mask-painter'));
 if(active===wingDrawingForeground)return;
 wingDrawingForeground=active;lastPaperVisualAt=0;
 if(active)pauseDrawingBackground();
 else if(!ui.paperEditorActive)resumeDrawingBackground();
});
function pauseDrawingBackground(){
 // Keep authoritative combat, movement, HP and networking active; defer only local presentation.
 damageNumbers.setSuspended(true);bursts.setSuspended(true);statusVisuals.setSuspended(true);artworkThrow.presentationSuspended=true;
 arena.islandEnemies.setCombatPresentationSuspended(true);
 if(portraitRefreshFrame!==null){cancelAnimationFrame(portraitRefreshFrame);portraitRefreshFrame=null;}
 try{portraitViewport.close();releaseIdleItemPreviewRenderer();arena.releaseIdleModelDecoder();arena.pauseArtworkVideos();}catch(error){console.warn('Drawing editor media suspension',error);}
}
function resumeDrawingBackground(){
 if(drawingEditorForeground())return;
 damageNumbers.setSuspended(false);bursts.setSuspended(false);statusVisuals.setSuspended(false);artworkThrow.presentationSuspended=false;
 arena.islandEnemies.setCombatPresentationSuspended(false);
 lastSuccessfulSubmissionAt=0;last=performance.now();fpsAt=last;fpsFrames=0;
}
ui.addEventListener('paper-editor-focus',({detail:{open}})=>{
 if(open){
  lastPaperVisualAt=0;controller?.setEnabled(false);wallPainter.stop();ui.emit('attack-cancel');
  pauseDrawingBackground();
  iphoneDiag?.mark('paper-editor-open',gpuFrames.pending.length);
 }else{
  lastPaperVisualAt=0;resumeDrawingBackground();
  if(!ui.panelName&&!world?.profile?.starterChoicePending&&!wasDead&&!artEditor.mode&&!writer.active&&!platformDelete.active&&!wallPainter.active)controller?.setEnabled(true);
  if(ui.panelName)ui.renderPanel();iphoneDiag?.mark('paper-editor-close');
 }
});
const openMonsterEditor=bindPaperEditorEntry(ui,{
 canOpen:({boss,redeem,panel,owner})=>!!(controller&&!buildPlacement&&!artworkWork&&!artBombUploading&&
  ui.panelName===panel&&ui.self?.key===owner&&(redeem?world?.profile?.[boss?'bossScrolls':'monsterScrolls']:['gm','gm-monster-list','gm-monster-respawn'].includes(panel)&&gmEditingEnabled(self?.profile))),
 options:()=>({network,sendAction:(action,data,options)=>action==='gm-drawn-monster-rig'?gmMonsterAction(action,data,options):sendAction(action,data,options),ui}),language:uiLanguage,mark:(...values)=>iphoneDiag?.mark(...values)
});
// Administrative records are loaded only on explicit request. Keep the
// latest response tied to the current GM session and never poll it in play.
function gmMonsterStatus(pending,error=''){
 ui.gmMonsterAdminPending=pending;ui.gmMonsterAdminError=error;
 ui.refreshGmWildMonsters();
}
function gmMonsterSession(owner,panel=ui.panelName){return ui.self?.key===owner&&ui.panelName===panel&&['gm-monster-list','gm-monster-respawn'].includes(panel)&&gmEditingEnabled(self?.profile);}
async function refreshGmMonsterRecords(q,page=0){
 if(!gmEditingEnabled(self?.profile)||ui.panelName!=='gm-monster-list'||ui.gmMonsterAdminPending)return;
 const owner=ui.self?.key;gmMonsterStatus(true);
 try{
  const data=await network.request('/api/gm/drawn-monsters?'+new URLSearchParams({q,page:String(page)}));
  if(gmMonsterSession(owner,'gm-monster-list')&&ui.gmMonsterAdminQuery===q)ui.gmMonsterAdminData=data;
 }catch(error){if(gmMonsterSession(owner,'gm-monster-list'))ui.gmMonsterAdminError=error.message;}
 finally{if(ui.self?.key===owner)gmMonsterStatus(false,ui.gmMonsterAdminError);}
}
ui.addEventListener('gm-monster-admin-list',({detail})=>{void refreshGmMonsterRecords(detail.q,detail.page);});
async function gmMonsterAction(action,data,options={}){
 const result=await sendAction(action,{...data,gmWildControlsV451:true},{...options,throwOnError:true});
 if(result?.gmWildControls&&Number.isFinite(result.worldRevision))ui.gmWildControlReceipt={revision:result.worldRevision,controls:result.gmWildControls};
 if(result?.notice)ui.setGmWildActionState(false,result.notice,false,data.id);
 return result;
}
ui.addEventListener('gm-monster-rig',async({detail:{id,kind}})=>{
 if(!gmEditingEnabled(self?.profile)||!['gm-monster-list','gm-monster-respawn'].includes(ui.panelName)||ui.gmMonsterAdminPending)return;
 const owner=ui.self?.key,panel=ui.panelName;gmMonsterStatus(true);let url,image;
 try{
  const rig=await network.request('/api/gm/drawn-monsters?'+new URLSearchParams({id,kind}));
  if(!gmMonsterSession(owner,panel))return;
  const response=await fetch(network.base+'/api/media/'+encodeURIComponent(rig.paper.media));
  if(!response.ok)throw Error(uiLanguage()==='zh-Hant'?'原始怪物圖檔無法讀取':'Original monster atlas unavailable');
  url=URL.createObjectURL(await response.blob());image=new Image();image.src=url;await image.decode();
  if(!gmMonsterSession(owner,panel))return;
  await openMonsterEditor({redeem:false,rig:{...rig,image}});
 }catch(error){if(gmMonsterSession(owner,panel))gmMonsterStatus(false,error.message);}
 finally{
  image?.removeAttribute('src');if(url)URL.revokeObjectURL(url);
  if(ui.self?.key===owner)gmMonsterStatus(false,ui.gmMonsterAdminError);
 }
});
ui.addEventListener('gm-monster-delete',async({detail:{id,kind}})=>{
 if(!gmEditingEnabled(self?.profile)||ui.gmMonsterAdminPending)return;
 const owner=ui.self?.key,panel=ui.panelName,zh=uiLanguage()==='zh-Hant';let done=false;gmMonsterStatus(true);
 try{
  const record=await network.request('/api/gm/drawn-monsters?'+new URLSearchParams({id,kind}));
  if(!gmMonsterSession(owner,panel))return;
  if(!window.confirm((zh?'永久刪除「':'Permanently delete “')+(record.name||(zh?'未命名怪物':'Unnamed monster'))+(zh?'」？此操作將移除指定怪物與其重生／背包資料，不可復原。':'”? This removes the specific monster and its respawn/bag record. This cannot be undone.')))return;
  if(!gmMonsterSession(owner,panel))return;
  const result=await gmMonsterAction('gm-drawn-monster-delete',{id,kind,expectedName:record.name,expectedMedia:record.media,confirmDelete:true});
  if(!result?.ok||result.monsterAdminId!==id)throw Error(zh?'伺服器未確認永久刪除':'Server did not confirm deletion');
  done=true;
 }catch(error){if(gmMonsterSession(owner,panel))gmMonsterStatus(false,error.message);}
 finally{if(ui.self?.key===owner)gmMonsterStatus(false,ui.gmMonsterAdminError);}
 if(done&&gmMonsterSession(owner,panel))void refreshGmMonsterRecords(ui.gmMonsterAdminQuery||'',ui.gmMonsterAdminData?.page||0);
});
ui.addEventListener('gm-monster-admin-updated',()=>{if(gmEditingEnabled(self?.profile))void refreshGmMonsterRecords(ui.gmMonsterAdminQuery||'',ui.gmMonsterAdminData?.page||0);});
ui.addEventListener('gm-bookstore',()=>{
 if(!gmEditingEnabled(self?.profile)||!controller||buildPlacement||artworkWork||artBombUploading)return;
 ui.closePanel();
 startBuildPlacement(null,'house',BOOKSTORE_SEED,true);
});
ui.addEventListener('build-stuff',({detail:{kind,seed}})=>{
 if(!controller||buildPlacement||artworkWork||artBombUploading||!['cube','house'].includes(kind))return;
 if(self?.role!=='fighter')return ui.toast('SPECTATORS CANNOT BUILD');
 ui.closePanel();
 startBuildPlacement(null,kind,seed);
});
function showCentralArtworkNotice(){return showCentralArtworkNoticeModal(uiLanguage());}
function startBuildPlacement(artwork,kind='art-bomb',seed,bookstore=false){if(self?.role!=='fighter')return ui.toast('SPECTATORS CANNOT BUILD');arena.clearBuildPreview();buildPlacement={kind,artwork,seed,bookstore,requestId:crypto.randomUUID(),publishing:false,rotation:(controller?.root.rotation.y||0)+(kind==='house'?Math.PI:0),position:controller?.buildPosition(3.2,true)||[0,0,0],valid:false};ui.setBuildKind(kind,bookstore);document.getElementById('build-kind').textContent=bookstore?'gg bookstore · 書店':artwork?'YOUR ARTWORK':kind==='cube'?'BLOCK':'HOUSE #'+seed;document.getElementById('build-mode').hidden=false;ui.layoutArtworkPrompt();document.activeElement?.blur();if(!writer.active&&!artEditor.mode)controller?.setEnabled(true);if(artwork)ui.toast('MOVE WITH YOUR ARTWORK · R ROTATE · E / PLACE');}
function updateBuildPlacement(draft){
 if(draft.publishing)return;
 const art=draft.kind==='art-bomb',origin=controller.root.position.toArray();
 const p=controller.buildPosition(art?3.2:draft.kind==='house'?5.4:3.2,art);
 if(!art){
  p[0]=Math.round(p[0]*100)/100;p[2]=Math.round(p[2]*100)/100;
  if(draft.bookstore){
   p[1]=0;
   // Reuse the site verdict while stationary. The Worker always checks again.
   if(draft.siteRevision!==undefined&&draft.siteRevision===world.revision&&draft.sitePlayers===players&&
      draft.position[0]===p[0]&&draft.position[2]===p[2]&&draft.siteRotation===draft.rotation&&
      draft.siteX===origin[0]&&draft.siteZ===origin[2])return;
   draft.siteRevision=world.revision;draft.sitePlayers=players;
   draft.siteRotation=draft.rotation;draft.siteX=origin[0];draft.siteZ=origin[2];
  }else if(draft.kind==='house')p[1]=houseBuildY(world,p[0],p[2]);
  draft.valid=draft.bookstore?canPlaceBookstore(world,origin,p,players,draft.rotation):canPlaceStuff(world,origin,p,draft.kind,players,draft.seed,draft.rotation);
 }else draft.valid=canPlaceArtworkAt(world,origin,p)&&p[1]+1.5*(draft.artwork?.size||1)<=30;
 draft.position=p;
 arena.setBuildPreview(draft.kind,p,draft.rotation,draft.valid,draft.artwork?.size||1,draft.artwork?.previewFile||null,draft.seed);
}
function rotateBuildPlacement(){if(!buildPlacement||buildPlacement.publishing)return;buildPlacement.rotation+=Math.PI/4;}
// A reroll is only a local design choice. Reuse the existing preview lifecycle,
 // the current rotation, and the receipt until the server confirms a build.
function randomizeBuildHouse(){
 const draft=buildPlacement;
 if(!draft||draft.kind!=='house'||draft.bookstore||draft.publishing||draft.exitRequested)return;
 const previous=stuffPlan(draft.seed);
 let seed=Math.floor(Math.random()*1000000);
 // The plan cache has only 432 variants. Avoid a new number with the same look.
 while(seed===draft.seed||stuffPlan(seed)===previous)seed=(seed+1)%1000000;
 draft.seed=seed;draft.valid=false;
 document.getElementById('build-kind').textContent='HOUSE #'+seed;
 ui.layoutArtworkPrompt();
}
async function confirmBuildPlacement(){
 const draft=buildPlacement;if(!draft||!controller||draft.publishing||artBombUploading)return;
 if(draft.kind==='art-bomb'&&insideArtworkNoPlacementZone(draft.position))return showCentralArtworkNotice();
 if(!draft.valid)return ui.toast('CANNOT BUILD HERE');
 // All inputs (E, PLACE and mobile A) converge on this synchronous lock.
 draft.publishing=true;const button=document.getElementById('build-confirm');if(button)button.disabled=true;
 const randomize=document.getElementById('build-randomize');if(randomize)randomize.disabled=true;const continuous=document.getElementById('build-random-continuous');if(continuous)continuous.disabled=true;
 const feedback=button?.dataset?actionFeedback(button,null,true):null;
 if(draft.kind==='cube'||draft.kind==='house'){
  try{
   const result=draft.bookstore?
    await sendAction('gm-create-house',{bookstore:true,position:draft.position,rotation:draft.rotation}):
    await sendAction('build',{kind:draft.kind,stuff:true,seed:draft.seed,requestId:draft.requestId,position:draft.position,rotation:draft.rotation});
   feedback?.(!!result?.structure);
   if(result?.structure&&buildPlacement===draft){
    draft.publishing=false;
    if(draft.kind==='house'&&!draft.bookstore&&!draft.exitRequested){
     // The server deduplicates this ID. Only a confirmed house gets a new
     // one; a failed or uncertain attempt retains its original receipt.
     // Keep the selected design, rotation and preview alive for the next site.
     draft.requestId=crypto.randomUUID();
     draft.valid=false; // Recompute against the updated world next frame.
     if(draft.randomContinuous)randomizeBuildHouse();
    }else cancelBuildPlacement();
   }
  }finally{
   draft.publishing=false;if(button)button.disabled=false;if(randomize)randomize.disabled=false;if(continuous)continuous.disabled=false;
   if(buildPlacement===draft&&draft.exitRequested)cancelBuildPlacement();
  }
  return;
 }
 const preview=arena.buildPreview;
 if(preview){
  preview.userData.publishOwner=self?.key;
  preview.userData.publishKnownIds=new Set((world?.customArtworks||[]).map(a=>a.id));
 }
 try{
  const result=await sendAction('publish-art-bomb',{requestId:draft.requestId,artwork:{title:draft.artwork?.title,author:draft.artwork?.author,mediaId:draft.artwork?.mediaId,audioEnabled:draft.artwork?.audioEnabled===true,position:[draft.position[0],draft.position[1]+1.5*(draft.artwork?.size||1),draft.position[2]],appearance:{labelBackground:draft.artwork?.labelBackground||'#000000'}},size:draft.artwork?.size});
  feedback?.(!!result);
  if(result&&buildPlacement===draft){draft.publishing=false;cancelBuildPlacement();}
 }finally{
  if(preview){delete preview.userData.publishOwner;delete preview.userData.publishKnownIds;}
  draft.publishing=false;if(button)button.disabled=false;if(randomize)randomize.disabled=false;if(continuous)continuous.disabled=false;
 }
}
function cancelBuildPlacement(){if(buildPlacement?.publishing){if(buildPlacement.kind==='house'&&!buildPlacement.bookstore)buildPlacement.exitRequested=true;return;}buildPlacement=null;arena.clearBuildPreview();ui.clearBuildMode();if(artworkWork?.mode==='upload')endArtworkWork();}
function followSpectator(key){if(self?.role!=='spectator')return;const target=key?roots.get(key):null;controller.setFollowTarget(target||null);spectatorFollowIndex=players.filter(player=>player.role==='fighter').findIndex(player=>player.key===key);ui.toast(target?`FOLLOWING ${players.find(player=>player.key===key)?.name||'FIGHTER'}`:'FREE SPECTATOR CAMERA');}
function cycleSpectator(){if(self?.role!=='spectator')return;const fighters=players.filter(player=>player.role==='fighter'&&roots.get(player.key));if(!fighters.length)return followSpectator('');spectatorFollowIndex=(spectatorFollowIndex+1)%fighters.length;followSpectator(fighters[spectatorFollowIndex].key);}

let lastWarnedCast=null;
function sampleCast(item,charge=0){
 const goldfishUltimate=item.id==='goldfish'&&charge>=1&&gun.mode===0;
 const shot=item.firstPerson&&!goldfishUltimate?gun.shot():null;
 const muzzle=isChannelStaff(item)||item.family==='saber'||item.id==='calico-cat'?arena.presentation.vfx.channelMuzzle(localRoot,item):null;
 const origin=shot?.origin||muzzle?.toArray()||castBaseOrigin(controller.root.position.toArray());
 const direction=goldfishUltimate?cameraAimDirection(camera).toArray():
  shot?.direction||attackDirection(controller,camera,arena,roots,item,charge,new THREE.Vector3(...origin));
 return {weapon:item.id,origin,direction,castPoseV081:true,at:performance.now()};
}
function captureReleasedCast(item,charge){
 // Use the actual last displayed warning at release, not a new ray after
 // awaiting a network request, walking, turning the camera or lifting a staff.
 const warned=lastWarnedCast;
 return charge>=1&&warned?.weapon===item.id&&performance.now()-warned.at<350
  ?warned:sampleCast(item,charge);
}
// Mirror ordinary visual range only; server remains sole damage authority.
function normalVisualData(item,sample){
 const quality=weaponQuality(item,world?.profile?.fusion?.[item.id]),stats=attackStats(item,0);
 stats.range=+(stats.range*quality.range).toFixed(2);
 stats.radius=normalCastRadius(item,quality,stats.radius);
 if(item.family==='whip'&&!item.exotic){stats.range=+(Math.min(stats.range,4.7+(Math.max(1,item.tier||1)-1)*1.5)/3).toFixed(3);stats.radius=.16;}
 if(item.family==='swatter'&&!item.exotic){stats.range=Math.min(stats.range,1.55+(Math.max(1,item.tier||1)-1)*.2);stats.radius=.18;}
 if(item.family==='saber'){stats.range=Math.min(stats.range,(4.7+(Math.max(1,item.tier||1)-1)*1.5)/3);stats.radius=Math.min(stats.radius,.16);}
 const contact=normalMeleeFootprint(item);if(contact){stats.range=Math.min(stats.range,contact.range);stats.radius=Math.min(stats.radius,contact.radius);}
 if(item.id==='black-cat')stats.range=SNIPER_RANGE;
 stats.range*=equipmentTuning(world,item).rangeScale??1;
 return {...stats,...sample,weapon:item.id,owner:self?.key,charge:0,qualityTier:quality.tier,qualityScale:quality.visual,qualityDuration:quality.duration,flightMs:projectileFlightMs(item,false,stats.range),time:Date.now()};
}
function performAttack(charge=0,phase=null,captured=null,extra={},pendingCharge=null,stillValid=()=>true){
 if(ui.photoMode||wallPainter.active||world?.profile?.focusMode===true||ui.focusModePending||artEditor.mode==='replace'||artEditor.confirmingReplace)return;
 if(controller?.status?.freeze||world?.profile?.effects?.paralysis?.until>Date.now()){ui.toast('Paralysed: attacks disabled');return;}
 if(!controller?.enabled||performance.now()<(controller.stunUntil||0)||self?.role!=='fighter'||ui.panelName)return;
 const item=currentTunedWeapon()||itemById('water');
 // Centralized guard covers UI A/Q, canvas clicks, auto-charge and fusion.
 if(item.id==='black-cat'&&(gun.mode!==2||charge!==0||phase))return;
 if(item.id==='goldfish'&&gun.mode!==1&&charge<1)return;
 if(captured&&captured.weapon!==item.id)return;
 const sample=captured||sampleCast(item,charge);
 const {origin,direction}=sample;
 // A movement sample can be in flight over the socket; the Worker checks
 // this bounded cast origin against its authoritative player position.
 const inputId=crypto.randomUUID();
 const normal=!phase&&charge===0,ultimate=charge>=1&&(!phase||extra.startChannelV089===true),startedAt=performance.now();
 if(ultimate&&Number(world?.profile?.mana)+1e-6<weaponManaQuote(world,item,world.profile.fusion?.[item.id]).initial){ui.toast('NOT ENOUGH MANA');return;}
 // Send immediately unless an earlier charge mutation is still unconfirmed.
 const submit=()=>sendAction('attack',{origin,direction,castPoseV081:true,charge,...(phase?{phase}:{}),...extra,
  ...(normal||ultimate?{requestId:inputId,previewInputV089:true}:{}),
  ...(item.id==='black-cat'?{
   scoped:gun.mode===2,aimMode:'scope'
  }:{})},{throwOnError:phase==='channel'});
 const action=pendingCharge?Promise.resolve(pendingCharge).then(result=>result?.charging&&stillValid()&&world?.profile?.equipment?.weapon===item.id?submit():null):submit();
 const data=normal?normalVisualData(item,sample):ultimate?chargedVisualData(world,item,sample,self?.key,phase==='channel'):null;
 const preview=normal&&arena.presentation.previewNormal(localRoot,item,inputId,data);
 const chargedPreview=ultimate&&arena.presentation.previewUltimate(localRoot,item,inputId,data);
 if(preview||chargedPreview)beginContactPreview(inputId,item,data,startedAt);
 if(preview||chargedPreview){
  lastCombatPresentationAt=performance.now();combatSubmissionPending=true;
  const diag=window.templeAttackInputDiagnostics??=([]);
  const entry={id:inputId,weapon:item.id,transport:network.contactFastV093&&network.socket?.readyState===WebSocket.OPEN?'ws':'http',inputAt:startedAt,visualAt:performance.now(),submittedAt:null,ackAt:null};diag.push(entry);if(diag.length>32)diag.shift();
  playAttackAudio(item,1,ultimate,true);
  if(ultimate&&item.family!=='fire')audio.play('ultimate',.45);
  const reject=()=>{cancelContactPreview(inputId);arena.presentation.cancelMeleePreview(localRoot,inputId);if(chargedPreview)arena.presentation.cancelUltimatePreview(localRoot,inputId);};
  void action.then(result=>{entry.ackAt=performance.now();entry.accepted=!!result?.attackEvent;if(!entry.accepted)reject();else arena.outerCity?.finishPredictedContact(inputId);},()=>{entry.ackAt=performance.now();entry.accepted=false;reject();});
 }
 return action;
}
function performInteract(target=null){if(!controller||self?.role!=='fighter')return;const held=Object.entries(world?.artworks||{}).find(([,art])=>art.holder===self.key);if(held){artworkThrow.begin();return;}const near=target||arena.nearest(controller.root.position.toArray());if(!near)return;if(near.type==='plant')return;if(near.type==='coin')requestPickup('pickup-coin',near.id,'platformId');if(near.type==='drop')requestPickup('pickup-drop',near.id,'dropId');if(near.type==='artwork')requestPickup('pickup-artwork',near.id,'platformId');}

const localContactPreviews=new Map();
function cancelContactPreview(inputId){localContactPreviews.delete(inputId);arena.outerCity?.finishPredictedContact(inputId);}
function beginContactPreview(inputId,item,data,at){
 if(controller?.root&&insideSafeZone(controller.root.position.toArray()))return;
 try{
  for(const hit of previewImmediateBuildingDamage(world,item,data))arena.previewStructureContact(hit,inputId);
  const attacks=[data,...(data.fusionEchoes||[])].map(v=>({...v,flightMs:v.flightMs||projectileFlightMs(itemById(v.weapon)||item,!!v.ultimate,v.range)}));
  localContactPreviews.set(inputId,{at,previous:0,attacks,seen:new Set(),house:houseVisualContact(world,attacks[0]),end:Math.max(350,...attacks.map(v=>v.flightMs+300))});
  if(localContactPreviews.size>12)cancelContactPreview(localContactPreviews.keys().next().value);
  updateContactPreviews(at);
 }catch(error){console.warn('Local contact presentation',error);}
}
function updateContactPreviews(now=performance.now()){
 if(!localContactPreviews.size)return;
 if(controller?.root&&insideSafeZone(controller.root.position.toArray())){for(const id of localContactPreviews.keys())cancelContactPreview(id);return;}
 // No target scan or map allocation until a cast actually needs a sample.
 let due=false;
 for(const [id,cast] of localContactPreviews){const elapsed=Math.max(0,now-cast.at);if(elapsed>cast.end){localContactPreviews.delete(id);continue;}
  // Use the current render frame, independently of the 25 ms actor sampling.
  if(cast.house&&elapsed>=cast.house.at){
   arena.previewStructureContact(cast.house,id);cast.house=null;
  }
  if(elapsed-cast.previous>=25||elapsed===0)due=true;}
 if(!due)return;
 const targets=[];
 for(const player of (ambientPlayers.length?players.concat(ambientPlayers):players)){if(player.key===self?.key||player.role!=='fighter')continue;const root=roots.get(player.key),p=combatVital(player.key,player.profile);if(root?.visible&&p&&p.hp>0)targets.push({key:player.key,kind:'player',position:root.position.toArray(),hp:p.hp,immune:player.profile?.focusMode===true||player.profile?.gmInvincible===true||player.profile?.spawnProtectedUntil>Date.now(),root});}
 if(arena.monster?.visible&&world?.monster?.active)targets.push({...world.monster,key:world.monster.id,kind:'monster',position:arena.monster.position.toArray(),root:arena.monster});
 for(const {root,state} of arena.islandEnemies.extraLive)if(root.visible&&state?.active&&!state.focusProtected)targets.push({...state,key:state.id,kind:'monster',position:root.position.toArray(),root});
 const byKey=new Map(targets.map(t=>[t.key,t]));
 for(const [inputId,cast] of localContactPreviews){
  const elapsed=Math.max(0,now-cast.at);
  if(elapsed-cast.previous<25&&elapsed!==0)continue;
  for(const data of cast.attacks)for(const key of previewActorContacts(data,targets,cast.previous,elapsed)){
   if(cast.seen.has(key))continue;cast.seen.add(key);const t=byKey.get(key);if(!t)continue;
   // Only visual feedback is predicted, never numbers, HP, stun or movement.
   t.root.userData.hitFlashUntil=Math.max(t.root.userData.hitFlashUntil||0,now+250);
  }
  cast.previous=elapsed;
 }
}
let screenShakeUntil=0;
const heardStompLandings=new Set();
function update(dt,time,movementDt=dt,animationDt=dt,paperModal=false,paperVisualDt=0){
  let logicStage=performance.now();const nowMs=Date.now();
  if(queuedWorld){const pending=queuedWorld;queuedWorld=null;acceptWorldView(pending);}
  logicStage=recordCameraStage(4,logicStage);
  for(const [key,value] of combatVitals)if(value.revision<=(world?.revision??-1))combatVitals.delete(key);
  showFastLocalHealth();const currentVitals=combatVital(self?.key,world?.profile);
  if(!paperModal){renderer.getSize(overlaySize);damageNumbers.update(camera,overlaySize.x,overlaySize.y);if(!paperModal&&!contextLost&&!gpuAuxSuspended&&gun.mode!==2){const start=iphoneDiag?performance.now():0;vitalModels?.update(time,currentVitals?.hp||0,currentVitals?.maxHp||100);if(iphoneDiag&&performance.now()-start>=50)iphoneDiag.rare('hud-vital-cost',performance.now()-start);}}
  if(joined&&!paperModal){const start=iphoneDiag?performance.now():0;minimap.update(time,roots,self?.key,world?.monster,world?.monsters||[],world?.collector,ui.teamKeys,ui.teamColor,arena.artworks,world);if(iphoneDiag&&performance.now()-start>=50)iphoneDiag.rare('hud-minimap-cost',performance.now()-start);}
  logicStage=recordCameraStage(5,logicStage);
  if(joined&&controller){
   const debuffs=world?.profile?.effects||{};
   controller.status={freeze:(debuffs.freeze?.until||0)>nowMs||(debuffs.stun?.until||0)>nowMs,
      root:(debuffs.root?.until||0)>nowMs,
      confuse:(debuffs.confuse?.until||0)>nowMs,
      dazzle:(debuffs.dazzle?.until||0)>nowMs,
      paralysis:(debuffs.paralysis?.until||0)>nowMs};
   if(controller.status.paralysis&&(attackHeld||staffChannel))ui.emit('attack-cancel');
   // Desktop channel casts steer the camera with relative mouse movement
    // even without holding a mouse button. Mobile touch remains unchanged.
    controller.channelAiming=!!(attackHeld&&isChannelStaff(currentTunedWeapon()));
    writer.update();plantHover.update();controller.castMoveFactor=staffChannel?CAST_MOVE_FACTOR:1;const wasGrounded=controller.grounded;
    // Simulate movement in short physics slices using WALL-CLOCK elapsed
    // time. The previous global 50ms cap made gameplay run in slow motion
    // after each shader compile or destruction hitch, then fight the Worker.
  // Only move after authority has accepted this seat's spawn. HTTP join is
  // allowed to paint the scene before WS opens, but cannot advance the pose.
  controller.awaitingSpawn=self?.role==='fighter'&&!network.spawnConfirmed;
  const simulationDt=Math.max(0,Math.min(.24,movementDt));
    const substeps=Math.max(1,Math.ceil(simulationDt/(1/40)));
    let state;
    for(let step=0;step<substeps;step++)state=controller.update(simulationDt/substeps,step===substeps-1);
     if(iphoneDiag&&iphoneFirstWalk&&state?.animation==='walk'){iphoneFirstWalk=false;iphoneDiag.mark('first-walk');}
    if(!wasGrounded&&controller.grounded)audio.play('land',.95);arena.setPlayerAnimation(localRoot,state.animation);if(!(writer.active&&writer.legacy)&&self?.role==='fighter')network.sendState(state);const remotePositionAlpha=1-Math.exp(-dt*11),remoteRotationAlpha=1-Math.exp(-dt*12);for(const [key,target] of remoteTargets){const root=roots.get(key);if(!root)continue;root.position.lerp(target.position,remotePositionAlpha);root.rotation.y=lerpAngle(root.rotation.y,target.rotation,remoteRotationAlpha);arena.setPlayerAnimation(root,target.animation);}const near=arena.nearest(localRoot.position.toArray()),holding=hasHeldArtwork(world?.artworks,self.key);if(!holding&&artworkThrow.started!==null)artworkThrow.cancel();controller.holdingArt=holding;ui.setNear(near,holding,artEditor.mode==='replace'||artEditor.confirmingReplace);if(buildPlacement)updateBuildPlacement(buildPlacement);if(self?.role==='fighter')void pickups.poll(world,localRoot.position,self.key,performance.now(),nowMs);const profile=world?.profile;if(profile?.deadUntil>Date.now())ui.death(profile.deadUntil,profile.lastKilledBy?.name||'');}
  // Controller physics, network.sendState, damage and world receipts above
  // remain on their original frame clock. Only hidden presentation is
  // serviced at a low rate to retire old effects without accumulating them.
  if(paperModal&&!paperVisualDt)return;
  if(paperModal)dt=animationDt=paperVisualDt;
  platformDelete.update();
  collectorView.update(time,camera);
  for(const view of extraCollectorViews)view.update(time,camera);
  updateAmbientPresentation(performance.now());
  statusVisuals.update(dt);
  const castingItem=currentTunedWeapon();
  if(localRoot){
   localRoot.userData.staffCasting=!!(attackHeld&&isChannelStaff(castingItem));
   // Render the live native #08 / #29 on the EXACT ray that the next
    // authoritative cast will transmit, not on the old screen-center ray.
    const staffAimActive=!!(localRoot.userData.staffCasting||performance.now()<(localRoot.userData.staffCastingUntil||0));
   const muzzle=staffAimActive&&castingItem&&isChannelStaff(castingItem)?arena.presentation.vfx.channelMuzzle(localRoot,castingItem):null;
    localRoot.userData.staffAimDirection=staffAimActive&&castingItem&&isChannelStaff(castingItem)&&controller
     ?attackDirection(controller,camera,arena,roots,castingItem,1,muzzle)
     :cameraAimDirection(camera).toArray();
    const curved=!!(staffAimActive&&castingItem&&['lightning','beam'].includes(castingItem.family)&&
     isChannelStaff(castingItem)&&controller&&muzzle);
    if(curved){
     const forward=new THREE.Vector3(...localRoot.userData.staffAimDirection).normalize();
     // Read the SAME movement vector used by PlayerController's keyboard or
     // touch joystick, projected perpendicular to the live camera ray.
     // Leftward input produces a negative bend, rightward a positive bend.
     localRoot.userData.staffStrafe=lateralBeamInput(
      controller.direction,forward,controller.speed>.02&&controller.enabled);
     const targets=[];
     const monsters=[world?.monster,...(world?.monsters||[])];
     for(const enemy of monsters)if(enemy?.active&&Array.isArray(enemy.position))
      targets.push(new THREE.Vector3(...enemy.position).add(new THREE.Vector3(0,1.1,0)));
     for(const [key,root] of roots)if(root!==localRoot&&root.visible&&
      players.some(p=>p.key===key&&p.role==='fighter'))
      targets.push(root.position.clone().add(new THREE.Vector3(0,1.05,0)));
     const end=targetOnBeam(muzzle,forward,
      Math.max(2,Math.min(18,Number(castingItem.range)||18)),targets,1.6);
     localRoot.userData.staffTargetPoint=end?.toArray()||null;
    }else{
     localRoot.userData.staffStrafe=0;
     localRoot.userData.staffTargetPoint=null;
    }
  }
  updateContactPreviews();
  logicStage=recordCameraStage(6,logicStage);
  const backgroundBusy=combatPresentationPriority()||gpuFrames.stallActive||gpuFrames.skipStreak>=2;
  arena.updateGalleryAdmission(performance.now(),backgroundBusy);
  arena.update(dt,time,camera,roots,localRoot,combatVital,animationDt,contextLost||gpuAuxSuspended||paperModal,backgroundBusy);
  logicStage=recordCameraStage(7,logicStage);
  if(arena.monster)updateHitFlash(arena.monster,performance.now());
  for(const {root} of arena.islandEnemies.extraLive)updateHitFlash(root,performance.now());
  // The outbound/returning giraffe is the actual thrown weapon. Do not
  // keep a duplicate giraffe in its wielder's hand during the 2.3s flight.
  for(const actor of roots.values())if(actor.userData?.blade&&
   actor.userData?.equipment?.weapon==='giraffe'||
   actor.userData?.blade&&actor.userData?.giraffeHideUntil){
   if(actor.userData.blade)actor.userData.blade.visible=
    !(performance.now()<(actor.userData.giraffeHideUntil||0));
  }
  for(const mob of [world?.monster,...(world?.monsters||[])])for(const skill of mob?.skills||[]){
   if(skill.motion!=='stomp'||skill.phase!=='active'||nowMs<skill.start+(skill.end-skill.start)*.76||heardStompLandings.has(skill.id))continue;
   heardStompLandings.add(skill.id);if(heardStompLandings.size>128)heardStompLandings.delete(heardStompLandings.values().next().value);
   if(!paperModal&&localRoot&&Math.hypot(localRoot.position.x-skill.aim[0],localRoot.position.z-skill.aim[2])<48){audio.play('stomp',.8);audio.play('ground-crack',.95);}
  }
  updateKnockdowns();arena.remoteAimTargets=[...roots.values()].filter(r=>r!==localRoot);for(const [key,root] of roots){const dead=root.userData.deadUntil>Date.now();if(root.userData.ambientNpc){if(dead&&!root.userData.burstDead&&!root.userData.ambientOffscreen){bursts.play(root.position,'death-'+key+'-'+root.userData.deadUntil);if(!paperModal)audio.play('explosion',.35);}root.userData.burstDead=dead;root.visible=!dead&&!root.userData.ambientOffscreen;continue;}if(dead&&!root.userData.burstDead){bursts.play(root.position,'death-'+key+'-'+root.userData.deadUntil);if(root!==localRoot&&!paperModal)audio.play('explosion',.35);}root.userData.burstDead=dead;root.visible=!dead&&performance.now()>=(root.userData.plantHiddenUntil||0)&&(key===self?.key?self.role==='fighter':root.visible||players.find(p=>p.key===key)?.role==='fighter');}updatePlayerSpeech();artworkThrow.update();bursts.update(dt,renderer.domElement.height);levelUp.update(performance.now(),renderer.domElement.height);for(const root of roots.values())if(!root.userData.ambientOffscreen)faceHealthBar(root,camera);if(arena.monster&&world?.monster){const hp=combatVital(world.monster.id,world.monster);setHealthBar(arena.monster,hp.hp,hp.maxHp,ENEMY_HEIGHT+.65);faceHealthBar(arena.monster,camera);}gun.update();gun.pose(arena.presentation);
  const heldItem=castingItem||itemById('clam');
  if(chargeStarted!==null&&!staffChannel&&attackHeld&&world?.profile&&Number(world.profile.mana)+1e-6<weaponManaQuote(world,heldItem,world.profile.fusion?.[heldItem.id]).initial)stopInsufficientCharge();
  if(heldItem.id!=='black-cat'&&attackHeld&&attackHoldStarted!==null&&chargeStarted===null&&!chargeRequest&&
     performance.now()-attackHoldStarted>=STAFF_TAP_MAX_MS)startHeldCharge();
  const charge=heldItem.id==='black-cat'||chargeStarted===null?0:Math.min(1,(performance.now()-chargeStarted)/(heldItem?.chargeMs||1500));
  // First 250ms is a tap window, then progress becomes visible from 0%. No staff may continuously cast during
  // the charging window; the very first sustained pulse is the ultimate.
  if(attackHeld&&charge>=1&&isChannelStaff(heldItem)&&heldItem?.family!=='ice'&&!staffChannel)
   beginStaffChannel();
  if(staffChannel){
   if(!attackHeld||!isChannelStaff(heldItem)||heldItem.id!==staffChannel.weapon||!controller.enabled){
    const pending=staffChannelPromise,acknowledged=staffChannel.ready;staffChannel=null;++staffChannelSerial;
    void requestStaffChannelStop(acknowledged,pending,()=>sendAction('attack',{phase:'channel-stop'}));
   }else if(staffChannel.ready&&!staffChannelBusy&&performance.now()-staffChannelShotAt>=channelInterval(heldItem)+(heldItem.family==='fire'&&!heldItem.exotic?9:45)){
    const cost=weaponManaQuote(world,equippedItem(world.profile,itemById(heldItem.id)||heldItem),world.profile?.fusion?.[heldItem.id]).pulse;
    if(Number(world?.profile?.mana)+1e-6<cost){staffChannel=null;attackHeld=false;chargeStarted=null;arena.presentation.vfx.stopChannel(localRoot);ui.toast('NOT ENOUGH MANA');void sendAction('attack',{phase:'channel-stop'});}
    else{
    staffChannelShotAt=performance.now();staffChannelBusy=true;
    void Promise.resolve(performAttack(1,'channel')).catch(error=>{if(/not enough mana|channel is not active/i.test(error.message||'')&&staffChannel){staffChannel=null;attackHeld=false;chargeStarted=null;arena.presentation.vfx.stopChannel(localRoot);ui.toast('NOT ENOUGH MANA');void sendAction('attack',{phase:'channel-stop'});}}).finally(()=>{staffChannelBusy=false;});
    }
   }
  }
   // Show the configured healing on every frame-clock second of a server-approved flower
   // channel, including at full HP and without requiring state broadcasts.
   const healNow=Date.now();
   if(staffChannel?.ready&&heldItem?.family==='petal'&&localRoot&&
      Number(world?.profile?.hp)>0&&!(world?.profile?.deadUntil>healNow)){
    if(healNow-lastHealVisualAt>=1000){
     lastHealVisualAt=healNow;
     const amount=bloomHealRate(world,heldItem);
     if(amount>0)damageNumbers.receive([{id:++healVisualSeq,time:healNow,kind:'heal',amount,
      position:[localRoot.position.x,localRoot.position.y+2.15,localRoot.position.z]}]);
    }
   }else lastHealVisualAt=0;
  if(charge>=1&&!isChannelStaff(heldItem)&&heldItem?.autoCharge&&!autoChargeBusy){
   autoChargeBusy=true;const pending=chargeRequest,releaseAim=captureReleasedCast(heldItem,1);chargeStarted=null;
   Promise.resolve(performAttack(1,null,releaseAim,{},pending)).then(()=>{if(attackHeld&&controller?.enabled&&!ui.panelName){chargeRequest=null;startHeldCharge();}}).finally(()=>autoChargeBusy=false);
  }
  arena.presentation.charging(localRoot,charge);
  const chargedWeapon=castingItem;
  if(charge>.08&&!staffChannel&&chargedWeapon&&controller){
   const cast=sampleCast(chargedWeapon,1);
   chargePreview.update(localRoot,chargedWeapon,charge,cast.direction,arena,world?.profile?.fusion?.[chargedWeapon.id]||null,cast.origin,dt);
   lastWarnedCast=cast;
  }else{chargePreview.hide();lastWarnedCast=null;}
  const attackButton=document.getElementById('attack-button'),charging=charge>0||!!staffChannel||artworkThrow.started!==null,chargeStyle=`${(artworkThrow.started!==null?artworkThrow.progress:charge)*100}%`;if(attackButton.classList.contains('charging')!==charging)attackButton.classList.toggle('charging',charging);if(attackButton.style.getPropertyValue('--charge')!==chargeStyle)attackButton.style.setProperty('--charge',chargeStyle);artEditor.update();for(let i=effects.length-1;i>=0;i--){const effect=effects[i];effect.age+=dt;effect.material.opacity=Math.max(0,1-effect.age/effect.duration);effect.scale.setScalar(1+effect.age*3);if(effect.age>=effect.duration){effect.removeFromParent();effect.geometry.dispose();effect.material.dispose();effects.splice(i,1);}}
  recordCameraStage(8,logicStage);
}

let lastFrameFaultAt=0,lastRenderFaultAt=0,contextLost=false,lastHealthSampleAt=0;
// Local-only render-stage profiling. Fixed-size counters, no per-frame history
// allocation, GPU synchronization, extra network requests or visual changes.
const cameraStageNames=['grass','city','residency','renderSubmit','worldSync','hudAndMinimap','controllerAndActors','arenaUpdate','remainingLogic','gpuPoll','maintenance','portrait'];
const submitPeak=iphoneDiag?new Float64Array(10):null;
const diagnosticStagePeak=iphoneDiag?new Float64Array(cameraStageNames.length):null,diagnosticStageTotal=iphoneDiag?new Float64Array(cameraStageNames.length):null,diagnosticStageCount=iphoneDiag?new Uint32Array(cameraStageNames.length):null;
const cameraStageTotal=new Float64Array(cameraStageNames.length),cameraStagePeak=new Float64Array(cameraStageNames.length),cameraStageCount=new Uint32Array(cameraStageNames.length);
function recordCameraStage(i,started){const now=performance.now();const ms=now-started;if(diagnosticStagePeak){diagnosticStagePeak[i]=Math.max(diagnosticStagePeak[i],ms);diagnosticStageTotal[i]+=ms;diagnosticStageCount[i]++;}if(!profileRender)return now;cameraStageTotal[i]+=ms;cameraStagePeak[i]=Math.max(cameraStagePeak[i],ms);cameraStageCount[i]++;runtimeStalls.lastStage=cameraStageNames[i];runtimeStalls.lastStageMs=ms;return now;}
function takeCameraStages(reset=true){const result={};for(let i=0;i<cameraStageNames.length;i++){const n=cameraStageCount[i];result[cameraStageNames[i]]={samples:n,meanMs:n?Math.round(cameraStageTotal[i]/n*100)/100:0,maxMs:Math.round(cameraStagePeak[i]*100)/100};}if(reset){cameraStageTotal.fill(0);cameraStagePeak.fill(0);cameraStageCount.fill(0);}return result;}
const gameReleaseVersion=document.getElementById('entry-version')?.textContent.match(/V\d+/)?.[0]||'unknown';
const runtimeHealthKey='temple-render-health-v032';
// Pending fences are not removed until the browser confirms loss or completion.
let gpuAuxSuspended=false,gpuRecoveryState='idle';
const gpuRecoveryNotice=document.getElementById('gpu-recovery-notice');
const gpuRecoveryDetail=document.getElementById('gpu-recovery-detail');
function showGpuRecovery(state){
 if(!roomSceneReady||!gpuRecoveryNotice||!gpuRecoveryDetail)return;
 if(gpuRecoveryNotice.dataset.state===state)return;
 gpuRecoveryNotice.dataset.state=state;
 gpuRecoveryDetail.textContent=state==='lost'?'瀏覽器的 3D 繪圖中斷，正在等候恢復。':'顯示卡暫時沒有回應，正在等候恢復。';
 gpuRecoveryNotice.hidden=false;
}
function clearGpuRecovery(){
 if(!gpuRecoveryNotice||gpuRecoveryNotice.hidden)return;
 gpuRecoveryNotice.hidden=true;delete gpuRecoveryNotice.dataset.state;
}
document.getElementById('gpu-recovery-reload')?.addEventListener('click',()=>location.reload());

function suspendGpuAuxiliary(){
 if(gpuAuxSuspended)return;
 gpuAuxSuspended=true;
 // The item PNG cache is still usable; postpone uncached GPU work only.
 // No wait is installed during initial boot, which is outside the world loop.
 if(roomSceneReady)setItemPreviewGpuSuspended(true);
 if(portraitRefreshFrame!==null){cancelAnimationFrame(portraitRefreshFrame);portraitRefreshFrame=null;}
 try{portraitViewport.close();releaseIdleItemPreviewRenderer();}catch(error){console.warn('Portrait suspension failed',error);}
 try{arena.pauseArtworkVideos();}catch(error){console.warn('Media suspension failed',error);}
}
let iphoneFirstFrame=true,iphoneRecoveryFrame=false,iphoneFirstWalk=true,iphoneIdleStart=0,iphoneIdleIndex=0;
const iphoneIdleMilestones=[5000,10000,20000,40000,60000,90000,120000];
// One explicit migration operation for an authenticated desktop GM; never encode
// an existing gallery on a normal viewer or mobile game session.
let renderMigration=null;
function renderMigrationStatus(message,active){
 ui.renderMigrationStatus=message;ui.renderMigrationActive=active;
 const output=ui.content.querySelector('[data-gm-render-status]');if(output)output.textContent=message;
 const button=ui.content.querySelector('[data-gm-action="compile-artwork-renders"]');if(button)button.disabled=active;
}
window.templeCompileExistingArtworks=()=>{
 if(!joined||!roomSceneReady||!gmEditingEnabled(self?.profile)||coarse)throw Error('Desktop GM session required');
 if(renderMigration)return renderMigration;
 renderMigrationStatus('Checking saved artwork assets…',true);
 const status=p=>'LOD proxies '+p.completed+' · Existing '+p.skipped+' · Original retained '+p.failed+' · Total '+p.total;
 renderMigration=migrateArtworkLODs(network,world.customArtworks,p=>renderMigrationStatus(status(p),true)).then(p=>{renderMigrationStatus(status(p)+' · Re-enter to use saved LOD proxies',false);return p;},error=>{renderMigrationStatus(String(error.message||error),false);throw error;}).finally(()=>{renderMigration=null;});return renderMigration;
};
ui.addEventListener('gm-compile-artwork-renders',()=>{try{window.templeCompileExistingArtworks().catch(error=>ui.toast(error.message));}catch(error){ui.toast(error.message);}});
const gpuFrames=new GPUFrameQueue(renderer.getContext(),true,2,()=>performance.now(),{onStall:status=>{
 // A slow fence is not context loss. Forcing a reset here discards every
 // resident GPU resource and makes recovery itself a peak allocation.
 gpuRecoveryState='stalled';
 iphoneDiag?.mark(lowPeakGalleryEntry()?'mobile-gpu-stall':'desktop-gpu-stall',status.pending,status.oldestPendingMs);
 showGpuRecovery('stalled');
 // A stalled main queue was still sharing the device with HUD/portrait and
 // artwork video work on every logic frame. Stop these competing submissions
 // only during an observed stall, not ordinary 1–2-fence backpressure.
 suspendGpuAuxiliary();
}});
iphoneDiag?.setProbe(()=>{
 if(submitPeak[0]>=50)iphoneDiag.mark('play-submit-peak',...submitPeak);
 submitPeak[0]=0;
 if(diagnosticStagePeak){const rank=Array.from(diagnosticStagePeak.keys()).sort((a,b)=>diagnosticStagePeak[b]-diagnosticStagePeak[a]);const values=rank.slice(0,3).flatMap(i=>[i,diagnosticStagePeak[i],diagnosticStageCount[i]?diagnosticStageTotal[i]/diagnosticStageCount[i]:0]);if(diagnosticStageCount.some(n=>n))iphoneDiag.mark('play-stage-cost',...values);diagnosticStagePeak.fill(0);diagnosticStageTotal.fill(0);diagnosticStageCount.fill(0);}geometryCapture?.sample();const city=arena.outerCity,s=city?.rubblePacking;if(s)iphoneDiag.mark('city-rubble-packing',s.pieces,s.sourceMeshes,s.triangles,s.sourceBytes,s.packedBytes,city.chunks.size,city.preparingChunks.size,city.chunkBuildQueue.length,Number(!!city.chunkBuildCurrent),city.chunkBuildCurrent?.pieces.length||0,s.archivedBytes||0);if(arena.largeArtworkUploads)iphoneDiag.mark('artwork-gpu-budget',...arena.largeArtworkUploads.pressureSnapshot());const a=arena.originalImageDiagnostics(),j=a.largeJPEG;iphoneDiag.mark('artwork-native-residency',a.uniqueSources,a.estimatedDecodedBytes,j.sources,j.estimatedNativeBytes,j.gpuAndBlobOnly,j.blobBytes,j.estimatedResidentRGBA8Bytes,j.residentGPUHandles,j.decodeInFlight,j.failures);iphoneDiag.mark('gallery-lifecycle',...arena.galleryLifecycleDiagnostics());iphoneDiag.mark('gallery-mip-usage',...arena.galleryMipUsageDiagnostics());return [Number(joined),Number(roomSceneReady),renderer.info.memory.textures,renderer.info.memory.geometries,renderer.info.programs?.length||0,arena.customLoads.size,gpuFrames.pending.length,Number(contextLost),lastSuccessfulSubmissionAt?performance.now()-lastSuccessfulSubmissionAt:-1,renderer.info.render.calls];});
let previousRuntimeHealth=null;try{previousRuntimeHealth=JSON.parse(localStorage.getItem(runtimeHealthKey)||localStorage.getItem('temple-render-health-v029')||localStorage.getItem('temple-render-health-v024')||localStorage.getItem('temple-render-health-v023')||'null');}catch{}
const renderMemory=new RenderMemoryManager({mobile:coarse,deferSceneRetirement:true});
const appleTouch=useStablePaintPixels();
const renderDiagnostics=window.templeRenderDiagnostics={contextLosses:0,contextRestores:0,renderFaults:0,lastError:null,previousRuntimeHealth,sessionStartedAt:Date.now(),samples:[]};
const runtimeStalls={frames:0,over50:0,over250:0,maxGapMs:0,lastFrameAt:0,lastStage:null,lastStageMs:0,logicFaults:0,longTasks:0,maxLongTaskMs:0};
// Live fixed-size counters survive idle-sampling starvation; no new timer.
renderDiagnostics.runtime=()=>({...runtimeStalls,gpu:gpuFrames.diagnostics(),stages:takeCameraStages(false),contextLost,gpuRecoveryState,gpuAuxSuspended,lastSuccessfulSubmissionAt});
if(profileRender&&globalThis.PerformanceObserver?.supportedEntryTypes?.includes('longtask'))try{const observer=new PerformanceObserver(list=>{for(const entry of list.getEntries()){runtimeStalls.longTasks++;runtimeStalls.maxLongTaskMs=Math.max(runtimeStalls.maxLongTaskMs,entry.duration);}});observer.observe({entryTypes:['longtask']});}catch{}
// Tiny, event-bound crash breadcrumb: never traverse the scene or serialize
// a world/profile when opening a menu. Survives a WebKit reload where no
// contextlost event was delivered.
const gmMemoryKey='temple-gm-memory-stage-v212';
try{renderDiagnostics.previousGmMemory=JSON.parse(localStorage.getItem(gmMemoryKey)||'null');}catch{}
ui.addEventListener('inventory-memory-stage',event=>{
 const {stage,name,previousPanel}=event.detail;
 if(stage==='mounted'){if(iphoneDiag)iphoneDiag.rare('inventory-mount-cost',name==='bag'?1:name==='shop'?2:0,event.detail.elapsed,event.detail.cells);return;}
 if(iphoneDiag)iphoneDiag.rare('inventory-'+(stage==='closed'?'close':stage==='before-mount'?'before-mount':'stage'),name==='bag'?1:name==='shop'?2:0,renderer.info.memory.textures,renderer.info.memory.geometries);
 if(!playerSocial.portrait()&&portraitViewport.canvas&&(stage==='closed'||name!=='bag'||previousPanel!==name))portraitViewport.close();
 releaseIdleItemPreviewRenderer();arena.releaseIdleModelDecoder();
});
ui.addEventListener('gm-memory-stage',event=>{
 const stage=event.detail.stage;
 if(stage==='before-mount'){
  // Free ONLY idle, unrelated contexts/decoders before DOM/compositor allocates.
  if(portraitViewport.canvas&&!playerSocial.portrait())portraitViewport.close();
  releaseIdleItemPreviewRenderer();arena.releaseIdleModelDecoder();
 }
 const checkpoint={version:gameReleaseVersion,stage,time:Date.now(),textures:renderer.info.memory.textures,geometries:renderer.info.memory.geometries,programs:renderer.info.programs?.length||0,decoderWorkers:arena.dracoLoader.workerPool.length,decoderWorkersReleased:arena.decoderWorkersReleased};
 renderDiagnostics.gmMemory=checkpoint;
 try{localStorage.setItem(gmMemoryKey,JSON.stringify(checkpoint));}catch{}
});
const wantedMemoryKey='temple-wanted-memory-stage-v249';
try{renderDiagnostics.previousWantedMemory=JSON.parse(localStorage.getItem(wantedMemoryKey)||'null');}catch{}
ui.addEventListener('wanted-memory-stage',event=>{
 const {stage,name}=event.detail;
 if(stage==='before-mount'){
  if(portraitViewport.canvas&&!playerSocial.portrait())portraitViewport.close();
  releaseIdleItemPreviewRenderer();arena.releaseIdleModelDecoder();
 }
 const checkpoint={version:gameReleaseVersion,stage,name,time:Date.now(),textures:renderer.info.memory.textures,geometries:renderer.info.memory.geometries,programs:renderer.info.programs?.length||0,gpuPending:gpuFrames.pending.length};
 renderDiagnostics.wantedMemory=checkpoint;try{localStorage.setItem(wantedMemoryKey,JSON.stringify(checkpoint));}catch{}
});
function persistRenderHealth(sample){try{localStorage.setItem(runtimeHealthKey,JSON.stringify(sample));}catch{}}
function healthCheckpoint(state){if(renderDiagnostics.latest)persistRenderHealth({...renderDiagnostics.latest,state,time:Date.now(),contextLosses:renderDiagnostics.contextLosses,contextRestores:renderDiagnostics.contextRestores,renderFaults:renderDiagnostics.renderFaults});}
window.addEventListener('pagehide',()=>{clearIdleWantedAtlas();healthCheckpoint('pagehide');});
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearIdleWantedAtlas();healthCheckpoint(document.hidden?'hidden':'visible');});
window.addEventListener('pageshow',()=>healthCheckpoint('visible'));
let maintenanceHandle=null,nextMaintenanceProbeAt=0,lastPoolSweepAt=0,lastNativeSweepAt=0,lastNativeScratchAt=0,lastMaintenanceAt=0,nextNativeSweepProbeAt=0,detailRequested=false;
renderDiagnostics.requestDetailedMemory=()=>{detailRequested=true;};
// The frame owns only gameplay/visibility/wake. Reclamation, diagnostic
// traversal and synchronous storage are a separate idle lane. No new RAF.
function runRenderMaintenance(deadline){
 maintenanceHandle=null;const started=performance.now();
 try{runRenderMaintenanceWork(deadline);}catch(error){console.warn('Render maintenance failed',error);}finally{recordCameraStage(10,started);}
}
function runRenderMaintenanceWork(deadline){
 // The auxiliary lane remains held until the first successful world frame.
 // A restored, live main context still needs the existing bounded retirement
 // and original-image confirmation lane even if that frame is artwork-gated.
 if(!assetsReady||!joined||document.hidden||contextLost||gpuRecoveryWarmJob)return;
 const now=performance.now();
 if(drawingEditorForeground()){
  // The device capture showed 32 queued retirements frozen for the entire
  // drawing window while the scene was already over its memory budget.
  // Use only real idle time and the existing bounded retirement coordinator.
  // Never render, allocate new visual assets, or scan a full scene here.
  nextMaintenanceProbeAt=now+300;
  if(deadline.didTimeout||deadline.timeRemaining()<4||gpuFrames.pending.length)return;
  lastMaintenanceAt=now;renderMemory.beginMaintenance();
  arena.largeArtworkUploads?.maintain(renderMemory,1);
  if(!graphicsResizePending&&deadline.timeRemaining()>=2)renderMemory.advanceSceneRetirement(1,camera,{idleArchive:false,mediaFirst:true});
  if(deadline.timeRemaining()>=2&&renderMemory.frameRetires===0)renderMemory.advancePoolRetirement(1,16);
  if(now-lastNativeScratchAt>=5000&&deadline.timeRemaining()>=2){lastNativeScratchAt=now;arena.retireIdleMediaScratch(now,renderMemory);}
  return;
 }
 // A timeout may reclaim one cold resource and inspect a bounded pool slice.
 // Never scan/sort an entire pool or sample diagnostics on a forced deadline.
 const ample=!deadline.didTimeout&&deadline.timeRemaining()>=4;
 // Some browsers repeatedly deliver 0–3 ms callbacks before timeout.
 // Carry elapsed time across callbacks, using only the bounded timeout path.
 if(!ample&&!deadline.didTimeout&&now-lastMaintenanceAt<1000){
  // A new idle callback per RAF cannot create idle time. Back off only
  // maintenance probes that performed no work, never simulation/rendering.
  nextMaintenanceProbeAt=Math.min(now+250,lastMaintenanceAt+1000);return;
 }
 nextMaintenanceProbeAt=0;
 lastMaintenanceAt=now;renderMemory.beginMaintenance();
 arena.largeArtworkUploads?.maintain(renderMemory,ample?Infinity:1);
 if(ample&&gpuFrames.pending.length)gpuFrames.reapCompleted();
 // Idle decoder scratch is independent of scene traversal. A busy GPU
 // must not indefinitely pin full-resolution readback canvases.
 if(now-lastNativeScratchAt>=5000){lastNativeScratchAt=now;arena.retireIdleMediaScratch(now,renderMemory);}
 // A skipped GPU submission leaves the previous visibility epoch intact,
 // but a camera turn can make those retirement decisions obsolete. Keep the
 // candidates until a fresh observation; never retire then immediately wake.
 if(!graphicsResizePending)renderMemory.advanceSceneRetirement(ample?Infinity:1,camera,{idleArchive:ample&&deadline.timeRemaining()>=4&&gpuFrames.pending.length<gpuFrames.limit&&!combatPresentationPriority(now)&&now-lastCombatPresentationAt>=350,mediaFirst:arena.largeArtworkUploads?.scenePressure()===true});
 if(ample||renderMemory.frameRetires===0)renderMemory.advancePoolRetirement(ample?Infinity:1,ample?64:16);
 const vfx=arena.presentation.vfx;
 // The old V215 ample-idle requirement could prevent discovery indefinitely
 // on a busy iPad. Start a bounded scan, even on a forced maintenance slice.
 if(!renderMemory.poolScan&&!renderMemory.retireCandidates.length&&now-lastPoolSweepAt>=5000){
  lastPoolSweepAt=now;
  renderMemory.beginPoolScan(vfx.idlePoolGroups().concat(statusVisuals.idlePoolGroups()),now);
 }
 if(renderMemory.poolScan)renderMemory.advancePoolScan(ample&&deadline.timeRemaining()>=2?64:16);
 if(ample&&deadline.timeRemaining()>=4&&gpuFrames.pending.length<gpuFrames.limit&&(detailRequested||now-lastNativeSweepAt>=5000)){
  lastNativeSweepAt=now;nextNativeSweepProbeAt=0;arena.releaseIdleModelDecoder();arena.retireUnusedBuildTextures(renderMemory);
  if(detailRequested){renderMemory.sweepPools(vfx.idlePoolGroups().concat(statusVisuals.idlePoolGroups()),now,scene,true,Infinity);detailRequested=false;}
 }else if(now-lastNativeSweepAt>=5000)nextNativeSweepProbeAt=now+250;
 if(ample&&deadline.timeRemaining()>=2&&gpuFrames.pending.length<gpuFrames.limit){renderMemory.advanceAccounting();if(profileRender&&deadline.timeRemaining()>=2)recordRenderHealth(now);}
}
function scheduleRenderMaintenance(now){
 // Cleanup must not depend on opt-in diagnostics generating extra idle tasks.
 // An exhausted pool scan does not prove the native decoder/texture sweep ran.
 const nativeSweepDue=now-lastNativeSweepAt>=5000&&now>=nextNativeSweepProbeAt;
 if(now<nextMaintenanceProbeAt||maintenanceHandle!==null||!(renderMemory.hasPendingMaintenance()||arena.largeArtworkUploads?.hasMaintenance()||detailRequested||now-lastPoolSweepAt>=5000||now-lastNativeScratchAt>=5000||nativeSweepDue))return;
 if(typeof requestIdleCallback==='function')maintenanceHandle=requestIdleCallback(runRenderMaintenance,{timeout:1000});
 else if(performance.now()-last<4||now-lastMaintenanceAt>=1000){
  maintenanceHandle=setTimeout(()=>{const remaining=Math.max(0,8-(performance.now()-last));runRenderMaintenance({didTimeout:remaining<4&&performance.now()-lastMaintenanceAt>=1000,timeRemaining:()=>remaining});},0);
 }
}
// Optional preview readout. Reuse actual successful frame counts and the
// existing action-response history. No additional probes or rendering loop.
if(window.TEMPLE_CONFIG?.preview&&new URLSearchParams(location.search).get('perf')==='1'){
 const hud=document.createElement('output');
 hud.id='preview-performance';
 hud.style.cssText='position:fixed;left:6px;bottom:6px;z-index:2147483001;background:#09171ee6;color:#baffdf;padding:5px 8px;pointer-events:none;font:12px monospace;white-space:pre';
 document.body.append(hud);
 let prior=0;
 setInterval(()=>{
  if(document.hidden)return;
  const works=world?.customArtworks||[],action=network.actionTimings.at(-1);
  const installed=works.reduce((n,a)=>n+Number(arena.artworks.has(a.id)),0);
  const skipped=gpuFrames.skipped-prior;prior=gpuFrames.skipped;
  const response=action&&Date.now()-action.at<15000?action.elapsedMs+' ms':'—';
  hud.textContent=Math.round(fps)+' FPS   GPU 略過 '+skipped+' 幀   操作回應 '+response+'   展品 '+installed+'/'+works.length;
 },1000);
}
function summarizeFrameIntervals(samples=frameSamples){
 const n=samples.length;if(!n)return {samples:0,p50Ms:0,p95Ms:0,p99Ms:0,maxMs:0,over33Ms:0,over50Ms:0};
 const ordered=samples.slice().sort((a,b)=>a-b),round=v=>Math.round(v*100)/100;
 let over33Ms=0,over50Ms=0;for(const ms of ordered){if(ms>1000/30)over33Ms++;if(ms>50)over50Ms++;}
 return {samples:n,p50Ms:round(ordered[Math.ceil(n*.50)-1]),p95Ms:round(ordered[Math.ceil(n*.95)-1]),p99Ms:round(ordered[Math.ceil(n*.99)-1]),maxMs:round(ordered[n-1]),over33Ms,over50Ms};
}
// Only an authenticated GM can copy a bounded local performance snapshot.
// No player identity, artwork title/ID, messages, token, or network request.
ui.addEventListener('gm-copy-runtime',async()=>{
 if(!gmEditingEnabled(self?.profile)||!ui.isGM()||ui.panelName!=='gm')return;
 const timing={raf:summarizeFrameIntervals(performanceSamples.frame),logic:summarizeFrameIntervals(performanceSamples.logic),submission:summarizeFrameIntervals(performanceSamples.submit),submissionGap:summarizeFrameIntervals(performanceSamples.submissionGap)};
 const health=renderDiagnostics.latest,prior=renderDiagnostics.previousRuntimeHealth;
 const brief=h=>h?{version:h.version,time:h.time,state:h.state,frameTiming:h.frameTiming,gpuPending:h.gpuPending,gpuSkipped:h.gpuSkipped,textures:h.textures,geometries:h.geometries,programs:h.programs,contextLosses:h.contextLosses,renderFaults:h.renderFaults}:null;
 const videos=arena.iphoneVideoCounts(),info=renderer.info;
 const report={schema:'ggtemple-gm-runtime-v1',version:gameReleaseVersion,time:new Date().toISOString(),preview:!!window.TEMPLE_CONFIG?.preview,device:{userAgent:navigator.userAgent,cores:navigator.hardwareConcurrency??null,memoryGiB:navigator.deviceMemory??null,screen:[screen.width,screen.height],dpr:devicePixelRatio,heapBytes:performance.memory?.usedJSHeapSize??null},frame:{fps,timing,stages:takeCameraStages(false),runtime:renderDiagnostics.runtime()},render:{quality:graphicsQuality,pixelRatio:renderer.getPixelRatio(),buffer:[renderer.domElement.width,renderer.domElement.height],calls:info.render.calls,triangles:info.render.triangles,points:info.render.points,textures:info.memory.textures,geometries:info.memory.geometries,programs:info.programs?.length||0,contextLosses:renderDiagnostics.contextLosses,contextRestores:renderDiagnostics.contextRestores,renderFaults:renderDiagnostics.renderFaults},gallery:{artworkRenderEnabled:arena.artworkRenderEnabled===true,renderAssetsAvailable:[...(arena.renderAssetAvailability?.values()||[])].filter(Boolean).length,artworks:arena.artworks.size,loading:arena.customLoads?.size||0,failed:arena.failedArtworkMedia?.size||0,originalImages:arena.originalImageDiagnostics(),videos:{loaded:videos[0],playing:videos[1],visible:videos[2],audible:videos[3]},videoScratch:arena.videoScratchDiagnostics(),grass:arena.grass?.visibilityDiagnostics(),city:arena.outerCity?.visibilityBatches?.map(b=>({indices:b.geometry.drawRange.count,...b.stats}))},auxiliary:auxiliaryRendererDiagnostics(),hud:vitalModels?.diagnostics()??null,maintenance:{...renderMemory.snapshot(),lastRetirementError:undefined},latest:brief(health),previous:brief(prior),trend:(renderDiagnostics.longSession||[]).slice(-12)};
 // The detailed memory snapshot has only aggregate ownership statistics;
 // omit raw error messages, which could include a media URL or file name.
 if(report.hud)delete report.hud.lastRenderError;
 const value=JSON.stringify(report,null,2);
 try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');await navigator.clipboard.writeText(value);ui.toast('已複製效能診斷');}
 catch{if(!gmEditingEnabled(self?.profile)||ui.panelName!=='gm')return;ui.content.querySelector('[data-gm-runtime-output]')?.remove();const output=document.createElement('textarea');output.dataset.gmRuntimeOutput='1';output.value=value;output.readOnly=true;output.setAttribute('aria-label','GM 效能診斷');output.style.width='100%';output.style.minHeight='120px';ui.content.querySelector('[data-gm-action="copy-runtime"]')?.after(output);output.select();try{if(document.execCommand('copy')){output.remove();ui.toast('已複製效能診斷');}}catch{}}
});
function recordRenderHealth(now){
 if(now-lastHealthSampleAt<5000)return;lastHealthSampleAt=now;
 const vfx=arena.presentation.vfx,poolSize=map=>Array.from(map.values()).reduce((n,v)=>n+v.length,0);
 const sample={version:gameReleaseVersion,time:Date.now(),fps:Math.round(fps),gpuPending:gpuFrames.pending.length,gpuPeak:gpuFrames.peak,gpuSkipped:gpuFrames.skipped,gpuFenceFailures:gpuFrames.failures,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,points:renderer.info.render.points,bufferWidth:renderer.domElement.width,bufferHeight:renderer.domElement.height,grassInstances:arena.grass?.visibilityPairs?.map(([,data])=>data.instances)||[],fogDistance:camera.far,cityIndices:arena.outerCity?.visibilityBatches?.map(b=>b.geometry.drawRange.count)||[],programs:renderer.info.programs?.length||0,activeVfx:vfx.active.length+vfx.numberedEffects.active.length+vfx.particleSkills.active.length+vfx.signatureEffects.active.length,pooledVfx:poolSize(vfx.pools)+poolSize(vfx.numberedEffects.prewarmed)+vfx.particleSkills.pooledCount+poolSize(vfx.orbPools)+vfx.signatureEffects.recycledCount,cityRuins:arena.outerCity?.chunks.size||0,spacePaint:wallPainter.space.residencyStats(),wallPaintSurfaces:arena.outerCity?.wallPaint?.surfaces.size||0,discPaintSurfaces:arena.displayPlatforms?.paint.slots.size||0,artworkCount:arena.artworks.size,artworkVideos:arena.artworkVideoDiagnostics(),contextLosses:renderDiagnostics.contextLosses,contextRestores:renderDiagnostics.contextRestores,renderFaults:renderDiagnostics.renderFaults};
 sample.nativeVfxAcquisitions={...vfx.numberedEffects.acquisitionStats};sample.frameTiming=summarizeFrameIntervals();sample.submissionTiming=summarizeFrameIntervals(performanceSamples.submissionGap);sample.runtime=renderDiagnostics.runtime();sample.cameraStages=takeCameraStages();sample.meadowVisibility=arena.grass?.visibilityDiagnostics();sample.cityVisibility=arena.outerCity?.visibilityBatches?.map(b=>({indices:b.geometry.drawRange.count,sourceBytes:b.source.byteLength,...b.stats}));sample.videoScratch=arena.videoScratchDiagnostics();sample.originalImages=arena.originalImageDiagnostics();sample.buildTextures=arena.buildTextureCount();
 const city=arena.outerCity;sample.ambientCity=city?{bags:city.bags.count,litter:city.litter.count,rats:city.rats.count,tails:city.tails.count,total:city.bagRecords.length+city.litterRecords.length+city.ratRecords.length*2,submitted:city.bags.count+city.litter.count+city.rats.count+city.tails.count}:null;sample.pixelRatio=renderer.getPixelRatio();sample.graphicsQuality=graphicsQuality;if(city&&city.ambientEnabled===false)sample.ambientCity.submitted=0;
 sample.memoryManager=renderMemory.snapshot();sample.state='playing';sample.sessionStartedAt=renderDiagnostics.sessionStartedAt;sample.uptimeMs=Date.now()-sample.sessionStartedAt;sample.estimatedVhsBufferBytes=sample.bufferWidth*sample.bufferHeight*12;sample.portraitContext=false;sample.auxiliaryRenderers={shared:auxiliaryRendererDiagnostics(),vitals:vitalModels?.diagnostics()||null,portrait:portraitViewport.canvas?{draws:portraitViewport.drawCount,shared:true}:null};renderDiagnostics.latest=sample;const history=renderDiagnostics.samples;history.push({time:sample.time,textures:sample.textures,geometries:sample.geometries,programs:sample.programs,memoryManager:sample.memoryManager,gpuPending:sample.gpuPending});if(history.length>8)history.shift();
 // Compact minute-level trend for a full two-hour session; keep the existing
 // recent detailed sample. No new interval, network request or GPU readback.
 const trend=renderDiagnostics.longSession??=[];
 if(!trend.length||sample.time-trend.at(-1).time>=60000){trend.push({time:sample.time,textures:sample.textures,geometries:sample.geometries,programs:sample.programs,jsHeapBytes:performance.memory?.usedJSHeapSize??null,videoOwners:sample.videoScratch?.videoOwners,gpuSkipped:sample.gpuSkipped,p95Ms:sample.submissionTiming.p95Ms});if(trend.length>120)trend.shift();}
 if(iphoneDiag)iphoneDiag.mark('health',sample.gpuPending,sample.runtime.gpu.oldestPendingMs,sample.textures,sample.geometries,sample.estimatedVhsBufferBytes,sample.artworkCount,sample.portraitContext?1:0,lastSuccessfulSubmissionAt,sample.memoryManager.scene?.estimatedGeometryBytes,sample.memoryManager.scene?.estimatedTextureBytes);
 persistRenderHealth({...sample,recent:history,longSession:trend});
}
let gpuRecoveryWarmJob=null,gpuRecoveryGeneration=0;
canvas.addEventListener('webglcontextlost',event=>{
 event.preventDefault();
 if(contextLost)return;
 contextLost=true;arena.setGalleryRecoveryHold(true);gpuRecoveryGeneration++;gpuRecoveryWarmJob=null;gpuRecoveryState='lost';renderDiagnostics.contextLosses++;renderDiagnostics.lastError='WebGL context lost';
 showGpuRecovery('lost');
 const pending=gpuFrames.pending?.length||0,info=renderer.info;
 // Every lane gets the loss notification, even if an optional resource
 // already failed inside the driver's context-lost event.
 try{geometryCapture?.reset();}catch(error){console.warn('Geometry capture reset failed',error);iphoneDiag?.mark('gpu-recovery-step-failed',1);}
 // Stop new admission before releasing auxiliary work or returning the
 // old fences; a broken callback cannot strand the state in "restored".
 try{arena.largeArtworkUploads?.invalidate(true);}catch(error){console.warn('Artwork loss invalidation failed',error);iphoneDiag?.mark('gpu-recovery-step-failed',2);}
 try{suspendGpuAuxiliary();}catch(error){console.warn('Auxiliary suspension failed',error);iphoneDiag?.mark('gpu-recovery-step-failed',3);}
 gpuFrames.reset();
 iphoneDiag?.mark('main-loss-resources',info?.memory?.textures||0,info?.memory?.geometries||0,pending,info?.programs?.length||0);
 try{localStorage.setItem(runtimeHealthKey,JSON.stringify({...renderDiagnostics.latest,version:gameReleaseVersion,time:Date.now(),sessionStartedAt:renderDiagnostics.sessionStartedAt,contextLosses:renderDiagnostics.contextLosses,contextRestores:renderDiagnostics.contextRestores,renderFaults:renderDiagnostics.renderFaults,lastError:renderDiagnostics.lastError}));}catch{}
});
canvas.addEventListener('webglcontextrestored',()=>{
 contextLost=false;gpuRecoveryState='restored';
 // Restore the real queue before optional atlas restoration. Its old
 // fences do not exist in the new native context.
 gpuFrames.restore(renderer.getContext());renderDiagnostics.contextRestores++;
 try{arena.largeArtworkUploads?.invalidate(false);}catch(error){console.warn('Artwork restore invalidation failed',error);iphoneDiag?.mark('gpu-recovery-step-failed',4);}
 try{arena.islandEnemies?.restoreImmutableAttributes?.();arena.outerCity?.restoreSignPixels();if(arena.outerCity?.signs?.userData.gpuRestoreHidden){arena.outerCity.signs.visible=true;delete arena.outerCity.signs.userData.gpuRestoreHidden;}}catch(error){const signs=arena.outerCity?.signs;if(signs?.visible){signs.visible=false;signs.userData.gpuRestoreHidden=true;}renderDiagnostics.lastError=String(error?.message||error);iphoneDiag?.mark('static-atlas-restore-failed');}
 try{wallPainter.space.restoreSurfaceTextures();}catch(error){console.warn('Paint texture restore failed',error);iphoneDiag?.mark('gpu-recovery-step-failed',5);}
 if(iphoneDiag)iphoneRecoveryFrame=true;last=performance.now();lastSuccessfulSubmissionAt=0;
 if(joined&&roomSceneReady&&appleTouch){
  const generation=gpuRecoveryGeneration,valid=()=>generation===gpuRecoveryGeneration&&!contextLost&&joined&&roomSceneReady;
  gpuRecoveryState='warming';iphoneDiag?.mark('recovery-shader-warm-start');
  const job=Promise.resolve().then(()=>{if(!valid())return null;scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);return vhs.prepareRestoredWorld(scene,camera,{valid});}).then(result=>{if(valid()&&result)iphoneDiag?.mark('recovery-shader-warm-done',result.prepared,result.total,result.ms);}).catch(error=>{if(valid()){iphoneDiag?.mark('recovery-shader-warm-failed');console.warn('Recovery shader preparation incomplete',error);}}).finally(()=>{if(gpuRecoveryWarmJob===job){gpuRecoveryWarmJob=null;if(valid())gpuRecoveryState='restored';last=performance.now();}});
  gpuRecoveryWarmJob=job;
 }
});
function frame(now){requestAnimationFrame(frame);const elapsed=now-last,seconds=elapsed/1000,dt=Math.min(.10,seconds),catchUpDt=Math.min(.24,seconds);last=now;if(!assetsReady||!joined||!roomSceneReady||document.hidden)return;profileRender=explicitProfileRender||self?.profile?.admin===true;const started=performance.now();if(iphoneDiag&&iphoneIdleStart&&iphoneIdleIndex<iphoneIdleMilestones.length&&now-iphoneIdleStart>=iphoneIdleMilestones[iphoneIdleIndex]){const milestone=iphoneIdleMilestones[iphoneIdleIndex++];iphoneDiag.mark('room-sample-'+milestone/1000,...arena.iphoneVideoCounts(),gpuFrames.pending.length,renderer.info.memory.textures,renderer.info.memory.geometries,lastSuccessfulSubmissionAt?now-lastSuccessfulSubmissionAt:-1);}if(iphoneDiag&&iphoneIdleStart&&now-iphoneIdleStart<15000&&elapsed>=250)iphoneDiag.rare('entry-raf-gap',elapsed,now-iphoneIdleStart,gpuFrames.pending.length,Number(contextLost),arena.customLoads.size);
 if(iphoneDiag&&elapsed>=250&&iphoneIdleStart&&now-iphoneIdleStart>=15000){
  iphoneDiag.rare('play-raf-gap',elapsed,gpuFrames.pending.length,Number(contextLost),arena.customLoads.size,
   renderer.info.memory.textures,renderer.info.memory.geometries,renderMemory.sceneRetirements.size,
   renderMemory.retireCandidates.length,now-lastMaintenanceAt,+document.body.classList.contains('chat-typing'));
 }
 runtimeStalls.frames++;runtimeStalls.lastFrameAt=now;runtimeStalls.maxGapMs=Math.max(runtimeStalls.maxGapMs,elapsed);if(elapsed>50)runtimeStalls.over50++;if(elapsed>250)runtimeStalls.over250++;renderMemory.beginFrame();if(arena.outerCity)arena.outerCity.memoryManager=renderMemory;
 // An unexpected model/animation exception cannot prevent the render pass.
 // Individual effects are also contained at source; this is a final guard.
 const paperModal=drawingEditorForeground();
 const paperVisualDt=paperModal&&(!lastPaperVisualAt||now-lastPaperVisualAt>=240)?Math.min(.24,lastPaperVisualAt?(now-lastPaperVisualAt)/1000:dt):0;
 if(paperVisualDt)lastPaperVisualAt=now;
 if(now>externalUntil)try{update(dt,now/1000,catchUpDt,catchUpDt,paperModal,paperVisualDt);if(wallPainter.mode3D&&!paperModal)wallPainter.updateGuide();}catch(error){
  runtimeStalls.logicFaults++;iphoneDiag?.rare('logic-fault');renderDiagnostics.lastError=String(error?.message||error);if(now-lastFrameFaultAt>2000){lastFrameFaultAt=now;console.error('Gameplay update fault; render frame preserved',error);}
 }
 const updated=performance.now();
 // Record every active RAF interval, including GPU backpressure skips. A
 // skipped submission is not a successful frame and must not hide latency.
 if(profileRender){performanceSamples.frame.push(elapsed);if(performanceSamples.frame.length>240)performanceSamples.frame.shift();
 performanceSamples.logic.push(updated-started);if(performanceSamples.logic.length>240)performanceSamples.logic.shift();
 frameSamples.push(elapsed);if(frameSamples.length>180)frameSamples.shift();}
 // Logic, controls, authoritative events and animations still advance above.
 // If two GPU frames are outstanding, do not submit a third stale frame.
 // A lost GPU context must not freeze the input, movement, authority or HUD lane.
 // Only actual rendering and GPU-dependent maintenance wait for restoration.
 if(contextLost||gpuRecoveryWarmJob){if(now-fpsAt>1000){fps=0;fpsFrames=0;fpsAt=now;}return;}
 // Drain in-flight fences but submit no background 3D frames while the
 // editor owns the screen. The original quality and cadence resume on close.
 if(paperModal){if(gpuFrames.pending.length)gpuFrames.reapCompleted();if(!gpuFrames.pending.length)scheduleRenderMaintenance(now);return;}
 // The cap applies only to the render submission. Keep input, networking,
 // gameplay and elapsed-time animation updates on their original clock.
 if(!renderClock.due(now))return;
 const gpuPollStarted=performance.now();
 if(!gpuFrames.canSubmit()){
  iphoneDiag?.rare('gpu-backpressure',gpuFrames.pending.length,lastSuccessfulSubmissionAt?now-lastSuccessfulSubmissionAt:-1);
  recordCameraStage(9,gpuPollStarted);
  if(now-fpsAt>1000){fps=fpsFrames*1000/(now-fpsAt);fpsFrames=0;fpsAt=now;}
  scheduleRenderMaintenance(now);return;
 }
 recordCameraStage(9,gpuPollStarted);
 // A signalled warm fence, not UI readiness, releases native decodes. Read
 // the latest world once even when multiple snapshots arrived during warmup.
 if(entryWarmFence&&!gpuFrames.pending.includes(entryWarmFence))startEntryGallery();
 // NPC resource construction is admitted only after the existing GPU fence gate reaps completed work.
 if(ambientPending)admitAmbientModel(now);
 if(graphicsResizePending){graphicsResizePending=false;if(iphoneDiag&&iphoneIdleStart&&now-iphoneIdleStart<15000)iphoneDiag.mark('entry-resize',renderer.domElement.width,renderer.domElement.height);try{applyGraphicsResolution(true);}catch(error){console.warn('Graphics resize failed',error);}}
 const portraitStarted=performance.now();try{if(portraitRefreshFrame!==null){cancelAnimationFrame(portraitRefreshFrame);portraitRefreshFrame=null;}refreshEquipmentPortrait();}catch(error){console.warn('Portrait update failed',error);}recordCameraStage(11,portraitStarted);vhs.setDizzy(world?.profile?.effects?.dazzle?.until>Date.now()?1:0);const shake=gun.mode===2?0:Math.max(0,(screenShakeUntil-performance.now())/350),savedPosition=shake>0?camera.position.clone():null;if(shake>0){camera.position.x+=(Math.random()-.5)*shake*.16;camera.position.y+=(Math.random()-.5)*shake*.10;}let submittedWorld=false;try{let stage=performance.now();renderMemory.beginVisibilityPass();const residency=residencyView(camera,appleTouch?75:Infinity,appleTouch||!!arena.largeArtworkUploads);arena.prepareCoinVisibility(residency.frustum);syncWantedOcclusion();arena.grass?.setSightPlayer(controller?.role==='fighter'&&!gun.mode&&!ui.photoMode&&!controller.artworkEditTarget?localRoot:null,camera);arena.grass?.prepareVisibility(camera,residency,renderer.domElement.height);stage=recordCameraStage(0,stage);arena.outerCity?.prepareVisibility(camera,residency,arena.largeArtworkUploads?.scenePressure(),arena.largeArtworkUploads?.sceneSeverePressure());stage=recordCameraStage(1,stage);if(world?.environment?.spacePaintSuspended!==true)wallPainter.space.updateResidency(residency,now,renderMemory);arena.outerCity?.wallPaint?.updateResidency(residency,now,renderMemory);arena.displayPlatforms?.paint.updateResidency(residency,now,renderMemory);const artworkReady=arena.updateImageResidency(residency,now,renderMemory,{allowWantedPending:!!controller?.wantedArtworkView});renderMemory.rememberVisibilityView(residency.matrix);renderMemory.endVisibilityPass();renderMemory.retireAtPressureBoundary(now,camera,arena.largeArtworkUploads?.scenePressure());stage=recordCameraStage(2,stage);if(!artworkReady){if(iphoneDiag&&!artworkGateStartedAt){artworkGateStartedAt=performance.now();iphoneDiag.mark('artwork-gate-begin',arena.customLoads.size);}iphoneDiag?.rare('artwork-render-gate',arena.customLoads.size,lastSuccessfulSubmissionAt?now-lastSuccessfulSubmissionAt:-1);scheduleRenderMaintenance(now);return;}if(iphoneDiag&&artworkGateStartedAt){iphoneDiag.mark('artwork-gate-end',performance.now()-artworkGateStartedAt);artworkGateStartedAt=0;}submittedWorld=true;
 // Frame boundaries only: no GL query, GPU readback, per-draw instrumentation or synchronous storage.
 let worldStart,worldEnd,compositeEnd;
 arena.largeArtworkUploads?.begin();try{arena.withClippedArtworkDraws(()=>vhs.render(scene,camera,performance.now()/1000,(gl,world,view)=>{
  if(iphoneDiag)worldStart=performance.now();
  arena.presentation.vfx.numberedEffects.render(gl,world,view);
  if(iphoneDiag)worldEnd=performance.now();
 }));}finally{arena.largeArtworkUploads?.end();}if(iphoneDiag)compositeEnd=performance.now();
 arena.largeArtworkUploads?.afterSubmission();const submitEnd=recordCameraStage(3,stage);
 if(iphoneDiag&&submitEnd-stage>submitPeak[0]){
  submitPeak[0]=submitEnd-stage;submitPeak[1]=worldStart-stage;submitPeak[2]=worldEnd-worldStart;
  submitPeak[3]=compositeEnd-worldEnd;submitPeak[4]=submitEnd-compositeEnd;
  submitPeak[5]=gpuFrames.pending.length;submitPeak[6]=renderer.info.render.calls;submitPeak[7]=renderer.info.render.triangles;
  submitPeak[8]=renderer.info.memory.geometries;submitPeak[9]=renderer.info.memory.textures;
 }
 if(renderer.getContext().isContextLost())throw Error('Context lost during world/compositor submission');fpsFrames++;clearGpuRecovery();if(gpuAuxSuspended){gpuAuxSuspended=false;setItemPreviewGpuSuspended(false);}if(gpuRecoveryState!=='idle')arena.setGalleryRecoveryHold(false);gpuRecoveryState='idle';const submittedAt=performance.now();if(iphoneDiag&&iphoneIdleStart&&submittedAt-iphoneIdleStart<15000&&lastSuccessfulSubmissionAt&&submittedAt-lastSuccessfulSubmissionAt>=250)iphoneDiag.rare('entry-submit-gap',submittedAt-lastSuccessfulSubmissionAt,submittedAt-iphoneIdleStart,gpuFrames.pending.length,renderDiagnostics.contextLosses,arena.customLoads.size,renderer.info.memory.textures,renderer.info.memory.geometries,Number(!!artworkGateStartedAt));if(profileRender&&lastSuccessfulSubmissionAt){performanceSamples.submissionGap.push(submittedAt-lastSuccessfulSubmissionAt);if(performanceSamples.submissionGap.length>240)performanceSamples.submissionGap.shift();}lastSuccessfulSubmissionAt=submittedAt;if(iphoneDiag&&(iphoneFirstFrame||iphoneRecoveryFrame)){iphoneDiag.mark(iphoneRecoveryFrame?'recovery-frame':'first-world-frame',submittedAt,renderer.info.memory.textures,renderer.info.memory.geometries);if(iphoneFirstFrame)iphoneIdleStart=submittedAt;iphoneFirstFrame=false;iphoneRecoveryFrame=false;}if(pendingWantedRender){pendingWantedRender=false;ui.emit('wanted-memory-stage',{stage:'jump-submitted',name:'wanted'});}arena.presentation.vfx.markPresented();writer.markPresented();combatSubmissionPending=false;for(const entry of window.templeAttackInputDiagnostics||[])if(entry.submittedAt===null){entry.submittedAt=performance.now();iphoneDiag?.rare('attack-first-submit-ms',entry.submittedAt-entry.inputAt,entry.visualAt-entry.inputAt);}}catch(error){renderDiagnostics.renderFaults++;iphoneDiag?.rare('render-fault');renderDiagnostics.lastError=String(error?.message||error);if(now-lastRenderFaultAt>2000){lastRenderFaultAt=now;console.error('Render fault',error);}}finally{renderMemory.endVisibilityPass();if(savedPosition)camera.position.copy(savedPosition);if(submittedWorld)gpuFrames.submitted();}const ended=performance.now();if(profileRender){performanceSamples.submit.push(ended-updated);if(performanceSamples.submit.length>240)performanceSamples.submit.shift();}if(now-fpsAt>1000){fps=fpsFrames*1000/(now-fpsAt);fpsFrames=0;fpsAt=now;}scheduleRenderMaintenance(now);}
requestAnimationFrame(frame);

function playAttackAudio(item,gain,ultimate,local){audio.playWeapon(item,gain,ultimate);if(local&&(item?.firstPerson||item?.id==='calico-cat'))gun.kick(item);}
const heardAttacks=new Set();function showAttack(event){if(!event)return;if(drawingEditorForeground()){arena.presentation.consumeAttack(event);heardAttacks.add(event.id);if(heardAttacks.size>128)heardAttacks.delete(heardAttacks.values().next().value);return;}const synthetic=ambientKey(event.owner);if(synthetic&&!ambientAttackVisible(event))return;if(iphoneDiag&&synthetic)iphoneDiag.rare('npc-cast',+!!event.ultimate,+!!event.channel,ambientRoots.size,arena.presentation.vfx.numberedEffects.active.length,renderer.info.memory.textures,renderer.info.memory.geometries);if(!heardAttacks.has(event.id)){heardAttacks.add(event.id);if(heardAttacks.size>128)heardAttacks.delete(heardAttacks.values().next().value);const item=itemById(event.weapon),gain=event.owner===self?.key?1:.38;const predicted=event.owner===self?.key&&(arena.presentation.normalPreviews?.has(event.inputId)||arena.presentation.ultimatePreviews?.has(event.inputId));if(!predicted)playAttackAudio(item,gain,!!event.ultimate,event.owner===self?.key);if(!predicted&&event.ultimate&&item?.family!=='fire'){audio.play('ultimate',gain*.45);if(['pan','swatter','lightning','wave','beam','planter','palm'].includes(item?.family)||Number(event.area?.radius)>1.5)audio.play('explosion',gain*.95);}}const root=attackRoot(event.owner);arena.presentation.play(event,synthetic&&root?.userData.ambientOffscreen?null:root);}
function showThrowPulse(event){artworkThrow.queue(event);}
const editorRendererSize=new THREE.Vector2();
function applyGraphicsResolution(admitted=false){
 if(contextLost||gpuAuxSuspended&&!admitted){graphicsResizePending=true;return;}
 applySceneQuality(arena,graphicsQuality);
 const ratio=graphicsPixelRatio(graphicsQuality,devicePixelRatio,basePixelRatio);
 if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio);
 renderer.getSize(editorRendererSize);
 if(editorRendererSize.x!==viewWidth()||editorRendererSize.y!==viewHeight()){
  iphoneDiag?.rare('canvas-resize',editorRendererSize.x,editorRendererSize.y,viewWidth(),viewHeight(),+document.body.classList.contains('chat-typing'));
  renderer.setSize(viewWidth(),viewHeight(),false);
 }
}
function applyEditorSettings(next){basePixelRatio=next.pixelRatio;applyGraphicsResolution();localFogDensity=next.fog;applyDistanceFog(activeFogDistance);arena.artFloat=next.artFloat;}
function loadEditorSettings(){try{return JSON.parse(localStorage.getItem('temple-editor-settings')||'{}');}catch{return {};}}
function lerpAngle(a,b,t){let d=(b-a+Math.PI)%(Math.PI*2)-Math.PI;if(d<-Math.PI)d+=Math.PI*2;return a+d*t;}

let viewportResizeFrame=0;
addEventListener('resize',()=>{if(viewportResizeFrame)return;viewportResizeFrame=requestAnimationFrame(()=>{viewportResizeFrame=0;camera.aspect=viewWidth()/viewHeight();camera.updateProjectionMatrix();applyGraphicsResolution();});});
document.addEventListener('visibilitychange',()=>{last=performance.now();lastSuccessfulSubmissionAt=0;gpuFrames.interruptObservation();if(document.hidden){if(portraitViewport.canvas)portraitViewport.close();releaseIdleItemPreviewRenderer();arena.pauseArtworkVideos();}});
addEventListener('pagehide',()=>{gpuFrames.reset();network.close();});

window.render_game_to_text=()=>JSON.stringify({mode:joined&&roomSceneReady?'play':'entry',build:buildPlacement?{kind:buildPlacement.kind,valid:buildPlacement.valid,position:buildPlacement.position,rotation:buildPlacement.rotation}:null,name:self?.name||null,role:self?.role||null,connected:network.socket?.readyState===WebSocket.OPEN,position:controller?.root.position.toArray().map(n=>+n.toFixed(2))||null,players:players.map(p=>({name:p.name,role:p.role,seat:p.seat})),economy:{wallet:world?.profile?.wallet??null,inventory:world?.profile?.inventory?.length||0,groundDrops:world?.groundDrops?.length||0,platformCoins:Object.values(world?.coins||{}).filter(c=>c.available).length,platformCoinTotal:Object.keys(world?.coins||{}).length},artworks:{total:arena.artworks.size,available:Object.values(world?.artworks||{}).filter(a=>!a.holder&&Date.now()>=(a.availableAt||0)).length},monster:world?.monster?.active?{variant:world.monster.variant,hp:world.monster.hp}:null,render:{fps:+fps.toFixed(1),drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,programs:renderer.info.programs?.length||0,contextLosses:renderDiagnostics.contextLosses,contextRestores:renderDiagnostics.contextRestores,renderFaults:renderDiagnostics.renderFaults,gpuPending:gpuFrames.pending.length,gpuSkipped:gpuFrames.skipped,graphicsQuality,pixelRatio:renderer.getPixelRatio(),gunMode:gun.mode,frameMs:+(frameSamples.reduce((a,b)=>a+b,0)/Math.max(1,frameSamples.length)).toFixed(2)},movementSync:{sent:network.stateSequence,acked:network.lastAcceptedSequence,
  rejections:network.rejectionCounts,recent:network.motionDiagnostics},editorShortcut:'Shift+Y'});
window.advanceTime=milliseconds=>{externalUntil=performance.now()+120;const steps=Math.ceil(milliseconds/16.6667);for(let i=0;i<steps;i++)update(Math.min(.05,milliseconds/steps/1000),(performance.now()+i*milliseconds/steps)/1000);vhs.render(scene,camera,performance.now()/1000);};
if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname))window.templeTest={writer,plantHover,audio,bursts,artworkThrow,arena,camera,renderer,ui,gun,editor:artEditor,platformDelete,portraitViewport,controller:()=>controller,network,roots,ambientDiagnostics:()=>({records:[...ambientRecords.values()].map(r=>({key:r.player.key,name:r.player.name,position:r.position.slice(),target:r.motion.to.slice(),animation:r.motion.animation})),models:[...ambientRoots].map(([key,r])=>({key,visible:r.visible,offscreen:r.userData.ambientOffscreen===true})),pending:ambientPending}),items:ITEMS,slots:EQUIPPABLE_SLOTS,performanceSamples,vitals:()=>vitalModels,hit:applyHitReaction,channelDebug:()=>({attackHeld,chargeStarted,chargeRequest:!!chargeRequest,staffChannel:staffChannel?{...staffChannel}:null,staffChannelBusy,staffChannelShotAt,enabled:controller?.enabled,role:self?.role,weapon:world?.profile?.equipment?.weapon,joined,panel:ui.panelName,now:performance.now(),attemptAge:performance.now()-(window._templeLastChannelAttempt||0),beamStartScheduled:beamStartTimer!==null,channelEligible:isChannelStaff(currentTunedWeapon()),paralysisUntil:world?.profile?.effects?.paralysis?.until||0,lastFrameFaultAt})};
import {PLATFORMS} from './shared/arena.js';
