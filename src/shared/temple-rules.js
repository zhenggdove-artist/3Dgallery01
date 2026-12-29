import {blendedDrawingReview,aiComment} from './ai-art-review.js';
import {migrateExhibitionBossScrolls} from './collect-reward.js';
import {normalizePaintedHeadgear,maskScoreBonuses,maskScoreTier,MASK_SCROLL_ITEM_ID} from './painted-headgear.js';
import {evaluateDrawing,traitsForDrawing,selectDrawingReview} from './monster-drawing-score.js';
import {recordRuin} from './ruin-record.js';
import {validControlLayout,CONTROL_DEVICES} from './control-layout.js';
import {normalizeEntrySettings} from './entry-settings.js';
import {BOOKSTORE_SEED,bookstoreSpec,validateGmHouse,gmHouseBlocked,houseFloor,houseBuildY,walkableHouse,seededHouse,stuffPlan,stuffHeight,validHouseSeed} from './arena.js';
import {isDelisted,reclaimDelisted,retireShopItem,relistShopItem,removeShopAsset} from './shop-retirement.js';
import {validateDiscPaint} from './disc-paint.js';
import {applySpacePaint,SPACE_PAINT_ACTIONS,canSpacePaint} from './space-paint.js';
import {spacePaintMoveFraction,SPACE_PAINT_FLIGHT_LIMIT} from './space-paint-collision.js';
import {setTerrainStyle} from './terrain-style.js';
import {wantedSettings,countWantedDeath} from './wanted-list.js';
import {tuningVariant,linkedEquipmentTuning,tunedEquipment,equipmentTuning,tuningDamageRatio,weaponManaQuote,restorativeType,restorativeCooldown,migrateSkillQuality,applySkillAreaScale,bloomHealRate,migrateStaffBalance,migrateEmberCadence} from './equipment-tuning.js';
import {journeyPose,journeyAction} from './write-journey.js';
import {recoverArtworks,recoverMisplacedArtworkPosition} from './artwork-recovery.js';
import {chargedArea,insideChargedArea,insideSpellFootprint,spellFootprint,spellGroundHeight,scaleUltimateFootprint,resolveCastOrigin,fusionEchoAnchor,iceEruptionContact,ICE_ERUPTION_TRAVEL_MS,ICE_ERUPTION_VISIBLE_MS} from './charge-area.js';
import {GOLDFISH_TRAVEL_SCALE,GOLDFISH_SCHOOL_COUNT,GOLDFISH_DAMAGE_PER_FISH,GOLDFISH_SCHOOL_RADIUS,GOLDFISH_CONTACT_RADIUS,GOLDFISH_T1_DAMAGE_PER_FISH,goldfishDirectHitBudget,goldfishSchoolPosition,advanceGoldfishSchool} from './goldfish-school.js';
import {discGroundHeight} from './artwork-discs.js';
import {saberWaveCrest} from './saber-wave.js';
import {artworkLanding,artworkPosition} from './artwork-flight.js';
import {publishArtBomb,resizeArtBomb,updateArtBombAppearance,resetPlayerArtworks,projectileHitsActor,artBombDamage,artworkBlastHits,ARTWORK_BLAST_RADIUS} from './art-bomb.js';
import {addArtwork,artworkDefinitions,artworkPickupReach,validateAppearance,isArtwork22,labelStyleOnly,LABEL_STYLE_BATCH_FIELDS,ARTWORK_MAX_SCALE,ARTWORK_LAYOUT_BOUNDS,insideArtworkNoPlacementZone,ARTWORK_CENTRAL_ZONE_ERROR} from './artwork-library.js';
import {CONSUMABLE_QUICK_SLOTS,WELCOME_RESTORATIVES,ECONOMY,ITEMS,SHOP_ITEMS,STARTER_LOADOUT,isStarterWeaponChoice,EQUIPPABLE_SLOTS,attackStats,itemById,shopWeaponVariant,inventoryCapacity,RARITIES,isRetiredHeadgear,shopPrice,shopPriceKey,shopPurchaseVariant,shopResalePrice,registerCustomWings,groundDropRoll,monsterDropRoll,isRestorativeDrop} from './catalog.js';
import {ARENA_RADIUS,GROUND_DROP_POINTS,MONSTER_SPAWNS,PLATFORMS,PLAYER_SPAWNS,SAFE_ZONE,distance2d,insideArena,insideSafeZone} from './arena.js';
import {CITY_LOTS,CITY_MAX_HP,SIGN_HP,citySignSpecs,structureSignSpecs,signPaintWall,signPaintAvailable,signPaintPoint,paintPointInReach,structurePaintLot,signWorldPosition,signRayDistance,cityStage,cityDamageTier,cityGroundHeight,cityBlocked,cityGuardianTraversalHeight,cityWallPoint,roofPaintSurface,roofPaintPoint,CITY_PAINT_WALLS,cityCollisionCandidates,cityLocal,cityRoofHeightAtHp,cityFacadeFloor} from './city-layout.js';
import layoutDefaults from '../../temple-artwork-layout.json' with {type:'json'};
import {applyStatus,tickStatus,effectActive,applyElementalHit} from './combat-status.js';
import {levelAttributeScale,playerAttackLevelScale,playerStats,refreshStats,refreshMana,manaCapacity,ultimateManaCost,levelXpRequired} from './player-stats.js';
import {fuseOriginal,equippedItem} from './fusion-adapter.js';
import {fuseTemple,successfulFusion} from './temple-fusion.js';
import {projectFusionForInstance,ensureFusionIdentity,ensureWeaponAffixes,appendInventoryInstance,appendInventoryInstances,removeInventoryInstance,selectEquipmentInstance,swapInventoryInstances,reorderInventoryInstances,removeInventoryInstances} from './fusion-instances.js';
import {sniperMaterialStat} from './fusion-balance.js';
import {advanceIslandEnemy,ISLAND_ENEMIES,ENEMY_HEIGHT,ENEMY_RADIUS} from './island-combat.js';
import {spawnMonsterPack,spawnGmTestMonster,monsterPosition,MONSTER_PACK_SIZE,WILD_MIN_SECONDS,WILD_MAX_SECONDS,wildRespawnSeconds} from './monster-pack.js';
import {patrolMonster} from './monster-patrol.js';
import {calicoPellets,shotgunDistanceScale} from './calico-pellets.js';
import {pvpShotDamage,projectileFlightMs,sniperHitsHead,contactDamageIntervalMs,visibleCollisionLifetimeMs,SNIPER_RANGE,PALM_STORM_DURATION_MS,PALM_STORM_TICK_MS,balancedBossDamage,balancedWildDamage} from './combat-balance.js';
import {normalMeleeFootprint} from './melee-contact.js';
import {rollWeaponAffixes,weaponAffixTotals} from './weapon-affixes.js';
import {isChannelStaff,weaponQuality,channelVisualRadius,forwardCastRadius,channelReachMultiplier,ICE_FREEZE_INTERVAL_MS,GOLDFISH_SWIM_MS,GOLDFISH_SWIM_RADIUS,TIDE_PUSH_INTERVAL_MS,TIDE_PUSH_DURATION_MS,TIDE_PUSH_DISTANCE,TIDE_DAMAGE_TICK_MS,PRISM_DAMAGE_TICK_MS,WHIP_PULL_SPEED,whipPullDurationMs,sustainedSpellBalance,channelInterval,isBalancedStaff,staffBaseDamage,isNovaStaff,normalCastRadius,STAFF_ORB_SHELL_RADIUS,STAFF_ORB_SHELL_PULSE,staffOrbVisualScale} from './weapon-abilities.js';
import {recordTempleDamage,DEFAULT_GUARD_HEAL_FLASH_COLOR,normalizeGuardHealFlashColor} from './damage-events.js';
import {validPromptLayout} from './operation-prompt.js';
import {advanceHomingVortex,vortexSpinPoint,VORTEX_FLIGHT_MS,VORTEX_DAMAGE_INTERVAL_MS,VORTEX_SPIN_MS,VORTEX_SPIN_LOCK_MS,vortexSegmentDistance} from './vortex-flight.js';
import {directHitModifiers} from '../reletter/combat-hit-rules.js';
import {insideArtSanctuary} from './arena.js';
import {replenishHearts} from './heart-pickups.js';
import {cleanLegacyScene} from './scene-cleanup.js';
import {samplePanBlastPosition,PAN_BLAST_DETONATION_ADVANCE_MS} from './pan-blast-flight.js';
import {initialCollector,tickCollectors,collectorOffer} from './collector.js';
import {drawGmWing,drawWing,FREE_WING_TRIAL_LIMIT} from './wing-shop.js';
import {MAX_PAINTED_WINGS,normalizePaintedWing,validWingDrawRate,totalCustomWingRates} from './custom-wings.js';
import {ARTIST_MARKET_ACTIONS,artistMarketAction,artistGiftView,migrateArtistMarket,isOfficialShopItem,stableGuardRows,rememberGuardOrder,publicArtistName,stampDrawingArtist,bossArtistReward,bossRewardSpawnId,bossMonsterRewardSource,isArtistWearable} from './artist-market.js';

export const WORLD_VERSION=1;
export const ARTWORK_RESPAWN_MS=30_000;
export const MAX_FIGHTERS=Infinity; // No automatic spectator overflow.
export const MAX_SPECTATORS=100;
export const RESPAWN_SHIELD_MS=3000;

const clone=value=>structuredClone(value);
const id=()=>crypto.randomUUID();
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const integer=n=>Number.isInteger(n)&&Number.isFinite(n);
const initialStructures=now=>[
  ['tree',[-20,0,-15],.2,90],['tree',[22,0,-17],-.5,90],['tree',[25,0,18],.9,90],['tree',[-24,0,18],-.8,90],
  ['tree',[-8,0,29],.35,90],['tree',[11,0,-29],-.2,90],['house',[17,0,20],.4,220],['house',[-18,0,-23],-2.2,220],
  ['column',[28,0,3],0,140],['column',[-29,0,-1],0,140]
 ].map(([kind,position,rotation,hp],index)=>({id:`temple-seed-${index+1}`,kind,position,rotation,owner:'temple',hp,createdAt:now}));

export function createInitialWorld(now=Date.now()){
  return {
    version:WORLD_VERSION,revision:1,createdAt:now,
    profiles:{},customWings:[],shopPrices:{},delistedShopItems:{},relistedShopItems:{},removedShopAssets:{},discPaint:{},spacePaint:[],spacePaintRevision:0,spacePaintSurface:{},spacePaintSurfaceRevision:0,pickupReceipts:[],equipmentTuning:{},staffBalanceV150:true,emberCadenceV347:true,environment:{skyBaseColor:'#101b36'},removedArtworkIds:[],
    coins:Object.fromEntries(PLATFORMS.map(p=>[p.id,{availableAt:0}])),
    artworks:Object.fromEntries(PLATFORMS.map(p=>[p.id,{availableAt:0,holder:null,throwEvent:null}])),
    artworkLayout:clone(layoutDefaults.artworkLayout||{}),floatingPlatforms:clone(layoutDefaults.floatingPlatforms||[]),customPedestals:[],platformOverrides:{},removedPlatformIds:[],persistentAttacks:[],prismLocks:{},tidalLocks:{},pendingArtworkFlights:[],groundDrops:[],structures:[],cityDamage:{},wallPaint:{},wallPaintRevision:0,plants:[],sceneCleanupVersion:1,
    monster:{active:false,nextSpawnAt:now+ECONOMY.monsterIntervalMs,generation:0},monsters:[],wildMonsterSpawns:[],audioSettings:{},musicVersion:0,
    collector:initialCollector(now),lastCollectorSale:null,
    nextGroundDropAt:now+ECONOMY.groundSpawnMinMs,
    activity:{coinMinted:0,coinBurned:0,itemsSpawned:0,itemsClaimed:0}
  };
}

export function migrateWorld(raw,now=Date.now()){
  const world=raw&&typeof raw==='object'?raw:createInitialWorld(now);
  if(!world.version)world.version=1;
  world.profiles??={};world.equipmentTuning??={};migrateSkillQuality(world);migrateStaffBalance(world);migrateEmberCadence(world);world.customWings??=[];migrateArtistMarket(world,now);registerCustomWings(world.customWings);
  world.environment??={skyBaseColor:'#101b36'};world.removedArtworkIds??=[];world.coins??={};world.artworks??={};world.artworkLayout??={};world.floatingPlatforms??=clone(layoutDefaults.floatingPlatforms||[]);world.customPedestals??=[];world.platformOverrides??={};world.removedPlatformIds??=[];world.persistentAttacks??=[];world.prismLocks??={};world.pendingArtworkFlights??=[];world.groundDrops??=[];world.structures??=[];world.cityDamage??={};world.wallPaint??={};world.wallPaintRevision??=0;world.plants??=[];
  if(!world.ggOriginalShop){
   const shops=world.structures.filter(s=>s.gmHouse&&s.house?.bookstore);
   if(shops.length>1){
    const first=shops.reduce((a,b)=>(b.createdAt??Infinity)<(a.createdAt??Infinity)?b:a);
    const duplicates=new Set(shops.filter(s=>s!==first));
    world.structures=world.structures.filter(s=>!duplicates.has(s));
    for(const s of duplicates)if(world.wallPaint?.[s.id]){delete world.wallPaint[s.id];world.wallPaintRevision++;}
    settleHomes(world);world.revision++;
   }
   world.ggOriginalShop=true;
  }
  if(!world.ggBookstoreV2){
   world.ggBookstoreV2=true;
   let upgraded=false;
   for(const s of world.structures)if(s.gmHouse&&s.house?.bookstore&&s.house.floors===1){
    s.house={...bookstoreSpec(),bookstore:true};upgraded=true;
   }
   if(upgraded){settleHomes(world);world.revision++;}
  }
  world.activity??={coinMinted:0,coinBurned:0,itemsSpawned:0,itemsClaimed:0};
  for(const p of PLATFORMS){world.coins[p.id]??={availableAt:0};if(world.removedArtworkIds.includes(p.id)){delete world.artworks[p.id];delete world.artworkLayout[p.id];continue;}world.artworks[p.id]??={availableAt:0,holder:null,throwEvent:null};if(!world.artworkLayout[p.id]&&layoutDefaults.artworkLayout?.[p.id])world.artworkLayout[p.id]=clone(layoutDefaults.artworkLayout[p.id]);}
  // Older uploaded artworks can have a surviving catalog record but no
  // interactive world state. The renderer loads them, yet pickup and GM save
  // both fail. Repair that state without disturbing existing ownership.
  for(const record of world.customArtworks||[]){
    world.artworks[record.id]??={availableAt:0,holder:null,throwEvent:null};
    const art=world.artworks[record.id];
    if(art?.holder&&!world.profiles[art.holder]&&!world.ambientNpcs?.agents?.some(a=>a.key===art.holder&&a.holding&&a.artId===record.id)){art.holder=null;art.throwEvent=null;art.availableAt=0;}
    if(isArtwork22(record)){
      // v1 used a single room-wide boolean keyed on display title '22'.
      // A subsequent upload or an original filename '22.png' could bypass it.
      // Restore each matching record exactly once, then keep normal pickup
      // ownership intact until another GM explicitly changes its layout.
      world.artwork22RecoveryV2??={};
      if(!world.artwork22RecoveryV2[record.id]){
        Object.assign(art,{holder:null,throwEvent:null,availableAt:0});
        world.pendingArtworkFlights=(world.pendingArtworkFlights||[])
          .filter(f=>f.event?.platformId!==record.id);
        world.artwork22RecoveryV2[record.id]=true;
        world.revision=(world.revision||0)+1;
      }
      if(!Number.isFinite(art.availableAt)||art.availableAt>now+3600000)art.availableAt=0;
      const layout=world.artworkLayout[record.id],pos=layout?.position;
      const invalid=!Array.isArray(pos)||pos.length!==3||!pos.every(Number.isFinite)||
        pos.some(v=>Math.abs(v+100)<1e-6)||
        Math.hypot(pos[0],pos[2])>ARENA_RADIUS+5||pos[1]<-2||pos[1]>60;
      if(invalid&&Array.isArray(record.position)&&record.position.every(Number.isFinite)){
        world.artworkLayout[record.id]={...layout,position:[...record.position],
          rotation:layout?.rotation||[0,0,0],scale:layout?.scale||[1,1,1],
          appearance:validateAppearance(layout?.appearance||{}),
          revision:(layout?.revision||0)+1,updatedAt:now};
        world.revision++;
      }
    }
  }
  migrateExhibitionBossScrolls(world,now);
  // Old RELETTER farming data must not survive the removal of the Garden game mode.
  if(world.reletter?.garden)delete world.reletter.garden;
  world.monster??={active:false,nextSpawnAt:now+ECONOMY.monsterIntervalMs,generation:0};world.monsters??=[];world.audioSettings??={};world.musicVersion??=0;
  migrateWildCombatBalance(world);
  world.collector??=initialCollector(now);world.lastCollectorSale??=null;
  // Earlier releases retained only the last transaction; honor that
  // receipt when upgrading a pre-existing persistent room.
  const oldSale=world.lastCollectorSale;
  if(oldSale?.buyer&&oldSale.artworkId&&world.profiles[oldSale.buyer]){
   const owner=world.profiles[oldSale.buyer];
   owner.collectorSoldArtworks??={};
   owner.collectorSoldArtworks[oldSale.artworkId]??=oldSale.time||now;
  }
  world.nextGroundDropAt??=now+ECONOMY.groundSpawnMinMs;
  if(!world.restorativePricesV042){for(const key of ['comfort-dollar-20','comfort-dollar-50','comfort-dollar-100'])if(world.shopPrices)delete world.shopPrices[key];world.restorativePricesV042=true;}
  // Purge persisted deprecated material loot immediately, even if its
  // original drop lifetime has not expired.
  world.groundDrops=world.groundDrops.filter(drop=>
   drop.kind!=='material'&&(drop.kind!=='consumable'||isRestorativeDrop(drop))&&(!drop.itemId||
    (itemById(drop.itemId)&&(itemById(drop.itemId).slot!=='material'&&(itemById(drop.itemId).slot!=='wings'||drop.kind==='artist-boss-reward'&&isArtistWearable(itemById(drop.itemId))||Object.hasOwn(world.relistedShopItems||{},drop.itemId))))));
  for(const drop of world.groundDrops)if(isRestorativeDrop(drop))drop.kind='consumable';
  world.persistentAttacks=world.persistentAttacks.filter(fx=>fx.weapon!=='fan'&&fx.kind!=='fan');
  world.delistedShopItems??={};world.relistedShopItems??={};world.removedShopAssets??={};for(const [id,at] of Object.entries(world.removedShopAssets)){world.delistedShopItems[id]??=at;delete world.relistedShopItems[id];}world.discPaint??={};world.spacePaint??=[];world.spacePaintRevision??=0;world.spacePaintSurface??={};world.spacePaintSurfaceRevision??=0;world.pickupReceipts??=[];world.groundDrops=world.groundDrops.filter(d=>!isDelisted(world,d.itemId));
  return cleanLegacyScene(world);
}

export function createProfile(key,name,color,now=Date.now(),admin=false,pendingStarter=false){
  const starterChoicePending=pendingStarter===true,starter=starterChoicePending&&!admin?null:STARTER_LOADOUT.weapon;
  return {key,name:String(name||'Pilgrim').slice(0,24),color:validColor(color)?color:'#43b59a',admin:!!admin,
    wallet:1000,level:1,xp:0,hp:100,maxHp:100,mana:100,maxMana:100,manaAt:now,restorativeCooldowns:{health:0,mana:0},consumableCooldownUntil:0,deadUntil:0,starterChoicePending,starterWeaponId:starter,inventory:admin?ITEMS.filter(item=>item.slot!=='armor'&&!isRetiredHeadgear(item)).map(item=>item.id):starter?[starter]:[],quickSlots:Array(CONSUMABLE_QUICK_SLOTS).fill(null),equipment:{...STARTER_LOADOUT,weapon:starter,wings:null},gmWingsInitialized:!!admin,gmInvincible:admin?true:undefined,focusMode:false,
    gmAllItemsGranted:!!admin,gmKnownCustomWingIds:[],collectorSoldArtworks:{},
    fusion:{},wingTrialDraws:0,wingPaidDraws:0,monsterScrolls:0,maskScrolls:0,bossScrolls:0,wingDesignCredits:0,createdAt:now,updatedAt:now,lastAttackAt:0};
}

// Rebuild the authoritative safe-zone spawn on every revival, including
// automatic death countdown expiry (no client-triggered respawn required).
function reviveProfile(profile,now,seatIndex=0){
 const seat=Number.isInteger(seatIndex)&&seatIndex>=0?seatIndex:0;
 profile.hp=profile.maxHp||100;
 profile.mana=profile.maxMana=manaCapacity(profile.level);profile.manaAt=now;
 profile.deadUntil=0;
 profile.lastRespawnAt=now;
 if(profile.writeJourney)profile.writeJourney=null;
 profile.respawnPosition=[...PLAYER_SPAWNS[seat%PLAYER_SPAWNS.length]];
 profile.spawnProtectedUntil=now+RESPAWN_SHIELD_MS;
 return profile.respawnPosition;
}

export function ensureProfile(world,key,name,color,now=Date.now(),admin=false,pendingStarter=false){
  if((world.customWings||[]).some(wing=>!itemById(wing.id)))registerCustomWings(world.customWings);
  const current=world.profiles[key]??=createProfile(key,name,color,now,admin,pendingStarter);
  // Existing players retain their previous White Cat starter identity and
  // any personally chosen weapon. Only NEW profiles accept a starter choice.
  // The per-profile starter ID prevents a free saber from being repeatedly
  // inserted into old inventories on every join.
  if(!current.starterChoicePending)current.starterWeaponId??='white-cat';
  if(name)current.name=String(name).slice(0,24);if(validColor(color))current.color=color;current.admin=!!admin;current.updatedAt=now;
  current.wallet=Number.isFinite(current.wallet)?Math.max(0,Math.floor(current.wallet)):0;
  current.level=Math.max(1,Math.floor(current.level||1));
  refreshMana(current,now,world);current.xp=Math.max(0,Math.floor(current.xp||0));
  current.wingTrialDraws=Number.isFinite(current.wingTrialDraws)?Math.max(0,Math.min(FREE_WING_TRIAL_LIMIT,Math.floor(current.wingTrialDraws))):0;
  current.wingPaidDraws=Number.isSafeInteger(current.wingPaidDraws)?Math.max(0,Math.min(100000,Math.floor(current.wingPaidDraws))):0;
  current.monsterScrolls=Number.isSafeInteger(current.monsterScrolls)?Math.max(0,current.monsterScrolls):0;
  current.maskScrolls=Number.isSafeInteger(current.maskScrolls)?Math.max(0,current.maskScrolls):0;
  current.bossScrolls=Number.isSafeInteger(current.bossScrolls)?Math.max(0,current.bossScrolls):0;
  current.wingDesignCredits=Number.isSafeInteger(current.wingDesignCredits)?Math.max(0,current.wingDesignCredits):0;
  if(!current.collectorSoldArtworks||typeof current.collectorSoldArtworks!=='object'||Array.isArray(current.collectorSoldArtworks))
   current.collectorSoldArtworks={};
  current.inventory=Array.isArray(current.inventory)?current.inventory.filter(itemById):current.starterChoicePending?[]:[current.starterWeaponId];
  // Existing saves above the cap remain intact; only new additions are blocked.
  // Login must NEVER discard inventory or its per-instance records.
  if(current.starterWeaponId==='fan')current.starterWeaponId=STARTER_LOADOUT.weapon;
  // Preserve chosen item even when its stack is empty: it will be shown
  // with a red depleted overlay and automatically reactivate after restock.
  current.restorativeCooldowns??={health:current.consumableCooldownUntil||0,mana:current.consumableCooldownUntil||0};
  const savedQuickSlots=Array.isArray(current.quickSlots)?current.quickSlots:[];
  current.quickSlots=Array.from({length:CONSUMABLE_QUICK_SLOTS},(_,i)=>{
   const item=itemById(savedQuickSlots[i]);return item?.slot==='consumable'?item.id:null;
  });
  // One-time migration supplies every base item, including all premium wings.
  // Never replenish items removed later as fusion materials. Newly published
  // custom wings are separately granted once, even to established GM accounts.
  if(current.admin){
   if(!current.gmAllItemsGranted){
    const owned=new Set(current.inventory);
    for(const item of ITEMS){
     if(current.inventory.length>=inventoryCapacity(current))break;
     if(item.slot!=='armor'&&!isRetiredHeadgear(item)&&!isDelisted(world,item.id)&&!Object.hasOwn(world.relistedShopItems||{},item.id)&&!owned.has(item.id)){current.inventory.push(item.id);owned.add(item.id);}
    }
    current.gmAllItemsGranted=true;
   }
   current.gmInventoryGranted=true;
   const known=new Set(Array.isArray(current.gmKnownCustomWingIds)?current.gmKnownCustomWingIds:[]);
   const owned=new Set(current.inventory);
   for(const wing of world.customWings||[]){
    if(wing.design==='painted-mask'||wing.personalWing||wing.ownerKey&&wing.ownerKey!==key)continue;
    if(known.has(wing.id))continue;
    if(!owned.has(wing.id)&&current.inventory.length<inventoryCapacity(current)){
     appendInventoryInstance(current,wing.id,'grant');owned.add(wing.id);
    }
    known.add(wing.id);
   }
   current.gmKnownCustomWingIds=[...known];
  }
  // Repair a player's own original starter weapon unless it was deliberately
  // fused away. Never convert or overwrite a returning player's saved choice.
  if(!current.starterChoicePending&&!isDelisted(world,current.starterWeaponId)&&!current.inventory.includes(current.starterWeaponId)&&!current.spentStarterWeapon)
   current.inventory.unshift(current.starterWeaponId);
  current.equipment??={...STARTER_LOADOUT,weapon:current.starterWeaponId};
   if(current.admin&&!current.gmWingsInitialized)current.gmWingsInitialized=true;
   if(current.admin&&typeof current.gmInvincible!=='boolean')current.gmInvincible=true;
   // Preserve legacy selected weapons while the inventory migration runs.
   // Fusion itself clears the equipped material when the final copy is spent.
   if(current.equipment.weapon&&!itemById(current.equipment.weapon))current.equipment.weapon=current.starterWeaponId;
   // Remove all old wing IDs from BAG and clear obsolete equipped slots.
   if(current.equipment.wings&&!itemById(current.equipment.wings))
    current.equipment.wings=null;
   delete current.equipment.armor;if(current.equippedInstanceIds)delete current.equippedInstanceIds.armor;delete current.equipment.rod;delete current.equipment.tool;current.fusion??={};delete current.fish;delete current.lastFishAt;
  // Remove retired fan echoes from both legacy and UID-owned fusion records;
  // keep historical bonuses and all other physical equipment identities.
  for(const record of [...Object.values(current.fusion||{}),...Object.values(current.fusionByInstance||{})]){
   if(Array.isArray(record?.effects)&&record.effects.includes('fan'))record.effects=record.effects.filter(id=>id!=='fan');
   if(Array.isArray(record?.original?.fusionEffects)&&record.original.fusionEffects.includes('fan'))record.original.fusionEffects=record.original.fusionEffects.filter(id=>id!=='fan');
  }
  ensureFusionIdentity(current);
  // Retire armor without losing historical instance data or occupying BAG slots.
  for(let i=current.inventory.length-1;i>=0;i--){
   if(itemById(current.inventory[i])?.slot!=='armor')continue;
   const row=current.inventoryInstances[i];current.retiredArmorInventory??=[];
   current.retiredArmorInventory.push({itemId:current.inventory[i],instance:clone(row),fusion:clone(current.fusionByInstance?.[row?.uid]||null)});
   removeInventoryInstance(current,i);
  }
  // The old one-time GM grant excluded later catalog releases. Add only the
  // new wearable family for existing GM profiles, without replenishing sold
  // items or discarding prior equipment / instance identities.
  if(current.admin&&!current.gmCreatureGearGrantedV2){
   const additions=ITEMS.filter(item=>item.id.startsWith('hat-')&&
     ['elephant','rooster','anteater','guinea-pig','penguin','polar-bear','jellyfish',
      'crab-claw','lion','banana-bunch','eggplant'].includes(item.design)||
     item.id.startsWith('outfit-creature-'));
   for(const item of additions){
    if(current.inventory.length>=inventoryCapacity(current))break;
    if(!isDelisted(world,item.id)&&!Object.hasOwn(world.relistedShopItems||{},item.id)&&!current.inventory.includes(item.id))appendInventoryInstance(current,item.id,'grant');
   }
   current.gmCreatureGearGrantedV2=additions.every(item=>isDelisted(world,item.id)||Object.hasOwn(world.relistedShopItems||{},item.id)||current.inventory.includes(item.id));
  }
  if(current.admin&&!current.gmR106WearablesGranted){
   for(const item of ITEMS.filter(i=>i.r106Wearable)){
    if(current.inventory.length>=inventoryCapacity(current))break;
    if(!isDelisted(world,item.id)&&!Object.hasOwn(world.relistedShopItems||{},item.id)&&!current.inventory.includes(item.id))appendInventoryInstance(current,item.id,'grant');
   }
   current.gmR106WearablesGranted=ITEMS.filter(i=>i.r106Wearable).every(i=>isDelisted(world,i.id)||Object.hasOwn(world.relistedShopItems||{},i.id)||current.inventory.includes(i.id));
  }
  reclaimDelisted(world,current);
  ensureWeaponAffixes(current); // Server-owned one-time roll, persisted on join.
  refreshStats(world,current,now);
  if(current.deadUntil>0&&current.deadUntil<=now&&current.hp<=0)
   reviveProfile(current,now);
  return current;
}

// Authenticated entry migration; old profiles receive the same pack exactly
// once. Grants never replace physical inventory instances or evict old items.
export function grantWelcomeRestoratives(profile){
 if(!profile||profile.ambientNpc===true||profile.welcomeRestorativesV1===true)return false;
 for(const id of WELCOME_RESTORATIVES)appendInventoryInstances(profile,id,'grant',null,null,50);
 profile.quickSlots=WELCOME_RESTORATIVES.slice(0,CONSUMABLE_QUICK_SLOTS);
 profile.welcomeRestorativesV1=true;
 return true;
}

export function validColor(value){return typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);}
export function validName(value){return typeof value==='string'&&value.trim().length>=1&&value.trim().length<=24&&!/[<>\u0000-\u001f]/.test(value);}

function visibleCombatEffects(effects){
 if(!effects)return effects;
 let visible=effects;
 for(const [key,value] of Object.entries(effects))if(value?.drawnOwner||value?.drawnBossLevel||value?.drawnWildLevel){
  if(visible===effects)visible={...effects};
  const {drawnOwner,drawnBossLevel,drawnWildLevel,...publicEffect}=value;visible[key]=publicEffect;
 }
 return visible;
}
export function publicProfile(profile,spacePaintSuspended=false){
  return {key:profile.key,name:profile.name,color:profile.color,wallet:profile.admin?'∞':profile.wallet,hp:profile.hp,maxHp:profile.maxHp,
    level:profile.level,xp:profile.xp,mana:profile.mana??manaCapacity(profile.level),maxMana:manaCapacity(profile.level),consumableCooldownUntil:0,restorativeCooldowns:clone(profile.restorativeCooldowns||{health:profile.consumableCooldownUntil||0,mana:profile.consumableCooldownUntil||0}),lastWingCanvasGrant:clone(profile.lastWingCanvasGrant||null),wingTrialDraws:profile.wingTrialDraws||0,wingPaidDraws:Math.max(0,Number(profile.wingPaidDraws)||0),monsterScrolls:profile.monsterScrolls||0,maskScrolls:profile.maskScrolls||0,bossScrolls:profile.bossScrolls||0,wingDesignCredits:Math.max(0,Number(profile.wingDesignCredits)||0),deadUntil:profile.deadUntil,lastRespawnAt:profile.lastRespawnAt||0,
    respawnPosition:clone(profile.respawnPosition||null),
    spawnProtectedUntil:profile.spawnProtectedUntil||0,focusMode:profile.focusMode===true,artworkProtectedUntil:profile.focusMode===true?(profile.artworkWork?.until||0):0,lastKilledBy:profile.lastKilledBy||null,equipment:clone(profile.equipment),shield:clone(profile.shield||null),hitReaction:profile.hitReaction||null,whipPull:profile.whipPull||null,tidePush:profile.tidePush||null,vortexSpin:profile.vortexSpin||null,effects:clone(visibleCombatEffects(profile.effects)||{}),admin:profile.admin,spacePaintEnabled:canSpacePaint(profile,spacePaintSuspended),spacePaintEpoch:profile.spacePaintEpoch||0,gmInvincible:profile.admin&&profile.gmInvincible!==false,gmFusionChance:profile.admin?(Number.isFinite(profile.gmFusionChance)?profile.gmFusionChance:1):undefined};
}

export function worldProfileView(world,actorKey,now){
 const profile=world.profiles[actorKey];
 return profile?{guards:guardItems(world,profile),...(profile.guardSkillNotices?.length?{guardSkillNotices:clone(profile.guardSkillNotices)}:{}),...(profile.welcomeMonsterGrantedV1===true&&profile.starterSelectionId?{entryDrawingGuide:{dismissed:profile.entryDrawingGuide?.dismissed===true,wingClicked:profile.entryDrawingGuide?.wingClicked===true,monsterClicked:profile.entryDrawingGuide?.monsterClicked===true,maskClicked:profile.entryDrawingGuide?.maskClicked===true}}:{}),...publicProfile(profile,world.environment?.spacePaintSuspended===true),stats:playerStats(world,profile,now),wanted:clone(profile.wanted||null),starterWeaponId:profile.starterWeaponId,starterChoicePending:profile.starterChoicePending===true,starterSelectionId:profile.starterSelectionId||null,inventoryCapacity:inventoryCapacity(profile),inventoryCount:profile.inventory.length,artistMarketGift:artistGiftView(profile),...(profile.admin?{artistMarketWallet:profile.wallet,wildMonsterSpawns:wildMonsterAdminView(world),bossHpMultiplier:bossHpMultiplier(world)}:{}),inventory:clone(profile.inventory),quickSlots:Array.from({length:CONSUMABLE_QUICK_SLOTS},(_,i)=>itemById(profile.quickSlots?.[i])?.slot==='consumable'?profile.quickSlots[i]:null),inventoryInstances:clone(profile.inventoryInstances||[]),fusionByInstance:clone(profile.fusionByInstance||{}),equippedInstanceIds:clone(profile.equippedInstanceIds||{}),fusionIdentityMigrated:!!profile.fusionIdentityMigrated,fusionSuccessOnlyMigrated:!!profile.fusionSuccessOnlyMigrated,fusion:clone(profile.fusion),impulse:profile.impulse||null}:null;
}

export function worldView(world,actorKey,now=Date.now(),includeCustomWings=true,shareFrozenScene=false){
  // Keep immutable paper definitions separate from changing movement packets.
  // Empty rooms use the original pack and a null sentinel to clear old rigs.
  let paperRigs=null,monsters=world.monsters||[];
  if(monsters.at(-1)?.gmTest){
   for(let i=monsters.length-1;i>=0&&monsters[i].gmTest;i--){
    const m=monsters[i];
    if(!m.paper)continue;
    if(!paperRigs){paperRigs={};monsters=monsters.slice();}
    const {bones,...rig}=m.paper;paperRigs[m.id]=rig; // endpoint metadata is only needed by the GM rig editor
    monsters[i]=publicMonster(m,world);
   }
  }
  const scene=value=>shareFrozenScene&&value&&typeof value==='object'&&Object.isFrozen(value)?value:clone(value);
  return {version:world.version,revision:world.revision,serverTime:now,guardHealFlashColor:normalizeGuardHealFlashColor(world.guardHealFlashColor)||DEFAULT_GUARD_HEAL_FLASH_COLOR,
    coins:Object.fromEntries(PLATFORMS.map(p=>[p.id,{available:now>=(world.coins[p.id]?.availableAt||0),availableAt:world.coins[p.id]?.availableAt||0}])),
    environment:clone(world.environment||{skyBaseColor:'#101b36'}),removedArtworkIds:scene(world.removedArtworkIds||[]),artworks:clone(world.artworks),artworkLayout:scene(world.artworkLayout||{}),customArtworks:scene(world.customArtworks||[]),customWings:includeCustomWings?scene(world.customWings||[]):undefined,floatingPlatforms:scene(world.floatingPlatforms||[]),customPedestals:scene(world.customPedestals||[]),platformOverrides:scene(world.platformOverrides||{}),removedPlatformIds:scene(world.removedPlatformIds||[]),groundDrops:clone(world.groundDrops),structures:clone(world.structures),ruinCount:world.ruinCount||0,cityDamage:clone(world.cityDamage||{}),wallPaint:scene(world.wallPaint||{}),wallPaintRevision:world.wallPaintRevision||0,plants:scene(world.plants),monster:clone(world.monster),monsters:clone(monsters),paperRigs,audioSettings:clone(world.audioSettings||{}),musicVersion:world.musicVersion||0,
    prismLocks:Object.fromEntries(Object.entries(world.prismLocks||{}).map(([key,lock])=>[
      key,{targetKey:lock.targetKey,kind:lock.kind,position:clone(lock.position),since:lock.since,
        multiplier:prismDamageMultiplier(now-lock.since),range:lock.range}
    ])),
    vortexes:(world.persistentAttacks||[]).filter(v=>v.kind==='vortex').map(v=>({id:v.id,position:clone(v.position||v.origin),owner:v.owner,direction:clone(v.direction),travelled:v.travelled||0,range:v.range,flightMs:VORTEX_FLIGHT_MS,locked:!!v.locked,expiresAt:v.expiresAt,sampledAt:v.lastAt})),
    tidalLocks:Object.fromEntries(Object.entries(world.tidalLocks||{}).map(([key,lock])=>[
      key,{targets:(lock.targets||[]).map(t=>({targetKey:t.targetKey,kind:t.kind,position:clone(t.position)}))}
    ])),
    // Short-lived impact records survive even when the final fish consumes
    // the entire flight during this very server tick.
    goldfishImpactEvents:clone((world.goldfishImpactEvents||[]).filter(v=>now-v.time<950)),
    goldfishFlights:(world.persistentAttacks||[]).filter(v=>v.kind==='goldfish').map(v=>({
      id:v.id,position:clone(v.position||v.origin),direction:clone(v.direction),owner:v.owner,
       radiusScale:v.gmTuning?.radiusScale??1,consumed:clone(v.fishConsumed||[])
    })),
    collector:clone(world.collector),collectorExtras:clone(world.collectorExtras||[]),collectorSale:clone(world.lastCollectorSale),collectorSales:clone((world.collectorSales||[]).filter(s=>now-s.time<10_000)),
    delistedShopItems:clone(world.delistedShopItems||{}),removedShopAssets:clone(world.removedShopAssets||{}),discPaint:scene(world.discPaint||{}),spacePaint:scene(world.spacePaint||[]),spacePaintRevision:world.spacePaintRevision||0,spacePaintSurface:scene(world.spacePaintSurface||{}),spacePaintSurfaceRevision:world.spacePaintSurfaceRevision||0,pickupReceipts:clone(world.pickupReceipts||[]),wantedSettings:wantedSettings(world),entrySettings:normalizeEntrySettings(world.entrySettings),chatDefault:clone(world.chatDefault||null),controlLayout:clone(world.controlLayout||null),artworkPromptPositions:clone(world.artworkPromptPositions||{}),shopPrices:clone(world.shopPrices||{}),equipmentTuning:clone(world.equipmentTuning||{}),profile:worldProfileView(world,actorKey,now),
    reletter:{},economy:ECONOMY,damageEvents:clone((world.damageEvents||[]).filter(e=>now-e.time<8000)),killEvents:clone((world.killEvents||[]).filter(e=>now-e.time<8000)),monsterDeathEvents:clone((world.monsterDeathEvents||[]).filter(e=>now-e.time>=0&&now-e.time<8000))};
}

function requireFighter(actor){return actor.role==='fighter'?null:{error:'Spectators cannot perform this action'};}
function requireAlive(profile,now){return profile.hp>0&&profile.deadUntil<=now?null:{error:'Wait for respawn'};}
function near(actor,position,radius){return distance2d(actor.position,position)<=radius&&Math.abs((actor.position?.[1]||0)-position[1])<=8;}
function spend(profile,amount,world){if(profile.admin||profile.ambientNpc===true)return true;if(profile.wallet<amount)return false;profile.wallet-=amount;world.activity.coinBurned+=amount;return true;}
function earn(profile,amount,world){if(!profile.admin)profile.wallet+=amount;world.activity.coinMinted+=amount;}
function addItem(profile,itemId){if(!itemById(itemId)||profile.inventory.length>=inventoryCapacity(profile))return false;appendInventoryInstance(profile,itemId,'ground');return true;}

// A channel interrupted by a lost stop packet MUST NOT impose 5%-speed
// validation forever. Movement and attack ticks use the same expiry window.
export function isLiveStaffChannel(profile,now=Date.now(),world){
 const base=profile?.channelWeapon&&itemById(profile.channelWeapon),staff=base&&tunedEquipment(world,equippedItem(profile,base));
 if(!staff||!isChannelStaff(staff)||profile.equipment?.weapon!==staff.id||profile.hp<=0||profile.deadUntil>now||effectActive(profile,'freeze',now)||effectActive(profile,'paralysis',now))return false;
 const latest=Number(profile.lastChannelPulseAt||profile.channelStartedAt)||0;
 const grace=staff.family==='ice'?8500:Math.max(1900,Math.min(staff.gmTuning?.cooldown!==undefined?8500:4500,(staff.cooldown||700)*2+500));
 return latest>0&&now-latest<=grace;
}
export function validateState(previous,next,elapsedMs,role='fighter',spawn=null,journey=null,now=Date.now(),mobility=null){
  if(mobility?.spacePaintSuspended===true&&next?.paintFlight===true)return {error:'3D PAINT temporarily disabled',state:previous||null};
  const pose=journeyPose(journey,now);
  // Once the server has installed the final WRITE landing, normal movement
  // resumes even if the plant/finish HTTP receipt was lost. Keep the journey
  // record for plant validation, not as a persistent teleport command.
  if(pose&&role==='fighter'&&(pose.phase!=='land'||!previous?.position||previous.writeJourneyStart===journey.start||previous.position[1]>64&&!previous.writeLandingStart)){
   return {state:{position:pose.position,rotation:Math.PI,animation:pose.animation,visible:true,...(pose.phase==='land'?{writeLandingStart:journey.start}:{writeJourneyStart:journey.start})},authority:{kind:'write'}};
  }
  // Pan recoil can lift someone standing on a 30m GM deck above the
  // ordinary 32m arena ceiling. Grant only the short, server-authorized
  // explosion arc the extra vertical headroom.
  const authorizedPanFlight=role==='fighter'&&mobility?.hitReaction?.panBlast&&
   now-(mobility.hitReaction.time||0)>=0&&now-(mobility.hitReaction.time||0)<3200;
  const validPanHeight=authorizedPanFlight&&Array.isArray(next?.position)&&
   next.position.length===3&&next.position.every(Number.isFinite)&&
   Math.hypot(next.position[0],next.position[2])<=ARENA_RADIUS+2&&
   next.position[1]>=-4&&next.position[1]<=72;
  const validPaintHeight=role==='fighter'&&Array.isArray(next?.position)&&next.position.length===3&&next.position.every(Number.isFinite)&&Math.hypot(next.position[0],next.position[2])<=ARENA_RADIUS+2&&next.position[1]>=-4&&next.position[1]<=SPACE_PAINT_FLIGHT_LIMIT&&((mobility&&next.paintFlight==='2d')||(canSpacePaint(mobility)&&next.paintFlight===true)||(previous?.position?.[1]>64&&next.position[1]<=previous.position[1]+.1));
  if(!next||!Array.isArray(next.position)||next.position.length!==3||!next.position.every(Number.isFinite)||
     !(insideArena(next.position,role==='spectator'?28:2)||validPanHeight||validPaintHeight)||!Number.isFinite(next.rotation))
    return {error:'Invalid position',state:previous||null};
  const distanceTo=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  const nearSpawn=spawn&&distanceTo(next.position,spawn)<=6;
  if(!previous&&spawn&&!nearSpawn)return {error:'Spawn position rejected',state:{position:spawn,rotation:0,animation:'idle',visible:true}};
  if(previous&&role==='fighter'){
    const freeze=effectActive(mobility||{},'freeze',now)||effectActive(mobility||{},'stun',now),root=effectActive(mobility||{},'root',now);
    if((freeze||root)&&!authorizedPanFlight)return {state:{...previous,position:[...previous.position],
      rotation:freeze?previous.rotation:+next.rotation.toFixed(4),
      animation:'idle',visible:true},authority:{kind:'immobilized',until:Math.max(freeze?.until||0,root?.until||0)}};
    const elapsed=clamp(elapsedMs/1000,.05,12);
    // Horizontal movement and vertical free-fall are different physical
    // quantities. The prior Euclidean distance budget incorrectly rejected
    // legitimate accelerations under 25m/s² gravity when stepping off high
    // circular platforms, snapping players back against an invisible rim.
    const horizontal=Math.hypot(next.position[0]-previous.position[0],
      next.position[2]-previous.position[2]);
    const deltaY=next.position[1]-previous.position[1];
    const levelScale=clamp(Number(mobility?.stats?.levelScale)||1,1,2),boostedSpeed=clamp(Number(mobility?.stats?.speed)||1,.5,6*levelScale);
    const hasWings=!!mobility?.stats?.impulse;
    const recentHit=now-(mobility?.hitReaction?.time||0)<1800;
    const recentImpulse=now-(mobility?.impulse?.time||0)<1800;
    const justRespawned=now-(mobility?.lastRespawnAt||0)<5000&&nearSpawn;
    const landedFromWrite=now-(mobility?.lastWriteLandingAt||0)<5000&&
      Array.isArray(mobility?.lastWriteLanding)&&distanceTo(next.position,mobility.lastWriteLanding)<=9;
    // Normal run speed is 8.64m/s; airborne wings, delayed packets, and
    // server-authorized knockback need more headroom without allowing teleports.
    // Root cause of periodic walking rubberband: the server validated against
    // 5% casting speed while the client had already released its staff, because
    // the channel-stop HTTP response and 90ms position WebSocket are NOT atomic.
    // Keep local cast slow via PlayerController.castMoveFactor, but validate all
    // ordinary movement against the normal antiteleport budget. The server
    // still enforces stun/root, arena bounds, roofs and building collision.
    const maxSpeed=(hasWings?28:14)*boostedSpeed+(recentHit?18:0)+(recentImpulse?18:0);
    const allowance=maxSpeed*elapsed+5.5+(recentHit?6:0);
    // Descending from a 30m platform reaches ~39m/s before landing,
    // while ordinary upward jumps start at 10m/s. Validate both axes
    // without turning gravity into a forbidden lateral wall.
    const verticalSpeed=deltaY<0?42:(hasWings?32:18)*levelScale;
    const verticalAllowance=(verticalSpeed+(recentHit||recentImpulse?14:0))*elapsed+
      5.5;
    if((horizontal>allowance||Math.abs(deltaY)>verticalAllowance)&&
      !justRespawned&&!landedFromWrite)
      return {error:'Movement rejected',state:previous};
  }
  // Authoritative solid city collision. Allow a fighter already inside a
  // building after a physics impulse to exit, but never permit entry.
  if(role==='fighter'&&mobility?.cityDamage&&
   cityBlocked(next.position[0],next.position[2],next.position[1]+.002,mobility.cityDamage,.218)&&
   !cityBlocked(previous?.position?.[0]??1e6,previous?.position?.[2]??1e6,
     (previous?.position?.[1]??0)+.002,mobility.cityDamage,.218))
   return {error:'Building collision',state:previous||null};
  if(previous&&role==='fighter'&&gmHouseBlocked(mobility?.structures,next.position[0],next.position[2],next.position[1],.218)&&!gmHouseBlocked(mobility?.structures,previous.position[0],previous.position[2],previous.position[1],.218))return {error:'Building collision',state:previous};
  if(previous&&role==='fighter'&&mobility?.spacePaint?.length&&spacePaintMoveFraction(mobility.spacePaint,previous.position,next.position)<1)return {error:'3D paint collision',state:previous};
  return {state:{position:next.position.map(n=>+n.toFixed(3)),rotation:+next.rotation.toFixed(4),animation:String(next.animation||'idle').slice(0,12),visible:next.visible!==false,...(pose?.phase==='land'&&previous?.writeLandingStart===journey?.start?{writeLandingStart:journey.start}:{})}};
}

// Called only during an explicitly opted-in login, never by world ticks.
export function prepareStarterChoice(profile){
 if(profile.starterSelectionId||profile.starterChoicePending)return;
 // V360 successful selections already consumed the one-time grant.
 if(profile.starterChoicePending===false&&isStarterWeaponChoice(profile.starterWeaponId)){
  profile.starterSelectionId=profile.starterWeaponId;return;
 }
 profile.starterChoicePending=true;
}
// The bitmap is an owned media asset. Only the compact joint pivots and media
// id travel with the monster. Choices and cooldowns stay on the server.
function paperName(value){
 const name=typeof value==='string'?value.trim():'';
 return name.length<=32&&!/[\x00-\x1f\x7f]/.test(name)?name:'';
}
// Draw without replacement, preferring different weapon families over tiers.
function rollPaperWeapons(world,count,rng,loot=false,boss=false){
 const pool=SHOP_ITEMS.filter(w=>w.slot==='weapon'&&!isDelisted(world,w.id)&&
  (!loot||w.id!=='black-cat')&&(!boss||(w.id!=='black-cat'&&(!isChannelStaff(w)||w.family==='ice'))));
 const ids=[];
 while(pool.length&&ids.length<count){
  const i=Math.min(pool.length-1,Math.floor(rng()*pool.length));
  const [pick]=pool.splice(i,1);ids.push(pick.id);
  for(let j=pool.length-1;j>=0&&pool.length>count-ids.length;j--){
   if(!pick.exotic&&pool[j].family===pick.family)pool.splice(j,1);
  }
 }
 return ids;
}
function wildWeaponDrop(world,rng){
 const layer=1+Math.min(2,Math.floor(rng()*3));
 const [itemId,...materials]=rollPaperWeapons(world,layer+1,rng,true);
 if(!itemId)return null;
 while(materials.length<layer)materials.push(itemId);
 return {kind:'equipment',itemId,materials};
}
// BOSS loot uses the same authoritative weapon instance & fusion pipeline.
// Level bands follow the existing shop colours: green, blue, gold, purple.
function bossWeaponDrop(world,level,rng){
 const rank=2+Math.min(3,Math.floor((Math.max(1,level)-1)/5));
 const pool=SHOP_ITEMS.filter(w=>w.slot==='weapon'&&w.id!=='black-cat'&&!isDelisted(world,w.id));
 if(!pool.length)return null;
 // Honour GM delisting; use the closest available grade only if this band
 // has no eligible weapons. Prefer the lower grade in a tie.
 const eligibleRank=pool.reduce((best,w)=>Math.abs(w.tier-rank)<Math.abs(best-rank)||
  Math.abs(w.tier-rank)===Math.abs(best-rank)&&w.tier<best?w.tier:best,pool[0].tier);
 const available=pool.filter(w=>w.tier===eligibleRank);
 const select=items=>items[Math.min(items.length-1,Math.floor(rng()*items.length))].id;
 const itemId=select(available),layer=level>1&&rng()<Math.min(.85,(level-1)*.045)?2:1;
 const materials=[];
 for(let i=0;i<layer;i++){
  const remaining=available.filter(w=>w.id!==itemId&&!materials.includes(w.id));
  materials.push(select(remaining.length?remaining:available));
 }
 return {kind:'equipment',itemId,materials};
}
function upgradeWildDrop(world,profile,drop){
 const uid=profile.inventoryInstances.at(-1).uid,target=itemById(drop.itemId);
 let record=profile.fusionByInstance[uid];
 for(const id of drop.materials){
  const source=isDelisted(world,id)?target:itemById(id);
  record=successfulFusion(profile,target,record,source,{weaponAffixes:rollWeaponAffixes(source)});
 }
 profile.fusionByInstance[uid]=record;
 projectFusionForInstance(profile,target.id,uid);
}
function readPaper(world,body,rng,verifiedCritique=null){
 const d=body.paper;
 const name=paperName(d?.name);
 if(!name||typeof d.quad!=='boolean'||
    (d.worm!==undefined&&(typeof d.worm!=='boolean'||d.worm&&!d.quad))||
    !/^image\/(webp|png)$/.test(body.media?.type)||!/^[-0-9a-f]{36}$/.test(body.media?.id)||
    typeof d.pivots!=='string'||!(/^[0-9a-f]{32}$/).test(d.pivots)||
    typeof d.bounds!=='string'||!(/^[0-9a-f]{64}$/).test(d.bounds)||d.bones!==undefined&&!validPaperBones(d.bones,d.pivots))return null;
 const {sx=1,sy=1,path='direct'}=d;
 if(![sx,sy].every(v=>Number.isFinite(v)&&v>=.4&&v<=2)||
   !['direct','flank','weave'].includes(path))return null;
 const {score,comment}=blendedDrawingReview(evaluateDrawing(d.evaluation),verifiedCritique),{level,pace,drive}=traitsForDrawing(score,world.monsterDrawingLevelCap);
 const boss=body.action==='redeem-boss-scroll';
 const count=boss?3:body.action==='redeem-monster-scroll'&&d.wild!==true?1:5;
 const skills=rollPaperWeapons(world,count,rng,false,boss);
 if(skills.length<count)return null;
 // Combat traits are server-derived from the versioned evidence. Old or
 // missing evidence receives the minimum, never an alternative random roll.
 // Only a compact rating is persisted; paths and counters are not stored.
 return {paper:{media:body.media.id,quad:d.quad,...(d.worm?{worm:true}:{}),pivots:d.pivots,bounds:d.bounds,...(d.bones?{bones:d.bones}:{}),sx:boss?sx*1.5:sx,sy:boss?sy*1.5:sy,...(boss?{boss:true}:{}),drawingScore:score,drawingComment:verifiedCritique?comment:selectDrawingReview(world.monsterDrawingReviews,score,comment,body.media.id)},
  paperBrain:{skills,cursor:0,pace:+(pace*levelAttributeScale(level)).toFixed(4),drive,path},name,level,...(boss?{boss:true}:{})};
}
function publicMonster(m,world){
 if(!m?.paperBrain)return m;
 const {paperBrain,paper,artistListing,artistKey,bossExitRoute,bossExitRetryAt,bossDamageBudget,wildDamageBudget,...visible}=m;visible.drawn=true;visible.wild=!paperBrain.owner;if(guardFocusProtected(world,m))visible.focusProtected=true;if(visible.wild)delete visible.xp;if(visible.effects)visible.effects=visibleCombatEffects(visible.effects);return visible;
}
const paperProfiles=new WeakMap();
// Work budget, NOT a population/design limit. A rotating cursor prevents
// an exhibition's due respawns from all searching the map in the same tick.
const WILD_SPAWN_SCAN_PER_TICK=128,WILD_SPAWN_SEARCHES_PER_TICK=2;
const BOSS_COMBAT_SCALE=10,WILD_HP_SCALE=2,WILD_ATTACK_SCALE=1.5;
const drawingAttackScale=monster=>monster?.wildSpawnId?(monster.boss===true?BOSS_COMBAT_SCALE:WILD_ATTACK_SCALE):1;
const hostilePaper=m=>!!(m?.paperBrain&&!m.paperBrain.owner&&!m.boss);
const DEFAULT_BOSS_HP_MULTIPLIER=3;
const bossHpMultiplier=world=>Number.isFinite(world.bossHpMultiplier)&&world.bossHpMultiplier>=1&&world.bossHpMultiplier<=100?world.bossHpMultiplier:DEFAULT_BOSS_HP_MULTIPLIER;
const wildMaxHp=(world,level,boss=false)=>Math.round((350+20*(level-1))*(boss?BOSS_COMBAT_SCALE*bossHpMultiplier(world):WILD_HP_SCALE));
const wildBaseDamage=(level,boss=false)=>(10+(level-1)/2)*(boss?BOSS_COMBAT_SCALE:WILD_ATTACK_SCALE);
// A live room may contain the original 10x wild designs. Rebalance each
// active instance without resetting its current health ratio, ID, artwork,
// skills, level, patrol or respawn schedule. Retained unmanaged drawings
// may be weaker already, so only clamp down. Defeated originals stay exact.
function migrateWildCombatBalance(world){
 let changed=false;
 for(const m of world.monsters||[]){
  if(!m?.active||!hostilePaper(m)||!m.gmTest)continue;
  const maxHp=wildMaxHp(world,m.level,false),damage=wildBaseDamage(m.level,false);
  if(m.wildSpawnId?m.maxHp!==maxHp:m.maxHp>maxHp){
   const ratio=m.hp/Math.max(1,m.maxHp);
   m.maxHp=maxHp;m.hp=ratio>0?Math.max(1,Math.min(maxHp,Math.round(maxHp*ratio))):0;changed=true;
  }
  if(m.wildSpawnId?m.damage!==damage:m.damage>damage){m.damage=damage;changed=true;}
 }
 if(changed)world.revision=(world.revision||0)+1;
}
const wildSpawns=world=>world.wildMonsterSpawns||[];
export function wildMonsterAdminView(world){
 const live=new Set((world.monsters||[]).filter(m=>m.active&&m.wildSpawnId).map(m=>m.wildSpawnId));
 return wildSpawns(world).map(({id,name,artistName,respawnSeconds,enabled,nextSpawnAt,boss})=>({id,name,...(artistName?{artistName}:{}),respawnSeconds:wildRespawnSeconds({boss,respawnSeconds}),enabled,nextSpawnAt,active:live.has(id),...(boss?{boss:true}:{})}));
}
function isOpenWildGround(world,p,radius){
 return insideArena(p,-4)&&Math.hypot(p[0],p[2])>57&&!insideArtSanctuary(p)&&
  !cityBlocked(p[0],p[2],p[1],world.cityDamage||{},radius)&&
  !(world.structures||[]).some(s=>distance2d(p,s.position)<structureRadius(s)+radius+1);
}
// Spatial broad phase for placement and the existing swept movement tests.
// Its queries only eliminate distant peers; exact collision/route tests
// still decide whether an intended site is safe. No count cap.
export function createMonsterSpatialIndex(world,include=()=>true){
 const CELL=16,positions=new Map(),targets=new Map(),membership=new Map(),out=new Set();
 const cell=point=>point&&Number.isFinite(point[0])&&Number.isFinite(point[2])?
   Math.floor(point[0]/CELL)+','+Math.floor(point[2]/CELL):null;
 let maxRadius=ENEMY_RADIUS;
 const link=(map,key,mob)=>{if(key===null)return;let group=map.get(key);if(!group)map.set(key,group=new Set());group.add(mob);};
 const unlink=(map,key,mob)=>{if(key===null)return;const group=map.get(key);if(!group)return;group.delete(mob);if(!group.size)map.delete(key);};
 function update(mob){
  if(!mob)return;
  const old=membership.get(mob),active=mob.active&&include(mob);
  if(!active){if(old){unlink(positions,old[0],mob);unlink(targets,old[1],mob);membership.delete(mob);}return;}
  const pos=cell(mob.position),target=cell(mob.patrolTarget);
  maxRadius=Math.max(maxRadius,Number.isFinite(mob.bodyRadius)?mob.bodyRadius:ENEMY_RADIUS);
  if(old&&old[0]===pos&&old[1]===target)return;
  if(old){unlink(positions,old[0],mob);unlink(targets,old[1],mob);}
  link(positions,pos,mob);link(targets,target,mob);membership.set(mob,[pos,target]);
 }
 const collect=(map,minX,minZ,maxX,maxZ,result)=>{
  for(let x=Math.floor(minX/CELL);x<=Math.floor(maxX/CELL);x++)for(let z=Math.floor(minZ/CELL);z<=Math.floor(maxZ/CELL);z++){
   const group=map.get(x+','+z);if(group)for(const mob of group)if(mob.active)result.add(mob);
  }
 };
 for(const mob of world.monsters||[])update(mob);update(world.monster);
 return {update,get maxRadius(){return maxRadius;},
  near(point,range){out.clear();collect(positions,point[0]-range,point[2]-range,point[0]+range,point[2]+range,out);return out;},
  sweep(from,point,gap){
   out.clear();
   collect(positions,Math.min(from[0],point[0])-gap,Math.min(from[2],point[2])-gap,
    Math.max(from[0],point[0])+gap,Math.max(from[2],point[2])+gap,out);
   collect(targets,point[0]-gap,point[2]-gap,point[0]+gap,point[2]+gap,out);
   return out;
  }
 };
}
const wildSpacingIndexes=new WeakMap();
function wildSpawnSite(world,paper,rng){
 const r=Math.min(3,Math.max(.65,paper.sx*ENEMY_RADIUS*.8)),footprint=Math.max(.65,paper.sx*ENEMY_RADIUS);
 const peers=createMonsterSpatialIndex(world);
 let fallback=null;
 // Retain the original 15m spacing whenever safe ground allows it. Dense
 // maps can still use nonoverlapping ground (at least 7m plus body radii).
 const open=p=>{
  if(!isOpenWildGround(world,p,r))return false;
  let preferred=true,dense=true;
  for(const m of peers.near(p,Math.max(15,footprint+peers.maxRadius+1))){
   const gap=distance2d(p,m.position),clearance=Math.max(7,footprint+(m.bodyRadius||ENEMY_RADIUS)+1);
   if(gap<=Math.max(15,clearance))preferred=false;
   if(gap<=clearance){dense=false;break;}
  }
  if(dense&&!fallback)fallback=p;
  return preferred&&dense;
 };
 for(let i=0;i<24;i++){
  const a=rng()*2*Math.PI,d=62+Math.sqrt(rng())*(ARENA_RADIUS-68);
  const p=[Math.cos(a)*d,0,Math.sin(a)*d];if(open(p))return p;
 }
 // Preserve preferred fallback rings, then search the rest of the enlarged
 // map deterministically instead of confining a busy room to three rings.
 const phase=rng()*2*Math.PI;
 for(const d of [70,77,84,110,145,180,215,ARENA_RADIUS-8])for(let i=0;i<32;i++){
  if(d>=ARENA_RADIUS-4)continue;
  const a=phase+i*Math.PI/16,p=[Math.cos(a)*d,0,Math.sin(a)*d];if(open(p))return p;
 }
 return fallback;
}
// A player's first drawn wild (including BOSS) appears near its author.
// Later generations retain original random perimeter placement and respawn.
// Keep existing persisted BOSS markers; ordinary wild staging shares the
// bounded, collision-aware exit route without any new simulation loop.
const DRAWING_INITIAL_MAX_DISTANCE=18;
const initialDrawingAuthor=entry=>!entry.generation&&(entry.initialBossAuthor||entry.initialWildAuthor);
const pendingDrawingActor=(world,entry,actors)=>{const key=initialDrawingAuthor(entry);return key&&actors.find(a=>a.key===key&&a.role==='fighter'&&world.profiles[a.key]?.hp>0);};
const drawingSanctuaryStaging=m=>!!((m?.boss&&m.bossSanctuaryRevealUntil||m?.wildSpawnId&&!m.paperBrain?.owner&&m.wildSanctuaryRevealUntil)&&insideArtSanctuary(m.position));
const bossFootprint=paper=>Math.max(.65,paper.sx*ENEMY_RADIUS*.8);
function bossSpawnGround(world,x,z,y){
 return Math.max(spellGroundHeight(world,x,z,y),cityGroundHeight(x,z,y,world.cityDamage||{}),houseFloor(world.structures,x,z,y));
}
function openBossGround(world,p,radius){
 return insideArena(p,-radius-1)&&!cityBlocked(p[0],p[2],p[1],world.cityDamage||{},radius)&&
  !(world.structures||[]).some(s=>s.hp!==0&&distance2d(p,s.position)<structureRadius(s)+radius+1);
}
function drawingInitialSite(world,paper,author,boss){
 const origin=author?.position;if(!insideArena(origin))return null;
 const radius=bossFootprint(paper),start=Math.max(6,radius+2);
 const angle=Number.isFinite(author.rotation)?Math.PI/2-author.rotation:Math.atan2(origin[2],origin[0]);
 const peers=createMonsterSpatialIndex(world);
 let fallback=null;
 const inside=insideArtSanctuary(origin);
 // Search around the server-observed player position, beginning in front.
 // Never substitute a random distant spawn if every nearby point is blocked.
 for(let d=start;d<=DRAWING_INITIAL_MAX_DISTANCE;d+=2)
  for(const offset of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8]){
   const a=angle+offset*Math.PI/8,x=origin[0]+Math.cos(a)*d,z=origin[2]+Math.sin(a)*d;
   const p=[x,bossSpawnGround(world,x,z,origin[1]+.5),z];
   if(!inside&&insideArtSanctuary(p))continue;
   if(Math.abs(p[1]-origin[1])>12||!openBossGround(world,p,radius))continue;
   let preferred=true,dense=true;
   for(const m of peers.near(p,Math.max(15,radius+peers.maxRadius+1))){
    const gap=distance2d(p,m.position),bodyClearance=radius+(m.bodyRadius||ENEMY_RADIUS)+1;
    // First try original independent patrol spacing. On a saturated
    // patch use safe body clearance/minimum retreat gap, never overlap.
    if(gap<bodyClearance||!boss&&gap<7){dense=false;preferred=false;break;}
    if(!boss&&(m.paperBrain?.owner?gap<7:gap<=15))preferred=false;
   }
   if(preferred)return p;
   if(dense&&!fallback)fallback=p;
  }
 return fallback;
}
function sweptBossExit(world,m,from,x,z,radius,spacing=true){
 const [sx,y,sz]=from,steps=Math.max(1,Math.ceil(Math.hypot(x-sx,z-sz)/.4));
 let p=from;
 for(let j=1;j<=steps;j++){
  const px=sx+(x-sx)*j/steps,pz=sz+(z-sz)*j/steps;
  const next=[px,bossSpawnGround(world,px,pz,p[1]+.5),pz];
  if(Math.abs(next[1]-p[1])>2||!openBossGround(world,next,radius)||
     (spacing&&!keepWildSpacing(world,m,next,7)))return null;
  p=next;
 }
 return p;
}
function findBossExitDetour(world,m,radius){
 // Only blocked staging drawings search. Prefer outward paths, but allow
 // turning around a wall instead of waiting forever for an outward stride.
 const start=m.position,before=Math.hypot(start[0],start[2]),goal=Math.min(60,before+7);
 const root={x:0,z:0,p:start,cost:0,rank:goal-before,prev:null};
 const open=[root],seen=new Map([['0,0',0]]);
 for(let expanded=0;open.length&&expanded<160;expanded++){
  let best=0;
  for(let i=1;i<open.length;i++)if(open[i].rank<open[best].rank)best=i;
  const n=open.splice(best,1)[0];
  if(n!==root&&Math.hypot(n.p[0],n.p[2])>=goal){
   const path=[];
   for(let v=n;v.prev;v=v.prev)path.push(v.p);
   return path.reverse();
  }
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
   const x=n.x+dx,z=n.z+dz;
   if(Math.abs(x)>12||Math.abs(z)>12)continue;
   const key=x+','+z,cost=n.cost+(dx&&dz?2.83:2);
   if((seen.get(key)??Infinity)<=cost)continue;
   const p=sweptBossExit(world,m,n.p,start[0]+x*2,start[2]+z*2,radius,false);
   if(!p)continue;
   seen.set(key,cost);
   open.push({x,z,p,cost,rank:cost+1.6*Math.max(0,goal-Math.hypot(p[0],p[2])),prev:n});
  }
 }
 return null;
}
function drawingSanctuaryExit(world,m,now){
 // Keep the first spawn near its author, but start the exit immediately.
 // The old persisted reveal timestamp remains a staging marker, not a timer.
 const previous=m.updatedAt??now-500;m.updatedAt=now;m.moving=false;m.patrolling=false;
 m.lastPosition=[...m.position];m.skills.length=0;delete m.paperAim;
 const distance=Math.min(.5,Math.max(0,(now-previous)/1000))*3.2;if(!distance)return;
 const [x,,z]=m.position,radius=bossFootprint(m.paper),before=Math.hypot(x,z),angle=Math.atan2(z,x);
 let step;
 if(m.bossExitRoute?.length){
  const [tx,,tz]=m.bossExitRoute[0],remaining=Math.hypot(tx-x,tz-z),ratio=Math.min(1,distance/(remaining||1));
  step=sweptBossExit(world,m,m.position,x+(tx-x)*ratio,z+(tz-z)*ratio,radius);
  if(!step)delete m.bossExitRoute;
  else if(remaining<=distance)m.bossExitRoute.shift();
 }
 if(!step)for(const offset of [0,.45,-.45,.9,-.9,1.35,-1.35]){
  const a=angle+offset,tx=x+Math.cos(a)*distance,tz=z+Math.sin(a)*distance;
  if(Math.hypot(tx,tz)<=before)continue;
  step=sweptBossExit(world,m,m.position,tx,tz,radius);
  if(step)break;
 }
 if(!step&&now>=(m.bossExitRetryAt||0)){
  m.bossExitRetryAt=now+1500;
  m.bossExitRoute=findBossExitDetour(world,m,radius);
  if(m.bossExitRoute?.length){
   const [tx,,tz]=m.bossExitRoute[0],ratio=Math.min(1,distance/Math.hypot(tx-x,tz-z));
   step=sweptBossExit(world,m,m.position,x+(tx-x)*ratio,z+(tz-z)*ratio,radius);
   if(step&&ratio===1)m.bossExitRoute.shift();
  }
 }
 if(step){m.position=step;m.moving=true;}
 if(!insideArtSanctuary(m.position)){
  delete m.bossSanctuaryRevealUntil;delete m.wildSanctuaryRevealUntil;delete m.bossExitRoute;delete m.bossExitRetryAt;
  m.nextAttackAt=Math.max(m.nextAttackAt,now+1800);
 }
}
function spawnWildDrawing(world,entry,now,rng,author=null){
 if(!entry.enabled||(world.monsters||[]).some(m=>m.active&&m.wildSpawnId===entry.id))return null;
 const firstAuthor=initialDrawingAuthor(entry);
 const position=firstAuthor?(author?.key===firstAuthor?drawingInitialSite(world,entry.paper,author,entry.boss):null):wildSpawnSite(world,entry.paper,rng);
 if(!position)return null;
 const model=ISLAND_ENEMIES[0],level=entry.level,maxHp=wildMaxHp(world,level,entry.boss);
 const monster={id:crypto.randomUUID(),wildSpawnId:entry.id,...(entry.boss?{boss:true}:{}),gmTest:true,active:true,name:entry.name,...(entry.artistKey?{artistKey:entry.artistKey}:{}),artistName:entry.artistName||'',level,model,variant:model,position,hp:maxHp,maxHp,
  damage:wildBaseDamage(level,entry.boss),bodyHeight:ENEMY_HEIGHT*entry.paper.sy,bodyRadius:ENEMY_RADIUS*entry.paper.sx,
  attackRadius:4.5,skills:[],generation:(entry.generation||0)+1,spawnedAt:now,nextAttackAt:now+1800,attackStyles:true,
  paper:{...entry.paper},paperBrain:{...entry.paperBrain,skills:[...entry.paperBrain.skills],cursor:0}};
 (world.monsters??=[]).push(monster);
 if(firstAuthor&&insideArtSanctuary(position))monster[entry.boss?'bossSanctuaryRevealUntil':'wildSanctuaryRevealUntil']=now||1;
 entry.generation=monster.generation;entry.nextSpawnAt=0;delete entry.initialBossAuthor;delete entry.initialWildAuthor;return monster;
}
export function tickWildDrawingSpawns(world,now,rng,actors=[]){
 const entries=wildSpawns(world),count=entries.length;
 if(!count){if(world.wildSpawnScanCursor===undefined)return false;delete world.wildSpawnScanCursor;return true;}
 const cursor=Number.isSafeInteger(world.wildSpawnScanCursor)&&world.wildSpawnScanCursor>=0?world.wildSpawnScanCursor%count:0;
 let changed=false,scanned=0,searches=0;
 const scanLimit=Math.min(count,WILD_SPAWN_SCAN_PER_TICK);
 while(scanned<scanLimit&&searches<WILD_SPAWN_SEARCHES_PER_TICK){
  const entry=entries[(cursor+scanned++)%count];
  if(!entry.enabled||!entry.nextSpawnAt||entry.nextSpawnAt>now)continue;
  const author=pendingDrawingActor(world,entry,actors);
  // A first appearance waits for its own author. Waiting for an offline
  // author cannot consume the two actual placement searches.
  if(initialDrawingAuthor(entry)&&!author){entry.nextSpawnAt=now+5000;changed=true;continue;}
  searches++;
  if(!spawnWildDrawing(world,entry,now,rng,author))entry.nextSpawnAt=now+5000;
  changed=true;
 }
 const next=(cursor+scanned)%count;
 if(next!==cursor||world.wildSpawnScanCursor!==undefined&&world.wildSpawnScanCursor!==next){world.wildSpawnScanCursor=next;changed=true;}
 return changed;
}
function updateWildDrawing(world,body,now,rng,actors=[]){
 const entry=wildSpawns(world).find(e=>e.id===body.id);
 if(!entry){
  // A legacy unmanaged wild has no spawn schedule. Retain its complete
  // record (including original atlas and HP) for existing verified recovery.
  const m=body.action==='gm-wild-monster-recall'&&(world.monsters||[]).find(v=>v.id===body.id&&v.active&&v.gmTest&&v.paper&&v.paperBrain&&!v.paperBrain.owner&&!v.wildSpawnId);
  if(!m)return {error:'找不到這隻野生怪物'};
  m.active=false;m.recalledAt=now;m.skills=[];m.paperBrain.channel=null;m.paperBrain.until=0;
  const caster='paper:'+m.id;
  if(world.persistentAttacks)world.persistentAttacks=world.persistentAttacks.filter(f=>f.owner!==caster);
  if(world.prismLocks)delete world.prismLocks[caster];
  if(world.tidalLocks)delete world.tidalLocks[caster];
  world.revision++;return {notice:'已收回「'+m.name+'」，保留舊版原始資料'};
 }
 const active=(world.monsters||[]).some(m=>m.active&&m.wildSpawnId===entry.id);
 if(body.action==='gm-wild-monster-recall'){
  entry.enabled=false;entry.nextSpawnAt=0;
  for(const m of [...(world.monsters||[])])if(m.wildSpawnId===entry.id){
   wildDrawingDefeated(world,m,now); // cleans persistent cast state; no death reward
  }
  world.revision++;return {notice:'已收回「'+entry.name+'」，原始畫作及設定仍保留，可重新啟用。'};
 }
 if(body.action==='gm-wild-monster-respawn'){
  if(!entry.enabled||active)return {error:'只能立刻復活已啟用且不在地圖上的野生怪物'};
  const author=pendingDrawingActor(world,entry,actors);
  const monster=spawnWildDrawing(world,entry,now,rng,author);
  if(!monster)return {error:'暫無可用出生點，請稍後再試'};
  world.revision++;return {monsterId:monster.id,notice:'已復活「'+entry.name+'」'};
 }
 const {enabled,respawnSeconds}=body;
 if(typeof enabled!=='boolean'||!Number.isInteger(respawnSeconds)||respawnSeconds<WILD_MIN_SECONDS||respawnSeconds>WILD_MAX_SECONDS)return {error:'重生間隔必須是 10 至 86400 秒的整數'};
 if(enabled&&!active){
  const death=entry.defeatedAt||now;
  entry.nextSpawnAt=Math.max(now,death+respawnSeconds*1000);
 }else entry.nextSpawnAt=0;
 entry.enabled=enabled;entry.respawnSeconds=respawnSeconds;world.revision++;
 return {notice:'已儲存「'+entry.name+'」的野生怪物設定'};
}
function keepWildSpacing(world,m,point,minGap){
 const from=m.position;
 const dx=point[0]-from[0],dz=point[2]-from[2],l=dx*dx+dz*dz;
 const clear=peer=>{
  if(!peer?.active||peer===m)return true;
  const p=peer.position,before=distance2d(p,from),after=distance2d(p,point);
  if(before<minGap)return after>before+.001; // allow separation, never trap two touching mobs
  const t=l?clamp(((p[0]-from[0])*dx+(p[2]-from[2])*dz)/l,0,1):0;
  if(Math.hypot(p[0]-from[0]-t*dx,p[2]-from[2]-t*dz)<minGap)return false;
  // Do not pick the waypoint another roaming creature is already walking to.
  return !peer.patrolTarget||distance2d(peer.patrolTarget,point)>=minGap;
 };
 const index=wildSpacingIndexes.get(world);
 if(index){for(const peer of index.sweep(from,point,minGap))if(!clear(peer))return false;return true;}
 return clear(world.monster)&&(world.monsters||[]).every(peer=>!peer.paperBrain?.owner&&(!peer.gmTest||peer.wildSpawnId)?clear(peer):true);
}
function wildDrawingDefeated(world,m,now){
 const entry=wildSpawns(world).find(e=>e.id===m.wildSpawnId);
 if(entry){
  entry.defeatedAt=now;entry.nextSpawnAt=entry.enabled?now+wildRespawnSeconds(entry)*1000:0;
 }
 const caster='paper:'+m.id;
 if(world.persistentAttacks)world.persistentAttacks=world.persistentAttacks.filter(f=>f.owner!==caster);
 if(world.prismLocks)delete world.prismLocks[caster];
 if(world.tidalLocks)delete world.tidalLocks[caster];
 world.monsters=world.monsters.filter(v=>v!==m);
}
// GM-only data management. Resolve the canonical identity, not a generated
// wild instance ID (which changes during respawns), and not a shared atlas ID.
const drawnAdminRows=world=>{
 const rows=[],guardIds=new Set();
 const live=world.monsters||[];
 const activeWildIds=new Set(live.filter(m=>m.active&&m.wildSpawnId).map(m=>m.wildSpawnId));
 for(const entry of wildSpawns(world))if(entry.paper?.media)rows.push({kind:'wild',record:entry,active:activeWildIds.has(entry.id)});
 for(const m of live)if(m.paper?.media&&m.paperBrain&&!m.wildSpawnId){
  const owner=m.paperBrain.owner&&world.profiles?.[m.paperBrain.owner];
  rows.push({kind:owner?'guard':'legacy',record:m,owner,active:!!m.active});if(owner)guardIds.add(m.id);
 }
 for(const owner of Object.values(world.profiles||{}))for(const record of owner.guardStorage||[])
  if(record.paper?.media&&!guardIds.has(record.id)){rows.push({kind:'guard',record,owner,active:false});guardIds.add(record.id);}
 return rows;
};
const drawnAdminSummary=({kind,record,owner,active})=>({kind,id:record.id,name:record.name||'',artistName:record.artistName||'',ownerName:owner?.name||'',level:record.level||1,boss:!!record.boss,active,media:record.paper.media,quad:!!record.paper.quad,worm:!!record.paper.worm});
// Public monster art catalogue. Only immutable artwork identity, authored
// text and category leave the room; no inventory, owner key, combat stats,
// position, skills, or private profile fields. Copy/respawn records share a
// media identity. Prefer the original wild/BOSS category when a reward copy
// exists; an independent named design can still share the same atlas.
export const monsterCatalogueKey=({media,name,artistName})=>JSON.stringify([media,name,artistName]);
export function monsterCatalogueEntries(world){
 const items=new Map(),priority={guardian:0,wild:1,boss:2};
 for(const {record,kind} of drawnAdminRows(world)){
  const media=record.paper?.media;if(typeof media!=='string'||!/^[a-f0-9-]{36}$/i.test(media))continue;
  const name=typeof record.name==='string'?record.name.slice(0,32):'';
  const artistName=typeof record.artistName==='string'?record.artistName.slice(0,64):'';
  const category=kind==='guard'?'guardian':record.boss===true||record.paper?.boss===true?'boss':'wild';
  const key=monsterCatalogueKey({media,name,artistName}),prior=items.get(key);
  if(!prior||priority[category]>priority[prior.kind])items.set(key,{media,name,artistName,kind:category});
 }
 return [...items.values()].sort((a,b)=>a.media.localeCompare(b.media)||a.name.localeCompare(b.name)||a.artistName.localeCompare(b.artistName));
}
export function monsterCatalogueView(world,page=0,{hiddenKeys=new Set(),admin=false}={}){
 const all=monsterCatalogueEntries(world).flatMap(entry=>{const hidden=hiddenKeys.has(monsterCatalogueKey(entry));return admin?[{...entry,hidden}]:hidden?[]:[entry];});
 const size=12,offset=Math.max(0,Math.min(Math.max(0,Math.ceil(all.length/size)-1),Number.isSafeInteger(page)?page:0))*size;
 return {entries:all.slice(offset,offset+size),page:offset/size,more:offset+size<all.length,total:all.length};
}
function validPaperBones(bones,pivots){
 return typeof bones==='string'&&/^[0-9a-f]{64}$/.test(bones)&&Array.from({length:8},(_,i)=>bones.slice(i*8,i*8+4)).join('')===pivots;
}
export function gmDrawnMonsterView(world,{id,kind,page=0,q=''}={}){
 const rows=drawnAdminRows(world);
 if(id){const item=rows.find(r=>r.record.id===id&&r.kind===kind);return item?{...drawnAdminSummary(item),paper:{...item.record.paper}}:null;}
 const term=String(q).slice(0,100).toLowerCase(),filtered=term?rows.filter(r=>[r.record.name,r.owner?.name,r.record.id,r.kind].some(v=>String(v||'').toLowerCase().includes(term))):rows;
 const offset=Math.max(0,Math.min(Math.max(0,Math.ceil(filtered.length/20)-1),Number.isSafeInteger(page)?page:0))*20;
 return {items:filtered.slice(offset,offset+20).map(drawnAdminSummary),page:offset/20,more:offset+20<filtered.length,total:filtered.length};
}
// Exact references across world structures, inventory copies, offers and
// non-monster media uses. Run only for explicit GM mutations, never in ticks.
export function worldReferencesMedia(world,media){
 const seen=new Set(),pending=[world];
 while(pending.length){const value=pending.pop();if(value===media)return true;
  if(value&&typeof value==='object'&&!seen.has(value)){seen.add(value);for(const child of Object.values(value))pending.push(child);}
 }
 return false;
}
function gmDrawnMonsterMutation(world,actor,body,context){
 const item=drawnAdminRows(world).find(r=>r.kind===body.kind&&r.record.id===body.id);
 if(!item||item.record.paper.media!==body.expectedMedia||item.record.name!==body.expectedName&&!(item.record.name==null&&body.expectedName===''))return {error:'Monster changed; refresh the GM list'};
 const {record,kind,owner}=item,oldMedia=record.paper.media;
 const live=(world.monsters||[]).filter(m=>kind==='wild'?m.wildSpawnId===record.id:m.id===record.id);
 if(body.action==='gm-drawn-monster-rig'){
  const d=body.paper;
  if(!d||typeof d.quad!=='boolean'||typeof d.worm!=='boolean'||d.worm&&!d.quad||!validPaperBones(d.bones,d.pivots)||
    typeof d.bounds!=='string'||!/^[0-9a-f]{64}$/.test(d.bounds)||
    !/^image\/(webp|png)$/.test(body.media?.type)||!/^[-0-9a-f]{36}$/.test(body.media?.id)||
    body.media.id===oldMedia||worldReferencesMedia(world,body.media.id))return {error:'Invalid replacement skeleton atlas'};
  const change=paper=>{const next={...paper,media:body.media.id,quad:d.quad,pivots:d.pivots,bounds:d.bounds,bones:d.bones};if(d.worm)next.worm=true;else delete next.worm;return next;};
  record.paper=change(record.paper);
  for(const m of live)if(m!==record)m.paper=change(m.paper);
  if(kind==='guard'&&world.guardOffers)world.guardOffers=world.guardOffers.map(o=>o.id===record.id&&o.owner===owner?.key?{...o,media:body.media.id,token:crypto.randomUUID()}:o);
  world.revision++;return {monsterAdminId:record.id,replacedMonsterMedia:{old:oldMedia,new:body.media.id},notice:'Monster skeleton saved'};
 }
 if(body.confirmDelete!==true)return {error:'Explicit monster deletion confirmation required'};
 // Remove only the specified monster and its schedule. Purchased copies
 // keep their own record and a shared atlas until its last reference is gone.
 if(kind==='wild')world.wildMonsterSpawns=wildSpawns(world).filter(r=>r!==record);
 if(kind==='guard'&&owner){
  if(owner.guardStorage)owner.guardStorage=owner.guardStorage.filter(g=>g.id!==record.id);
  if(owner.guardBagOrder)owner.guardBagOrder=owner.guardBagOrder.filter(id=>id!==record.id);
  if(owner.guardSkillNotices)owner.guardSkillNotices=owner.guardSkillNotices.filter(n=>n.guardId!==record.id);
 }
 if(world.guardOffers)world.guardOffers=world.guardOffers.filter(o=>o.id!==record.id);
 const deletedIds=new Set([record.id,...live.map(m=>m.id)]);
 const casterIds=new Set([...deletedIds].map(id=>'paper:'+id));
 world.monsters=(world.monsters||[]).filter(m=>!deletedIds.has(m.id));
 if(world.persistentAttacks)world.persistentAttacks=world.persistentAttacks.filter(f=>!casterIds.has(f.owner));
 for(const caster of casterIds){if(world.prismLocks)delete world.prismLocks[caster];if(world.tidalLocks)delete world.tidalLocks[caster];}
 const guardStops=live.filter(m=>m.paperBrain?.channel).map(m=>({owner:'paper:'+m.id,time:context.now??Date.now(),stop:true}));
 world.revision++;return {monsterAdminId:record.id,removedMonsterIds:[...deletedIds],removedMonsterMedia:oldMedia,guardStops,notice:'Monster permanently deleted'};
}
// Only one authoritative copy: packed in the owner's inventory OR live in the pack.
function guardItems(world,profile){
 const pack=world.monsters;
 let items=profile.guardStorage?.map(({id,name,level,xp,readyAt,lastHitAt,artistListing,paper,artistName})=>({id,artistName:artistName||'',xp:xp||0,media:paper.media,...(name?{name}:{name:'未命名 '+id.slice(0,5),unnamed:true}),level,equipped:false,readyAt:guardReadyAt({readyAt,lastHitAt}),price:artistListing?.price||0}));
 for(let i=(pack?.length||0)-1;i>=0;i--){
  const m=pack[i];
  if(m?.active&&m.paperBrain?.owner===profile.key)(items??=[]).push({id:m.id,artistName:m.artistName||'',media:m.paper.media,...(m.name?{name:m.name}:{name:'未命名 '+m.id.slice(0,5),unnamed:true}),level:m.level,xp:m.xp||0,equipped:true,price:m.artistListing?.price||0});
 }
 return items?stableGuardRows(profile,items):null;
}
// Only disclose a single owned or publicly listed guard on inspection.
export function guardDetails(world,key,id,token){
 const offer=token&&world.guardOffers?.find(o=>o.id===id&&o.token===token);
 const owner=offer?offer.owner:key;
 const m=world.profiles[owner]?.guardStorage?.find(g=>g.id===id)||
  world.monsters?.find(g=>g.active&&g.id===id&&g.paperBrain?.owner===owner);
 if(!m)return null;
 const {skills,drive,path,pace}=m.paperBrain;
 return {artistName:m.artistName||'',level:m.level,xp:m.xp||0,xpRequired:levelXpRequired(m.level),hp:m.hp,maxHp:m.maxHp,damage:m.damage,defense:+((1-1/levelAttributeScale(m.level))*100).toFixed(1),skills,drive,path,pace,...(Number.isInteger(m.paper?.drawingScore)?{drawingScore:m.paper.drawingScore,drawingComment:m.paper.drawingComment}:{})};
}
function guardRecord(m,now){
 const {id,paper,name,artistKey,artistName,level,xp,hp,maxHp,damage,paperBrain:b}=m;
 const {skills,cursor,drive,path,pace}=b;
 const lastCombat=Math.max(b.lastCombat||0,m.paperStrike||0,m.skills?.length||b.started||b.until>now?now:0);
 return {id,name,paper,...(artistKey?{artistKey}:{}),artistName:artistName||'',level,xp:xp||0,hp,maxHp,damage,lastHitAt:m.lastHitAt,
  readyAt:guardReadyAt(m),paperBrain:{skills,cursor,drive,path,pace,lastCombat}};
}
function grantBossMonsterReward(world,profile,drop,now){
 const source=bossMonsterRewardSource(world,drop.bossSpawnId,drop.sourceId);
 if(!source)return null;
 const m=source.record,level=Math.max(1,Math.floor(Number(m.level)||1));
 // A wild artwork becomes a normal guardian with the same art and base level,
 // not the wild HP/damage multiplier or a boss-only combat state.
 let guard;
 if(source.sourceKind==='guard'){guard=guardRecord(m,now);guard.hp=guard.maxHp;delete guard.lastHitAt;}
 else {const maxHp=350+20*(level-1);guard={name:m.name,artistKey:m.artistKey,artistName:m.artistName||source.artistName,paper:m.paper,level,xp:0,hp:maxHp,maxHp,damage:10+(level-1)/2,paperBrain:{skills:m.paperBrain.skills.slice(0,Math.max(1,1+Math.floor(level/5))),drive:m.paperBrain.drive,path:m.paperBrain.path,pace:m.paperBrain.pace}};}
 guard.id=crypto.randomUUID();guard.paper={...guard.paper};guard.artistName=guard.artistName||source.artistName||'';guard.readyAt=0;
 guard.paperBrain={...guard.paperBrain,skills:[...guard.paperBrain.skills],cursor:0,lastCombat:0};
 rememberGuardOrder(world,profile,guard.id);(profile.guardStorage??=[]).push(guard);
 return guard;
}
const GUARD_RECALL_COOLDOWN_MS=60_000;
function guardReadyAt(m){
 const ready=m.readyAt||0;
 // Already-defeated drawings from a previous deployment use this same clock.
 return ready&&Number.isFinite(m.lastHitAt)?Math.min(ready,m.lastHitAt+GUARD_RECALL_COOLDOWN_MS):ready;
}
function drawnKillReward(world,source,victimLevel,base,now,storedOwner=null){
 if(!source)return;
 let m=source;
 if(typeof source==='string'){
  if(!source.startsWith('paper:'))return;
  const id=source.slice(6);
  m=world.monsters?.find(v=>v.active&&v.id===id&&v.paperBrain)||
    (storedOwner&&world.profiles[storedOwner]?.guardStorage?.find(v=>v.id===id));
 }
 if(!m?.paperBrain||!m.paperBrain.owner&&!storedOwner)return;
 const defeatedLevel=Math.max(1,Math.floor(Number(victimLevel)||1));
 awardGuardXp(world,m,base+Math.floor(base*(defeatedLevel-1)/20),now,storedOwner);
}
export function awardGuardXp(world,m,earned,now,storedOwner=null){
 if(!m?.paperBrain||!Number.isFinite(earned)||earned<=0)return;
 const level=Math.max(1,Math.floor(Number(m.level)||1));
 m.xp=(m.xp||0)+earned;
 let next=level,needed=levelXpRequired(next);
 while(m.xp>=needed){m.xp-=needed;next++;needed=levelXpRequired(next);}
 if(next===level)return;
 const gain=next-level;
 const owner=m.paperBrain.owner||storedOwner,profile=owner&&world.profiles?.[owner];
 if(profile&&Math.floor(next/5)>Math.floor(level/5)){
  const skills=[...(m.paperBrain.skills||[])];
  // Higher shop tiers of the same weapon cast the same ability. Unlock a
  // distinct move, not another damage tier of a move already in the roster.
  const ability=w=>w?.exotic?w.id:w?.family||w?.id;
  const owned=new Set(skills.map(id=>ability(itemById(id))||id)),distinct=new Map();
  for(const w of SHOP_ITEMS){
   if(w.slot!=='weapon'||isDelisted(world,w.id))continue;
   const key=ability(w);
   if(!owned.has(key)&&!distinct.has(key))distinct.set(key,w);
  }
  const eligible=[...distinct.values()],notices=[];
  for(let at=(Math.floor(level/5)+1)*5;at<=next&&eligible.length;at+=5){
   const index=(hashString(m.id+':'+at)>>>0)%eligible.length;
   const [skill]=eligible.splice(index,1);
   skills.push(skill.id);notices.push({id:m.id+':'+at,guardId:m.id,guardName:m.name||'',level:at,skill:skill.id,time:now});
  }
  if(notices.length){
   m.paperBrain.skills=skills;
   profile.guardSkillNotices=[...(profile.guardSkillNotices||[]),...notices].slice(-32);
  }
 }
 m.level=next;m.maxHp+=20*gain;if(m.hp>0)m.hp=Math.min(m.maxHp,m.hp+12*gain);
 m.damage+=.5*gain;
 m.paperBrain.pace=+(m.paperBrain.pace*levelAttributeScale(next)/levelAttributeScale(level)).toFixed(4);
 if(m.artistListing&&m.paperBrain.owner&&world.guardOffers)
  world.guardOffers=world.guardOffers.map(o=>o.id===m.id&&o.owner===m.paperBrain.owner?{...o,level:next}:o);
}
function packGuard(world,profile,m,now,defeated){
 rememberGuardOrder(world,profile,m.id);
 const guard=guardRecord(m,now);
 if(defeated)guard.readyAt=now+GUARD_RECALL_COOLDOWN_MS;
 if(m.artistListing){
  guard.artistListing=m.artistListing;
  if(defeated&&world.guardOffers)world.guardOffers=world.guardOffers.map(o=>o.id===m.id&&o.owner===profile.key?{...o,readyAt:guard.readyAt,token:crypto.randomUUID()}:o);
 }
 // Persist the same owned drawing before removing its live instance.
 const bag=profile.guardStorage??=[];
 const stored=bag.findIndex(g=>g.id===guard.id);
 if(stored<0)bag.push(guard);else bag[stored]=guard;
 m.active=false;world.monsters=world.monsters.filter(v=>v!==m);
 const caster='paper:'+m.id;
 if(world.persistentAttacks)world.persistentAttacks=world.persistentAttacks.filter(f=>f.owner!==caster);
 if(world.prismLocks)delete world.prismLocks[caster];
 if(world.tidalLocks)delete world.tidalLocks[caster];
 return guard;
}
// A drawing can be summoned during a jump or walk off an elevated surface.
function groundDrawing(world,m){
 const [x,y,z]=m.position;
 if(y&&!m.panBlastFlight&&!m.whipPull&&!m.vortexSpin)
  m.position[1]=Math.max(spellGroundHeight(world,x,z,y),cityGroundHeight(x,z,y,world.cityDamage,m.paperBrain?.owner?Math.max(.35,Math.min(1.2,(m.bodyRadius||.65)*.8)):.16),houseFloor(world.structures,x,z,y));
}
export const MAX_ACTIVE_GUARDS=3;
const liveGuardOf=(m,key)=>m?.active&&m.hp>0&&m.paperBrain?.owner===key;
// Focus immunity is derived from the authoritative current owner, never the
// artist of a wild drawing, and needs no additional per-monster timer/state.
const guardFocusProtected=(world,m)=>!!(m?.paperBrain?.owner&&world.profiles?.[m.paperBrain.owner]?.focusMode===true);
const focusGuardSource=(world,source,drawnOwner)=>!!((source?.guard?.owner&&world.profiles?.[source.guard.owner]?.focusMode===true)||(drawnOwner&&world.profiles?.[drawnOwner]?.focusMode===true));
function activeGuardCount(world,key){
 let count=0;
 for(const m of world.monsters||[])if(liveGuardOf(m,key))count++;
 return count;
}
function placeGuard(world,m,actor){
 m.paperBrain.owner=actor.key;
 m.bodyHeight=ENEMY_HEIGHT*m.paper.sy;m.bodyRadius=ENEMY_RADIUS*m.paper.sx;
 m.position=[...actor.position];
 // Every summoned companion starts in its own 120-degree sector. Use the
 // same swept collision as normal movement, including its sibling guards.
 const peers=(world.monsters||[]).filter(v=>v!==m&&liveGuardOf(v,actor.key));
 const angle=peers.length*2*Math.PI/MAX_ACTIVE_GUARDS;
 if(insideArtSanctuary(m.position))m.paperBrain.restUntil=m.spawnedAt+peers.length*500;
 moveMonster(world,m,[m.position[0]+Math.cos(angle),0,m.position[2]+Math.sin(angle)],guardGap(m),peers);
 groundDrawing(world,m);
}
// The room supplies only real fighters with a live socket and accepted pose.
export function reconcileGuardPresence(world,actors,now=Date.now()){
 const online=new Map();
 for(const actor of actors)if(actor.role==='fighter'&&!online.has(actor.key))online.set(actor.key,actor);
 let changed=false;
 const counts=new Map();
 for(const m of world.monsters||[]){
  const owner=m.paperBrain?.owner,profile=owner&&world.profiles[owner];
  if(!m.active||!(m.hp>0)||!profile)continue;
  const count=counts.get(owner)||0;
  // Legacy saves may have more than three active guards. Keep the original
  // first three, stow the excess intact, and never queue excess auto-resumes.
  if(count>=MAX_ACTIVE_GUARDS){packGuard(world,profile,m,now,false);changed=true;continue;}
  counts.set(owner,count+1);
  if(online.has(owner))continue;
  packGuard(world,profile,m,now,false).resumeOnReturn=true;
  profile.guardResumePending=true;
  changed=true;
 }
 for(const [key,actor] of online){
  const profile=world.profiles[key];
  if(!profile?.guardResumePending||!(profile.hp>0)||(profile.deadUntil||0)>now)continue;
  const bag=profile.guardStorage||[];
  let count=counts.get(key)||0;
  for(let i=0;i<bag.length;){
   const guard=bag[i];
   if(!guard.resumeOnReturn){i++;continue;}
   if(count>=MAX_ACTIVE_GUARDS){delete guard.resumeOnReturn;changed=true;i++;continue;}
   if(guardReadyAt(guard)>now){i++;continue;}
   const result=spawnGmTestMonster(world,actor.position,now,{guardian:true});
   if(result.error)break;
   rememberGuardOrder(world,profile);
   const m=Object.assign(result.monster,guard);
   bag.splice(i,1);delete m.resumeOnReturn;delete m.readyAt;
   placeGuard(world,m,actor);changed=true;count++;
  }
  if(!bag.some(guard=>guard.resumeOnReturn)){delete profile.guardResumePending;changed=true;}
 }
 if(changed)world.revision=(world.revision||0)+1;
 return changed;
}
function guardAction(world,actor,profile,body,now){
 if(!profile||actor.role!=='fighter'||profile.hp<=0||profile.deadUntil>now)return {error:'請先進入遊戲'};
 const {guardId,action}=body,bag=profile.guardStorage;
 if(action==='guard-equip'){
  const i=bag?.findIndex(g=>g.id===guardId)??-1;
  if(i<0)return {error:'找不到守護怪物'};
  const readyAt=guardReadyAt(bag[i]);
  if(readyAt>now)return {error:'冷卻中，剩餘 '+Math.ceil((readyAt-now)/1000)+' 秒'};
  if(activeGuardCount(world,actor.key)>=MAX_ACTIVE_GUARDS)return {error:'You can summon up to 3 guardian monsters. Stow one first.'};
  const result=spawnGmTestMonster(world,actor.position,now,{guardian:true});
  if(result.error)return result;
  rememberGuardOrder(world,profile);
  const m=Object.assign(result.monster,bag.splice(i,1)[0]);delete m.resumeOnReturn;
  if(m.readyAt){m.hp=m.maxHp;delete m.readyAt;}
  placeGuard(world,m,actor);
 }else{
  const i=world.monsters?.findIndex(m=>m.id===guardId&&m.active&&m.hp>0&&m.paperBrain?.owner===actor.key)??-1;
  if(i<0)return {error:'找不到守護怪物'};
  const m=world.monsters[i],b=m.paperBrain;
  if(action==='guard-stow'){
   packGuard(world,profile,m,now,false);
  }else{
   // Healing an idle owned guard is restorative, not a combat action.
   if(profile.focusMode)return {error:'請先關閉專心模式'};
   if(distance2d(actor.position,m.position)>12)return {error:'請靠近守護怪物'};
   if(m.moving||m.patrolling||m.skills.length||b.started||b.until>now||m.panBlastFlight||m.whipPull||m.vortexSpin||
      now-Math.max(b.lastCombat||0,m.lastHitAt||0,m.paperStrike||0)<3000)return {error:'怪物須靜止且脫離戰鬥 3 秒'};
   if(now-(b.lastPet??-Infinity)<300)return {error:'請稍候'};
   b.lastPet=now;b.restUntil=now+2400;
   const amount=Math.min(m.maxHp-m.hp,Math.ceil(m.maxHp*.05));
   m.hp+=amount;
   recordTempleDamage(world,{amount,kind:'guard-heart',restorative:true,owner:actor.key,target:m.id,
    position:[m.position[0],m.position[1]+m.bodyHeight*.8,m.position[2]]},now);
  }
 }
 world.revision++;
 return {guardId};
}
const guardGap=m=>Math.max(3.5,m.bodyRadius+1);
// Commands are authoritative, per summoned guardian, and transient: stowing,
// dying or disconnecting uses guardRecord(), which deliberately omits them.
function clearGuardEngagement(world,m,now){
 const b=m.paperBrain,owner='paper:'+m.id,hadChannel=!!b.channel;
 b.commandMode='back';b.commandBackAt=now;delete b.commandLockedTarget;
 b.rival=b.assist=b.combatTarget=null;b.started=0;b.until=0;b.channel=null;
 b.lastCombat=now;delete b.lockStats;delete m.paperAim;
 m.aggroTarget=null;m.aggroUntil=0;m.skills=[];
 if(world.persistentAttacks)world.persistentAttacks=world.persistentAttacks.filter(f=>f.owner!==owner);
 if(world.prismLocks)delete world.prismLocks[owner];
 if(world.tidalLocks)delete world.tidalLocks[owner];
 return hadChannel;
}
function pacifyFocusGuard(world,m,now){
 const b=m.paperBrain;
 const mode=b.commandMode;
 const stop=clearGuardEngagement(world,m,now);
 // Passive owners can resume ordinary automatic defence after leaving Focus;
 // a previously locked explicit attack is cancelled, not silently resumed.
 if(!mode){delete b.commandMode;delete b.commandBackAt;}
 if(m.effects)delete m.effects;
 if(m.effectLocks)delete m.effectLocks;
 for(const key of ['hitReaction','panBlastFlight','whipPull','tidePush','vortexSpin','impulse'])delete m[key];
 return stop;
}
function guardCommand(world,actor,profile,action,now){
 if(!profile||actor.role!=='fighter'||profile.hp<=0||profile.deadUntil>now)return {error:'請先進入遊戲'};
 if(action==='guard-command-attack'&&profile.focusMode)return {error:'請先關閉專心模式'};
 let count=0,changed=false;const guardStops=[];
 for(const m of world.monsters||[]){
  if(!liveGuardOf(m,actor.key))continue;
  count++;
  const b=m.paperBrain;
  if(action==='guard-command-back'){
   if(b.commandMode==='back'&&!b.combatTarget&&!b.channel&&!m.skills?.length&&
      !world.damageEvents?.some(e=>e.time>b.commandBackAt&&!e.restorative&&e.kind!=='monster'&&e.owner===actor.key&&e.target!==actor.key))continue;
   if(clearGuardEngagement(world,m,now))guardStops.push({owner:'paper:'+m.id,time:now,stop:true});
  }else{
   if(b.commandMode==='attack')continue;
   b.commandMode='attack';delete b.commandBackAt;
   // The most recent actual AI selection (including an ordinary wild mob)
   // wins. An armed guardian with no current opponent locks its first one.
   if(b.combatTarget)b.commandLockedTarget=b.combatTarget;
   else delete b.commandLockedTarget;
  }
  changed=true;
 }
 if(!count)return {guardCommandUnchanged:true,notice:'No summoned guardian monsters.'};
 if(changed)world.revision++;
 return {guardStops,guardCommandUnchanged:!changed,notice:action==='guard-command-attack'?'Guardians: attack mode.':'Guardians: retreat.'};
}
// Reuse the bounded damage journal. Never pick a passer-by as a PvP target.
function guardTargets(world,m,leader,fighters,now,emit){
 const b=m.paperBrain,targets=[];
 b.rival=null;b.assist=null;
 if(!leader)return targets;
 if(b.commandMode==='attack'&&b.commandLockedTarget){
  const key=b.commandLockedTarget;
  const mob=world.monster?.id===key?world.monster:world.monsters.find(v=>v.id===key);
  const validMob=mob?.active&&mob.hp>0&&!drawingSanctuaryStaging(mob)&&!guardFocusProtected(world,mob)&&!insideArtSanctuary(mob.position)&&
   mob.paperBrain?.owner!==b.owner&&(!mob.paperBrain?.owner||!sameCombatTeam(world,b.owner,mob.paperBrain.owner));
  const rival=!mob&&key!==b.owner&&!sameCombatTeam(world,b.owner,key)&&fighters.find(a=>a.key===key);
  if(validMob||rival){
   b.assist=key;if(rival)b.rival=key;
   m.aggroTarget=key;m.aggroUntil=now+750;
   return [validMob?{key,position:mob.position,mob}:rival];
  }
  // A defeated, disconnected, newly friendly or protected opponent is no
  // longer eligible. Do not switch to another unrequested opponent.
  if(clearGuardEngagement(world,m,now))emit?.({owner:'paper:'+m.id,time:now,stop:true});
  return targets;
 }
 const events=world.damageEvents;
 let defend=null,focus=null,focusAt=0;
 // Select the last confirmed hit by the owner before considering retaliation.
 for(let i=(events?.length||0)-1;i>=0;i--){
  const e=events[i];if(now-e.time>8000||e.time<m.spawnedAt)break;
  if(e.restorative||e.kind==='monster')continue;
  if(e.owner===b.owner&&e.target!==b.owner&&e.target!==m.id){focus=e.target;focusAt=e.time;break;}
  if(!defend&&(e.target===b.owner||e.target===m.id)&&e.owner!==b.owner)defend=e.owner;
 }
 const distance=distance2d(leader.position,m.position);
 if(b.commandMode==='back'){
  // Ignore nearby wild enemies and retaliation from the old fight until the
  // owner confirms a NEW offensive hit, or explicitly selects the ATTACK button again.
  if(!focus||focusAt<=b.commandBackAt)return targets;
  delete b.commandMode;delete b.commandBackAt;
 }
 if(distance>45)return targets;
 const add=mob=>{
  if(!mob?.active||mob.hp<=0||mob.paperBrain?.owner===b.owner||guardFocusProtected(world,mob)||insideArtSanctuary(mob.position))return;
  const priority=mob.id===focus;
  if(mob.paperBrain?.owner&&(!priority||sameCombatTeam(world,b.owner,mob.paperBrain.owner)))return;
  if(distance2d(mob.position,leader.position)>(priority?42:16)||(!priority&&distance>16))return;
  if(priority)b.assist=mob.id;
  targets.push({key:mob.id,position:mob.position,mob});
 };
 add(world.monster);for(const mob of world.monsters)add(mob);
 const key=b.assist?null:focus||defend;
 if(key&&key!==b.owner&&!sameCombatTeam(world,b.owner,key)){
  const rival=fighters.find(a=>a.key===key);
  if(rival&&distance2d(rival.position,leader.position)<=42){b.assist=b.rival=key;targets.push(rival);}
 }
 if(b.assist){m.aggroTarget=b.assist;m.aggroUntil=now+750;}
 return targets;
}
// Drawn hostile casters may hit living summoned guardians, never other
// roaming monsters or guardians protected by the central sanctuary.
const wildGuardianTarget=(world,m)=>!!(m?.active&&m.hp>0&&m.paperBrain?.owner&&!guardFocusProtected(world,m)&&!insideArtSanctuary(m.position));
function paperProfile(m,now){
 let p=paperProfiles.get(m);
 if(!p){
  p=createProfile('paper:'+m.id,paperName(m.name)||'Paper',null,now);p.ambientNpc=true;p.guard=m.paperBrain.owner?m.paperBrain:null;
  paperProfiles.set(m,p);
 }
 // The synthetic combat profile is cached, but the authored name is authoritative.
 p.name=paperName(m.name)||'Paper';
 p.level=m.level;p.wildAttackScale=drawingAttackScale(m);
 p.bossCasterLevel=m.boss===true?Math.max(1,m.level||1):0;
 p.wildCasterLevel=hostilePaper(m)?Math.max(1,m.level||1):0;
 p.wildAggroTarget=!m.paperBrain.owner&&m.aggroUntil>now?m.aggroTarget:null;
 return p;
}
function paperFxOwner(world,key,now){
 if(!key?.startsWith?.('paper:'))return;
 const m=world.monsters?.find(v=>v.active&&v.paperBrain&&v.id===key.slice(6));
 if(!m||guardFocusProtected(world,m))return;
 const p=paperProfile(m,now);
 p.channelWeapon=m.paperBrain.until>now?m.paperBrain.channel:null;
 return p;
}
function paperCast(world,m,target,choice,now,actors,rng,emit){
 if(guardFocusProtected(world,m)||guardFocusProtected(world,target?.mob))return false;
 const basic=choice.startsWith('basic:'),weapon=basic?choice.slice(6):choice;
 const b=m.paperBrain,p=paperProfile(m,now),w=itemById(weapon);
 if(!w||isDelisted(world,weapon))return false;
 const sniper=weapon==='black-cat',channel=!basic&&isChannelStaff(w)&&w.family!=='ice';
 const actor={key:p.key,role:'fighter',position:m.position,npc:true};
 const origin=[m.position[0],m.position[1]+1.16,m.position[2]];
 const direction=[target.position[0]-origin[0],target.position[1]+1.16-origin[1],target.position[2]-origin[2]];
 if(Math.hypot(...direction)<.001)direction[2]=1;
 const length=Math.hypot(...direction);
 p.equipment.weapon=weapon;p.inventory=[weapon];p.channelWeapon=null;
 delete p.prismChannelStats;delete p.tidalChannelStats;
 refreshStats(world,p,now);p.mana=p.maxMana;p.hp=p.maxHp;
 p.chargeStartedAt=sniper?0:m.boss?now-(w.chargeMs||1500):b.started;
 // A BOSS cast batch shares one wind-up, but each release has independent
 // authority; normal monsters and player cooldowns remain untouched.
 if(m.boss)p.lastAttackAt=now-Math.max(w.cooldown||0,channelInterval(w)||0,1);
 const result=attack(world,p,actor,{origin,direction:direction.map(n=>n/length),charge:sniper||basic?0:1,
  scoped:sniper,aimMode:sniper?'scope':'shoulder',...(channel?{phase:'channel',startChannelV089:true}:{})},{actors,rng},now);
 if(!result.attackEvent)return false;
 if(channel){
  b.channel=weapon;b.until=now+1500;
  b.lockStats=p.prismChannelStats||p.tidalChannelStats||null;
 }
 m.paperStrike=now;
 emit?.(result.attackEvent);
 for(const event of result.structureHits||[])queueBuildingHit(world,event);
 for(const event of result.structureDestroyedEvents||[])(world.pendingArtworkVisualEvents??=[]).push({kind:'structure-destroyed',event});
 return true;
}
function paperCastBatch(world,m,target,choice,now,actors,rng,emit){
 if(!m.boss)return paperCast(world,m,target,choice,now,actors,rng,emit);
 const skills=m.paperBrain.skills;
 // Release-only skills avoid the existing single-owner continuous-channel
 // state being overwritten by a second staff. No extra timers or AI loops.
 for(const weapon of skills.slice(0,3))paperCast(world,m,target,weapon,now,actors,rng,emit);
 return true;
}
export function applyAction(world,actor,body,context={}){
  // New characters enter unarmed; existing characters keep all saved gear.
  // The persisted pending flag is the sole one-time selection authority.
  const starterProfile=world.profiles?.[actor.key];
  if(body.action==='gm-drawn-monster-rig'||body.action==='gm-drawn-monster-delete'){
   if(actor.admin!==true||starterProfile?.admin!==true)return {error:'GM only'};
   return gmDrawnMonsterMutation(world,actor,body,context);
  }
  if(body.action==='gm-guard-heal-flash-color'){
   if(actor.admin!==true||starterProfile?.admin!==true)return {error:'GM only'};
   const color=normalizeGuardHealFlashColor(body.color);
   if(!color)return {error:'Invalid guard healing flash color'};
   if(world.guardHealFlashColor!==color){world.guardHealFlashColor=color;world.revision++;}
   return {guardHealFlashColor:color};
  }
  if(body.action==='gm-boss-hp-multiplier'){
   if(actor.admin!==true||starterProfile?.admin!==true)return {error:'GM only'};
   const multiplier=body.multiplier;
   if(!Number.isFinite(multiplier)||multiplier<1||multiplier>100)return {error:'BOSS HP multiplier must be 1–100'};
   world.bossHpMultiplier=multiplier;
   for(const m of world.monsters||[])if(m.active&&m.boss&&m.wildSpawnId){
    const ratio=m.hp/m.maxHp;m.maxHp=wildMaxHp(world,m.level,true);m.hp=Math.max(1,Math.min(m.maxHp,Math.round(m.maxHp*ratio)));
   }
   world.revision++;return {bossHpMultiplier:multiplier,notice:'BOSS 生命倍率已儲存'};
  }
  if(body.action==='gm-boss-scroll'){
   if(actor.admin!==true||starterProfile?.admin!==true)return {error:'GM only'};
   if(body.allPlayers===true)return {error:'BOSS scroll requires an individual target'};
   const target=world.profiles[String(body.targetKey||'')];
   if(!target||target.ambientNpc)return {error:'Player not found'};
   grantDrawing(target,body.action,context.now??Date.now());world.revision++;
   return {notice:'BOSS SCROLL GRANTED · '+target.name};
  }
  if(body.action==='gm-wild-monster-settings'||body.action==='gm-wild-monster-respawn'||body.action==='gm-wild-monster-recall'){
   if(actor.admin!==true||starterProfile?.admin!==true)return {error:'GM only'};
   return updateWildDrawing(world,body,context.now??Date.now(),context.rng??Math.random,context.actors||[]);
  }
  if(body.action==='gm-staged-drawn-monster-return'){
   if(actor.admin!==true||starterProfile?.admin!==true)return {error:'GM only'};
   const staged=typeof body.id==='string'&&context.stagedLegacyGuard?.(body.id);
   if(!staged?.entry)return {error:'找不到經驗證的歷史原件'};
   if(staged.status!=='ready')return {error:staged.status==='restored'?'原件已歸還，未再次補發':'原件已有紀錄或歸屬未通過驗證，未補發'};
   const {ownerKey,monster:m}=staged.entry,owner=world.profiles?.[ownerKey],now=context.now??Date.now();
   if(m.id!==body.id||m.name!==body.expectedMonsterName||!owner||owner.name!==body.expectedOwnerName)
    return {error:'歷史原件名稱或創作者已變更，請重新整理'};
   if(!m.artistKey)stampDrawingArtist(m,owner);
   const packed=packGuard(world,owner,m,now,false);
   // Keep a real historical death clock only. No artificial new wait on recovery.
   if(m.hp<=0)packed.readyAt=m.defeatedAt+GUARD_RECALL_COOLDOWN_MS;
   (world.gmLegacyGuardReturns??=[]).push(m.id);
   world.revision=(world.revision||0)+1;
   return {guardId:m.id,notice:'已將「'+m.name+'」原件歸還至「'+owner.name+'」的背包'};
  }
  if(body.action==='gm-drawn-monster-return'){
   if(actor.admin!==true||starterProfile?.admin!==true)return {error:'GM only'};
   const m=typeof body.id==='string'&&world.monsters?.find(v=>v?.id===body.id&&v.paperBrain&&v.paper?.media);
   const defeated=m?.active===false&&m.hp<=0&&Number.isFinite(m.defeatedAt)&&m.defeatedAt>0;
   const recalled=m?.active===false&&m.hp>0&&!m.paperBrain?.owner&&Number.isFinite(m.recalledAt)&&m.recalledAt>0;
   if(!m||m.wildSpawnId||m.name!==body.expectedMonsterName||(!defeated&&!recalled&&!(m.active&&m.hp>0)))
    return {error:'找不到可驗證的原始怪物資料，未補發複製品'};
   const creator=context.paperAtlasOwner?.(m.paper.media),owner=creator&&world.profiles?.[creator];
   if(!owner||owner.ambientNpc||owner.name!==body.expectedOwnerName||m.paperBrain.owner&&m.paperBrain.owner!==creator)
    return {error:'原始畫布的創作者與指定玩家不符，未移動怪物'};
   if(m.artistListing||world.guardOffers?.some(o=>o.id===m.id)||Object.values(world.profiles).some(p=>p.guardStorage?.some(g=>g.id===m.id)))
    return {error:'怪物已上架或已有背包副本，未移動怪物'};
   if(!m.artistKey)stampDrawingArtist(m,owner);
   const packed=packGuard(world,owner,m,context.now??Date.now(),false);
   // Dead legacy originals retain their death time; an expired recall heals on equip.
   if(defeated)packed.readyAt=m.defeatedAt+GUARD_RECALL_COOLDOWN_MS;
   world.revision=(world.revision||0)+1;
   return {guardId:m.id,notice:'已將「'+m.name+'」收回原創作者的背包'};
  }
  if(body.action==='choose-starter'){
   const id=body.itemId;
   if(!starterProfile)return {error:'Starter selection unavailable'};
   if(!starterProfile.starterChoicePending)return (starterProfile.starterSelectionId||starterProfile.starterWeaponId)===id?{starterSelected:id}:{error:'Starter already selected'};
   if(id==='keep-current'){
    if(!starterProfile.starterWeaponId&&!starterProfile.inventory.some(id=>itemById(id)?.slot==='weapon'))return {error:'Choose an available starter weapon'};
   }else{
    if(!isStarterWeaponChoice(id)||isDelisted(world,id))return {error:'Choose an available starter weapon'};
    const equipped=starterProfile.equippedInstanceIds?.weapon;
    let index=starterProfile.inventoryInstances.findIndex(row=>row.itemId===id&&row.uid===equipped);
    if(index<0)index=starterProfile.inventory.indexOf(id);
    if(index<0){
     if(starterProfile.inventory.length>=inventoryCapacity(starterProfile))return {error:'BAG is full. Keep your current equipment.'};
     appendInventoryInstance(starterProfile,id,'grant');index=starterProfile.inventory.length-1;
    }
    selectEquipmentInstance(starterProfile,'weapon',index);
    // Existing starter repair/consumption identity must never be rewritten.
    if(!starterProfile.starterWeaponId)starterProfile.starterWeaponId=id;
   }
   starterProfile.starterSelectionId=id;starterProfile.starterChoicePending=false;
   refreshStats(world,starterProfile,context.now??Date.now());starterProfile.updatedAt=context.now??Date.now();
   world.revision=(world.revision||0)+1;
   return {starterSelected:id};
  }
  if(starterProfile?.starterChoicePending)return {error:'Choose your starter weapon first'};
  if(body.action==='entry-drawing-guide'){
   if(actor.role!=='fighter'||starterProfile?.welcomeMonsterGrantedV1!==true||!starterProfile.starterSelectionId)
    return {error:'Drawing guide is unavailable for this profile'};
   const field=body.kind==='dismiss'?'dismissed':body.kind==='wing'?'wingClicked':body.kind==='monster'?'monsterClicked':body.kind==='mask'?'maskClicked':null;
   if(!field)return {error:'Invalid drawing guide action'};
   const guide=starterProfile.entryDrawingGuide??={};
   if(guide[field]!==true){guide[field]=true;world.revision++;}
   return {drawingGuideAcknowledged:body.kind};
  }

  if(body.action==='guard-name'){
   const name=paperName(body.name);
   const guard=starterProfile&&(starterProfile.guardStorage?.find(g=>g.id===body.guardId)||
    world.monsters?.find(m=>m.active&&m.id===body.guardId&&m.paperBrain?.owner===actor.key));
   if(!guard||guard.name||guard.artistListing||!name)return {error:'僅能替自己的未命名怪物補名，請先下架並輸入 1–32 字'};
   guard.name=name;world.revision++;
   return {guardId:guard.id,notice:'已命名 · '+name};
  }
  if(body.action==='guard-command-attack'||body.action==='guard-command-back')
   return guardCommand(world,actor,starterProfile,body.action,context.now??Date.now());
  if(body.action==='guard-equip'||body.action==='guard-stow'||body.action==='guard-pet')
   return guardAction(world,actor,starterProfile,body,context.now??Date.now());
  if(body.action==='gm-enemy-spawn'||body.action==='redeem-monster-scroll'||body.action==='redeem-boss-scroll'){
   const boss=body.action==='redeem-boss-scroll',redeem=boss||body.action==='redeem-monster-scroll',scroll=boss?'bossScrolls':'monsterScrolls';
   const gm=world.profiles?.[actor.key];
   if(redeem){
    if(!gm||!body.paper||!Number.isSafeInteger(gm[scroll])||gm[scroll]<1)return {error:'No monster scroll available'};
   }else if(gm?.admin!==true||actor.admin!==true)return {error:'GM only'};
   if(actor.role!=='fighter'||gm.hp<=0||gm.deadUntil>(context.now??Date.now()))return {error:'Enter the Temple as a living fighter first'};
   const custom=body.paper?readPaper(world,body,context.rng??Math.random,context.drawingReview):null;
   if(body.paper&&!custom)return {error:'Invalid drawing or skills'};
   if(custom)stampDrawingArtist(custom,gm);
   const guard=redeem&&!boss&&body.paper.wild!==true;
   if(redeem&&!guard){
    const now=context.now??Date.now(),rng=context.rng??Math.random;
    const entries=world.wildMonsterSpawns??=[];
    const entry={id:crypto.randomUUID(),...custom,enabled:true,respawnSeconds:wildRespawnSeconds(custom),nextSpawnAt:0,...(boss?{initialBossAuthor:actor.key}:{initialWildAuthor:actor.key})};
    const monster=spawnWildDrawing(world,entry,now,rng,actor);
    if(!monster)entry.nextSpawnAt=now+5000;
    entries.push(entry);gm[scroll]--;world.revision++;
    return {monsterId:monster?.id,wildSpawnId:entry.id,level:custom.level,drawingScore:custom.paper.drawingScore,drawingComment:custom.paper.drawingComment,notice:monster?(boss?(drawingSanctuaryStaging(monster)?'BOSS 正離開藝術區，出區後即可攻擊':'BOSS 已在你附近生成'):(drawingSanctuaryStaging(monster)?'野生怪物正離開藝術區，出區後即可攻擊':'野生怪物已在你附近生成')):(boss?'BOSS 已儲存，附近暫無安全空位；等你附近有空位時將在身旁生成':'野生怪物已儲存，附近暫無安全空位；等你附近有空位時將在身旁生成')};
   }
   // The drawing scroll creates an owned record even when all three active
   // positions are occupied. It can be summoned later after stowing one.
   if(guard&&activeGuardCount(world,actor.key)>=MAX_ACTIVE_GUARDS){
    const monsterId=crypto.randomUUID(),level=custom.level,maxHp=350+20*(level-1);
    rememberGuardOrder(world,gm,monsterId);
    (gm.guardStorage??=[]).push({id:monsterId,...custom,level,xp:0,hp:maxHp,maxHp,damage:10+(level-1)/2,readyAt:0});
    gm.monsterScrolls--;world.revision++;
    return {monsterId,guardStored:true,level,drawingScore:custom.paper.drawingScore,drawingComment:custom.paper.drawingComment,notice:'Only 3 guardian monsters may be summoned. New monster saved to your bag.'};
   }
   const outside=custom&&!guard&&insideArtSanctuary(actor.position);
   const result=spawnGmTestMonster(world,outside?monsterPosition(context.rng,world.monsters):actor.position,context.now??Date.now(),{guardian:guard});if(result.error)return result;
   if(guard)rememberGuardOrder(world,gm,result.monster.id);
   world.revision=(world.revision||0)+1;
   if(custom){
    const m=result.monster;Object.assign(m,custom);
    m.bodyHeight=ENEMY_HEIGHT*custom.paper.sy;m.bodyRadius=ENEMY_RADIUS*custom.paper.sx;
    if(guard)placeGuard(world,m,actor);else groundDrawing(world,m);
    if(redeem)gm.monsterScrolls--;
    m.hp=m.maxHp=350+20*(m.level-1);m.damage=10+(m.level-1)/2;
   }
   if(guard)return {monsterId:result.monster.id,guardSummoned:true,level:custom.level,drawingScore:custom.paper.drawingScore,drawingComment:custom.paper.drawingComment};
   return {monsterId:result.monster.id,...(custom?{level:custom.level,drawingScore:custom.paper.drawingScore,drawingComment:custom.paper.drawingComment}:{}),notice:outside?'野生怪物已在留言區外圍生成':custom?'Paper enemy spawned':'Test Art Master spawned'};
  }
  if(SPACE_PAINT_ACTIONS.includes(body.action))return applySpacePaint(world,actor,body,context);
  if(body.allPlayers===true&&['gm-gift-item','gm-monster-scroll','gm-mask-scroll','gm-wing-canvas'].includes(body.action)){
   if(actor.admin!==true||starterProfile?.admin!==true)return {error:'GM only'};
   const item=body.action==='gm-gift-item'?giftItem(world,body):null;
   if(item?.error)return item;
   let delivered=0,full=0;
   const time=context.now??Date.now();
   for(const target of Object.values(world.profiles)){
    if(target.ambientNpc||target.key.startsWith('guest:')&&!context.activeProfileKeys?.has(target.key))continue;
    if(item){
     if(!grantItem(target,item)){full++;continue;}
    }else if(!grantDrawing(target,body.action,time)){full++;continue;}
    delivered++;
   }
   if(delivered)world.revision++;
   return {distribution:{delivered,full},notice:'已普發 '+delivered+' 人'+(full?' · 背包空間不足 '+full+' 人':'')};
  }
  if(['gm-gift-item','gm-gift-coins'].includes(body.action))return gmGift(world,actor,body,context);
  const now=context.now??Date.now(),rng=context.rng??Math.random,
   // The premium draw checks PERSISTED admin status before any ensureProfile
   // mutation. Existing game/GM actions retain their original role semantics.
   wingDrawAdmin=['gm-wing-draw','gm-wing-publish','gm-wing-update','gm-wing-remove','gm-wing-set-rate'].includes(body.action)?world.profiles?.[actor.key]?.admin===true:null,
   profile=actor.npc===true&&starterProfile?.ambientNpc===true?starterProfile:ensureProfile(world,actor.key,actor.name,actor.color,now,
    ['gm-wing-draw','gm-wing-publish','gm-wing-update','gm-wing-remove','gm-wing-set-rate'].includes(body.action)?wingDrawAdmin:actor.admin);
  if(body.action==='focus-mode'){
   if(typeof body.enabled!=='boolean')return {error:'Invalid focus mode setting'};
   if(body.enabled&&profile.hp<=0)return {error:'Wait for respawn'};
   if(profile.focusMode===body.enabled)return {focusMode:body.enabled};
   profile.focusMode=body.enabled;
   let stopped=null;const guardStops=[];
   if(body.enabled){
    // A committed mode change cancels already launched combat, not just future input.
    stopped=attack(world,profile,actor,{phase:'channel-stop'},context,now).channelStopped;
    world.persistentAttacks=(world.persistentAttacks||[]).filter(fx=>fx.owner!==profile.key);
    for(const flight of world.pendingArtworkFlights||[])if(flight.event?.owner===profile.key)flight.focusHarmless=true;
    // Return carried artworks by the existing release rule; do not leave a
    // protected player holding another artist's work indefinitely.
    for(const art of Object.values(world.artworks||{}))if(art.holder===profile.key){art.holder=null;art.throwEvent=null;art.availableAt=now+ARTWORK_RESPAWN_MS;}
    profile.effects={};
    const guardSources=new Set();
    for(const m of world.monsters||[])if(liveGuardOf(m,profile.key)){
     guardSources.add('paper:'+m.id);
     if(pacifyFocusGuard(world,m,now))guardStops.push({owner:'paper:'+m.id,time:now,stop:true});
    }
    for(const key of ['hitReaction','whipPull','tidePush','vortexSpin','impulse'])delete profile[key];
    for(const target of [...Object.values(world.profiles||{}),world.monster,...(world.monsters||[])])if(target?.effects)
     for(const [key,effect] of Object.entries(target.effects))if(effect.owner===profile.key||effect.drawnOwner===profile.key||guardSources.has(effect.owner))delete target.effects[key];
   }
   world.revision=(world.revision||0)+1;
   return {focusMode:body.enabled,notice:body.enabled?'Focus mode enabled':'Focus mode disabled',...(stopped?{channelStopped:stopped}:{}),...(guardStops.length?{guardStops}:{})};
  }
  if(profile.focusMode===true&&(['throw-artwork','pickup-artwork','destroy','monster-hit'].includes(body.action)||(body.action==='attack'&&body.phase!=='channel-stop')))return {error:'Combat is disabled in Focus mode'};
  if(artworkWorkProtected(profile,now)&&(['throw-artwork','pickup-artwork','destroy','monster-hit'].includes(body.action)||(body.action==='attack'&&body.phase!=='channel-stop')))return {error:'Finish artwork work before fighting'};
  if(['gm-player-level','gm-wing-canvas','gm-monster-scroll','gm-mask-scroll'].includes(body.action)){
   if(!profile.admin||actor.admin!==true)return {error:'GM only'};
   const target=world.profiles[String(body.targetKey||'')];
   if(!target||body.action==='gm-mask-scroll'&&target.ambientNpc)return {error:'Player not found'};
   if(body.action==='gm-mask-scroll'&&target.key.startsWith('guest:')&&!context.activeProfileKeys?.has(target.key))return {error:'Guest must be online to receive a mask scroll'};
   if(body.action==='gm-player-level'){
    if(!Number.isSafeInteger(body.level)||body.level<1||body.level>999)return {error:'Level must be 1–999'};
    target.level=body.level;target.xp=0;refreshStats(world,target,now);
    if(target.hp>0)target.hp=target.maxHp;target.mana=target.maxMana;target.manaAt=now;
   }else{
    if(!grantDrawing(target,body.action,now))return {error:'Scroll balance is full'};
    if(body.action==='gm-mask-scroll'){world.revision++;return {notice:'MASK SCROLL GRANTED · '+target.name};}
    if(body.action==='gm-monster-scroll'){
     world.revision++;return {notice:'MONSTER SCROLL GRANTED · '+target.name};
    }
   }
   world.revision=(world.revision||0)+1;
   return {notice:body.action==='gm-player-level'?'LEVEL UPDATED · '+target.name:'WING CANVAS GRANTED · '+target.name};
  }
  if(body.action==='gm-operation-prompt-layout'){
   if(!profile.admin||actor.admin!==true)return {error:'GM only'};
   const {device,layout}=body;
   if(!['mobile','desktop','all'].includes(device)||!validPromptLayout(layout))return {error:'Invalid operation prompt layout'};
   const saved={x:layout.x,gap:layout.gap,scale:layout.scale,opacity:layout.opacity};
   const devices=device==='all'?['mobile','desktop']:[device];
   world.artworkPromptPositions={...(world.artworkPromptPositions||{})};
   for(const key of devices)world.artworkPromptPositions[key]={...saved};
   world.revision=(world.revision||0)+1;
   return {notice:'操作提示設定已儲存並同步全服',artworkPromptPositions:clone(world.artworkPromptPositions)};
  }
  if(body.action==='gm-artwork-prompt-position'){
   if(!profile.admin||actor.admin!==true)return {error:'GM only'};
   const {device,x,gap}=body;
   if(!['mobile','desktop'].includes(device)||!Number.isFinite(x)||!Number.isFinite(gap)||x<-.4||x>.4||gap<0||gap>.6)return {error:'Invalid artwork prompt position'};
   world.artworkPromptPositions={...(world.artworkPromptPositions||{}),[device]:{...(world.artworkPromptPositions?.[device]||{}),x,gap}};
   world.revision=(world.revision||0)+1;
   return {notice:'作品提示框位置已儲存'};
  }
  if(body.action==='gm-control-layout'){
   if(!profile.admin||actor.admin!==true)return {error:'GM only'};
   if(!validControlLayout(body.controls)||body.device!==undefined&&!CONTROL_DEVICES.includes(body.device))return {error:'Invalid control layout'};
   const previous=world.controlLayout;
   const revision=(previous?.revision||0)+1;
   if(body.device)world.controlLayout={controls:clone(previous?.controls||{}),devices:{...previous?.devices,[body.device]:clone(body.controls)},revision};
   else world.controlLayout={controls:clone(body.controls),revision,...(previous?.devices?.tablet?{devices:{tablet:clone(previous.devices.tablet)}}:{})};
   world.revision=(world.revision||0)+1;
   return {notice:'全服操作介面配置已儲存',controlLayout:clone(world.controlLayout)};
  }
  if(body.action==='gm-chat-default'){
   if(!profile.admin||actor.admin!==true)return {error:'GM only'};
   const {x,y}=body;
   if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>1||y<0||y>1)return {error:'Invalid chat position'};
   if(body.device!==undefined&&!CONTROL_DEVICES.includes(body.device))return {error:'Invalid chat device'};
   const prior=world.chatDefault;
   if(body.device==='tablet')world.chatDefault={...prior,tablet:{x,y,revision:(prior?.tablet?.revision||0)+1}};
   else world.chatDefault={x,y,revision:(prior?.revision||0)+1,...(prior?.tablet?{tablet:prior.tablet}:{})};
   world.revision=(world.revision||0)+1;
   return {notice:'全服 CHAT 預設位置已儲存'};
  }
  if(body.action==='gm-equipment-tuning'){
   if(!profile.admin||actor.admin!==true)return {error:'GM only'};
   const item=tuningVariant(body.itemId,body.qualityTier);
   if(!item)return {error:'Invalid equipment or quality'};
   let change;try{change=linkedEquipmentTuning(world,item,body.values);}catch(e){return {error:e.message};}
   world.equipmentTuning=change.overrides;const ids=new Set(change.variants.map(v=>v.id));
   for(const target of Object.values(world.profiles))if(Object.values(target.equipment||{}).some(id=>ids.has(id)))refreshStats(world,target,now);
   world.revision=(world.revision||0)+1;
   return {notice:'裝備數值已更新 · '+item.name+' · '+change.variants.length+' 款品質',tuningKey:shopPriceKey(item),tuningCount:change.variants.length};
  }
  if(body.action==='gm-shop-relist'){
   if(!profile.admin||actor.admin!==true)return {error:'GM only'};
   const result=relistShopItem(world,String(body.itemId||''),now);if(result.error)return result;
   world.revision=(world.revision||0)+1;return result;
  }
  if(body.action==='gm-shop-delist'||body.action==='gm-shop-remove-asset'){
   if(!profile.admin||actor.admin!==true)return {error:'GM only'};
   const operation=body.action==='gm-shop-remove-asset'?removeShopAsset:retireShopItem;
   const result=operation(world,String(body.itemId||''),now);if(result.error)return result;
   for(const p of Object.values(world.profiles))refreshStats(world,p,now);
   world.revision++;return result;
  }
  if(body.action==='gm-shop-price'){
   // Role is obtained from the authenticated server session, not the request payload.
   if(!profile.admin||actor.admin!==true)return {error:'GM only'};
   const item=shopPurchaseVariant(body.itemId,body.qualityTier);
   if(!item)return {error:'Invalid shop item or quality'};
   const price=body.price;
   if(price!==null&&(!Number.isSafeInteger(price)||price<1||price>100000000))return {error:'Price must be 1–100,000,000 coins'};
   world.shopPrices??={};
   const key=shopPriceKey(item);
   if(price===null)delete world.shopPrices[key];else world.shopPrices[key]=price;
   world.revision=(world.revision||0)+1;
   return {notice:'PRICE UPDATED · '+item.name+' · '+shopPrice(item,world.shopPrices)+' coins',shopPriceKey:key};
  }
  // Public gacha has been permanently retired; old clients cannot draw.
  if(['wing-draw','gm-wing-draw'].includes(body.action))return {error:'Wing gacha has been removed'};
  if(body.action==='create-preview-mask'){
   if(actor.role!=='fighter'||profile.hp<=0||profile.deadUntil>now)return {error:'Enter the arena as a living fighter first'};
   if(!(profile.maskScrolls>0))return {error:'No mask drawing scroll available'};
   if(profile.inventory.length>=inventoryCapacity(profile))return {error:'Inventory full'};
   world.customWings??=[];
   if(world.customWings.filter(w=>w.design==='painted-mask').length>=200)return {error:'Mask archive is full'};
   if(world.customWings.filter(w=>w.design==='painted-mask'&&w.ownerKey===actor.key).length>=12)return {error:'Maximum 12 masks'};
   let mask;
   try{mask=normalizePaintedHeadgear(body.mask,'painted-mask-'+crypto.randomUUID(),actor.key,now);}catch(error){return {error:error.message};}
   const evaluation=body.mask?.evaluation;
   // Reuse the bounded artistic rubric; constrain movement counters to the
   // canonical submitted vector drawing, never accept a claimed score/stats.
   const stepCap=mask.strokes.reduce((n,s)=>n+Math.max(0,s.points.length-1),0),strokeCap=mask.strokes.length;
   const trace=evaluation?.trace?{...evaluation.trace,steps:Math.min(stepCap,Number(evaluation.trace.steps)||0),strokes:Math.min(strokeCap,Number(evaluation.trace.strokes)||0)}:null;
   const {score,comment}=blendedDrawingReview(evaluateDrawing(trace?{version:evaluation.version,trace,pixels:evaluation.pixels}:null),context.drawingReview);
   const tier=maskScoreTier(score);
   Object.assign(mask,{artistName:publicArtistName(profile),drawingScore:score,drawingComment:context.drawingReview?comment:selectDrawingReview(world.monsterDrawingReviews,score,comment,mask.id),bonuses:maskScoreBonuses(score),tier,rarity:RARITIES[tier-1].id});
   world.customWings.push(mask);registerCustomWings(world.customWings);
   appendInventoryInstance(profile,mask.id,'grant');
   if(!selectEquipmentInstance(profile,'head',profile.inventory.length-1))throw Error('Mask inventory transaction failed');
   profile.maskScrolls--;profile.updatedAt=now;refreshStats(world,profile,now);world.revision++;
   return {personalMaskId:mask.id,savedWing:clone(mask),drawingScore:mask.drawingScore,drawingComment:mask.drawingComment,notice:'Mask saved and equipped',profile:publicProfile(profile)};
  }
  if(body.action==='redeem-wing-design'){
   if(typeof actor.key!=='string'||!actor.key.startsWith('firebase:')&&!(actor.key.startsWith('guest:')&&profile.gmGuestWingCredits>0))return {error:'Google sign-in required'};
   if(actor.role==='spectator')return {error:'Enter the arena to equip your wing'};
   if(!Number.isInteger(profile.wingDesignCredits)||profile.wingDesignCredits<1)return {error:'No paid wing design credit remains'};
   if(profile.inventory.length>=inventoryCapacity(profile))return {error:'Inventory full'};
   world.customWings??=[];
   if(world.customWings.filter(w=>w.design==='painted-wing').length>=1000)return {error:'Wing archive is full'};
   let wing;
   try{wing=normalizePaintedWing(body.wing,'gm-wing-'+crypto.randomUUID());}
   catch(error){return {error:error.message};}
   // Player paint is cosmetic; server fixes movement and power, preventing
   // tampered client fields from awarding extra stats.
   Object.assign(wing,{
    tier:3,ability:'glide',abilities:['glide','sparkle'],impulse:10.15,gravity:.585,flapMs:300,
    personalWing:true,ownerKey:actor.key,artistName:publicArtistName(profile),drawRatePct:0,createdAt:now,
    gmWingExclusive:false,description:'Private commissioned wing · not listed for sale'
   });
   const evaluation=body.wing?.evaluation;
   const lines=[...wing.contours,...wing.strokes.filter(s=>s.tool!=='clear')],stepCap=lines.reduce((n,s)=>n+Math.max(0,(s.tracePoints||s.points).length-1),0);
   const trace=evaluation?.trace?{...evaluation.trace,steps:Math.min(stepCap,Number(evaluation.trace.steps)||0),strokes:Math.min(lines.length,Number(evaluation.trace.strokes)||0)}:null;
   const local=evaluateDrawing(trace?{version:evaluation.version,trace,pixels:evaluation.pixels}:null);
   Object.assign(wing,{drawingScore:context.drawingReview?.score??local.score,drawingComment:context.drawingReview?aiComment(context.drawingReview):selectDrawingReview(world.monsterDrawingReviews,local.score,local.comment,wing.id)});
   world.customWings.push(wing);
   registerCustomWings(world.customWings);
   appendInventoryInstance(profile,wing.id,'grant');
   if(!selectEquipmentInstance(profile,'wings',profile.inventory.length-1)||!profile.inventory.includes(wing.id))throw Error('Wing inventory transaction failed');
   profile.wingDesignCredits--;
   if(actor.key.startsWith('guest:'))profile.gmGuestWingCredits--;
   profile.itemOrigins??={};profile.itemOrigins[wing.id]='paid-personal-design';
   profile.updatedAt=now;refreshStats(world,profile,now);world.revision=(world.revision||0)+1;
   return {personalWingId:wing.id,equippedWingId:wing.id,savedWing:clone(wing),
    drawingScore:wing.drawingScore,drawingComment:wing.drawingComment,
    notice:'自製翅膀已存入背包並自動裝備：'+wing.name,profile:publicProfile(profile)};
  }
  if(body.action==='gm-wing-publish'){
   if(!wingDrawAdmin||!profile.admin)return {error:'GM only'};
   world.customWings??=[];
   if(world.customWings.filter(wing=>wing.design==='painted-wing'&&wing.retired!==true).length>=MAX_PAINTED_WINGS)return {error:'Wing gallery is full'};
   if(world.customWings.filter(w=>w.design==='painted-wing').length>=160)return {error:'Wing archive is full (160 records)'};
   if(profile.inventory.length>=inventoryCapacity(profile))return {error:'Inventory full'};
   let wing;try{wing=normalizePaintedWing(body.wing,'gm-wing-'+crypto.randomUUID());}
   catch(error){return {error:error.message};}
   if(world.customWings.some(entry=>entry.design==='painted-wing'&&entry.retired!==true&&entry.name.toLowerCase()===wing.name.toLowerCase()))
    return {error:'Wing name already exists'};
   if(totalCustomWingRates(world.customWings)+wing.drawRatePct>100+1e-8)
    return {error:'所有上架翅膀的個別中獎率合計不可超過 100%'};
   wing.createdAt=now;wing.artistOwnerKey=actor.key;wing.artistName=publicArtistName(profile);world.customWings.push(wing);registerCustomWings(world.customWings);
   appendInventoryInstance(profile,wing.id,'grant');
   // Grant AND equip in the same authoritative state transaction: no
   // intermediate inventory state that the client could lose on disconnect.
   selectEquipmentInstance(profile,'wings',profile.inventory.length-1);
   profile.itemOrigins??={};profile.itemOrigins[wing.id]='gm-created';
   profile.gmKnownCustomWingIds??=[];
   if(!profile.gmKnownCustomWingIds.includes(wing.id))profile.gmKnownCustomWingIds.push(wing.id);
   profile.updatedAt=now;refreshStats(world,profile,now);world.revision++;
   return {publishedWingId:wing.id,equippedWingId:wing.id,
    notice:'已上架並自動裝備翅膀：'+wing.name};
  }
  if(body.action==='gm-wing-update'){
   if(!wingDrawAdmin||!profile.admin)return {error:'GM only'};
   const target=(world.customWings||[]).find(entry=>entry.design==='painted-wing'&&entry.id===body.wingId&&entry.retired!==true);
   if(!target)return {error:'翅膀不存在或已下架'};
   let updated;
   try{updated=normalizePaintedWing(body.wing,target.id);}catch(error){return {error:error.message};}
   if(world.customWings.some(entry=>entry.design==='painted-wing'&&entry.id!==target.id&&entry.retired!==true&&entry.name.toLowerCase()===updated.name.toLowerCase()))
    return {error:'Wing name already exists'};
   if(totalCustomWingRates(world.customWings)-Number(target.drawRatePct??1)+updated.drawRatePct>100+1e-8)
    return {error:'所有上架翅膀的個別中獎率合計不可超過 100%'};
   Object.assign(target,updated,{id:target.id,retired:false,updatedAt:now});
   registerCustomWings(world.customWings);
   profile.updatedAt=now;world.revision=(world.revision||0)+1;
   return {updatedWingId:target.id,notice:'翅膀已修改並重新上架：'+target.name};
  }
  if(body.action==='gm-wing-remove'){
   if(!wingDrawAdmin||!profile.admin)return {error:'GM only'};
   const target=(world.customWings||[]).find(wing=>wing.design==='painted-wing'&&wing.id===body.wingId&&wing.retired!==true);
   if(!target)return {error:'翅膀不存在或已下架'};
   target.retired=true;target.retiredAt=now;registerCustomWings(world.customWings);
   world.revision=(world.revision||0)+1;
   // A published wing may already belong to a collector. Retire from the
   // draw pool, but preserve catalog identity and existing equipment.
   return {unpublishedWingId:target.id,notice:'已下架：'+target.name+'（不再參與抽獎）'};
  }
  if(body.action==='gm-wing-set-rate'){
   if(!wingDrawAdmin||!profile.admin)return {error:'GM only'};
   const target=(world.customWings||[]).find(wing=>wing.design==='painted-wing'&&wing.id===body.wingId&&wing.retired!==true);
   if(!target)return {error:'翅膀不存在或已下架'};
   const drawRatePct=body.drawRatePct;
   if(!validWingDrawRate(drawRatePct))return {error:'中獎率必須為 0–100%，最多 3 位小數'};
   const sum=totalCustomWingRates(world.customWings)-Number(target.drawRatePct??1)+drawRatePct;
   if(sum>100+1e-8)return {error:'所有上架翅膀的個別中獎率合計不可超過 100%'};
   target.drawRatePct=drawRatePct;target.updatedAt=now;registerCustomWings(world.customWings);
   world.revision=(world.revision||0)+1;
   return {updatedWingId:target.id,notice:'已更新「'+target.name+'」中獎率為 '+drawRatePct+'%'};
  }
  // Drawings persist independently of the structural reset. Only the GM
  // clean command removes a mural, including its stored eraser strokes.
  if(body.action==='clean-graffiti'){
   if(!profile.admin)return {error:'GM only'};
   const count=Object.values(world.wallPaint||{}).reduce((total,walls)=>
    total+Object.values(walls||{}).reduce((n,strokes)=>n+(Array.isArray(strokes)?strokes.length:0),0),0);
   world.wallPaint={};world.discPaint={};world.wallPaintRevision=(world.wallPaintRevision||0)+1;
   world.revision=(world.revision||0)+1;
   return {notice:'已清除全部 '+count+' 筆建築塗鴉',cleanGraffiti:true,removedStrokes:count};
  }
  if(body.action==='paint-disc'){
   if(actor.role!=='fighter'||profile.hp<=0||profile.deadUntil>now)return {error:'Cannot paint'};
   const s=body.stroke||{},v=validateDiscPaint(world,actor,s);if(v.error)return v;
   if(s.tool==='eraser'&&!(world.discPaint?.[s.lotId]||[]).some(p=>p.owner===actor.key&&p.tool==='brush'))return {error:'No paint of your own on this surface'};
   world.discPaint??={};const list=world.discPaint[s.lotId]??=[];
   if(list.length>=100||Object.values(world.discPaint).reduce((n,a)=>n+a.length,0)>=2000)return {error:'Disc graffiti archive full'};
   const stroke={id:'paint-'+id(),owner:actor.key,lotId:s.lotId,wall:'top',tool:s.tool,...(s.tool==='eraser'?{eraseOwn:true}:{}),color:s.color,size:s.size,points:v.points,time:now,...(typeof s.clientId==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(s.clientId)?{clientId:s.clientId}:{})};list.push(stroke);world.revision++;return {paintStroke:stroke};
  }
  if(body.action==='paint-building'){
   if(actor.role!=='fighter')return {error:'Spectators cannot paint'};
   if(profile.hp<=0||profile.deadUntil>now)return {error:'Cannot paint while defeated'};
   const bodyStroke=body.stroke||{};
   const signSurface=signPaintWall(bodyStroke.wall),roof=bodyStroke.wall==='roof';
   const street=CITY_LOTS.find(item=>item.id===bodyStroke.lotId);
   const structure=!street&&(world.structures||[]).find(s=>s.id===bodyStroke.lotId&&s.kind==='house'&&s.hp>0&&(signSurface||roof||s.stuff));
   const lot=street||(structure&&structurePaintLot(structure,signSurface||!structure.stuff?null:walkableHouse(structure)));
   if(!lot||(!signSurface&&!CITY_PAINT_WALLS.includes(bodyStroke.wall)))return {error:'Invalid building wall'};
   if(signSurface&&!signPaintAvailable(lot,bodyStroke.wall,world.cityDamage||{}))return {error:'Sign is missing or detached'};
   if(cityStage(world.cityDamage?.[lot.id]?.hp??CITY_MAX_HP)===3)
    return {error:'Restore the damaged building before painting again'};
   if(!['brush','eraser'].includes(bodyStroke.tool))return {error:'Invalid painting tool'};
   const color=bodyStroke.tool==='eraser'?'#000000':bodyStroke.color;
   if(!validColor(color))return {error:'Invalid painting colour'};
   const size=Number(bodyStroke.size);
   if(!Number.isFinite(size)||size<.04||size>.95)return {error:'Invalid brush size'};
   const points=bodyStroke.points;
   if(!Array.isArray(points)||points.length<1||points.length>130)return {error:'Invalid stroke length'};
   const record=world.cityDamage?.[lot.id];
   const deck=roof?roofPaintSurface(lot,cityDamageTier(record?.hp,record?.maxHp),record?.parts?.['sheets-roof']<=0):null;
   const verified=[];
   for(const p of points){
    if(!Array.isArray(p)||p.length!==2||!p.every(x=>Number.isFinite(x)&&x>=0&&x<=1))
     return {error:'Invalid paint coordinates'};
    const u=+p[0].toFixed(4),v=+p[1].toFixed(4);
    const location=deck?roofPaintPoint(deck,u,v):signSurface?signPaintPoint(lot,bodyStroke.wall,u,v):cityWallPoint(lot,bodyStroke.wall,u,v);
    if(!paintPointInReach(actor.position,location,bodyStroke.wall))
     return {error:'Paint within reach of your character'};
    verified.push([u,v]);
   }
   if(bodyStroke.tool==='eraser'&&!(world.wallPaint?.[lot.id]?.[bodyStroke.wall]||[]).some(p=>p.owner===actor.key&&p.tool==='brush'))return {error:'No paint of your own on this surface'};
   world.wallPaint??={};
   const total=Object.values(world.wallPaint).reduce((n,walls)=>
    n+Object.values(walls||{}).reduce((m,strokes)=>m+(strokes?.length||0),0),0);
   if(total>=2000)return {error:'City mural archive is full; GM must clean graffiti'};
   const walls=world.wallPaint[lot.id]??={};
   const strokes=walls[bodyStroke.wall]??=[];
   if(strokes.length>=100)return {error:'This wall has reached the mural limit'};
   const stroke={id:'paint-'+id(),owner:actor.key,lotId:lot.id,wall:bodyStroke.wall,
    tool:bodyStroke.tool,...(bodyStroke.tool==='eraser'?{eraseOwn:true}:{}),color,size,points:verified,time:now,
    ...(typeof bodyStroke.clientId==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(bodyStroke.clientId)?{clientId:bodyStroke.clientId}:{})};
   strokes.push(stroke);
   world.wallPaintRevision=(world.wallPaintRevision||0)+1;
   world.revision=(world.revision||0)+1;
   return {paintStroke:stroke};
  }
  if(body.action==='reset-buildings'){
   if(!profile.admin)return {error:'GM only'};
   const count=Object.keys(world.cityDamage||{}).length;
   world.cityDamage={};settleHomes(world);for(const house of world.structures||[])if(house.kind==='house')delete house.signDamage;world.revision=(world.revision||0)+1;
   return {notice:'已修復全部 '+count+' 棟受損房屋',resetBuildings:true,restoredBuildings:count};
  }
  if(body.action==='reset-messages'){
   if(!profile.admin)return {error:'GM only'};
   const count=(world.plants||[]).length;
   const clearedMediaIds=(world.plants||[]).map(p=>p.media?.id).filter(Boolean);
   world.plants=[];world.revision=(world.revision||0)+1;
   return {notice:'已清空中央留言區與聊天室（'+count+' 則永久留言）',
    resetMessages:true,clearedMediaIds};
  }
  if(body.action==='recover-artworks')return recoverArtworks(world,profile.admin);
  if(body.action==='recover-misplaced-artwork')return recoverMisplacedArtworkPosition(world,profile.admin,body.platformId,now);
  if(body.action==='gm-sky-color')return setSkyBaseColor(world,profile.admin&&actor.admin===true,body.color);
  if(body.action==='gm-terrain-style')return setTerrainStyle(world,profile.admin&&actor.admin===true,body.terrain);
  if(body.action==='delete-own-artwork')return removeOwnArtwork(world,actor,body.id);
  if(body.action==='gm-remove-artworks')return removeSelectedArtworks(world,profile.admin&&actor.admin===true,body.ids);
  if(body.action==='reset-player-artworks')return resetPlayerArtworks(world,profile.admin,now);
   if(body.action==='gm-artwork-edit-damage')return {error:'Artwork damage setting has been replaced by Focus mode'};
   if(body.action==='gm-video-audio'){
    if(!profile.admin||actor.admin!==true)return {error:'GM only'};
    const current=world.audioSettings?.artworkVideo||{},value=body.value;
    if(typeof value!=='number'||!Number.isFinite(value))return {error:'Invalid video audio value'};
    const videos=(world.customArtworks||[]).filter(a=>a.type==='video');
    const volumes=Object.fromEntries(videos.filter(a=>Object.hasOwn(current.volumes||{},a.id)).map(a=>[a.id,current.volumes[a.id]]));
    let distance=current.distance??20;
    if(body.id===undefined){if(value<3||value>80)return {error:'Video sound distance must be 3–80'};distance=value;}
    else{if(!videos.some(a=>a.id===body.id)||value<0||value>1)return {error:'Invalid video artwork or volume'};volumes[body.id]=Math.round(value*100)/100;}
    world.audioSettings??={};world.audioSettings.artworkVideo={distance,volumes};world.revision=(world.revision||0)+1;
    return {notice:'Video audio saved'};
   }
   if(body.action==='gm-audio-setting'){
    if(!profile.admin)return {error:'GM only'};
    const key=String(body.key||'');const value=Number(body.value);
    if(!/^[a-z][a-z0-9-]{0,60}$/.test(key)||!Number.isFinite(value)||value<0||value>2)return {error:'Invalid sound channel or volume'};
    world.audioSettings??={};world.audioSettings[key]=Math.round(value*100)/100;
    world.revision=(world.revision||0)+1;
    return {notice:'全服音量已同步',audioSettings:clone(world.audioSettings)};
   }
  if(body.action==='gm-invincible'){
    if(!profile.admin)return {error:'GM only'};
    if(typeof body.enabled!=='boolean')return {error:'Invalid invincibility toggle'};
    profile.gmInvincible=body.enabled;
    if(body.enabled){profile.hp=profile.maxHp;profile.effects={};}
    world.revision=(world.revision||0)+1;
    return {notice:body.enabled?'GM 無敵已開啟':'GM 無敵已關閉',gmInvincible:body.enabled};
   }
   if(body.action==='gm-fusion-chance'){
    if(!profile.admin)return {error:'GM only'};
    if(typeof body.percent!=='number'||!Number.isFinite(body.percent)||body.percent<0||body.percent>100)return {error:'Invalid GM fusion chance (0–100)'};
    profile.gmFusionChance=body.percent/100;
    world.revision=(world.revision||0)+1;
    return {notice:'GM 個人融合成功率 '+body.percent.toFixed(1)+'%',gmFusionChance:profile.gmFusionChance};
   }
  if(['gm-create-house','gm-update-house','gm-delete-house'].includes(body.action)){
   if(!profile.admin||actor.admin!==true)return {error:'GM only'};
   const existing=(world.structures||[]).find(s=>s.id===body.structureId&&s.gmHouse===true);
   if(body.action==='gm-delete-house'){if(!existing)return {error:'House not found'};world.structures.splice(world.structures.indexOf(existing),1);settleHomes(world);if(world.wallPaint?.[existing.id]){delete world.wallPaint[existing.id];world.wallPaintRevision=(world.wallPaintRevision||0)+1;}world.revision++;return {structureId:existing.id,notice:'房屋已刪除'};}
   const shop=body.action==='gm-create-house'?body.bookstore===true:existing?.house?.bookstore===true;
   if(shop&&body.action==='gm-create-house'&&world.structures.some(s=>s.house?.bookstore))return {error:'gg bookstore already exists'};
   if(shop&&body.action==='gm-create-house'&&existing)return {error:'Invalid shop id'};
   const draft=validateGmHouse(shop?{...body,house:bookstoreSpec()}:body);if(!draft)return {error:'Invalid house dimensions or position'};
   if(body.action==='gm-update-house'&&!existing)return {error:'House not found'};
   if(body.action==='gm-create-house'&&world.structures.filter(s=>s.gmHouse).length>=64)return {error:'GM house limit 64'};
   const house=existing||{id:id(),kind:'house',gmHouse:true,variant:0,owner:actor.key,hp:240,maxHp:240,createdAt:now};
   if(shop){
    if(!canPlaceBookstore(world,actor.position,draft.position,context.actors,draft.rotation,existing))return {error:'Invalid bookstore site'};
    draft.house.bookstore=true;
   }
   Object.assign(house,draft);if(!existing)world.structures.push(house);else settleHomes(world);
   world.revision++;return {structureId:house.id,structure:house,notice:'GM 房屋已儲存'};
  }
  if(body.action==='create-platform'){
    if(!profile.admin)return {error:'僅限 GM'};
    const position=body.position,radius=Number(body.radius),height=Number(body.height??.62),kind=body.kind==='pedestal'?'pedestal':'disc';
    if(!validPlatformTransform(position,radius,kind==='pedestal'?height:undefined))return {error:'檯座或圓盤位置／尺寸無效'};
    const key=id();
    if(kind==='pedestal'){
      world.customPedestals??=[];
      if(world.customPedestals.length>=128)return {error:'已達 128 個檯座上限'};
      const platform={id:key,position:[...position],radius,height};
      world.customPedestals.push(platform);world.revision++;
      return {platformId:'pedestal:custom:'+key,platform,notice:'灰色三角檯座已放置'};
    }
    world.floatingPlatforms??=[];
    if(world.floatingPlatforms.length>=128)return {error:'已達 128 個圓盤上限'};
    // Legacy floating radius was stored at half its visible radius.
    const platform={id:key,position:[...position],radius:radius/2};
    world.floatingPlatforms.push(platform);world.revision++;
    return {platformId:'floating:'+key,platform,notice:'桃紅色圓盤已放置'};
  }
  if(body.action==='update-platform'){
    if(!profile.admin)return {error:'僅限 GM'};
    const key=String(body.platformId||''),position=body.position,radius=Number(body.radius);
    const pedestal=key.startsWith('pedestal:');
    const height=pedestal?Number(body.height):undefined;
    if(!validPlatformTransform(position,radius,height))return {error:'檯座或圓盤位置／尺寸無效'};
    if(key.startsWith('floating:')){
      const record=(world.floatingPlatforms||[]).find(p=>p.id===key.slice(9));
      if(!record)return {error:'圓盤不存在'};
      record.position=[...position];record.radius=radius/2;
    }else if(key.startsWith('pedestal:custom:')){
      const record=(world.customPedestals||[]).find(p=>p.id===key.slice(16));
      if(!record)return {error:'檯座不存在'};
      record.position=[...position];record.radius=radius;record.height=height;
    }else{
      if(!validOriginalPlatformKey(key)||world.removedPlatformIds?.includes(key))return {error:'無效或已刪除的展示物件'};
      world.platformOverrides??={};
      world.platformOverrides[key]={position:[...position],radius,...(pedestal?{height}:{})};
    }
    world.revision++;return {platformId:key,notice:'展示物件位置與尺寸已同步儲存'};
  }
  if(body.action==='repair-artwork'){
    if(!profile.admin)return {error:'GM only'};
    const record=artworkDefinitions(world).find(p=>p.id===body.platformId);
    if(!record)return {error:'Unknown artwork'};
    const p=body.position;
    if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)||
       Math.hypot(p[0],p[2])>ARENA_RADIUS||p[1]<0||p[1]>60)return {error:'Invalid recovery position'};
    world.artworks[record.id]??={availableAt:0,holder:null,throwEvent:null};
    Object.assign(world.artworks[record.id],{availableAt:0,holder:null,throwEvent:null});
    world.pendingArtworkFlights=(world.pendingArtworkFlights||[]).filter(f=>f.event?.platformId!==record.id);
    const current=world.artworkLayout[record.id],existing=current||{position:record.artPosition,rotation:[0,record.artYaw,0],scale:[1,1,1],appearance:validateAppearance({})};
    world.artworkLayoutHistory??={};(world.artworkLayoutHistory[record.id]??=[]).push(clone(existing));
    world.artworkLayoutHistory[record.id]=world.artworkLayoutHistory[record.id].slice(-8);
    world.artworkLayout[record.id]={...existing,position:[...p],revision:(current?.revision||0)+1,updatedAt:now};
    world.revision++;return {platformId:record.id,artworkLayout:clone(world.artworkLayout[record.id]),notice:'作品已解鎖並移到 GM 前方 · 可以拾取與編輯'};
  }
  if(body.action==='delete-platform'){
    if(!profile.admin)return {error:'僅限 GM 刪除圓盤'};
    const key=String(body.platformId||'');
    if(key.startsWith('floating:')){
      const uid=key.slice(9),index=(world.floatingPlatforms||[]).findIndex(p=>p.id===uid);
      if(index<0)return {error:'圓盤不存在或已遭刪除'};
      world.floatingPlatforms.splice(index,1);
    }else if(key.startsWith('pedestal:custom:')){
      const index=(world.customPedestals||[]).findIndex(p=>p.id===key.slice(16));
      if(index<0)return {error:'檯座不存在'};
      world.customPedestals.splice(index,1);
    }else{
      const valid=validOriginalPlatformKey(key);
      if(!valid)return {error:'無效的作品展示圓盤'};
      world.removedPlatformIds??=[];
      if(world.removedPlatformIds.includes(key))return {error:'圓盤已被刪除'};
      world.removedPlatformIds.push(key);
    }
    if(world.platformOverrides)delete world.platformOverrides[key];if(world.discPaint)delete world.discPaint[key];
    world.revision++;
    return {notice:'圓盤已刪除 · 所有玩家同步',platformId:key};
  }
  if(body.action==='add-artwork')return addArtwork(world,profile,actor,body,now);
  if(body.action==='set-artwork-layout')return setArtworkLayout(world,profile,body,now,actor);
  if(body.action==='apply-my-artwork-label-style')return applyMyArtworkLabelStyle(world,actor,body,now);
  // Inventory bookkeeping does not involve combat or world-space actions.
  // Allow purchasing, inspecting and equipping while a room is full and the
  // account is spectating. Combat/building still requires an active fighter.
  const inventoryAction=['buy','equip','unequip','sell','sell-bulk','inspect-item','assign-consumable','swap-inventory',...ARTIST_MARKET_ACTIONS].includes(body.action);
   // Viewers can write and reply at the central tree, but cannot fight/build.
   const spectatorWrite=actor.role==='spectator'&&body.action==='plant';
   const denied=inventoryAction||spectatorWrite?null:requireFighter(actor);if(denied)return denied;
   const dead=inventoryAction||spectatorWrite?null:requireAlive(profile,now);if(dead&&!['respawn'].includes(body.action))return dead;
  if(body.action.startsWith('write-')){const result=journeyAction(world,profile,actor,body,now);if(!result.error)world.revision++;return result;}
  // WebGL-heavy clients may not have sent their final landing pose when WRITE
  // finishes. Trust the server's own timed journey, not stale socket coords.
  if(body.action==='plant'&&profile.writeJourney){
    const journey=profile.writeJourney;
    if(!journey.drinkAt||!Array.isArray(journey.landing))return {error:'Finish WRITE before planting'};
    // Client and Durable Object clocks/packets can disagree by several frames.
    // Require the server-side fall to finish (with a small sync grace period),
    // then use the authoritative landing point, never a stale 201m socket pose.
    const landingAt=journey.drinkAt+journey.drinkDuration*1000+600+3000;
    if(now<landingAt-250)return {error:'WRITE landing still in progress'};
    actor={...actor,position:[...journey.landing]};
  }
  if(!inventoryAction&&!insideArena(actor.position,2))return {error:'Invalid actor position'};
  let result;
  switch(body.action){
    case 'pickup-coin':result=pickupCoin(world,profile,actor,body,now);break;
    case 'pickup-drop':result=pickupDrop(world,profile,actor,body,now);break;
    case 'publish-art-bomb':if(profile.wanted?.name&&body.artwork&&!String(body.artwork.author||'').trim())body.artwork.author=profile.wanted.name;if(insideArtworkNoPlacementZone(body.artwork?.position))return {error:ARTWORK_CENTRAL_ZONE_ERROR};if(!canPlaceArtworkAt(world,actor.position,body.artwork?.position))return {error:'Place artwork within the arena and within 12 metres'};result=publishArtBomb(world,profile,actor,body,now);break;
    case 'resize-art-bomb':result=resizeArtBomb(world,actor,body,now);break;
    case 'update-art-bomb-appearance':result=updateArtBombAppearance(world,actor,body,now);break;
    case 'pickup-artwork':result=pickupArtwork(world,actor,body,now,rng);break;
    case 'throw-artwork':result=throwArtwork(world,profile,actor,body,context,now);break;
    case 'buy':result=buy(world,profile,body);break;
    case 'artist-list':case 'artist-buy':case 'artist-claim':result=artistMarketAction(world,profile,body,now,guardRecord);break;
    case 'inspect-item':{
     // Clicking BAG details is the only way to acknowledge NEW gear.
     // Ignore untrusted instance UIDs; the server checks owned item IDs.
     const inspected=String(body.itemId||'');
     if(!itemById(inspected)||!profile.inventory.includes(inspected))
      return {error:'Item is not owned'};
     ensureFusionIdentity(profile);
     let cleared=0;
     for(const entry of profile.inventoryInstances){
      if(entry.itemId===inspected&&entry.viewed===false){
       entry.viewed=true;cleared++;
      }
     }
     result={inspectedItemId:inspected,cleared};
     break;
    }
    case 'assign-consumable':result=assignConsumable(profile,body);break;
    case 'use-consumable':result=useConsumable(world,profile,actor,body,now);break;
    case 'sell':result=sell(world,profile,body);break;
    case 'sell-bulk':result=sellBulk(world,profile,body);break;
    case 'equip':result=equip(profile,body);break;
    case 'unequip':if(!EQUIPPABLE_SLOTS.includes(body.slot))return {error:'Invalid slot'};profile.equipment[body.slot]=null;delete profile.equippedInstanceIds[body.slot];result={notice:'Unequipped'};break;
    case 'fuse':result=fuse(world,profile,body,rng);break;
     case 'swap-inventory':{
      const from=body.fromIndex,to=body.toIndex;
      if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||
         from>=profile.inventory.length||to>=profile.inventory.length)
       return {error:'Invalid inventory slot'};
      if(from===to)return {notice:'Inventory unchanged'};
      if(body.expectedCount!==undefined&&(body.expectedCount!==profile.inventory.length||body.sourceUid!==profile.inventoryInstances?.[from]?.uid||body.targetUid!==profile.inventoryInstances?.[to]?.uid))
       return {error:'Inventory changed; drag again'};
      if(body.order!==undefined){
       if(!reorderInventoryInstances(profile,body.order,from,to))return {error:'Invalid inventory order'};
      }else swapInventoryInstances(profile,from,to);
      result={inventoryReordered:true,fromIndex:from,toIndex:to};
      break;
     }
    case 'attack':result=attack(world,profile,actor,body,context,now);break;
    case 'monster-hit':return {error:'Use a directional weapon attack'};
    case 'build':result=build(world,profile,actor,body,now,rng,context.actors);break;
    case 'destroy':result=destroy(world,profile,actor,body,now);break;
    case 'remove-structure':result=removeStructure(world,profile,actor,body,now);break;
    case 'plant':result=plant(world,profile,actor,body,now);break;
    case 'respawn':
      if(profile.hp>0&&profile.deadUntil<=now)return {error:'Respawn unavailable while alive'};
      if(profile.deadUntil>now)return {error:'Wait for respawn'};
      result={spawn:reviveProfile(profile,now,context.seatIndex)};break;
    default:return {error:'Unknown action'};
  }
  if(result?.error)return result;refreshStats(world,profile,now);profile.updatedAt=now;world.revision=(world.revision||0)+1;return {...result,profile:publicProfile(profile)};
}

function pickupCoin(world,profile,actor,body,now){
  const platform=PLATFORMS.find(p=>p.id===body.platformId);if(!platform)return {error:'Unknown coin'};
  const coin=world.coins[platform.id];if(now<coin.availableAt)return {error:'Coin is unavailable'};
  if(!near(actor,platform.coinPosition,3.3))return {error:'Move closer to the coin'};
  coin.availableAt=now+ECONOMY.platformCoinRespawnMs;earn(profile,ECONOMY.platformCoinValue,world);
  return {notice:`+${ECONOMY.platformCoinValue} coins`};
}

function pickupDrop(world,profile,actor,body,now){
  const index=world.groundDrops.findIndex(drop=>drop.id===body.dropId);if(index<0)return {error:'Drop is gone'};
  const drop=world.groundDrops[index];if(isDelisted(world,drop.itemId))return {error:'Item is delisted'};if(drop.expiresAt<=now)return {error:'Drop expired'};
   if(drop.kind==='material'||drop.itemId&&!itemById(drop.itemId))
    return {error:'Obsolete material drops can no longer be collected'};
   if(drop.itemId&&itemById(drop.itemId)?.slot==='wings'&&!(drop.kind==='artist-boss-reward'&&isArtistWearable(itemById(drop.itemId)))&&!Object.hasOwn(world.relistedShopItems||{},drop.itemId))
    return {error:'Wings are exclusive to premium shop; ground pickup disabled'};
   if(drop.kind!=='mask-scroll'&&drop.itemId&&profile.inventory.length>=inventoryCapacity(profile))return {error:'Inventory full'};
   if(!near(actor,drop.position,3.2))return {error:'Move closer to the drop'};
  if(drop.owner===actor.key&&now<drop.ownerLockedUntil)return {error:'Drop is still settling'};
  if(drop.kind==='artist-boss-reward'&&(!isArtistWearable(itemById(drop.itemId))||itemById(drop.itemId)?.retired||profile.ambientNpc))return {error:'Artist reward is for players'};
  if(drop.kind==='artist-boss-monster-reward'){
   if(profile.ambientNpc)return {error:'Artist reward is for players'};
   const guard=grantBossMonsterReward(world,profile,drop,now);
   world.groundDrops.splice(index,1);
   if(!guard)return {notice:'Original artist monster is no longer available'};
   world.pickupReceipts??=[];world.pickupReceipts.push({id:drop.id,time:now});if(world.pickupReceipts.length>64)world.pickupReceipts.shift();world.activity.itemsClaimed++;
   return {guardId:guard.id,notice:'Picked up '+guard.name+(guard.artistName?' · Artist: '+guard.artistName:'')+' · BAG → Monster'};
  }
  if(drop.kind==='mask-scroll'&&profile.ambientNpc)return {error:'Mask scrolls are for players'};
  if(drop.kind==='mask-scroll'&&(drop.itemId!==MASK_SCROLL_ITEM_ID||profile.maskScrolls>=Number.MAX_SAFE_INTEGER))return {error:'Invalid mask scroll'};
  const wasFullHeart=drop.kind==='heart'&&profile.hp>=profile.maxHp;
  world.groundDrops.splice(index,1);if(drop.kind==='mask-scroll')profile.maskScrolls=(profile.maskScrolls||0)+1;else if(drop.kind==='coin')earn(profile,drop.amount,world);else if(drop.kind==='heart'){const nominal=drop.amount||25;profile.hp=Math.min(profile.maxHp,profile.hp+nominal);recordTempleDamage(world,{amount:nominal,kind:'heal',restorative:true,position:[actor.position[0],actor.position[1]+1.5,actor.position[2]],owner:profile.key,target:profile.key},now);}else{addItem(profile,drop.itemId);if(drop.materials?.length)upgradeWildDrop(world,profile,drop);const item=itemById(drop.itemId);if(item&&EQUIPPABLE_SLOTS.includes(item.slot)&&!profile.equipment[item.slot])selectEquipmentInstance(profile,item.slot,profile.inventory.length-1);}
  if(drop.itemId&&drop.kind!=='mask-scroll'){profile.itemOrigins??={};profile.itemOrigins[drop.itemId]=drop.kind==='artist-boss-reward'?'boss-artist':'monster';}world.pickupReceipts??=[];world.pickupReceipts.push({id:drop.id,time:now});if(world.pickupReceipts.length>64)world.pickupReceipts.shift();world.activity.itemsClaimed++;return wasFullHeart?{}:{notice:drop.kind==='coin'?`+${drop.amount} coins`:drop.kind==='heart'?'Health restored':`Picked up ${itemById(drop.itemId)?.name}${drop.materials?.length?' +'+drop.materials.length:''}${drop.kind==='artist-boss-reward'&&(drop.artistName||itemById(drop.itemId)?.artistName)?' · Artist: '+(drop.artistName||itemById(drop.itemId).artistName):''}`};
}

function pickupArtwork(world,actor,body,now,rng=Math.random){
  const platform=artworkDefinitions(world).find(p=>p.id===body.platformId);
  if(!platform)return {error:'Unknown artwork'};
  // An imported GM artwork can exist without the old pickup-state entry.
  const art=world.artworks[body.platformId]??=( {availableAt:0,holder:null,throwEvent:null} );
  if(art.holder||now<art.availableAt)return {error:'Artwork is unavailable'};
  const layout=world.artworkLayout?.[platform.id],position=layout?.position||platform.artPosition;
  const reach=artworkPickupReach(layout);
  if(distance2d(actor.position,position)>reach.horizontal+1||
     Math.abs((actor.position?.[1]||0)-position[1])>reach.vertical)
    return {error:'Move closer to the artwork'};
  for(const other of Object.values(world.artworks))if(other.holder===actor.key)other.holder=null;
  art.holder=actor.key;art.throwEvent=null;art.saleSample=rng();return {notice:'Artwork ready to throw'};
}

function throwArtwork(world,profile,actor,body,context,now){
  const entry=Object.entries(world.artworks).find(([,art])=>art.holder===actor.key);if(!entry)return {error:'Pick up an artwork first'};
  const direction=normalDirection(body.direction);if(!direction)return {error:'Invalid throw direction'};
  const [platformId,art]=entry,record=(world.customArtworks||[]).find(a=>a.id===platformId),bomb=!!record?.bomb;
  // Lock the same base Collector roll for this carried artwork, and use
  // current authoritative review credits for its value at release.
  const saleValue=collectorOffer(Number.isFinite(art.saleSample)?art.saleSample:(context.rng??Math.random)(),profile.ambientNpc?0:context.collectorCommentCount?.(platformId)??0);
  const origin=[actor.position[0],actor.position[1]+1.4,actor.position[2]],event={id:id(),platformId,origin,direction,time:now,power:clamp(Number(body.power)||1,.4,1.4),owner:actor.key,bomb,saleValue,authoritativeImpact:true};
  delete art.saleSample;
  art.holder=null;art.availableAt=now+ARTWORK_RESPAWN_MS;art.throwEvent=event;
  const ground=(x,z,y)=>{let h=discGroundHeight(x,z,y);for(const p of world.floatingPlatforms||[])if(y>=p.position[1]-.5&&Math.hypot(x-p.position[0],z-p.position[2])<p.radius*2)h=Math.max(h,p.position[1]);return h;};
  // Both original models and user-uploaded artwork explode on the shared
  // ballistic landing, with the same radius as the purple frying pan.
  const landing=artworkLanding(event,ground),bombSize=world.artworkLayout?.[platformId]?.scale?.[0]||1;
  event.blastRadius=ARTWORK_BLAST_RADIUS;
  // Throw validation is immediate, collision consequences are NOT. The
  // authoritative Worker samples the visible ballistic flight during ticks;
  // no player/monster/house loses HP merely because A was released.
  world.pendingArtworkFlights??=[];
  world.pendingArtworkFlights.push({
   event,landing:{time:landing.time,position:[...landing.position]},bombSize,
   lastAt:now,hubCast:insideSafeZone(actor.position),hitActors:[],hitMonsters:[],hitStructures:[],hitCity:[]
  });
  if(world.pendingArtworkFlights.length>20)world.pendingArtworkFlights.splice(0,world.pendingArtworkFlights.length-20);
  return {throwEvent:event};

}

// Reuse the authoritative catalog, unique inventory instances and bag limits.
// Callers authorize GM gifts or a verified server-side BOSS defeat.
function grantDrawing(target,action,now,source='gm'){
 const monster=action==='gm-monster-scroll',boss=action==='gm-boss-scroll',mask=action==='gm-mask-scroll';
 if(mask){const count=Number.isSafeInteger(target.maskScrolls)?Math.max(0,target.maskScrolls):0;if(count>=Number.MAX_SAFE_INTEGER)return false;target.maskScrolls=count+1;}
 else if(boss)target.bossScrolls=(target.bossScrolls||0)+1;
 else if(monster)target.monsterScrolls=(target.monsterScrolls||0)+1;
 else{
  target.wingDesignCredits=(Number(target.wingDesignCredits)||0)+1;
  if(target.key.startsWith('guest:'))target.gmGuestWingCredits=(Number(target.gmGuestWingCredits)||0)+1;
 }
 target.lastWingCanvasGrant={id:id(),time:now,quantity:1,source,...(boss?{reward:'boss'}:monster?{reward:'monster'}:mask?{reward:'mask'}:{})};
 return true;
}
function giftItem(world,body){
 const base=SHOP_ITEMS.find(item=>item.id===body.itemId&&!isDelisted(world,item.id));
 const item=base&&shopPurchaseVariant(base.id,body.qualityTier);
 if(!item)return {error:'Item is not sold or invalid quality'};
 const quantity=body.quantity??1;
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>99)return {error:'Quantity must be an integer from 1 to 99'};
 return {base,item,quantity};
}
function grantItem(target,{base,item,quantity}){
 if(target.inventory.length+quantity>inventoryCapacity(target))return false;
 appendInventoryInstances(target,base.id,'grant',base.slot==='weapon'?item.shopTier:null,null,quantity);
 target.itemOrigins??={};target.itemOrigins[base.id]='grant';
 return true;
}
function gmGift(world,actor,body,context){
 if(actor.admin!==true||world.profiles?.[actor.key]?.admin!==true)return {error:'GM only'};
 const key=body.targetKey;
 if(typeof key!=='string'||!Object.hasOwn(world.profiles,key))return {error:'Player not found'};
 const target=world.profiles[key];
 if(key.startsWith('guest:')&&!context.activeProfileKeys?.has(key))return {error:'Guest is offline'};
 if(body.action==='gm-gift-coins'){
  const amount=body.amount;
  if(!Number.isSafeInteger(amount)||amount<1)return {error:'Coins must be a positive integer'};
  if(target.admin)return {error:'GM already has unlimited coins'};
  if(!Number.isSafeInteger(target.wallet+amount)||!Number.isSafeInteger((world.activity.coinMinted||0)+amount))return {error:'Coin amount exceeds safe balance'};
  earn(target,amount,world);
  world.revision=(world.revision||0)+1;
  return {notice:'COINS GRANTED · '+target.name+' · '+amount,gift:{targetKey:key,targetName:target.name,amount}};
 }
 const gift=giftItem(world,body);
 if(gift.error)return gift;
 const {base,item,quantity}=gift;
 if(!grantItem(target,gift))return {error:'Recipient inventory full ('+inventoryCapacity(target)+' items maximum)'};
 world.revision=(world.revision||0)+1;
 return {notice:'ITEM GRANTED · '+target.name+' · '+item.name+' ×'+quantity,gift:{targetKey:key,targetName:target.name,itemId:base.id,itemName:item.name,qualityTier:base.slot==='weapon'?item.shopTier:null,quantity}};
}
function buy(world,profile,body){
 const base=SHOP_ITEMS.find(entry=>entry.id===body.itemId&&!isDelisted(world,entry.id)&&isOfficialShopItem(entry));
 if(!base)return {error:'Item is not sold'};
 const weaponChoice=base.slot==='weapon';
  const qualityTier=body.qualityTier;
  const item=shopPurchaseVariant(base.id,qualityTier);
  if(!item||(!weaponChoice&&body.qualityTier!==undefined))
  return {error:'Invalid weapon quality'};
 const quantity=body.quantity===undefined?1:body.quantity;
 // The server chooses both PRICE and COMBAT tier from its catalog; a client
 // cannot forge a cheap high-quality weapon or use another player's stack.
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>99)
  return {error:'Quantity must be an integer from 1 to 99'};
 if(profile.inventory.length+quantity>inventoryCapacity(profile))return {error:`Inventory full (${inventoryCapacity(profile)} items maximum)`};
 const unitPrice=shopPrice(item,world.shopPrices),total=unitPrice*quantity;
 if(!Number.isSafeInteger(total)||total<0)return {error:'Invalid purchase amount'};
 if(!spend(profile,total,world))return {error:'Not enough coins'};
 appendInventoryInstances(profile,base.id,'shop',weaponChoice?item.shopTier:null,unitPrice,quantity);
 profile.itemOrigins??={};profile.itemOrigins[base.id]='shop';
 const charged=profile.admin?0:total;
 return {notice:`PURCHASE SUCCESSFUL · ${item.name} ×${quantity} · ${charged} coins`,
  purchased:{itemId:base.id,qualityTier:weaponChoice?item.shopTier:null,quantity,total:charged,listTotal:total}};
}
function assignConsumable(profile,body){
 const index=body.slot;
 if(!Number.isInteger(index)||index<0||index>=CONSUMABLE_QUICK_SLOTS)return {error:'Invalid consumable slot'};
 const itemId=body.itemId??null;
 if(itemId!==null){
  const item=itemById(itemId);
  if(item?.slot!=='consumable')return {error:'Not a restorative consumable'};
  if(!profile.inventory.includes(itemId))return {error:'You do not own this consumable'};
 }
 profile.quickSlots??=Array(CONSUMABLE_QUICK_SLOTS).fill(null);
 profile.quickSlots[index]=itemId;
 return {notice:itemId?`Quick slot ${index+1}: ${itemById(itemId).name}`:`Quick slot ${index+1} cleared`};
}
function useConsumable(world,profile,actor,body,now){
 const index=body.slot,itemId=profile.quickSlots?.[index];
 if(!Number.isInteger(index)||index<0||index>=CONSUMABLE_QUICK_SLOTS)return {error:'Invalid consumable slot'};
 const item=tunedEquipment(world,itemById(itemId));
 if(item?.slot!=='consumable')return {error:'No restorative consumable assigned'};
 const inventoryIndex=profile.inventory.indexOf(itemId);
 if(inventoryIndex<0)return {error:'Out of stock · Restock this consumable at SHOP'};
 const type=restorativeType(item);
 if(now<restorativeCooldown(profile,item))return {error:'Restorative item is cooling down'};
 profile.restorativeCooldowns??={health:0,mana:0};
 refreshMana(profile,now,world);
 if(type==='mana'){
  const nominal=Math.max(0,Math.ceil(profile.maxMana*item.manaFraction));
  const restored=Math.max(0,Math.min(profile.maxMana-profile.mana,nominal));
  removeInventoryInstance(profile,inventoryIndex);profile.mana+=restored;profile.restorativeCooldowns.mana=now+(item.cooldownMs??2000);
  recordTempleDamage(world,{amount:nominal,kind:'mana-heal',restorative:true,position:[actor.position[0],actor.position[1]+1.5,actor.position[2]],owner:profile.key,target:profile.key},now);
  return {...(restored>0?{notice:'Restored '+Math.round(restored)+' MP'}:{}),restoredMana:restored,remaining:profile.inventory.filter(v=>v===itemId).length,slot:index};
 }
 const hpBefore=profile.hp;
 // A healing percentage is measured against CURRENT maximum HP, not coins
 // or the untrusted client-provided HP value.
 const nominal=Math.max(0,Math.ceil(profile.maxHp*item.healFraction));
 const restored=Math.max(0,Math.min(profile.maxHp-hpBefore,nominal));
 removeInventoryInstance(profile,inventoryIndex);
 profile.hp=Math.min(profile.maxHp,hpBefore+restored);profile.restorativeCooldowns.health=now+(item.cooldownMs??2000);
 recordTempleDamage(world,{amount:nominal,kind:'heal',restorative:true,
  position:[actor.position[0],actor.position[1]+1.5,actor.position[2]],
  owner:profile.key,target:profile.key},now);
 return {...(restored>0?{notice:`Restored ${restored} HP · ${item.name}`} :{}),
  healed:restored,remaining:profile.inventory.filter(v=>v===itemId).length,slot:index};
}
// Sell physical instances, not the first item with a matching canonical ID.
function sellableInstance(profile,index){
 const item=itemById(profile.inventory[index]),row=profile.inventoryInstances[index];
 if(!item||!row||item.slot==='armor')return false;
 if(Object.values(profile.equippedInstanceIds||{}).includes(row.uid))return false;
 if(!profile.equippedInstanceIds?.[item.slot]&&profile.equipment?.[item.slot]===item.id)return false;
 const starter=profile.starterWeaponId||STARTER_LOADOUT.weapon;
 if(item.id===starter&&profile.inventory.indexOf(starter)===index)return false;
 return true;
}
function sell(world,profile,body){
 ensureFusionIdentity(profile);
 const index=body.uid?profile.inventoryInstances.findIndex(row=>row.uid===body.uid&&row.itemId===body.itemId):profile.inventory.findIndex((id,i)=>id===body.itemId&&sellableInstance(profile,i));
 if(index<0||!sellableInstance(profile,index))return {error:'Item cannot be sold (equipped, starter or inventory changed)'};
 const item=itemById(profile.inventory[index]),resale=shopResalePrice(item,profile.inventoryInstances[index],world.shopPrices);
 const row=removeInventoryInstance(profile,index);earn(profile,resale,world);return {notice:`Sold ${item.name} · +${resale} coins`,sold:{count:1,coins:profile.admin?0:resale,uids:[row.uid],remaining:profile.inventory.length,capacity:inventoryCapacity(profile)}};
}
function sellBulk(world,profile,body){
 ensureFusionIdentity(profile);
 if(!['weapon','outfit','head','shield','wings','consumable'].includes(body.slot)||!['common','uncommon','rare','relic','epic'].includes(body.rarity)||!Array.isArray(body.uids)||!body.uids.length||body.uids.length>inventoryCapacity(profile))return {error:'Invalid sale selection'};
 const ids=new Set(body.uids),indices=[];let total=0;
 for(let i=0;i<profile.inventory.length;i++){
  const row=profile.inventoryInstances[i],base=itemById(profile.inventory[i]);
  if(!ids.has(row?.uid)||base?.slot!==body.slot||!sellableInstance(profile,i))continue;
  const grade=profile.fusionByInstance?.[row.uid]?.shopTier??row.shopTier??base.tier;
  const item=base.slot==='weapon'?shopWeaponVariant(base,grade)||base:base;
  if(item.rarity!==body.rarity)continue;
  indices.push(i);total+=shopResalePrice(base,row,world.shopPrices);
 }
 if(indices.length!==ids.size||!Number.isSafeInteger(total))return {error:'Inventory changed; review the sale again'};
 const removed=removeInventoryInstances(profile,indices);
 earn(profile,total,world);return {notice:`Sold ${removed.length} items · +${total} coins`,sold:{count:removed.length,coins:profile.admin?0:total,uids:removed.map(row=>row.uid),remaining:profile.inventory.length,capacity:inventoryCapacity(profile)}};
}
function equip(profile,body){const item=itemById(body.itemId);if(!item||!profile.inventory.includes(item.id)||!EQUIPPABLE_SLOTS.includes(item.slot))return {error:'Item is not owned'};const index=Number.isInteger(body.inventoryIndex)?body.inventoryIndex:profile.inventory.indexOf(item.id);if(profile.inventory[index]!==item.id)return {error:'Inventory changed: choose the equipment again'};selectEquipmentInstance(profile,item.slot,index);return {notice:`Equipped ${item.name}`};}

function validPlatformTransform(position,radius,height){
  return Array.isArray(position)&&position.length===3&&position.every(Number.isFinite)&&
    Math.hypot(position[0],position[2])<=ARENA_RADIUS&&position[1]>=0&&position[1]<=60&&
    Number.isFinite(radius)&&radius>=.6&&radius<=16&&
    (height===undefined||(Number.isFinite(height)&&height>=.2&&height<=16));
}
function validOriginalPlatformKey(key){
  const match=/^(display|stair|pedestal):(platform-\d{2})(?::(\d{1,2}))?$/.exec(key);
  return !!match&&PLATFORMS.some(p=>p.id===match[2])&&
    (match[1]==='stair'?match[3]!==undefined&&+match[3]<=63:match[3]===undefined);
}

// Atomic, strictly owner-scoped bulk nameplate style update. In particular
// GM permission does NOT widen the target scope to other players' artworks.
export function applyMyArtworkLabelStyle(world,actor,body,now=Date.now()){
 const style=body?.style;
 if(!style||typeof style!=='object'||Array.isArray(style)||
    LABEL_STYLE_BATCH_FIELDS.some(key=>!Object.hasOwn(style,key)))
  return {error:'Provide all nameplate style fields'};
 const validated=validateAppearance(style);
 if(!validated)return {error:'Invalid nameplate colour, font size or bounds'};
 const patch=labelStyleOnly(validated);
 const owned=(world.customArtworks||[]).filter(record=>record.owner===actor.key);
 if(!owned.length)return {error:'You have not uploaded any artworks'};
 const updates=[];
 for(const record of owned){
  const layout=world.artworkLayout?.[record.id];
  if(!layout)continue;
  const next=validateAppearance({...layout.appearance,...patch},record);
  if(!next)return {error:'Invalid appearance for artwork '+record.id};
  updates.push({record,layout,appearance:next});
 }
 if(!updates.length)return {error:'No owned artwork layouts found'};
 for(const {layout,appearance} of updates){
  layout.appearance=appearance;
  layout.revision=(layout.revision||0)+1;
  layout.updatedAt=now;
 }
 world.revision=(world.revision||0)+1;
 return {notice:'Nameplate style saved to '+updates.length+' of your artworks',
  updatedCount:updates.length,appliedIds:updates.map(({record})=>record.id),
  revisions:Object.fromEntries(updates.map(({record,layout})=>[record.id,layout.revision]))};
}

export function setArtworkLayout(world,profile,body,now=Date.now(),actor=null){
  const ownerRecord=(world.customArtworks||[]).find(a=>a.id===body.platformId);
  const gm=!!profile.admin;
  if(!gm){
   if(!actor||!ownerRecord||ownerRecord.owner!==actor.key)return {error:'GM only or artwork owner'};
   const denied=requireFighter(actor)||requireAlive(profile,now);if(denied)return denied;
   if(body.layout?.platformRadius!==undefined)return {error:'GM only'};
  }
  const platform=artworkDefinitions(world).find(p=>p.id===body.platformId);if(!platform)return {error:'Unknown artwork'};
  const art=world.artworks[platform.id]??=( {availableAt:0,holder:null,throwEvent:null} );
  const isLockedExhibit=gm&&(world.customArtworks||[]).some(a=>a.id===platform.id&&isArtwork22(a));
  // Preserve ordinary players' held or airborne artworks; only the reported
  // stuck exhibit can be force-released by a GM layout save.
  if((art.holder||art.availableAt>now)&&!isLockedExhibit)return {error:'Wait until the artwork returns'};
  const current=world.artworkLayout?.[platform.id];if(body.expectedRevision!==(current?.revision||0)&&!isLockedExhibit)return {error:'Layout changed by another editor. Reload and retry.'};
  const layout=body.layout,vec=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);
  if(!layout||!vec(layout.position)||!vec(layout.rotation)||!vec(layout.scale))return {error:'Invalid transform'};
  if(Math.hypot(layout.position[0],layout.position[2])>ARTWORK_LAYOUT_BOUNDS.radius||layout.position[1]<ARTWORK_LAYOUT_BOUNDS.minY||layout.position[1]>ARTWORK_LAYOUT_BOUNDS.maxY||layout.scale.some(v=>v<.05||v>ARTWORK_MAX_SCALE)||layout.rotation.some(v=>Math.abs(v)>Math.PI*8))return {error:'Transform exceeds bounds'};
  if((world.customArtworks||[]).some(a=>a.id===platform.id&&a.bomb)&&layout.scale.some(v=>v<1))return {error:`Player artwork scale must remain within 1–${ARTWORK_MAX_SCALE}×, even in GM editor`};
  const priorPosition=current?.position||platform.position;
  if(insideArtworkNoPlacementZone(layout.position)&&(!priorPosition||distance2d(layout.position,priorPosition)>1e-6))return {error:ARTWORK_CENTRAL_ZONE_ERROR};
  const appearance=validateAppearance(layout.appearance||current?.appearance);if(!appearance)return {error:'Invalid appearance settings'};
  const original=PLATFORMS.some(p=>p.id===platform.id);
  const uploadedRecord=(world.customArtworks||[]).find(a=>a.id===platform.id);
  // GM can name both original gallery works and later uploads. Existing
  // untitled original layouts stay unchanged until the GM explicitly saves.
  const proposedTitle=layout.title===undefined?
   (current?.title??uploadedRecord?.title):String(layout.title).trim();
  if(proposedTitle!==undefined&&(!proposedTitle||proposedTitle.length>120))
   return {error:'Artwork name must be 1–120 characters'};
  const proposedAuthor=layout.author===undefined?(current?.author??uploadedRecord?.author??''):String(layout.author).trim();
  if(proposedAuthor.length>100)return {error:'Artist name must be at most 100 characters'};
  const proposedRadius=layout.platformRadius??current?.platformRadius;
  if(proposedRadius!==undefined&&proposedRadius!==null&&(!original||!Number.isFinite(proposedRadius)||proposedRadius<1.5||proposedRadius>14))
   return {error:'Platform radius must be 1.5–14, available for original artworks only'};
  world.artworkLayout??={};
  // Retain a bounded server-side undo snapshot for exact future recoveries.
  // The previous (pre-history) edit cannot be reconstructed retrospectively.
  if(current){
   world.artworkLayoutHistory??={};
   const history=world.artworkLayoutHistory[platform.id]??=[];
   history.push(clone(current));
   if(history.length>8)history.splice(0,history.length-8);
  }
  if(isLockedExhibit){
    Object.assign(art,{availableAt:0,holder:null,throwEvent:null});
    world.pendingArtworkFlights=(world.pendingArtworkFlights||[]).filter(f=>f.event?.platformId!==platform.id);
  }
  world.artworkLayout[platform.id]={position:[...layout.position],rotation:[...layout.rotation],scale:[...layout.scale],
   ...(original&&proposedRadius!=null?{platformRadius:proposedRadius}:{}),
   appearance,...(proposedTitle!==undefined?{title:proposedTitle}:{}),author:proposedAuthor,revision:(current?.revision||0)+1,updatedAt:now};
  if(uploadedRecord){uploadedRecord.title=proposedTitle;uploadedRecord.author=proposedAuthor;}
  world.revision++;
  return {notice:'ARTWORK DEFAULT SAVED · ALL PLAYERS',artworkLayout:clone(world.artworkLayout[platform.id])};
}

function fuse(world,profile,body,rng){return fuseTemple(world,profile,body,rng);}

function attack(world,profile,actor,body,context,now){
  // A release must clear server collision objects even while stunned, frozen,
  // or inside the previous hit-reaction recovery window.
  if(body.phase==='channel-stop'){
   profile.channelWeapon=null;profile.manaChannelPaid=false;profile.channelStartedAt=0;profile.chargeStartedAt=0;
   profile.lastChannelPulseAt=0;profile.lastBloomHealAt=0;delete profile.channelManaNextAt;
   delete profile.prismChannelStats;
   delete profile.tidalChannelStats;
   if(world.prismLocks)delete world.prismLocks[actor.key];
   if(world.tidalLocks)delete world.tidalLocks[actor.key];
   world.persistentAttacks=(world.persistentAttacks||[]).filter(
    fx=>!(fx.owner===actor.key&&fx.channel));
   return {channeling:false,channelStopped:{owner:actor.key,time:now}};
  }
  if(body.phase!=='channel-stop'&&(effectActive(profile,'freeze',now)||effectActive(profile,'paralysis',now)))
   return {error:'Paralysed: attacks disabled'};

  if(profile.hitReaction&&now-profile.hitReaction.time<profile.hitReaction.stunMs)return {error:'Recovering from hit'};
  if(isDelisted(world,profile.equipment.weapon||STARTER_LOADOUT.weapon))return {error:'Weapon is delisted'};
  const weapon=tunedEquipment(world,equippedItem(profile,itemById(profile.equipment.weapon)||itemById(STARTER_LOADOUT.weapon))),bonus=profile.fusion[weapon.id]?.bonus||0;
  if(weapon.id==='black-cat'&&(body.scoped!==true||body.aimMode==='shoulder')){
    profile.chargeStartedAt=0;
    return {error:'Black Cat sniper requires scope aim'};
  }
  if(weapon.id==='black-cat'){
    profile.chargeStartedAt=0;
    if(body.phase||Number(body.charge||0)!==0)return {error:'Black Cat supports scoped normal attacks only'};
  }
  const startWithPulse=body.phase==='channel'&&body.startChannelV089===true;
  if(body.phase==='channel-start'||startWithPulse){
    if(!isChannelStaff(weapon)||weapon.family==='ice')return {error:'This staff casts its ultimate on release'};
    // A staff is silent during a hold. Continuous magic only becomes legal
    // once the ORIGINAL charge request has reached the weapon's full time.
    if(!profile.chargeStartedAt||now-profile.chargeStartedAt<(weapon.chargeMs||1500))
      return {error:'Charge must reach 100% before channeling'};
    // An already-live start retry cannot reset its mana billing state.
    const alreadyLive=profile.channelWeapon===weapon.id&&isLiveStaffChannel(profile,now,world);
    if(!alreadyLive){
     if(startWithPulse){
      if(now-profile.lastAttackAt<channelInterval(weapon))return {error:'Weapon is recovering'};
      if(!normalDirection(body.direction))return {error:'Invalid attack direction'};
      if(!resolveCastOrigin(actor.position,body.origin,{strict:body.castPoseV081===true,legacyMuzzle:true}))return {error:'Attack position changed; aim again'};
     }
     refreshMana(profile,now,world);
     if(profile.mana<weaponManaQuote(world,weapon,profile.fusion?.[weapon.id]).initial)return {error:'Not enough mana'};
     profile.channelWeapon=weapon.id;profile.manaChannelPaid=false;
     profile.channelStartedAt=profile.chargeStartedAt;
     profile.lastChannelPulseAt=now;
     profile.lastBloomHealAt=weapon.family==='petal'?now:0;
    }
    if(!startWithPulse)return {channeling:true};
  }

  const channel=body.phase==='channel';
  if(channel&&(!isChannelStaff(weapon)||weapon.family==='ice'||profile.channelWeapon!==weapon.id||
     !profile.channelStartedAt||now-(profile.lastChannelPulseAt||profile.channelStartedAt)>(weapon.family==='ice'?8500:6000)))
    return {error:'Staff channel is not active'};
  if(body.phase==='charge'){
   if(profile.channelWeapon&&isLiveStaffChannel(profile,now,world))return {charging:true};
   refreshMana(profile,now,world);
   if(profile.mana+1e-6<weaponManaQuote(world,weapon,profile.fusion?.[weapon.id]).initial){
    profile.chargeStartedAt=0;return {error:'Not enough mana'};
   }
   profile.chargeStartedAt=now;return {charging:true};
  }
  if(now-profile.lastAttackAt<(channel?channelInterval(weapon):weapon.cooldown))return {error:'Weapon is recovering'};
  let direction=normalDirection(body.direction);
  if(!direction)return {error:'Invalid attack direction'};
  const castOrigin=resolveCastOrigin(actor.position,body.origin,{strict:body.castPoseV081===true,
   legacyMuzzle:weapon.firstPerson||weapon.id==='calico-cat'||isChannelStaff(weapon)||weapon.family==='saber'});
  if(!castOrigin)return {error:'Attack position changed; aim again'};
  const requestedCharge=clamp(Number(body.charge)||0,0,1),chargeMs=weapon.chargeMs||1500;
  const elapsedCharge=profile.chargeStartedAt?now-profile.chargeStartedAt:0;
  if(body.castPoseV081===true&&!channel&&weapon.id!=='black-cat'&&requestedCharge>=1&&
    (!profile.chargeStartedAt||elapsedCharge<chargeMs-120))return {error:'Charge not complete'};
  const charge=weapon.id==='black-cat'?0:channel?1:Math.min(requestedCharge,profile.chargeStartedAt?
   clamp((elapsedCharge+(body.castPoseV081===true&&requestedCharge>=1?120:0))/chargeMs,0,1):0);
  const stats=attackStats(weapon,charge),quality=weaponQuality(weapon,profile.fusion?.[weapon.id]);
  const enchants=weaponAffixTotals(weapon),sustained=channel?sustainedSpellBalance(weapon):null;
  // Retain quality, affixes, fusion bonuses and GM ratios; only replace the
  // primary sustained hit's authored base power. Normal/release casts stay intact.
  if(isBalancedStaff(weapon))stats.damage=staffBaseDamage(weapon,stats.ultimate,quality)*10/quality.damage;
  else if(sustained)stats.damage=sustained.hit*10;
  stats.damage=+(stats.damage*quality.damage*(1+enchants.damage/100)*
   (stats.ultimate?1+enchants.charge/100:1)).toFixed(3);
  // A held staff actually projects forward. Its visual spray and authoritative
  // collision must use exactly the same range; no 11m decorative overshoot.
  if(channel||(weapon.family==='ice'&&stats.ultimate))stats.range=Math.max(stats.range,weapon.id==='clam'?10:Math.min(18,weapon.range))*channelReachMultiplier(weapon);
  stats.range=+(stats.range*quality.range).toFixed(2);
  if(weapon.id==='black-cat'){
    stats.range=SNIPER_RANGE; // Exact scope ray.
  }
  // The narrow server collision tube must agree with the visible spray and
  // the original blue #59 rectangle. Non-channel charged AoEs stay intact.
  stats.radius=stats.ultimate?forwardCastRadius(weapon,quality,stats.radius,channel||(weapon.family==='ice'&&stats.ultimate)):normalCastRadius(weapon,quality,stats.radius);
   // Restrict ordinary whip contacts to the visible, narrow forward-moving lash.
   if(weapon.family==='whip'&&!weapon.exotic&&!stats.ultimate){stats.range=+(Math.min(stats.range,4.7+(Math.max(1,weapon.tier||1)-1)*1.5)/3).toFixed(3);stats.radius=.16;}
    if(weapon.family==='swatter'&&!weapon.exotic&&!stats.ultimate){stats.range=Math.min(stats.range,1.55+(Math.max(1,weapon.tier||1)-1)*.2);stats.radius=.18;}
    if(weapon.family==='saber'&&!stats.ultimate){
     stats.range=Math.min(stats.range,(4.7+(Math.max(1,weapon.tier||1)-1)*1.5)/3);
     stats.radius=Math.min(stats.radius,.16);
    }
   // Keep basic contact within each visible swing (+10px). Do not change
   // saber range or charged area ultimates.
   if(!stats.ultimate){
    const contact=normalMeleeFootprint(weapon);
    if(contact){stats.range=Math.min(stats.range,contact.range);stats.radius=Math.min(stats.radius,contact.radius);}
   }
  // Jellybrella's giant spinning wheel is an area hazard, not a .3m point.
  // Scale the original authoritative area and its warning with the doubled wheel.
  if(weapon.id==='jellybrella'&&stats.ultimate)stats.radius=Math.max(10,stats.radius*2);
   if(weapon.id==='goldfish'&&stats.ultimate)stats.radius=GOLDFISH_SWIM_RADIUS*quality.visual;
   scaleUltimateFootprint(stats,weapon,quality);
   // Keep the travelling school, server sweep collider and client VFX on
   // one identical 50%-shorter trajectory; do not shorten ordinary bubbles.
   if(weapon.id==='goldfish'&&stats.ultimate)stats.range=+(stats.range*GOLDFISH_TRAVEL_SCALE).toFixed(3);
   if(weapon.id==='goldfish'&&stats.ultimate)stats.radius=GOLDFISH_SCHOOL_RADIUS*quality.visual;
   if(weapon.id==='giraffe'&&stats.ultimate){
    // Preserve the explicitly doubled 56m boomerang reach: the generic
    // ultimate footprint shrink must not undo the item's charged range.
    stats.range=+(weapon.chargedRange*quality.range).toFixed(2);
    // Three times the previous ultimate power. The skinned, spinning rod
    // sweeps a 5.9m-per-quality collision radius while tumbling.
    stats.damage=+(stats.damage*3).toFixed(3);
    stats.radius=Math.max(stats.radius,5.9*quality.visual);
   }
  const tuning=equipmentTuning(world,weapon),tuningRatio=tuningDamageRatio(world,weapon,stats.ultimate);
  stats.damage*=tuningRatio;stats.range*=tuning.rangeScale??1;applySkillAreaScale(stats,weapon,tuning);
  const fusionCount=(profile.fusion?.[weapon.id]?.effects||[]).length;
  const quote=stats.ultimate?weaponManaQuote(world,weapon,profile.fusion?.[weapon.id]):null;
  const manaCost=quote?(channel&&profile.manaChannelPaid===true?quote.pulse:quote.initial):0;
  refreshMana(profile,now,world);
  if(manaCost>profile.mana+1e-6)return {error:'Not enough mana'};
  profile.mana=Math.max(0,profile.mana-manaCost);
  if(channel){profile.manaChannelPaid=true;profile.channelManaPulseCost=quote.pulse;profile.channelManaNextAt=now+channelInterval(weapon);}
  profile.lastAttackAt=now;if(channel)profile.lastChannelPulseAt=now;
  if(!channel)profile.chargeStartedAt=0;
  const hubCast=insideSafeZone(actor.position);
  const origin=castOrigin,combo=stats.ultimate?6:now-(profile.lastComboAt||0)<1200?((profile.combo||0)+1)%6:0;
  const attackPower=playerStats(world,profile,now).attack*(profile.wildAttackScale||1);
  stats.damage=+(stats.damage*attackPower*.1).toFixed(3);profile.combo=combo;profile.lastComboAt=now;
  const groundForSpell=(x,z,y)=>spellGroundHeight(world,x,z,y);
  // The goldfish ultimate is an actual travelling creature, not a splash at a distant ground marker.
  const prismChannel=channel&&weapon.family==='beam'&&!weapon.exotic;
  const tidalChannel=channel&&/^tide-[1-5]$/.test(weapon.id);
  const waveVortex=weapon.family==='wave'&&stats.ultimate;
  const area=stats.ultimate&&weapon.id!=='goldfish'&&!waveVortex?chargedArea(weapon,origin,direction,stats,groundForSpell,channel||(weapon.family==='ice'&&stats.ultimate)):null;
  const pellets=weapon.pattern==='scatter'?calicoPellets(direction,stats.ultimate,now):null;
  const fusionEchoes=[];
  const sniperMaterialBonus=(profile.fusion?.[weapon.id]?.sources||[]).filter(s=>s.id==='black-cat'&&!s.echo).reduce((sum,s)=>sum+sniperMaterialStat(itemById('black-cat'),stats.ultimate?'chargeDamage':'damage')*.3,0);
  const sniperMaterialRatio=1+sniperMaterialBonus/Math.max(1,Number(itemById(weapon.id)?.[stats.ultimate?'chargeDamage':'damage'])||1);
  // PvP's authored base balance already contains the weapon attack affix.
  // Apply the remaining character ATK exactly once, including levels,
  // headgear, outfit, legacy traits and current statuses.
  const attributeScale=attackPower/(1+enchants.attack/100);
  const damageField=stats.ultimate?'chargeDamage':'damage';
  // Compare only actual fused damage to the same-quality baseline.
  // Preserve the existing sniper-specific ratio, and add the remaining
  // material power without ever counting the sniper contribution twice.
  const record=profile.fusion?.[weapon.id];
  let materialRatio=sniperMaterialRatio;
  if(Number.isFinite(record?.templeStats?.[damageField])||Number.isFinite(record?.original?.stats?.[damageField])){
   const baseWeapon=equippedItem(profile,itemById(weapon.id),{shopTier:record.shopTier});
   const basePower=Math.max(.001,Number(baseWeapon[damageField])||1);
   materialRatio+=Math.max(0,(Number(weapon[damageField])||0)-basePower-sniperMaterialBonus)/basePower;
  }
  if(sustained||isBalancedStaff(weapon))stats.damage=+(stats.damage*materialRatio).toFixed(3);
  const pvpDamage=(sustained&&!isBalancedStaff(weapon)?sustained.hit*quality.damage*(1+(enchants.damage+enchants.attack)/100)*(1+enchants.charge/100):pvpShotDamage(weapon,stats,quality))*tuningRatio*materialRatio*attributeScale;
  const pvpCapScale=attributeScale*(1+(enchants.damage+enchants.attack)/100)*(stats.ultimate?1+enchants.charge/100:1);
  const shotgunPowerScale=attackPower*(1+enchants.damage/100)*(stats.ultimate?1+enchants.charge/100:1);
  const goldfishPowerScale=attackPower*materialRatio*(1+enchants.damage/100)*(1+enchants.charge/100);
  if(tidalChannel){
   // Three authenticated homing streams, each intentionally weaker than the
   // single-target prism; regular water taps still use their original ray.
   profile.tidalChannelStats={intervalMs:tuning.ultimateIntervalMs,range:stats.range,housePulse:{at:now,origin:[...origin],damage:stats.damage,bonus,tuningRatio},
    monsterDps:sustained?stats.damage*1000/TIDE_DAMAGE_TICK_MS:stats.damage*.30,pvpDps:sustained?pvpDamage*1000/TIDE_DAMAGE_TICK_MS:pvpDamage*.35,direction:[...direction]};
  }
  if(prismChannel){
   // Damage and direction are server-owned; each channel pulse renews
   // this source without restarting the current target's power ramp.
   profile.prismChannelStats={intervalMs:tuning.ultimateIntervalMs,range:stats.range,housePulse:{at:now,origin:[...origin],damage:stats.damage,bonus,tuningRatio},monsterDps:sustained?stats.damage*1000/PRISM_DAMAGE_TICK_MS:stats.damage,pvpDps:sustained?pvpDamage*1000/PRISM_DAMAGE_TICK_MS:pvpDamage,
    direction:[...direction]};
  }
  const returningGiraffe=weapon.id==='giraffe'&&stats.ultimate;
  const roamingFan=weapon.id==='fan'&&stats.ultimate;
  const swimmingFish=weapon.id==='goldfish'&&stats.ultimate;
  // Lift the whole creature above ground/water while retaining the muzzle
  // position for ordinary bubbles. Server collision and render share this.
  const goldfishOrigin=swimmingFish?[origin[0],origin[1]+2.0,origin[2]]:origin;
  const horizontalLength=Math.hypot(direction[0],direction[2])||1;
  const goldfishDirection=swimmingFish?[direction[0]/horizontalLength,0,direction[2]/horizontalLength]:direction;
  let persistentAttackId=null;
  if(returningGiraffe||roamingFan||swimmingFish||waveVortex){
    world.persistentAttacks??=[];
    const duration=waveVortex?VORTEX_FLIGHT_MS:swimmingFish?Math.round(GOLDFISH_SWIM_MS*quality.duration):returningGiraffe?2300:Math.round((1400+quality.tier*850)*quality.duration);
    const attackId=id();persistentAttackId=attackId;
    world.persistentAttacks.push({
      id:attackId,hubCast,kind:waveVortex?'vortex':swimmingFish?'goldfish':returningGiraffe?'giraffe':'fan',owner:actor.key,
      origin:[...goldfishOrigin],direction:[...goldfishDirection],launchDirection:[...goldfishDirection],range:stats.range,position:[...goldfishOrigin],travelled:0,hitTimes:{},
      damage:stats.damage+bonus*.1*tuningRatio,pvpDamage,pvpCapScale,goldfishPowerScale,gmTuning:tuning,damageRatio:tuningRatio,radius:stats.radius,tier:quality.tier, // already quality-adjusted and 60%-sized, exactly as the warning
      createdAt:now,lastAt:now,expiresAt:now+duration,channel:!!channel,
      outHits:[],backHits:[],fanHits:{},fishHits:[],fishConsumed:[]
    });
    if(world.persistentAttacks.length>32)world.persistentAttacks.splice(0,world.persistentAttacks.length-32);
  }
  const persistentOnly=returningGiraffe||roamingFan||swimmingFish||waveVortex||prismChannel||tidalChannel;
  // Attack requests only launch server-owned trajectories. Health, statuses,
  // and damage-number events are produced by tickPersistentAttacks when the
  // travelling VFX volume actually touches a target (never on key release).
  if(!persistentOnly){
    const duration=projectileFlightMs(weapon,stats.ultimate,stats.range);
    const iceGround=weapon.family==='ice'&&stats.ultimate&&area?.mode==='area';
    const fireStream=channel&&weapon.family==='fire'&&!weapon.exotic;
     // Native #73 is a sustained full-length flame, not a short moving orb.
     const visualLifetime=fireStream?Math.max(duration,weapon.cooldown+225):iceGround?ICE_ERUPTION_TRAVEL_MS+ICE_ERUPTION_VISIBLE_MS:channel?duration:visibleCollisionLifetimeMs(weapon,stats.ultimate);
    world.persistentAttacks??=[];
     if(fireStream)world.persistentAttacks=world.persistentAttacks.filter(fx=>!(fx.channel&&!fx.echo&&fx.owner===actor.key&&fx.weapon===weapon.id));
    world.persistentAttacks.push({
      id:id(),hubCast,kind:'projectile',owner:actor.key,weapon:weapon.id,
      origin:[...origin],direction:[...direction],range:stats.range,
      radius:stats.radius,area,damage:stats.damage+bonus*.1*tuningRatio*(weapon.id==='jellybrella'?.5:weapon.family==='fire'&&!weapon.exotic?1/3:1),pvpDamage,pvpCapScale,shotgunPowerScale,gmTuning:tuning,damageRatio:tuningRatio*materialRatio,charge,critChance:weapon.critChance,
      qualityDuration:quality.duration,qualityScale:quality.visual,tier:quality.tier,channel,iceGround,
      shoulderSpread:false,
      primaryHouse:weapon.id==='jellybrella'&&stats.ultimate?null:{damage:stats.damage,bonus,tuningRatio},
      flightMs:duration,hitTimes:{},pellets:pellets?.map(p=>({...p,radius:p.radius*quality.visual*(stats.ultimate?(tuning.radiusScale??1):1)}))||null,
      hits:[],pelletHits:{},areaResolved:false,
      createdAt:now,lastAt:now,expiresAt:now+Math.max(duration,visualLifetime)
    });
    if(world.persistentAttacks.length>40)world.persistentAttacks.splice(0,world.persistentAttacks.length-40);
  }
  if(stats.ultimate){
    const primaryFootprint=spellFootprint(weapon,origin,direction,stats,area,groundForSpell);
    for(const [fusionSlot,sourceId] of (profile.fusion?.[weapon.id]?.effects||[]).filter(id=>id!=='black-cat').slice(0,2).entries()){
      const source=tunedEquipment(world,itemById(sourceId));if(source?.slot!=='weapon')continue;
      const sourceQuality=weaponQuality(source),full=attackStats(source,1),echoTuning=equipmentTuning(world,source),echoRatio=tuningDamageRatio(world,source,true);
      if(isBalancedStaff(source))full.damage=staffBaseDamage(source,true,sourceQuality);
      full.damage*=echoRatio;
      // All borrowed skills terminate at the primary weapon's warned target.
      const anchor=fusionEchoAnchor(primaryFootprint,origin);
      const echoChannel=channel&&isChannelStaff(source);
      const native={...full,range:full.range*sourceQuality.range,
       radius:forwardCastRadius(source,sourceQuality,full.radius,echoChannel)};
      scaleUltimateFootprint(native,source,sourceQuality);applySkillAreaScale(native,source,echoTuning);
      const secondary={...native,range:source.id==='goldfish'?anchor.distance*GOLDFISH_TRAVEL_SCALE:anchor.distance};
      const echoArea=source.id==='goldfish'||source.family==='wave'?null:
       chargedArea(source,origin,direction,secondary,groundForSpell,echoChannel,true);
      if(echoArea?.mode==='area'&&echoArea.shape!=='ice-line'){
       const y=Math.max(0,groundForSpell(anchor.x,anchor.z,origin[1]));
       echoArea.center=[anchor.x,y+.12,anchor.z];
       echoArea.visualCenter=[anchor.x,y+.16,anchor.z];
       echoArea.travel=anchor.distance;echoArea.range=anchor.distance;
       // A round echo keeps its own source radius, even under a narrow beam.
       echoArea.radius=secondary.radius;
      }
      const exotic=source.family==='wave'?'vortex':source.id==='fan'?'fan':source.id==='giraffe'?'giraffe':source.id==='goldfish'?'goldfish':null;
      const flight=projectileFlightMs(source,true);
      const duration=exotic==='vortex'?VORTEX_FLIGHT_MS:exotic==='goldfish'?Math.round(GOLDFISH_SWIM_MS*sourceQuality.duration):
        exotic==='giraffe'?2300:exotic==='fan'?Math.round((1400+sourceQuality.tier*850)*sourceQuality.duration):
        source.family==='ice'?ICE_ERUPTION_TRAVEL_MS+ICE_ERUPTION_VISIBLE_MS:Math.max(flight,visibleCollisionLifetimeMs(source,true));
       const echoScale=weapon.id==='black-cat'?.08:.2;
       const echoId=id(),echoDamage=+(Math.min(full.damage*echoScale,weapon.id==='black-cat'?32:Infinity)*attackPower).toFixed(3);
       const echoPvP=+(Math.min(pvpShotDamage(source,full,sourceQuality)*echoRatio*echoScale,weapon.id==='black-cat'?3.5:Infinity)*attackPower).toFixed(3);
      const secondaryPellets=source.pattern==='scatter'?calicoPellets(direction,true,now):null;
      world.persistentAttacks.push({id:echoId,hubCast,kind:exotic||'projectile',echo:true,fusionSlot,channel:echoChannel,owner:actor.key,weapon:source.id,
        origin:[...origin],direction:[...direction],launchDirection:[...direction],position:[...origin],travelled:0,range:secondary.range,radius:secondary.radius,area:echoArea,parentFootprint:primaryFootprint,
        damage:echoDamage,pvpDamage:echoPvP,pvpCapScale:attackPower,goldfishPowerScale:attackPower,gmTuning:echoTuning,damageRatio:echoRatio,charge:1,qualityDuration:sourceQuality.duration*echoScale,
        tier:sourceQuality.tier,flightMs:flight,iceGround:source.family==='ice',hitTimes:{},hits:[],pelletHits:{},areaResolved:false,
        pellets:secondaryPellets?.map(v=>({...v,radius:v.radius*sourceQuality.visual*.5*(echoTuning.radiusScale??1)}))||null,
        outHits:[],backHits:[],fanHits:{},fishHits:[],fishConsumed:[],
        createdAt:now,lastAt:now,expiresAt:now+duration});
      fusionEchoes.push({id:echoId,persistentAttackId:echoId,owner:actor.key,fusionSlot,origin:[...origin],direction:[...direction],
        weapon:source.id,family:source.family,color:source.color,charge:1,ultimate:true,channel:echoChannel,
        range:secondary.range,radius:secondary.radius,area:echoArea,parentFootprint:primaryFootprint,qualityTier:sourceQuality.tier,
        qualityScale:sourceQuality.visual*.5,skillRadiusScale:echoTuning.radiusScale??1,qualityDuration:sourceQuality.duration,
        pellets:secondaryPellets?.map(v=>v.direction)||null,
        fusionEcho:true,echoPower:echoScale,time:now});
    }
    if(world.persistentAttacks.length>44)world.persistentAttacks.splice(0,world.persistentAttacks.length-44);
  }
  const hit=null,hits=[],monsterHit=null,monsterHits=[];
  const {structureHit,structureDestroyed,structureHits,structureDestroyedEvents}=hubCast?{structureHit:null,structureDestroyed:null,structureHits:[],structureDestroyedEvents:[]}:immediateStructureDamage(world,weapon,stats,area,origin,direction,charge,bonus,tuningRatio,now,'nonhouse');
  if(body.previewInputV089===true&&typeof body.requestId==='string')for(const event of [...structureHits,...structureDestroyedEvents])event.inputId=body.requestId.slice(0,100);
 return {...(startWithPulse?{channeling:true}:{}),structureHit,structureDestroyed,structureHits,structureDestroyedEvents,attackEvent:{id:id(),...(body.previewInputV089===true&&typeof body.requestId==='string'?{inputId:body.requestId.slice(0,100)}:{}),persistentAttackId,owner:actor.key,origin:goldfishOrigin,direction:goldfishDirection,aimPoint:weapon.firstPerson?origin.map((v,i)=>v+direction[i]*stats.range):null,impactPoint:monsterHit?.position||(hit?.target?(()=>{const p=(context.actors||[]).find(a=>a.key===hit.target)?.position;return p?[p[0],p[1]+1,p[2]]:null;})():null),weapon:weapon.id,family:weapon.family,color:weapon.color,charge,combo,area,
    aimMode:weapon.id==='black-cat'?'scope':null,
    piercing:false,qualityTier:quality.tier,qualityScale:quality.visual,skillRadiusScale:stats.ultimate?(tuning.radiusScale??1):1,qualityDuration:quality.duration,channel,pellets:pellets?.map(p=>p.direction)||null,fusionEffects:weapon.id==='black-cat'?[]:(profile.fusion[weapon.id]?.effects||[]).filter(id=>id!=='black-cat'),fusionEchoes,flightMs:projectileFlightMs(weapon,stats.ultimate,stats.range),...stats,manaCost,time:now},hit,hits,monsterHit,monsterHits:monsterHits.map(x=>x.result)};
}

function applyMonsterImpactReaction(world,player,target,skill,now){
 if(!player||insideSafeZone(target.position)||artworkWorkDamageRatio(world,player,now)===0||(player.admin&&player.gmInvincible!==false)||(player.spawnProtectedUntil||0)>now||player.hp<=0)return;
  if(skill?.motion==='freeze'){
   // Apply an authoritative 80% movement slow for precisely two seconds.
   // Never use the full immobilising "freeze" status for this ability.
   player.effects??={};
   player.effects.slow={owner:'monster',power:.8,until:now+2000,next:now+1000};
   return;
  }
  if(skill?.motion!=='stomp')return;
 if(!player.hitReaction||player.hitReaction.time!==now)player.hitReaction={id:id(),time:now,stunMs:100,vector:[0,0,0]};
 const origin=skill.aim;
 let dx=target.position[0]-origin[0],dz=target.position[2]-origin[2];
 if(Math.hypot(dx,dz)<.01){dx=skill.aim[0]-skill.origin[0];dz=skill.aim[2]-skill.origin[2];}
 const length=Math.hypot(dx,dz)||1;
 player.effects??={};
 player.effects.stun={owner:'monster',power:0,until:now+1000,next:now+1000};
 Object.assign(player.hitReaction,{motion:skill.motion,stunMs:800,
  knockbackDistance:2.2,knockbackDurationMs:undefined,
  vector:[dx/length,.08,dz/length]});
}
// Membership is attached to the exact authoritative combat snapshot, not serialized.
const combatTeams=new WeakMap();
export function artworkWorkProtected(profile,now=Date.now()){return (profile?.artworkWork?.until||0)>now;}
// Artwork work is a lease for editing/upload validation only. The personal
// focus setting is the sole optional exhibition combat protection.
export function artworkWorkDamageRatio(world,profile,now=Date.now()){return profile?.focusMode===true?0:1;}
export function setCombatTeams(world,teams){combatTeams.set(world,teams);}
export function sameCombatTeam(world,a,b){if(!a||!b||a===b)return false;const teams=combatTeams.get(world),team=teams?.get(a);return !!team&&team===teams.get(b);}
// Status damage carries the original server-owned BOSS level even after the
// caster dies or is recalled. Older in-flight statuses can resolve the live
// author by ID; player PvP and non-BOSS monster attacks keep their old rules.
function attackingBossLevel(world,profile,drawnSource,storedLevel=0){
 if(storedLevel>0)return storedLevel;
 if(profile?.bossCasterLevel>0)return profile.bossCasterLevel;
 if(drawnSource?.boss===true)return Math.max(1,drawnSource.level||1);
 if(typeof drawnSource==='string'&&drawnSource.startsWith('paper:')){
  const m=world.monsters?.find(v=>v.id===drawnSource.slice(6)&&v.boss===true);
  if(m)return Math.max(1,m.level||1);
 }
 return 0;
}
// Independently recognize a drawn wild source on direct casts, queued
// contacts and late status ticks. Native Art Master and owned guardians
// retain their existing combat rules. The server, never clients, sets this.
function attackingWildLevel(world,profile,drawnSource,storedLevel=0){
 if(storedLevel>0)return storedLevel;
 if(profile?.wildCasterLevel>0)return profile.wildCasterLevel;
 if(hostilePaper(drawnSource))return Math.max(1,drawnSource.level||1);
 if(typeof drawnSource==='string'&&drawnSource.startsWith('paper:')){
  const m=world.monsters?.find(v=>v.id===drawnSource.slice(6)&&hostilePaper(v));
  if(m)return Math.max(1,m.level||1);
 }
 return 0;
}
const PLAYER_ATTACK_DAMAGE_CAUSES=new Set(['pvp','prism','tide','vortex','boomerang','goldfish','tornado']);
export function damagePlayer(world,sourceProfile,targetActor,amount,now,cause,dropPosition,kind='normal',hitPosition=null,forceKill=false,shotgunPellet=false,fixedDamage=false,guardHit=!!sourceProfile?.guard,drawnSource=null,drawnOwner=null,drawnName=null,drawnBossLevel=0,drawnWildLevel=0){
   if(insideSafeZone(targetActor.position)||sourceProfile?.focusMode===true||focusGuardSource(world,sourceProfile,drawnOwner)||sameCombatTeam(world,sourceProfile?.key,targetActor.key))return {target:targetActor.key,damage:0,defeated:false,immune:true};
  // Explicit last-line guard: the goldfish school cannot damage its caster,
  // even if an actor is represented by both an id and a player key.
  if(kind==='giant-goldfish'&&(sourceProfile?.key===targetActor.key||sourceProfile===world.profiles?.[targetActor.key]))
    return {target:targetActor.key,damage:0,defeated:false,immune:true};
  const target=world.profiles[targetActor.key];if(!target||target.hp<=0||target.deadUntil>now)return null;
   const workRatio=artworkWorkDamageRatio(world,target,now);
   if(workRatio===0||(target.spawnProtectedUntil||0)>now)return {target:targetActor.key,damage:0,defeated:false,immune:true};
  const stats=refreshStats(world,target,now);if(target.admin&&target.gmInvincible!==false){target.hp=target.maxHp;return {target:targetActor.key,damage:0,defeated:false,immune:true};}
  const reduction=0;
  // The frying pan's self-damage is exactly 15 HP, not armour/shield
  // adjusted; it remains a genuine self-inflicted hazard even for the GM.
  let damage=amount<=0?0:fixedDamage?Math.max(0,+Number(amount).toFixed(1)):
    Math.max(cause==='artwork'||cause==='art-bomb'?0:1,+((amount)*(forceKill?1:1-reduction)*(forceKill?1:stats.defense)*(1+(effectActive(target,'soaked',now)?.power||0))).toFixed(1));
  if(forceKill)damage=Math.max(damage,target.hp); // A verified sniper headshot ignores armour and shields.
  if(shotgunPellet){const scale=typeof shotgunPellet==='object'?shotgunPellet.scale:typeof shotgunPellet==='number'?shotgunPellet:1;damage=+(Math.min(20,damage)*scale).toFixed(1);} // Per pellet after armour; shields still absorb.
   // Only the additional player-level ATK bonus is restricted in mismatched
   // PvP. Existing powerful weapons, verified headshots, art-value damage
   // and creature damage keep their authored behavior. No extra tick work.
   if(!forceKill&&!guardHit&&sourceProfile&&sourceProfile.ambientNpc!==true&&
      sourceProfile.level>target.level&&PLAYER_ATTACK_DAMAGE_CAUSES.has(cause)){
    const previousDamage=+(damage*levelAttributeScale(sourceProfile.level)/playerAttackLevelScale(sourceProfile.level)).toFixed(1);
    damage=Math.min(damage,Math.max(previousDamage,Math.floor(target.maxHp*.65*10)/10));
   }
   if(workRatio!==1)damage=+(damage*workRatio).toFixed(3);
   const bossLevel=attackingBossLevel(world,sourceProfile,drawnSource,drawnBossLevel);
   if(bossLevel)damage=balancedBossDamage(target,damage,now,bossLevel);
   else {
    const wildLevel=attackingWildLevel(world,sourceProfile,drawnSource,drawnWildLevel);
    if(wildLevel)damage=balancedWildDamage(target,damage,now,wildLevel);
   }
   if(target.shield&&!forceKill&&!fixedDamage){const absorbed=Math.min(Math.max(0,target.shield.hp),damage);if(absorbed>0){target.shield.hp=Math.max(0,target.shield.hp-absorbed);target.shield.lastHit=now;target.shield.lastAbsorbed=+absorbed.toFixed(2);target.shield.hitId=id();recordTempleDamage(world,{amount:absorbed,kind:'shield',position:hitPosition||[targetActor.position[0],targetActor.position[1]+1.3,targetActor.position[2]],owner:sourceProfile?.key,target:targetActor.key,guardHit},now);}damage-=absorbed;}
  const hpLost=Math.min(target.hp,damage);target.hp=Math.max(0,target.hp-hpLost);if(hpLost>0){const from=dropPosition||targetActor.position,dx=targetActor.position[0]-from[0],dz=targetActor.position[2]-from[2],length=Math.hypot(dx,dz)||1;target.hitReaction={id:id(),time:now,stunMs:100,vector:[dx/length,0,dz/length]};}
  // Persist only a bounded retaliation target on synthetic profiles. Do not
  // scan the shared damage journal or change real-player damage/defeat rules.
  if(target.ambientNpc===true&&hpLost>0&&sourceProfile?.key&&sourceProfile.key!==target.key)
   target.ambientAggro={key:sourceProfile.key,until:now+18000};
  recordTempleDamage(world,{amount:damage,kind,position:hitPosition||[targetActor.position[0],targetActor.position[1]+1,targetActor.position[2]],owner:sourceProfile?.key,target:targetActor.key,guardHit},now);
  if(target.hp>0)return {target:targetActor.key,damage,defeated:false};
  if(target.ambientNpc!==true&&sourceProfile?.ambientNpc!==true)countWantedDeath(target,sourceProfile);
  // Attribute the fatal hit, not the internal Paper model or its creator.
  // Resolve only on defeat; late status ticks retain the name at cast time.
  const paperKey=typeof drawnSource==='string'?drawnSource:sourceProfile?.key;
  const drawnId=paperKey?.startsWith?.('paper:')?paperKey.slice(6):null;
  const namedDrawing=drawnSource?.paperBrain?drawnSource:drawnId?
    world.monsters?.find(m=>m.id===drawnId&&m.paperBrain)||
    (drawnOwner&&world.profiles[drawnOwner]?.guardStorage?.find(m=>m.id===drawnId)):null;
  const killerName=paperName(drawnName)||paperName(namedDrawing?.name)||
    (cause==='monster'?'Art Master':sourceProfile?.name||(cause==='collector'?'COLLECTOR':'ENVIRONMENT'));
  target.deadUntil=now+5_000;target.lastKilledBy={key:sourceProfile?.key||null,name:killerName,time:now};
  world.killEvents??=[];world.killEvents.push({id:id(),time:now,killerKey:sourceProfile?.key||null,killerName:target.lastKilledBy.name,victimKey:target.key,victimName:target.name||targetActor.name||'PLAYER',cause});if(world.killEvents.length>24)world.killEvents.splice(0,world.killEvents.length-24);
  releasePlayerWorldState(world,targetActor.key,now);if(sourceProfile&&sourceProfile.key!==target.key&&sourceProfile.ambientNpc!==true&&target.ambientNpc!==true)awardPlayerKillXp(world,sourceProfile,60,now,guardHit);const lost=target.ambientNpc===true?0:Math.floor(target.wallet*ECONOMY.deathCoinFraction);target.wallet-=lost;
  if(lost>0)world.groundDrops.push({id:id(),kind:'coin',amount:lost,position:[...dropPosition],owner:targetActor.key,ownerLockedUntil:now+2_000,createdAt:now,expiresAt:now+ECONOMY.groundDropLifetimeMs});
  if(target.ambientNpc!==true)drawnKillReward(world,drawnSource||sourceProfile?.key,target.level,60,now,drawnOwner);
  return {target:targetActor.key,damage,defeated:true,lostCoins:lost,cause};
}

function monsterHit(world,profile,actor,body,now,rng){
  const monster=world.monster;if(!monster.active)return {error:'No monster is active'};if(distance2d(actor.position,monster.position)>20)return {error:'Move closer to the monster'};
  if(isDelisted(world,profile.equipment.weapon||STARTER_LOADOUT.weapon))return {error:'Weapon is delisted'};const weapon=itemById(profile.equipment.weapon)||itemById(STARTER_LOADOUT.weapon);if(now-profile.lastAttackAt<weapon.cooldown)return {error:'Weapon is recovering'};profile.lastAttackAt=now;const result=damageMonster(world,profile,weapon.damage+(profile.fusion[weapon.id]?.bonus||0),now,rng);return result.defeated?{notice:'Monster defeated · loot dropped',monsterHit:result}:{notice:`${Math.ceil(monster.hp)} HP remaining`,monsterHit:result};
}

function build(world,profile,actor,body,now,rng,actors){
  const kind=String(body.kind||''),cost=ECONOMY.buildCosts[kind];if(!cost)return {error:'Unknown structure'};if(kind!=='house'&&world.structures.length>=80)return {error:'Temple build limit reached'};
  if(kind!=='house'&&world.structures.filter(entry=>entry.owner===actor.key).length>=12)return {error:'Personal build limit reached'};
  const stuff=kind==='house'||kind==='cube';
  if(stuff&&(body.surface!=null||!Number.isFinite(body.rotation??0)))return {error:'Invalid build options'};
  const seeded=body.stuff===true&&kind==='house';
  if(seeded&&body.seed!==undefined&&!validHouseSeed(body.seed))return {error:'Invalid house seed'};
  const seed=seeded?(body.seed??Math.floor(rng()*1000000000)):undefined;
  const position=stuff&&insideArena(body.position)?body.position.map(n=>+n.toFixed(2)):body.position;
  if(seeded&&insideArena(position)&&position[1]===0)position[1]=houseBuildY(world,position[0],position[2]);
  if(stuff?!canPlaceStuff(world,actor.position,position,kind,actors,seed,body.rotation??0):!validBuildPosition(world,actor,position))return {error:'Invalid build position'};
  if(!spend(profile,cost,world))return {error:'Not enough coins'};const structure={id:id(),kind,surface:typeof body.surface==='string'?body.surface:null,...(stuff&&body.stuff===true?{stuff:true,variant:0,...(seeded?{seed}:{})}:{variant:Math.floor(rng()*4)}),position:position.map(n=>+n.toFixed(2)),rotation:+(Number(body.rotation)||0).toFixed(3),owner:actor.key,hp:kind==='house'?220:kind==='tree'?90:140,maxHp:kind==='house'?220:kind==='tree'?90:140,createdAt:now};world.structures.push(structure);
  return {notice:`Built ${kind}`,structure};
}
function destroy(world,profile,actor,body,now){if(insideSafeZone(actor.position))return {error:'Combat is disabled in the central WRITE zone'};const structure=world.structures.find(entry=>entry.id===body.structureId);if(!structure)return {error:'Structure is gone'};if(structure.house?.bookstore)return {error:'Bookstore is protected'};if(distance2d(actor.position,structure.position)>12)return {error:'Move closer to the structure'};if(isDelisted(world,profile.equipment.weapon||STARTER_LOADOUT.weapon))return {error:'Weapon is delisted'};const weapon=itemById(profile.equipment.weapon)||itemById(STARTER_LOADOUT.weapon);if(now-profile.lastAttackAt<weapon.cooldown)return {error:'Weapon is recovering'};profile.lastAttackAt=now;const damage=Math.max(8,(equippedItem(profile,weapon).damage+(profile.fusion[weapon.id]?.bonus||0))*playerStats(world,profile,now).attack);structure.maxHp??=structure.kind==='house'?220:structure.kind==='tree'?90:140;const limited=setStructureHealth(world,structure,Math.max(0,structure.hp-damage),actor.key,now);const structureHit={id:id(),structureId:structure.id,kind:structure.kind,position:[...structure.position],hp:structure.hp,maxHp:structure.maxHp,damage:limited??damage,time:now};let structureDestroyed=null;if(structure.hp<=0){structureDestroyed=structureEvent(structure,now,world);retireStructure(world,structure);}return {notice:structureDestroyed?'Structure destroyed':`${Math.ceil(structure.hp)} structure HP`,structureDestroyed,structureHit,attackEvent:{id:id(),owner:actor.key,origin:actor.position,direction:normalDirection(body.direction)||[0,0,-1],weapon:weapon.id,time:now}};}

// Structures are stored in build order. Only recompute elevated bases at a
// support change, bottom first. No parent IDs, physics bodies or frame tick.
function settleHomes(world){
 if(buildingPreviewCopies.has(world))return;
 for(const s of world.structures||[]){
  if(!seededHouse(s)||!s.position[1]||s.hp<=0)continue;
  const [x,y,z]=s.position,next=houseBuildY(world,x,z,s);
  if(next!==y)s.position=[x,next,z];
 }
}
// Ambient construction pays for demolition, not for hits on humans. Two
// confirmed houses buy one collapse; never stockpile more than one collapse.
// At the existing 60-house ceiling, one NPC-owned house can be replaced,
// preserving churn without eating the original city or a real player's house.
export const NPC_MAX_STANDING_HOUSES=60;
const ambientHouseOwner=key=>typeof key==='string'&&key.startsWith('ambient-npc:');
// Drawn creatures (wild, BOSS and guardians) use reserved paper: combat owners.
// They may still damage living targets and non-house props, never houses or signs.
const playerHouseAttack=key=>!key?.startsWith?.('paper:');
export const npcMayRaid=world=>(world.ambientNpcs?.houseBuildCredit||0)>=2;
export function recordNpcHouseBuilt(world){
 const room=world.ambientNpcs;if(room)room.houseBuildCredit=Math.min(2,(room.houseBuildCredit||0)+1);
}
function expediteNpcReplacement(world,now){
 const room=world.ambientNpcs;if(room&&Number.isFinite(now))room.nextBuildAt=Math.min(room.nextBuildAt??now+2500,now+2500);
}
export function npcHouseHp(world,previous,proposed,source,owner=null,now=undefined){
 if(previous<=0||proposed>0)return proposed;
 const room=world.ambientNpcs,owned=ambientHouseOwner(owner);
 if(!ambientHouseOwner(source)){if(room&&owned)room.houseAtCap=false;expediteNpcReplacement(world,now);return proposed;}
 if(!room)return Math.min(1,previous);
 const credit=room.houseBuildCredit||0;
 if(credit>=2){room.houseBuildCredit=credit-2;if(owned)room.houseAtCap=false;expediteNpcReplacement(world,now);return proposed;}
 // The one cap-replacement permit is granted by the already-existing builder
 // count, then consumed on a collapse (or invalidated by any owner removal).
 // No additional house scans on attacks, including repeated hits at 1 HP.
 if(owned&&room.houseAtCap){room.houseAtCap=false;expediteNpcReplacement(world,now);return proposed;}
 // The NPC can visibly damage a house but can't deliver a destructive
 // last hit without credit. Real players can always finish it.
 return Math.min(1,previous);
}
function setStructureHealth(world,s,hp,source=null,now=undefined){
 const old=s.hp,next=s.kind==='house'?npcHouseHp(world,old,hp,source,s.owner,now):hp;s.hp=next;
 if(next>0&&s.stuff&&s.kind==='house'&&cityDamageTier(old,s.maxHp)!==cityDamageTier(next,s.maxHp))settleHomes(world);
 return next!==hp?Math.max(0,old-next):null;
}
// Retired shells are scenery. They have no HP, owner slot, collider or tick.
function retireStructure(world,s){
 if(s.kind==='house'&&ambientHouseOwner(s.owner)&&world.ambientNpcs)world.ambientNpcs.houseAtCap=false;
 world.structures.splice(world.structures.indexOf(s),1);
 if(world.wallPaint?.[s.id]){
  // Combat snapshots share an immutable archive. Copy only its outer map
  // when a painted structure permanently leaves the world.
  world.wallPaint={...world.wallPaint};
  delete world.wallPaint[s.id];
  world.wallPaintRevision=(world.wallPaintRevision||0)+1;
 }
 if(s.kind==='house')settleHomes(world);
 if(!s.stuff||s.kind!=='house'||s.hp>0)return;
 recordRuin(world,s);
}
function removeStructure(world,profile,actor,body,now){
  const structure=(world.structures||[]).find(s=>s.id===body.structureId);
  if(!structure)return {error:'Structure is gone'};
  if(structure.house?.bookstore&&(!profile.admin||!actor.admin))return {error:'GM only'};
  if(structure.owner!==actor.key&&!profile.admin)return {error:'Only the creator or GM can remove this structure'};
  retireStructure(world,structure);
  return {notice:'Structure removed',structureDestroyed:structureEvent(structure,now,world)};
}

function plant(world,profile,actor,body,now){const text=String(body.text||'').trim();if((!text&&!body.media)||text.length>500)return {error:'Plant message must contain 1–500 characters'};if(distance2d(actor.position,[0,0,0])>SAFE_ZONE.radius+3)return {error:'Write beside the central plant'};const parent=typeof body.parentId==='string'?world.plants.find(entry=>entry.id===body.parentId):null;if(body.parentId&&!parent)return {error:'Parent plant no longer exists'};const seed=hashString(`${profile.key}:${now}`),angle=(seed%628)/100,radius=parent ? .7 : Math.min(5,Math.max(1.4,distance2d(body.position,[0,0,0]))),base=parent?.position||body.position||actor.position,position=parent?[clamp(base[0]+Math.cos(angle)*radius,-5,5),0,clamp(base[2]+Math.sin(angle)*radius,-5,5)]:[clamp(Number(base?.[0])||0,-5,5),0,clamp(Number(base?.[2])||0,-5,5)];const entry={id:id(),author:profile.name,text,media:body.media||null,position,parentId:parent?.id||null,createdAt:now};world.plants.push(entry);if(Array.isArray(profile.writeJourney?.landing)){profile.lastWriteLanding=[...profile.writeJourney.landing];profile.lastWriteLandingAt=now;}profile.writeJourney=null;if(world.plants.length>500)world.plants.shift();return {notice:parent?'Reply branch planted':'Message planted',plant:entry};}

export function releasePlayerWorldState(world,playerKey,now=Date.now()){
  let changed=false;if(world.profiles?.[playerKey]?.artworkWork){delete world.profiles[playerKey].artworkWork;changed=true;}if(world.profiles?.[playerKey]?.writeJourney){world.profiles[playerKey].writeJourney=null;changed=true;}for(const art of Object.values(world.artworks||{}))if(art.holder===playerKey){art.holder=null;art.throwEvent=null;art.availableAt=now+ARTWORK_RESPAWN_MS;changed=true;}return changed;
}

function awardPlayerKillXp(world,profile,amount,now,guardHit){
 addXp(world,profile,amount,now);
 if(guardHit||profile.ambientNpc)return;
 for(const m of world.monsters||[]){
  if(m.active&&m.hp>0&&m.paperBrain?.owner===profile.key)awardGuardXp(world,m,amount,now);
 }
}

export function addXp(world,profile,amount,now){
  const prior=profile.level,oldHp=profile.hp;
  profile.xp=(profile.xp||0)+amount;let needed=levelXpRequired(profile.level);
  while(profile.xp>=needed){profile.xp-=needed;profile.level++;needed=levelXpRequired(profile.level);}
  if(profile.level!==prior){refreshStats(world,profile,now);if(oldHp>0)profile.hp=Math.min(profile.maxHp,oldHp+12*(profile.level-prior));}
}

export function canPlaceArtworkAt(world,actorPosition,position){
  // Unlike buildings, movable artworks can stand near art display discs.
  if(!insideArena(position,-2)||insideSafeZone(position)||distance2d(actorPosition,position)>12)return false;
  return true;
}

export function canBuildAt(world,actorPosition,position){
  if(!insideArena(position,-3)||insideSafeZone(position)||distance2d(actorPosition,position)>12)return false;
  // The removed black pond no longer reserves a build-exclusion area.
  if(PLAYER_SPAWNS.some(spawn=>distance2d(position,spawn)<5.5))return false;
  if(PLATFORMS.some(platform=>distance2d(position,platform.position)<Math.max(platform.size[0],platform.size[2])*.5+3.2))return false;
  if((world.structures||[]).some(structure=>distance2d(position,structure.position)<(structure.kind==='house'?5.5:structure.kind==='tree'?2.4:3.5)))return false;
  return true;
}

// A building site is a rotated rectangle, not the old street/stand buffer.
// Only test the saved exhibit anchors. Empty platforms carry no reservation.
function houseSiteFree(world,p,seed,rotation){
 const plan=validHouseSeed(seed)?stuffPlan(seed):null;
 const w=(plan?.width??5)/2,d=(plan?.depth??4)/2;
 const c=Math.cos(rotation),s=Math.sin(rotation);
 function overlaps(x,z,r){
  const dx=x-p[0],dz=z-p[2];
  if(Math.abs(dx)>w+d+r||Math.abs(dz)>w+d+r)return false;
  const u=Math.max(0,Math.abs(dx*c-dz*s)-w),v=Math.max(0,Math.abs(dx*s+dz*c)-d);
  return u*u+v*v<r*r;
 }
 if(overlaps(SAFE_ZONE.x,SAFE_ZONE.z,SAFE_ZONE.radius))return false;
 function occupied(a){
  if(world.removedArtworkIds?.includes(a.id))return false;
  const layout=world.artworkLayout?.[a.id],q=layout?.position||a.artPosition||a.position;
  if(!q)return false;
  const scale=layout?.scale,aspect=a.width>0&&a.height>0?a.width/a.height:1;
  // Normalized models and player artwork are 3 m at unit scale. Reserve
  // their ground projection even when the artwork is mounted above eye level.
  const r=1.5*Math.max((scale?.[0]??1)*aspect,scale?.[2]??1);
  return overlaps(q[0],q[2],r);
 }
 for(const a of PLATFORMS)if(occupied(a))return false;
 for(const a of world.customArtworks||[])if(occupied(a))return false;
 return true;
}
export function canPlaceBookstore(world,origin,p,actors,rotation,existing){
 if(!canPlaceStuff(world,origin,p,'house',actors,BOOKSTORE_SEED,rotation)||p[1]!==0)return false;
 const plan=stuffPlan(BOOKSTORE_SEED),radius=plan.radius;
 const distance=Math.hypot(p[0],p[2]);
 if(distance<SAFE_ZONE.radius+radius+1||!insideArena(p,-radius)||cityBlocked(p[0],p[2],0,world.cityDamage,radius))return false;
 for(const s of world.structures||[])if(s!==existing&&distance2d(s.position,p)<radius+structureRadius(s))return false;
 for(const a of actors||[])if(a.role!=='spectator'&&a.position&&distance2d(a.position,p)<radius+.35)return false;
 return distance2d(origin,p)>=radius+.35;
}
export function canPlaceStuff(world,origin,p,kind,actors,seed,rotation=0){
 if(kind==='house'){
  if(!insideArena(p)||p[1]<0||distance2d(origin,p)>12||!Number.isFinite(rotation))return false;
  if(p[1]>0&&(!validHouseSeed(seed)||p[1]+stuffPlan(seed).height>64||
     p[1]!==houseBuildY(world,p[0],p[2])))return false;
  return houseSiteFree(world,p,seed,+rotation.toFixed(3));
 }
 if(kind!=='cube'||!canBuildAt(world,origin,p)||p[1]!==0)return false;
 const r=1.7;
 if(Math.hypot(p[0],p[2])<SAFE_ZONE.radius+r||Math.hypot(p[0],p[2])>ARENA_RADIUS-r||
    distance2d(origin,p)<r+.35||cityBlocked(p[0],p[2],0,world.cityDamage,r+.35))return false;
 for(const s of world.structures||[])if(distance2d(s.position,p)<r+structureRadius(s))return false;
 for(const a of actors||[])if(a.role!=='spectator'&&a.position&&distance2d(a.position,p)<r+.35)return false;
 for(const a of world.customArtworks||[]){
  const q=world.artworkLayout?.[a.id]?.position||a.position;
  if(q&&q[1]<6&&distance2d(q,p)<r+1)return false;
 }
 return true;
}
function validBuildPosition(world,actor,position){return canBuildAt(world,actor.position,position);}

// Authoritative quality-scaled HP/s while flower-crown's authenticated sustained cast
// is active. No free HP from ordinary attacks, inactive/expired channels,
// repeated network packets, or from visuals and client-side clocks.
export function tickBloomChannelHeal(profile,now,world){
 const base=itemById(profile?.channelWeapon),item=base&&tunedEquipment(world,equippedItem(profile,base));
 if(!item||item.family!=='petal'||!isChannelStaff(item)||
    profile.equipment?.weapon!==item.id||
    !profile.channelStartedAt||now-(profile.lastChannelPulseAt||0)>Math.max(2100,item.cooldown*2+200)||
    profile.hp<=0||profile.deadUntil>now)return 0;
 const since=Number(profile.lastBloomHealAt)||now;
 const pulses=Math.max(0,Math.floor((now-since)/1000));
 if(!pulses)return 0;
 profile.lastBloomHealAt=since+pulses*1000;
 const restored=Math.min(pulses*bloomHealRate(world,item),Math.max(0,profile.maxHp-profile.hp));
 profile.hp+=restored;
 return restored;
}

/**
 * Swept, server-authoritative artwork impacts. A flight's visible event.time
 * is identical to this simulation epoch. Every 45ms segment is checked
 * before applying HP, knockback, city damage, shake and destroyed events.
 * Each distinct target is affected only once per physical throw.
 */
export function tickArtworkFlights(world,actors=[],now=Date.now(),rng=Math.random){
 const flights=world.pendingArtworkFlights||[];
 if(!flights.length)return false;
 let changed=false;
 world.pendingArtworkVisualEvents??=[];
 for(const flight of [...flights]){
  const {event,landing}=flight,elapsed=Math.max(0,(now-event.time)/1000);
  const until=Math.min(landing.time,elapsed);
  const from=Math.min(until,Math.max(0,((flight.lastAt||event.time)-event.time)/1000));
  const owner=world.profiles?.[event.owner]||null,bomb=!!event.bomb;
  // Old in-flight records receive one server roll, not a different roll
  // for every target; all new throws already carry their verified value.
  if(!Number.isFinite(event.saleValue))event.saleValue=collectorOffer(rng(),0);
  const damage=artBombDamage(event.saleValue);
  const hubProtected=flight.hubCast||actors.some(a=>a.key===event.owner&&insideSafeZone(a.position));
  const size=Math.max(1,Math.min(3,Number(flight.bombSize)||1));
  // A sphere fitted to the thrown art meets real upright player/monster
  // capsules. Never use the previous generous 2.5m centre-to-centre
  // proximity sphere, which displayed HP damage before visible contact.
  const artRadius=.65+size*.20;
  const tracked=(field,key)=>flight[field]?.includes(key);
  const mark=(field,key)=>{flight[field]??=[];flight[field].push(key);};
  const hitPlayer=(target)=>{
   if(tracked('hitActors',target.key)||target.key===event.owner||sameCombatTeam(world,event.owner,target.key)||
      target.role!=='fighter'||artworkWorkDamageRatio(world,world.profiles[target.key],now)===0||insideSafeZone(target.position))return;
   const hit=damagePlayer(world,owner,target,damage,now,bomb?'art-bomb':'artwork',
    event.origin,'art-explosion',[target.position[0],target.position[1]+1,target.position[2]]);
   mark('hitActors',target.key);if(hit)changed=true;
  };
  const hitMonster=(mob)=>{
   if(!mob?.active||tracked('hitMonsters',mob.id))return;
   const hit=damageMonster(world,owner,damage,now,rng,'artwork',mob);
   mark('hitMonsters',mob.id);if(hit)changed=true;
  };
  const hitStructure=(structure)=>{
   if(structure.house?.bookstore||structure.owner==='temple'||tracked('hitStructures',structure.id))return;
   mark('hitStructures',structure.id);
   structure.maxHp??=structure.kind==='house'?220:structure.kind==='tree'?90:140;
   const limited=setStructureHealth(world,structure,Math.max(0,structure.hp-damage),event.owner,now);
   const hit={id:id(),structureId:structure.id,kind:structure.kind,
    position:[...structure.position],hp:structure.hp,maxHp:structure.maxHp,damage:limited??damage,time:now};
   world.pendingArtworkVisualEvents.push({kind:'structure-hit',event:hit});changed=true;
   if(structure.hp<=0){const destroyed=structureEvent(structure,now,world);
    world.pendingArtworkVisualEvents.push({kind:'structure-destroyed',event:destroyed});
    retireStructure(world,structure);}
  };
  const hitCity=(lot,point)=>{
   if(tracked('hitCity',lot.id)||(world.cityDamage?.[lot.id]?.hp??CITY_MAX_HP)<=0)return;
   mark('hitCity',lot.id);
   const result=damageCityLot(world,lot,'masonry',damage,now,point,event.owner);
   if(!result)return;
   world.pendingArtworkVisualEvents.push({kind:'structure-hit',event:result.event});
   if(result.destroyed)world.pendingArtworkVisualEvents.push({kind:'structure-destroyed',event:result.destroyed});
   changed=true;
  };
  const harmless=flight.focusHarmless||hubProtected||owner?.focusMode===true;
  // Preselect fixed artwork colliders once per swept interval, not per
  // sample; scenery is never destroyed by the collision.
  const a=artworkPosition(event,from),b=artworkPosition(event,until);
  const nearSegment=(p,r)=>p&&p[0]+r>=Math.min(a[0],b[0])&&p[0]-r<=Math.max(a[0],b[0])&&
   p[2]+r>=Math.min(a[2],b[2])&&p[2]-r<=Math.max(a[2],b[2]);
  const broad=ARTWORK_BLAST_RADIUS+artRadius;
  const playerCandidates=actors.filter(v=>nearSegment(v.position,broad+1.02));
  const mobCandidates=[world.monster,...(world.monsters||[])].filter(v=>v?.active&&nearSegment(v.position,broad+Math.max(1,Number(v.bodyRadius)||ENEMY_RADIUS)));
  const structureCandidates=(world.structures||[]).filter(v=>nearSegment(v.position,broad+structureRadius(v)));
  const artBounds=artworkDefinitions(world).flatMap(def=>{
   const state=world.artworks?.[def.id],layout=world.artworkLayout?.[def.id];
   if(def.id===event.platformId||!state||state.holder||state.availableAt>now)return [];
   const pos=layout?.position||def.artPosition,scale=layout?.scale||[1,1,1];
   const rx=Math.max(.4,.8*Math.abs(scale[0]||1)),rz=Math.max(.4,.8*Math.abs(scale[2]||1)),ry=Math.max(.4,.8*Math.abs(scale[1]||1));
   if(pos[0]+rx+artRadius<Math.min(a[0],b[0])||pos[0]-rx-artRadius>Math.max(a[0],b[0])||
      pos[2]+rz+artRadius<Math.min(a[2],b[2])||pos[2]-rz-artRadius>Math.max(a[2],b[2]))return [];
   return [{pos,rx,ry,rz}];
  });
  const check=(p,blast=false,detectOnly=false)=>{
   if(harmless&&!detectOnly)return false;
   const point=Array.isArray(p)?p:[...p];
   for(const target of playerCandidates){
    if(tracked('hitActors',target.key)||target.key===event.owner||sameCombatTeam(world,event.owner,target.key)||target.role!=='fighter'||!world.profiles[target.key]||world.profiles[target.key].hp<=0||artworkWorkDamageRatio(world,world.profiles[target.key],now)===0||insideSafeZone(target.position))continue;
    const centre=[target.position[0],target.position[1]+1,target.position[2]];
    const horizontal=Math.max(0,Math.hypot(point[0]-target.position[0],
      point[2]-target.position[2])-1.02);
    const vertical=Math.max(0,target.position[1]-point[1],
      point[1]-(target.position[1]+2.35));
    const touching=blast?artworkBlastHits(point,centre):
     Math.hypot(horizontal,vertical)<=artRadius;
    if(touching){if(detectOnly)return true;hitPlayer(target);}
   }
   for(const mob of mobCandidates){
    if(!mob?.active||drawingSanctuaryStaging(mob)||guardFocusProtected(world,mob)||tracked('hitMonsters',mob.id))continue;
    const centre=[mob.position[0],mob.position[1]+1.25,mob.position[2]];
    const monsterRadius=Math.max(.5,Number(mob.bodyRadius)||ENEMY_RADIUS);
    const monsterHeight=Math.max(1,Number(mob.bodyHeight)||ENEMY_HEIGHT);
    const horizontal=Math.max(0,Math.hypot(point[0]-mob.position[0],
      point[2]-mob.position[2])-monsterRadius);
    const vertical=Math.max(0,mob.position[1]-point[1],
      point[1]-(mob.position[1]+monsterHeight));
    const touching=blast?artworkBlastHits(point,centre):
     Math.hypot(horizontal,vertical)<=artRadius;
    if(touching){if(detectOnly)return true;hitMonster(mob);}
   }
   for(const structure of structureCandidates){
    if(tracked('hitStructures',structure.id)||(!detectOnly&&(structure.house?.bookstore||structure.owner==='temple')))continue;
    const vertical=point[1]>=structure.position[1]-artRadius&&
     point[1]<=structure.position[1]+structureHeight(structure)+artRadius;
    const touching=blast?artworkBlastHits(point,structure.position,ARTWORK_BLAST_RADIUS,structureRadius(structure)):
     vertical&&Math.hypot(point[0]-structure.position[0],point[2]-structure.position[2])<=
       structureRadius(structure)+artRadius;
    if(touching){if(detectOnly)return true;hitStructure(structure);}
   }
   const lots=blast?CITY_LOTS:cityCollisionCandidates(point[0],point[2],artRadius);
   for(const lot of lots){
    if(tracked('hitCity',lot.id)||(world.cityDamage?.[lot.id]?.hp??CITY_MAX_HP)<=0)continue;
    const hp=world.cityDamage?.[lot.id]?.hp??CITY_MAX_HP,roof=cityRoofHeightAtHp(lot,hp);
    const [u,v]=cityLocal(lot,point[0],point[2]);
    const touching=blast?artworkBlastHits(point,
      [lot.x,Math.min(1.5,lot.height/3),lot.z],ARTWORK_BLAST_RADIUS,Math.max(lot.width,lot.depth)*.5):
      Math.abs(u)<=lot.width*.5+artRadius&&Math.abs(v)<=lot.depth*.5+artRadius&&
      point[1]>=-artRadius&&point[1]<=roof+artRadius;
    if(touching){if(detectOnly)return true;hitCity(lot,[point[0],Math.max(.1,Math.min(roof,point[1])),point[2]]);}
   }
   if(detectOnly&&!blast)for(const {pos,rx,ry,rz} of artBounds){
    if(Math.hypot(Math.max(0,Math.abs(point[0]-pos[0])-rx),Math.max(0,Math.abs(point[1]-pos[1])-ry),Math.max(0,Math.abs(point[2]-pos[2])-rz))<=artRadius)return true;
   }
   return false;
  };
  // Stop on the earliest swept contact, refining the short contact interval
  // rather than dealing damage at every point along the rest of the arc.
  let impact=null;
  if(until>from){
   const steps=Math.max(1,Math.ceil((until-from)/.0125));
   for(let i=0;i<=steps;i++){
    const t=from+(until-from)*i/steps,point=artworkPosition(event,t);
    if(!check(point,false,true))continue;
    let lo=from+(until-from)*Math.max(0,i-1)/steps,hi=t;
    for(let j=0;j<8;j++){const mid=(lo+hi)/2;if(check(artworkPosition(event,mid),false,true))hi=mid;else lo=mid;}
    impact={time:hi,position:artworkPosition(event,hi)};break;
   }
  }
  if(!impact&&elapsed>=landing.time)impact=landing;
  if(impact){
   // Direct hit plus one existing radial blast; no hits beyond this point.
   check(impact.position);check(impact.position,true);
   const receipt={id:event.id,platformId:event.platformId,owner:event.owner,launchTime:event.time,time:event.time+impact.time*1000,resolvedAt:now,position:[...impact.position],saleValue:event.saleValue};
   const art=world.artworks?.[event.platformId];
   if(art&&event.id&&art.throwEvent?.id===event.id)art.throwEvent={...event,impact:receipt};
   if(event.id&&event.platformId)world.pendingArtworkVisualEvents.push({kind:'artwork-impact',event:receipt});
   flights.splice(flights.indexOf(flight),1);changed=true;
  }else{
   flight.lastAt=event.time+until*1000;
   changed=true; // persist collision progress and per-target de-duplication
  }
 }
 return changed;
}

// Include active paper casters only as sources, never player targets or accounts.
function spellSources(world,actors,now){
 const pack=world.monsters;
 if(!pack?.at(-1)?.gmTest)return actors;
 let sources;
 for(let i=pack.length-1;i>=0&&pack[i].gmTest;i--){
  const m=pack[i],b=m.paperBrain;
  if(!m.active||!b?.lockStats||now>=b.until||guardFocusProtected(world,m))continue;
  const p=paperProfile(m,now);
  p.equipment.weapon=p.channelWeapon=b.channel;
  p.lastChannelPulseAt=b.until-1500;
  p[b.channel.startsWith('tide-')?'tidalChannelStats':'prismChannelStats']=b.lockStats;
  (sources??=actors.slice()).push({role:'fighter',key:p.key,position:m.position,paperCaster:p});
 }
 return sources||actors;
}
export function advanceCombatContacts(world,actors,now=Date.now(),rng=Math.random){
 let changed=tickPersistentAttacks(world,actors,now,rng);
 const sources=spellSources(world,actors,now);
 changed=tickPrismChannels(world,actors,now,rng,sources)||changed;
 changed=tickTidalChannels(world,actors,now,rng,sources)||changed;
 return changed;
}
export function tickWorld(world,{now=Date.now(),rng=Math.random,activeFighters=0,actors=[],alreadyMigrated=false,emitPaperAttack=null,collectorCommentCount=null,maskScrollDrops=false}={}){
  // Apply damage strictly when the server-observed artwork touches a collider.
  const artworkChanged=tickArtworkFlights(world,actors,now,rng);
  if(!alreadyMigrated)migrateWorld(world,now);
  // The same authoritative damage/death/shield pipeline used by combat
  // processes Collector bullets. Fixed 50 HP ignores armour and shields,
  // but respects respawn protection and GM invincibility.
  let changed=tickCollectors(world,actors,now,rng,(actor,from,damage)=>
   damagePlayer(world,null,actor,damage,now,'collector',from,'collector-shot',
    [actor.position[0],actor.position[1]+1.15,actor.position[2]],false,false,true),
   collectorCommentCount
  )||artworkChanged;
  const liveKeys=new Set(actors.map(a=>a.key));
  for(const profile of Object.values(world.profiles||{})){
   if(liveKeys.has(profile.key))changed=refreshMana(profile,now,world)||changed;
   if(profile.channelWeapon&&(!liveKeys.has(profile.key)||!isLiveStaffChannel(profile,now,world)||(profile.manaChannelPaid===true&&now>=(profile.channelManaNextAt??0)&&profile.mana+1e-6<(profile.channelManaPulseCost??2)))){
    // Clear orphaned continuous-cast state before validating later movement.
    profile.channelWeapon=null;profile.channelStartedAt=0;profile.manaChannelPaid=false;profile.chargeStartedAt=0;
    profile.lastChannelPulseAt=0;profile.lastBloomHealAt=0;delete profile.channelManaNextAt;
    delete profile.prismChannelStats;
    delete profile.tidalChannelStats;
    if(world.prismLocks?.[profile.key])delete world.prismLocks[profile.key];
    if(world.tidalLocks?.[profile.key])delete world.tidalLocks[profile.key];
    world.persistentAttacks=(world.persistentAttacks||[]).filter(fx=>
     !(fx.owner===profile.key&&fx.channel));
    changed=true;
   }
   if(profile.manaChannelPaid!==false)changed=tickBloomChannelHeal(profile,now,world)>0||changed;
  }
  changed=advanceCombatContacts(world,actors,now,rng)||changed;
  if(world.channelContactLocks)for(const [key,expiry] of Object.entries(world.channelContactLocks))
   if(expiry<now-2000)delete world.channelContactLocks[key];
  const hubSource=owner=>actors.some(a=>a.key===owner&&insideSafeZone(a.position));
   if(world.monster?.active)changed=tickStatus(world.monster,now,(owner,amount,guardHit,drawnOwner,drawnName,drawnBossLevel,drawnWildLevel)=>{if(!hubSource(owner))damageMonster(world,world.profiles[owner],amount,now,rng,'normal',world.monster,null,guardHit,owner,drawnOwner,drawnBossLevel,drawnWildLevel);})||changed;
  for(const mob of world.monsters||[])if(mob?.active&&!guardFocusProtected(world,mob))changed=tickStatus(mob,now,(owner,amount,guardHit,drawnOwner,drawnName,drawnBossLevel,drawnWildLevel)=>{if(!hubSource(owner))damageMonster(world,world.profiles[owner],amount,now,rng,'status',mob,null,guardHit,owner,drawnOwner,drawnBossLevel,drawnWildLevel);})||changed;
  for(const target of actors){const p=world.profiles[target.key];if(p&&artworkWorkDamageRatio(world,p,now)>0&&!(p.admin&&p.gmInvincible!==false)&&(p.spawnProtectedUntil||0)<=now&&p.hp>0)changed=tickStatus(p,now,(owner,amount,guardHit,drawnOwner,drawnName,drawnBossLevel,drawnWildLevel)=>{if(!hubSource(owner))damagePlayer(world,world.profiles[owner],target,Math.min(amount,2),now,
    (owner==='monster'||world.monster?.id===owner||(world.monsters||[]).some(m=>m.id===owner))?'monster':'status',target.position,'normal',null,false,false,false,guardHit,owner,drawnOwner,drawnName,drawnBossLevel,drawnWildLevel);})||changed;}
  if(world.groundDrops.some(drop=>!(drop.expiresAt>now)))world.groundDrops=world.groundDrops.filter(drop=>drop.expiresAt>now);if(world.groundDrops.length>ECONOMY.maxGroundDrops)world.groundDrops.splice(0,world.groundDrops.length-ECONOMY.maxGroundDrops);
  if(activeFighters>0){changed=replenishHearts(world,now)||changed;changed=spawnMonsterPack(world,now,rng)||changed;changed=tickWildDrawingSpawns(world,now,rng,actors)||changed;}
  if(activeFighters>0&&now>=world.nextGroundDropAt&&world.groundDrops.length<ECONOMY.maxGroundDrops){const point=GROUND_DROP_POINTS[Math.floor(rng()*GROUND_DROP_POINTS.length)],rolled=groundDropRoll(rng,world.delistedShopItems,world.relistedShopItems,maskScrollDrops);world.groundDrops.push({id:id(),...rolled,position:[...point],createdAt:now,expiresAt:now+ECONOMY.groundDropLifetimeMs});world.nextGroundDropAt=now+ECONOMY.groundSpawnMinMs+rng()*(ECONOMY.groundSpawnMaxMs-ECONOMY.groundSpawnMinMs);world.activity.itemsSpawned++;changed=true;}
  if(activeFighters>0&&!world.monster.active&&now>=world.monster.nextSpawnAt){const spawn=MONSTER_SPAWNS[Math.floor(rng()*MONSTER_SPAWNS.length)],variant=['warden','drowned','signal'][Math.floor(rng()*3)],maxHp={warden:420,drowned:520,signal:360}[variant];world.monster={active:true,id:id(),variant,position:[...spawn],hp:maxHp,maxHp,generation:(world.monster.generation||0)+1,spawnedAt:now,nextAttackAt:now+2_000,nextSpawnAt:now+ECONOMY.monsterIntervalMs};changed=true;}
  // Only equipped guards enter the existing target list. Never register them as players.
  let guards,guardGroups;
  for(let i=(world.monsters?.length||0)-1;i>=0&&world.monsters[i]?.gmTest;i--){
   const m=world.monsters[i],owner=m.paperBrain?.owner;
   if(!m.active||!owner)continue;
   // Also group the sanctuary guards: peaceful following needs separation
   // too. One bounded group per owner; no all-monsters pairwise search.
   const group=(guardGroups??=new Map()).get(owner);
   if(group)group.unshift(m);else guardGroups.set(owner,[m]);
   if(!guardFocusProtected(world,m)&&!insideArtSanctuary(m.position))(guards??=[]).push({key:m.id,position:m.position,mob:m});
  }
  if(world.monster.active){const monster=world.monster;monster.model=ISLAND_ENEMIES.includes(monster.model)?monster.model:ISLAND_ENEMIES[(monster.generation||0)%ISLAND_ENEMIES.length];if(insideArtSanctuary(monster.position)){monster.position=[...MONSTER_SPAWNS[(monster.generation||0)%MONSTER_SPAWNS.length]];monster.skills=[];}monster.attackStyles=true;monster.level??=1+(monster.generation||0)%12;monster.damage=12+monster.level*2;monster.bodyHeight=ENEMY_HEIGHT;monster.bodyRadius=ENEMY_RADIUS;monster.position[1]=0;const fighters=actors.filter(a=>a.role==='fighter'&&world.profiles[a.key]?.hp>0&&world.profiles[a.key]?.focusMode!==true&&!insideArtSanctuary(a.position));monster.lastPosition=[...monster.position];advanceIslandEnemy(monster,guards?fighters.concat(guards):fighters,now,{disabled:!!monster.panBlastFlight||!!monster.whipPull||!!monster.vortexSpin&&now<monster.vortexSpin.time+VORTEX_SPIN_MS||!!effectActive(monster,'stun',now)||!!effectActive(monster,'root',now)||!!effectActive(monster,'freeze',now),silenced:!!effectActive(monster,'paralysis',now),slow:effectActive(monster,'root',now)?1:effectActive(monster,'slow',now)?.power||0,move:(target,distance)=>{
 const confused=effectActive(monster,'confuse',now);
 if(confused){
  const angle=(now/210+(monster.generation||0)*2.4)%(Math.PI*2);
  return moveMonster(world,monster,[monster.position[0]+Math.cos(angle)*8,monster.position[1],monster.position[2]+Math.sin(angle)*8],distance);
 }
 return moveMonster(world,monster,target,distance);
},hit:(target,amount,skill)=>{
       if(target.mob)return damageMonster(world,null,amount*(1-(effectActive(monster,'weak',now)?.power||0)),now,rng,'monster',target.mob);
       const result=damagePlayer(world,null,target,skill?.motion==='venom'?5:amount*(1-(effectActive(monster,'weak',now)?.power||0)),now,'monster',target.position,'normal',null,false,false,skill?.motion==='venom');applyMonsterImpactReaction(world,world.profiles[target.key],target,skill,now);return result;}});if(!monster.panBlastFlight&&!monster.whipPull&&!monster.vortexSpin&&effectActive(monster,'confuse',now)){
 const angle=(now/217+(monster.generation||0)*1.73)%(Math.PI*2);
 moveMonster(world,monster,[monster.position[0]+Math.cos(angle)*8,monster.position[1],monster.position[2]+Math.sin(angle)*8],.21);
}else if(!monster.panBlastFlight&&!monster.whipPull&&!monster.vortexSpin&&!effectActive(monster,'root',now)&&!effectActive(monster,'freeze',now)&&
 !monster.aggroTarget&&!fighters.some(a=>distance2d(a.position,monster.position)<18))
 patrolMonster(monster,now,rng,(target,distance)=>moveMonster(world,monster,target,distance));
 advancePanBlastMonster(monster,now);advanceWhipPullMonster(world,monster,now);advanceVortexMonster(world,monster,now);changed=true;}
  if(activeFighters>0){
   // Larger catalogues can no longer force all-monster sweeps for every
   // stride. Build once for the existing simulation pass, update each
   // moved peer, and discard it before another action or tick.
   const spacingIndex=(world.monsters?.length||0)>=32&&wildSpawns(world).length?createMonsterSpatialIndex(world,m=>m===world.monster||!m.paperBrain?.owner&&(!m.gmTest||m.wildSpawnId)):null;
   if(spacingIndex)wildSpacingIndexes.set(world,spacingIndex);
   try{for(const mob of world.monsters||[]){
    if(!mob?.active)continue;
    const ownerKey=mob.paperBrain?.owner,peers=ownerKey&&guardGroups?.get(ownerKey);
    const formationSlot=peers?.length>1?peers.indexOf(mob):null;
    const inside=insideArtSanctuary(mob.position);
    if(drawingSanctuaryStaging(mob)){drawingSanctuaryExit(world,mob,now);spacingIndex?.update(mob);changed=true;continue;}
    if(!ownerKey&&inside){if(mob.wildSpawnId){const site=wildSpawnSite(world,mob.paper,rng);if(!site){mob.moving=false;continue;}mob.position=site;mob.patrolTarget=null;}else if(mob.gmTest){mob.moving=false;continue;}else mob.position=[...MONSTER_SPAWNS[(mob.slot||0)%MONSTER_SPAWNS.length]];}
    mob.bodyHeight=ENEMY_HEIGHT*(mob.paper?.sy??1);mob.bodyRadius=ENEMY_RADIUS*(mob.paper?.sx??1);
    // A companion can follow its owner in WRITE, but neither can start combat there.
    const leader=ownerKey&&actors.find(a=>a.key===ownerKey&&a.role==='fighter'&&world.profiles[a.key]?.hp>0);
    const focusGuard=guardFocusProtected(world,mob);
    const locked=ownerKey&&mob.paperBrain.commandMode==='attack'&&mob.paperBrain.commandLockedTarget;
    const peaceful=ownerKey&&(focusGuard||inside||!leader||(!locked&&insideArtSanctuary(leader.position)));
    const fighters=peaceful?null:actors.filter(a=>a.role==='fighter'&&world.profiles[a.key]?.hp>0&&!world.profiles[a.key].focusMode&&!insideArtSanctuary(a.position));
    if(peaceful){
     const brain=mob.paperBrain;
     // Also covers old saves already in Focus when the new rules deploy.
     if(focusGuard&&(brain.started||brain.channel||brain.combatTarget||brain.commandMode==='attack'||mob.skills.length||mob.aggroTarget||mob.effects||mob.panBlastFlight||mob.whipPull||mob.tidePush||mob.vortexSpin)){
      if(pacifyFocusGuard(world,mob,now))emitPaperAttack?.({owner:'paper:'+mob.id,time:now,stop:true});
     }
     brain.rival=brain.assist=null;
     mob.skills.length=0;
     if(brain.channel)brain.until=now;
     if(!leader&&mob.paperBrain.commandMode==='attack'){
      if(clearGuardEngagement(world,mob,now))emitPaperAttack?.({owner:'paper:'+mob.id,time:now,stop:true});
     }
    }
    mob.lastPosition=[...mob.position];
    if(mob.paperBrain?.channel&&now>=mob.paperBrain.until){
     const owner='paper:'+mob.id;
     emitPaperAttack?.({owner,time:now,stop:true});
     mob.paperBrain.channel=null;delete mob.paperBrain.lockStats;
     if(world.prismLocks)delete world.prismLocks[owner];
     if(world.tidalLocks)delete world.tidalLocks[owner];
    }
    if(guards&&!ownerKey)for(const guard of guards)if(guard.mob.active)fighters.push(guard);
    const targets=peaceful?[]:ownerKey?guardTargets(world,mob,leader,fighters,now,emitPaperAttack):mob.wildSpawnId?
      fighters.filter(a=>a.key===mob.aggroTarget||distance2d(a.position,mob.position)<18):fighters;
    if(ownerKey&&(targets.length||mob.skills.length||mob.paperBrain.until>now)){
     mob.paperBrain.lastCombat=now;mob.paperBrain.restUntil=now+5500;mob.paperBrain.walkUntil=0;
    }
    // A locked assault is tethered to its opponent, not its retreating owner.
    const combatLeader=!peaceful&&locked&&targets.length?null:leader;
    advanceIslandEnemy(mob,targets,now,{leader:combatLeader,gap:ownerKey?guardGap(mob):0,formationSlot,cast:mob.paperBrain?(target,weapon)=>paperCastBatch(world,mob,target,weapon,now,actors,rng,emitPaperAttack):null,disabled:!!mob.panBlastFlight||!!mob.whipPull||!!mob.vortexSpin&&now<mob.vortexSpin.time+(mob.vortexSpin.durationMs??VORTEX_SPIN_MS)||!!effectActive(mob,'stun',now)||!!effectActive(mob,'root',now)||!!effectActive(mob,'freeze',now),silenced:!!effectActive(mob,'paralysis',now),slow:effectActive(mob,'root',now)?1:effectActive(mob,'slow',now)?.power||0,
     move:(target,distance)=>{
       const confused=effectActive(mob,'confuse',now);
       if(confused){
        const angle=(now/210+(mob.generation||0)*2.4+(mob.id?.length||0)+(formationSlot||0)*2*Math.PI/3)%(Math.PI*2);
        return moveMonster(world,mob,[mob.position[0]+Math.cos(angle)*8,mob.position[1],mob.position[2]+Math.sin(angle)*8],distance,peers);
       }
       if(combatLeader){
        const d=distance2d(combatLeader.position,mob.position),gap=mob.paperBrain.assist?1.5:guardGap(mob);
        // Orbit around the creator when a direct chase would cross their feet.
        if(target!==combatLeader.position&&d>=gap-.1&&d<gap+distance){
         const x=mob.position[0]-combatLeader.position[0],z=mob.position[2]-combatLeader.position[2];
         const dx=target[0]-mob.position[0],dz=target[2]-mob.position[2];
         if(x*dx+z*dz<0){
          const side=x*dz-z*dx<0?-1:1;
          target=[mob.position[0]-side*z,mob.position[1],mob.position[2]+side*x];
         }
        }
       }
       return moveMonster(world,mob,target,distance,peers);
      },hit:(target,amount,skill)=>{
       if(target.mob)return damageMonster(world,ownerKey?world.profiles[ownerKey]:null,amount*(1-(effectActive(mob,'weak',now)?.power||0)),now,rng,'monster',target.mob,null,!!ownerKey,mob);
       const result=damagePlayer(world,null,target,skill?.motion==='venom'?5*drawingAttackScale(mob):amount*(1-(effectActive(mob,'weak',now)?.power||0)),now,'monster',mob.position,'normal',null,false,false,skill?.motion==='venom',!!ownerKey,mob);applyMonsterImpactReaction(world,world.profiles[target.key],target,skill,now);return result;}});
    if(!mob.panBlastFlight&&!mob.whipPull&&!mob.vortexSpin&&effectActive(mob,'confuse',now)){
 const angle=(now/217+(mob.slot||formationSlot||0)*1.73)%(Math.PI*2);
 moveMonster(world,mob,[mob.position[0]+Math.cos(angle)*8,mob.position[1],mob.position[2]+Math.sin(angle)*8],.21,peers);
}else if(!mob.panBlastFlight&&!mob.whipPull&&!mob.vortexSpin&&!effectActive(mob,'root',now)&&!effectActive(mob,'freeze',now)&&
 !ownerKey&&!mob.aggroTarget&&!(mob.paperBrain&&mob.moving)&&!fighters.some(a=>distance2d(a.position,mob.position)<18))
 patrolMonster(mob,now,rng,(target,distance)=>moveMonster(world,mob,target,distance),mob.wildSpawnId?target=>keepWildSpacing(world,mob,target,11):undefined);
    if(mob.paper&&mob.position[1])groundDrawing(world,mob);
    advancePanBlastMonster(mob,now);advanceWhipPullMonster(world,mob,now);advanceVortexMonster(world,mob,now);spacingIndex?.update(mob);changed=true;
   }}finally{if(spacingIndex)wildSpacingIndexes.delete(world);}
  }
  for(const profile of Object.values(world.profiles))if(profile.hp<=0&&profile.deadUntil<=now){
   const seat=actors.find(actor=>actor.key===profile.key)?.seat;
   reviveProfile(profile,now,seat);changed=true;
  }
  if(changed)world.revision=(world.revision||0)+1;return changed;
}

// Server-authoritative tall hit volumes cover the fully scaled avatar, not
// the original 1.575m model. Old/current positions bridge 2Hz interpolation.
function rayCylinderDistance(origin,direction,range,position,radius,height){
 const dx=origin[0]-position[0],dz=origin[2]-position[2];
 const a=direction[0]**2+direction[2]**2;
 let enter=0,exit=range;
 const c=dx*dx+dz*dz-radius*radius;
 if(a>1e-8){
  const b=2*(dx*direction[0]+dz*direction[2]),disc=b*b-4*a*c;
  if(disc<0)return null;
  const root=Math.sqrt(disc);
  enter=Math.max(0,(-b-root)/(2*a));exit=Math.min(range,(-b+root)/(2*a));
  if(enter>exit)return null;
 }else if(c>0)return null;
 const lo=position[1]-.4,hi=position[1]+height+.4;
 if(Math.abs(direction[1])<1e-6)return origin[1]>=lo&&origin[1]<=hi?enter:null;
 const y0=(lo-origin[1])/direction[1],y1=(hi-origin[1])/direction[1];
 enter=Math.max(enter,Math.min(y0,y1));exit=Math.min(exit,Math.max(y0,y1));
 return enter<=exit?enter:null;
}
function monsterRayDistance(origin,direction,range,monster,bulletRadius=0){
 if(drawingSanctuaryStaging(monster))return null;
 const r=(monster.bodyRadius||ENEMY_RADIUS)+bulletRadius+.24;
 let first=rayCylinderDistance(origin,direction,range,monster.position,r,monster.bodyHeight||ENEMY_HEIGHT);
 if(Array.isArray(monster.lastPosition)&&Math.hypot(monster.lastPosition[0]-monster.position[0],monster.lastPosition[2]-monster.position[2])<7){
  const old=rayCylinderDistance(origin,direction,range,monster.lastPosition,r,monster.bodyHeight||ENEMY_HEIGHT);
  if(old!==null)first=first===null?old:Math.min(first,old);
 }
 return first;
}
function rayHitsMonster(origin,direction,range,monster,radius){
 return monsterRayDistance(origin,direction,range,monster,Math.max(0,radius-(monster.bodyRadius||ENEMY_RADIUS)))!==null;
}
function normalDirection(value){if(!Array.isArray(value)||value.length!==3||!value.every(Number.isFinite))return null;const length=Math.hypot(...value);if(length<.5||length>1.5)return null;return value.map(n=>n/length);}
function project(origin,direction,point){return (point[0]-origin[0])*direction[0]+(point[1]-origin[1])*direction[1]+(point[2]-origin[2])*direction[2];}
function perpendicular(origin,direction,point,along){return Math.hypot(point[0]-origin[0]-direction[0]*along,point[1]-origin[1]-direction[1]*along,point[2]-origin[2]-direction[2]*along);}
// Only local hit prediction uses this copy-on-write ledger. Authoritative
// worlds retain the original in-place mutation path and contact order.
const buildingPreviewCopies=new WeakMap();
function previewWritableStructure(world,source){
 const copies=buildingPreviewCopies.get(world);
 if(!copies)return source;
 const existing=copies.get(source);if(existing)return existing;
 const writable={...source,...(source.signDamage?{signDamage:{...source.signDamage}}:{})};
 copies.set(source,writable);copies.set(writable,writable);
 const index=world.structures.indexOf(source);if(index>=0)world.structures[index]=writable;
 return writable;
}
export function structureSignHits(world,origin,direction,range,area,damage,now,due=()=>true,mark=()=>{}){
 const hits=[],candidates=[];
 for(const structure of world.structures||[]){
  if(structure.kind!=='house'||structure.hp<=0||structure.house?.bookstore)continue;
  const lot={x:structure.position[0],y:structure.position[1],z:structure.position[2],yaw:structure.rotation||0};
  for(const sign of structureSignSpecs(structure)){
   if((structure.signDamage?.[sign.id]??SIGN_HP)<=0||!due(structure.id+':'+sign.id))continue;
   const point=signWorldPosition(lot,sign),radius=Math.hypot(sign.width,sign.height,sign.depth)/2;
   const distance=area&&['area','sector'].includes(area.mode)?(insideChargedArea(area,point,radius)?0:null):signRayDistance(lot,sign,origin,direction,range);
   if(distance!==null)candidates.push({structure,sign,point,distance});
  }
 }
 candidates.sort((a,b)=>a.distance-b.distance);
 for(const {structure:source,sign,point} of (area&&['area','sector'].includes(area.mode)?candidates:candidates.slice(0,1))){
  const structure=previewWritableStructure(world,source);
  mark(structure.id+':'+sign.id);structure.signDamage??={};const hp=Math.max(0,(structure.signDamage[sign.id]??SIGN_HP)-damage);structure.signDamage[sign.id]=hp;
  hits.push({id:id(),structureId:structure.id,kind:'house-sign',part:sign.id,partDestroyed:hp===0,position:point,signColor:sign.color,signSize:[sign.width,sign.height,sign.depth],rotation:structure.rotation||0,hp:structure.hp,maxHp:structure.maxHp,damage,time:now});
 }
 return hits;
}
function structureRadius(structure){if(seededHouse(structure))return stuffPlan(structure.seed).radius;if(structure.gmHouse)return Math.hypot(structure.house.width,structure.house.depth)/2;return structure.kind==='house'?3.4:structure.kind==='tree'?1.4:['wall','bar'].includes(structure.kind)?3.3:1.7;}
function structureHeight(structure){if(seededHouse(structure))return stuffHeight(structure);if(structure.gmHouse)return structure.house.height;return structure.kind==='house'?3.8:structure.kind==='tree'?4:structure.kind==='column'?4:structure.kind==='platform'?.7:2;}
function structureEvent(structure,now,world){return {id:structure.id,...(structure.stuff?{stuff:true,ruined:structure.hp<=0,...(structure.hp<=0&&structure.kind==='house'?{ruinOrdinal:world.ruinCount||0}:{}),...(seededHouse(structure)?{seed:structure.seed}:{})}:{}),kind:structure.kind,variant:structure.variant||0,position:[...structure.position],rotation:structure.rotation||0,surface:structure.surface||null,time:now};}
// The Worker owns every city's health and four independent component pools.
const CITY_PART_HEALTH=Object.freeze({windows:36,pillars:74,sheets:48,sign:SIGN_HP,masonry:105});
function damageCityLot(world,lot,part,damage,now,position=null,source=null){
 world.cityDamage??={};
 const previous=world.cityDamage[lot.id];
 if(previous?.hp===0)return null;
 const state=previous?(buildingPreviewCopies.has(world)?{...previous,parts:{...previous.parts}}:previous):{hp:CITY_MAX_HP,maxHp:CITY_MAX_HP,parts:{}};
 const previousHp=state.hp;
 const previousStage=cityStage(state.hp,CITY_MAX_HP);
 const previousTier=cityDamageTier(state.hp,CITY_MAX_HP);
 const base=String(part||'masonry').split('-')[0];
 const kind=Object.hasOwn(CITY_PART_HEALTH,base)?String(part):'masonry';
 state.parts??={};
 const hp=state.parts[kind]??CITY_PART_HEALTH[base in CITY_PART_HEALTH?base:'masonry'];
 const proposed=Math.max(0,state.hp-(kind.startsWith('sign-')?0:damage));
 const next=kind.startsWith('sign-')?proposed:npcHouseHp(world,state.hp,proposed,source,null,now);
 if(next!==proposed){damage=Math.max(0,state.hp-next);if(!damage)return null;}
 const partDestroyed=hp>0&&hp<=damage;
 state.parts[kind]=Math.max(0,hp-damage);
 state.hp=next;
 if(buildingPreviewCopies.has(world))Object.defineProperty(world.cityDamage,lot.id,{value:state,writable:true,configurable:true,enumerable:true});
 else world.cityDamage[lot.id]=state;
 const stage=cityStage(state.hp,CITY_MAX_HP);
 const tier=cityDamageTier(state.hp,CITY_MAX_HP);
 if(tier!==previousTier)settleHomes(world);
 const event={id:id(),structureId:lot.id,cityLotIndex:lot.index,kind:'city-house',part:kind,
  partDestroyed,stage,previousStage,previousHp,previousTier,tier,
  position:position||[lot.x,Math.min(2,lot.height*.5),lot.z],
  hp:state.hp,maxHp:CITY_MAX_HP,damage,time:now};
 return {event,destroyed:stage===3?{...event,id:lot.id,rotation:lot.yaw}:null};
}

// Buildings are tested against their actual rotated volume, not a single
// midpoint at a fixed height. The spatial index bounds all city queries.
function shopContact(s,time){
 return {id:id(),structureId:s.id,kind:s.kind,bookstore:true,position:[...s.position],hp:s.hp,maxHp:s.maxHp,damage:0,time};
}
const destructibleStructure=s=>s.hp>0&&(s.owner!=='temple'||s.kind==='house');
const returningStructureWeapon=w=>w.id==='giraffe'||w.family==='wave';
function structureBoxes(s){
 const plan=seededHouse(s)?stuffPlan(s.seed):s.gmHouse?s.house:null;
 const dims=plan?[plan.width,seededHouse(s)?stuffHeight(s):plan.height,plan.depth]:
  ({house:[5,3.8,4],cube:[2,2,2],bar:[6,2,2],wall:[5,2.5,.45],column:[1.4,4,1.4],platform:[4,.7,4],tree:[2.8,4,2.8],cylinder:[2,2,2]}[s.kind]||[2,2,2]);
 return [{x:s.position[0],z:s.position[2],bottom:s.position[1],top:s.position[1]+dims[1],w:dims[0],d:dims[2],yaw:s.rotation||0}];
}
function cityBoxes(lot,world){
 const hp=world.cityDamage?.[lot.id]?.hp??CITY_MAX_HP;if(hp<=0)return [];
 const roof=cityRoofHeightAtHp(lot,hp),out=[],c=Math.cos(lot.yaw),s=Math.sin(lot.yaw);
 for(let i=0;i<lot.floors;i++){
  const f=cityFacadeFloor(lot,i);if(f.bottom>=roof)break;
  out.push({x:lot.x+c*f.shift+s*f.setback,z:lot.z-s*f.shift+c*f.setback,
   bottom:f.bottom,top:Math.min(roof,i===lot.floors-1?f.top+.13:f.top),w:f.w,d:f.d,yaw:lot.yaw});
 }
 return out;
}
function boxLocal(b,p){
 const x=p[0]-b.x,z=p[2]-b.z,c=Math.cos(b.yaw),s=Math.sin(b.yaw);
 return [x*c-z*s,p[1],x*s+z*c];
}
function closestBoxPoint(b,p){
 const [x,y,z]=boxLocal(b,p),u=clamp(x,-b.w/2,b.w/2),v=clamp(z,-b.d/2,b.d/2),c=Math.cos(b.yaw),s=Math.sin(b.yaw);
 return [b.x+c*u+s*v,clamp(y,b.bottom,b.top),b.z-s*u+c*v];
}
function areaTouchesBox(area,b,elapsed=Infinity){
 if(!area)return false;
 if(area.shape==='ice-line'){
  return area.segments.some(part=>{
   if(elapsed<part.delayMs+280||elapsed!==Infinity&&elapsed>=part.delayMs+ICE_ERUPTION_VISIBLE_MS)return false;
   const q=closestBoxPoint(b,part.position);
   return Math.hypot(q[0]-part.position[0],q[2]-part.position[2])<=area.radius&&Math.abs(q[1]-part.position[1])<=Math.max(3,area.radius*.7);
  });
 }
 const p=area.mode==='sector'?area.apex:area.center;
 if(!p)return false;
 if(area.mode==='sector'){
  const y=clamp(p[1],b.bottom,b.top);
  if(Math.abs(y-p[1])>Math.max(3,area.radius*.7))return false;
  return insideChargedArea(area,[b.x,y,b.z],Math.hypot(b.w,b.d)/2);
 }
 const q=closestBoxPoint(b,p);
 return insideChargedArea(area,q,0);
}
function firstBoxContact(boxes,origin,direction,range,radius=0){
 let nearest=null;
 for(const b of boxes){
  const o=boxLocal(b,origin),c=Math.cos(b.yaw),s=Math.sin(b.yaw);
  const d=[direction[0]*c-direction[2]*s,direction[1],direction[0]*s+direction[2]*c];
  const mins=[-b.w/2-radius,b.bottom-radius,-b.d/2-radius],maxs=[b.w/2+radius,b.top+radius,b.d/2+radius];
  let near=0,far=range;
  for(let i=0;i<3;i++){
   if(Math.abs(d[i])<1e-8){if(o[i]<mins[i]||o[i]>maxs[i]){near=Infinity;break;}continue;}
   const a=(mins[i]-o[i])/d[i],z=(maxs[i]-o[i])/d[i];near=Math.max(near,Math.min(a,z));far=Math.min(far,Math.max(a,z));if(near>far)break;
  }
  if(near<=far&&near<=range&&(nearest===null||near<nearest))nearest=near;
 }
 return nearest;
}
// Swept sphere against the actual rotated floor box, not its inflated corners.
function boxSurfacePoint(b,p){
 const local=boxLocal(b,closestBoxPoint(b,p)),lo=[-b.w/2,b.bottom,-b.d/2],hi=[b.w/2,b.top,b.d/2];
 let axis=0,edge=lo[0],best=Infinity;
 for(let i=0;i<3;i++)for(const k of [lo[i],hi[i]]){const d=Math.abs(local[i]-k);if(d<best){best=d;axis=i;edge=k;}}
 local[axis]=edge;const c=Math.cos(b.yaw),s=Math.sin(b.yaw);
 return [b.x+c*local[0]+s*local[2],local[1],b.z-s*local[0]+c*local[2]];
}
function preciseBoxContact(box,origin,direction,range,radius=0){
 if(firstBoxContact([box],origin,direction,range,radius)===null)return null;
 const o=boxLocal(box,origin),c=Math.cos(box.yaw),s=Math.sin(box.yaw);
 const d=[direction[0]*c-direction[2]*s,direction[1],direction[0]*s+direction[2]*c],lo=[-box.w/2,box.bottom,-box.d/2],hi=[box.w/2,box.top,box.d/2],r2=radius*radius;
 const dist2=t=>o.reduce((sum,v,i)=>{const p=v+d[i]*t,q=p-clamp(p,lo[i],hi[i]);return sum+q*q;},0);
 let distance=null;
 if(dist2(0)<=r2+1e-9)distance=0;
 else if(range>0){
  const cuts=[0,range];for(let i=0;i<3;i++)if(Math.abs(d[i])>1e-10)for(const edge of [lo[i],hi[i]]){const t=(edge-o[i])/d[i];if(t>0&&t<range)cuts.push(t);}
  cuts.sort((a,b)=>a-b);
  for(let j=1;j<cuts.length;j++){
   const a=cuts[j-1],b=cuts[j],mid=(a+b)/2;let A=0,B=0,C=-r2;
   for(let i=0;i<3;i++){const p=o[i]+d[i]*mid,edge=p<lo[i]?lo[i]:p>hi[i]?hi[i]:null;if(edge===null)continue;const v=o[i]-edge;A+=d[i]*d[i];B+=2*v*d[i];C+=v*v;}
   if(dist2(a)<=r2+1e-9){distance=a;break;}
   if(A>1e-12){const disc=B*B-4*A*C;if(disc>=-1e-9){const root=(-B-Math.sqrt(Math.max(0,disc)))/(2*A);if(root>=a-1e-8&&root<=b+1e-8){distance=clamp(root,a,b);break;}}}
   if(dist2(b)<=r2+1e-9){distance=b;break;}
  }
 }
 return distance===null?null:{distance,position:boxSurfacePoint(box,origin.map((v,i)=>v+direction[i]*distance))};
}
function nearestBoxContact(boxes,origin,direction,range,radius=0){
 let best=null;for(const box of boxes){const hit=preciseBoxContact(box,origin,direction,best?.distance??range,radius);if(hit&&(!best||hit.distance<best.distance))best={...hit,box};}return best;
}
function areaBoxPoint(area,box,elapsed=Infinity){
 if(!area||area.mode!=='sector'&&!areaTouchesBox(area,box,elapsed))return null;
 if(area.shape==='ice-line'){
  for(const part of area.segments){if(elapsed<part.delayMs+280||elapsed!==Infinity&&elapsed>=part.delayMs+ICE_ERUPTION_VISIBLE_MS)continue;const q=closestBoxPoint(box,part.position);if(Math.hypot(q[0]-part.position[0],q[2]-part.position[2])<=area.radius&&Math.abs(q[1]-part.position[1])<=Math.max(3,area.radius*.7))return boxSurfacePoint(box,part.position);}
  return null;
 }
 const point=area.mode==='sector'?area.apex:area.center;
 if(area.mode==='sector'){
  const y=clamp(point[1],box.bottom,box.top);if(Math.abs(y-point[1])>Math.max(3,area.radius*.7))return null;
  const [fx,fz]=area.forward,c=Math.cos(box.yaw),si=Math.sin(box.yaw),tan=Math.tan(area.angleDeg*Math.PI/360);
  let poly=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{const dx=box.x+c*u*box.w/2+si*v*box.d/2-point[0],dz=box.z-si*u*box.w/2+c*v*box.d/2-point[2];return [dx*fx+dz*fz,dx*fz-dz*fx];});
  for(const side of [p=>p[0],p=>p[0]*tan-p[1],p=>p[0]*tan+p[1]]){
   const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=side(a),db=side(b);if(da>=0)out.push(a);if((da>=0)!==(db>=0)){const t=da/(da-db);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}}poly=out;if(!poly.length)return null;
  }
  let nearest=null,dist=Infinity;const local=boxLocal(box,point);
  if(Math.abs(local[0])<=box.w/2&&Math.abs(local[2])<=box.d/2){nearest=[0,0];dist=0;}
  for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],dx=b[0]-a[0],dz=b[1]-a[1],d=dx*dx+dz*dz,t=d?clamp(-(a[0]*dx+a[1]*dz)/d,0,1):0,q=[a[0]+dx*t,a[1]+dz*t],len=Math.hypot(...q);if(len<dist){dist=len;nearest=q;}}
  if(!nearest||dist>area.range+1e-8)return null;
  return boxSurfacePoint(box,[point[0]+fx*nearest[0]+fz*nearest[1],y,point[2]+fz*nearest[0]-fx*nearest[1]]);
 }
 return boxSurfacePoint(box,point);
}
function queueBuildingHit(world,event,destroyed=null){
 world.pendingArtworkVisualEvents??=[];
 world.pendingArtworkVisualEvents.push({kind:'structure-hit',event});
 if(destroyed)world.pendingArtworkVisualEvents.push({kind:'structure-destroyed',event:destroyed});
}
function persistentBuildingContacts(world,fx,now,contact,damage,interval=Infinity){
 if(!(damage>0)||now>=fx.expiresAt&&interval!==Infinity)return false;
 const houses=playerHouseAttack(fx.owner);
 const {origin,direction,range,radius,area}=contact;
 const at=area?(area.mode==='sector'?area.apex:area.center):origin.map((v,i)=>v+direction[i]*range*.5);
 const reach=area?(area.mode==='sector'||area.shape==='ice-line'?area.range:area.radius):range*.5+radius;
 const intersects=boxes=>area?boxes.some(b=>areaTouchesBox(area,b,now-fx.createdAt)):firstBoxContact(boxes,origin,direction,range,radius)!==null;
 const housePoint=boxes=>area?boxes.map(b=>areaBoxPoint(area,b,now-fx.createdAt)).find(Boolean):nearestBoxContact(boxes,origin,direction,range,radius)?.position;
 fx.buildingHitTimes??={};
 const due=key=>!(key in fx.buildingHitTimes)||now>=fx.buildingHitTimes[key];
 const mark=key=>{fx.buildingHitTimes[key]=Number.isFinite(interval)?now+interval:1e15;};
 const amount=Math.max(1,Math.round(damage));let changed=false;
 for(const s of [...(world.structures||[])]){
  if(!destructibleStructure(s)||(!houses&&s.kind==='house')||!due(s.id)||!(s.kind==='house'?housePoint(structureBoxes(s)):intersects(structureBoxes(s))))continue;
  mark(s.id);if(s.house?.bookstore){queueBuildingHit(world,shopContact(s,now));changed=true;continue;}s.maxHp??=s.kind==='house'?220:s.kind==='tree'?90:140;const limited=setStructureHealth(world,s,Math.max(0,s.hp-amount),fx.owner,now);
  const hit={id:id(),structureId:s.id,kind:s.kind,position:[...s.position],hp:s.hp,maxHp:s.maxHp,damage:limited??amount,time:now};
  queueBuildingHit(world,hit,s.hp===0?structureEvent(s,now,world):null);
  if(s.hp===0)retireStructure(world,s);changed=true;
 }
 if(houses)for(const lot of cityCollisionCandidates(at[0],at[2],reach+8)){
  if((world.cityDamage?.[lot.id]?.hp??CITY_MAX_HP)<=0||!due(lot.id))continue;
  const point=housePoint(cityBoxes(lot,world));if(!point)continue;
  mark(lot.id);const result=damageCityLot(world,lot,'masonry',amount,now,point,fx.owner);
  if(result){queueBuildingHit(world,result.event,result.destroyed);changed=true;}
 }
 // Sign damage uses its own part HP and cooldown, so a sign cannot shield
 // the masonry forever. Existing paint/removal events stay authoritative.
 if(area&&houses){
  for(const hit of structureSignHits(world,origin||at,direction||[0,0,1],range||0,area,amount,now, due,mark)){
   queueBuildingHit(world,hit);changed=true;
  }
  for(const lot of cityCollisionCandidates(at[0],at[2],reach+8)){
   if((world.cityDamage?.[lot.id]?.hp??CITY_MAX_HP)<=0)continue;
   for(const sign of citySignSpecs(lot)){
    const key=lot.id+':'+sign.id,point=signWorldPosition(lot,sign);
    if(!due(key)||(world.cityDamage?.[lot.id]?.parts?.[sign.id]??SIGN_HP)<=0||!insideChargedArea(area,point,Math.hypot(sign.width,sign.height,sign.depth)/2))continue;
    mark(key);const result=damageCityLot(world,lot,sign.id,amount,now,point,fx.owner);
    if(result){queueBuildingHit(world,result.event);changed=true;}
   }
  }
 }
 return changed;
}
function sweptBuildingContacts(world,fx,now,a,b,radius,damage,interval=Infinity){
 const delta=b.map((v,i)=>v-a[i]),range=Math.hypot(...delta),direction=range>1e-8?delta.map(v=>v/range):[0,0,1];
 return persistentBuildingContacts(world,fx,now,{origin:a,direction,range,radius},damage,interval);
}
// Non-house builds retain the V035 cast-time path. Houses use this same damage
// resolver from their swept contact tick, never from local cast-time prediction.
function immediateStructureDamage(world,weapon,stats,area,origin,direction,charge,bonus,tuningRatio,now,houseMode='all',due=()=>true,elapsed=Infinity,offset=0,totalRange=stats.range,sourceKey=null){
 const hitScale=isBalancedStaff(weapon)&&weapon.family==='fire'?1/3:1,structuralPower=stats.damage/hitScale+bonus*.1*tuningRatio;
 const deferredStructures=stats.ultimate&&(weapon.id==='jellybrella'||weapon.id==='goldfish'||weapon.id==='fan'||returningStructureWeapon(weapon));
 const returningGiraffe=weapon.id==='giraffe'&&stats.ultimate,waveVortex=weapon.family==='wave'&&stats.ultimate;
  let structureHit=null,structureDestroyed=null;
  const structureHits=[],structureDestroyedEvents=[];
  // Evaluate builds regardless of hits on characters/monsters. Area attacks
  // reach every matching structure; directional attacks hit the nearest one.
  if(houseMode!=='nonhouse'&&!deferredStructures&&!returningGiraffe&&!waveVortex&&tuningRatio!==0){
   const signHits=structureSignHits(world,origin,direction,stats.range,area,Math.max(8,Math.round(structuralPower*.7))*hitScale,now,due);
   for(const event of signHits){structureHit??=event;structureHits.push(event);}
  }
  const candidates=deferredStructures?[]:(world.structures||[]).filter(v=>destructibleStructure(v)&&due(v.id)&&(houseMode==='all'||(houseMode==='house')===(v.kind==='house'))).map(v=>{
   const boxes=structureBoxes(v),point=[v.position[0],v.position[1]+structureHeight(v)*.5,v.position[2]];
   const along=project(origin,direction,point);
   const radius=weapon.pattern==='scatter'&&houseMode!=='house'?.65+Math.max(0,along)*(stats.ultimate?.56:.32):stats.radius;
   const distance=area&&['area','sector'].includes(area.mode)?(boxes.some(b=>houseMode==='house'?areaBoxPoint(area,b,elapsed):areaTouchesBox(area,b))?0:null):(houseMode==='house'?nearestBoxContact(boxes,origin,direction,stats.range,radius)?.distance??null:firstBoxContact(boxes,origin,direction,stats.range,radius));
   return {v,along:distance??along,inside:distance!==null};
  }).filter(v=>v.inside).sort((a,b)=>a.along-b.along);
  for(const {v:source,along} of (returningGiraffe||waveVortex?[]:area&&['area','sector'].includes(area.mode)?candidates:candidates.slice(0,1))){
   const damage=tuningRatio===0?0:Math.round(Math.max(8,Math.round(structuralPower*.7))*(weapon.pattern==='scatter'?shotgunDistanceScale(offset+along,totalRange):1))*hitScale;if(damage<=0)continue;
   if(source.house?.bookstore){
    const event=shopContact(source,now);structureHit??=event;structureHits.push(event);continue;
   }
   const structure=previewWritableStructure(world,source);
   structure.maxHp??=structure.kind==='house'?220:structure.kind==='tree'?90:140;
   const limited=setStructureHealth(world,structure,Math.max(0,structure.hp-damage),sourceKey,now);
   const event={id:id(),structureId:structure.id,kind:structure.kind,position:[...structure.position],hp:structure.hp,maxHp:structure.maxHp,damage:limited??damage,time:now};
   structureHit??=event;structureHits.push(event);
   if(structure.hp===0){const destroyed=structureEvent(structure,now,world);structureDestroyed??=destroyed;structureDestroyedEvents.push(destroyed);retireStructure(world,structure);}
  }
  // The city's structural impact follows weapon damage and charged strength,
  // without changing PvP damage or displaying health numbers on the building.
  const structuralDamage=tuningRatio===0?0:Math.max(8,Math.round(structuralPower*(charge>=1?1.5:1.1)))*hitScale;
  const city=houseMode==='nonhouse'||deferredStructures||returningGiraffe||waveVortex||!structuralDamage?{hits:[],destroyed:[]}:cityWeaponHits(world,origin,direction,stats.range,area,structuralDamage,now,weapon.pattern==='scatter',stats.radius,due,elapsed,offset,totalRange,sourceKey);
 for(const impact of city.hits){structureHit??=impact;structureHits.push(impact);}
 for(const fallen of city.destroyed){structureDestroyed??=fallen;structureDestroyedEvents.push(fallen);}

 return {structureHit,structureDestroyed,structureHits,structureDestroyedEvents};
}
export function previewImmediateBuildingDamage(world,weapon,data,now=Date.now()){
 if(!world?.profile||!weapon||!data?.origin||!data.direction)return [];
 const p=world.profile,quality=weaponQuality(weapon,p.fusion?.[weapon.id]),enchants=weaponAffixTotals(weapon);
 const charge=data.ultimate?1:0,stats={...data},sustained=data.channel?sustainedSpellBalance(weapon):null;
 if(isBalancedStaff(weapon))stats.damage=staffBaseDamage(weapon,stats.ultimate,quality)*10/quality.damage;
 else if(sustained)stats.damage=sustained.hit*10;
 stats.damage=+(stats.damage*quality.damage*(1+enchants.damage/100)*(stats.ultimate?1+enchants.charge/100:1)).toFixed(3);
 const ratio=tuningDamageRatio(world,weapon,stats.ultimate);
 stats.damage*=ratio;
 if(!Number.isFinite(p.stats?.attack))return [];
 stats.damage=+(stats.damage*p.stats.attack*.1).toFixed(3);
 // Contact queries only read the city by lot ID. The overlay owns only
 // touched records; frozen or large unrelated world records are never copied.
 const copy={structures:[...(world.structures||[])],cityDamage:Object.create(world.cityDamage||null)};
 buildingPreviewCopies.set(copy,new WeakMap());
 return immediateStructureDamage(copy,weapon,stats,data.area,data.origin,data.direction,charge,p.fusion?.[weapon.id]?.bonus||0,ratio,now,'nonhouse').structureHits;
}
// One read-only surface query per straight visual. No pending damage copy,
// collision polling or speculative HP. Curved effects use server contacts.
export function houseVisualContact(world,data){
 const {origin,direction,range,radius=0,flightMs}=data;
 if(!world||!origin||!direction||!(range>0)||!Number.isFinite(flightMs)||data.area||data.channel||data.ultimate)return null;
 let first=null;
 const consider=(boxes,structureId,cityLotIndex)=>{
  const hit=nearestBoxContact(boxes,origin,direction,first?.distance??range,radius);
  if(hit&&(!first||hit.distance<first.distance))
   first={structureId,cityLotIndex,position:hit.position,distance:hit.distance,at:flightMs*hit.distance/range};
 };
 for(const s of world.structures||[])if(s.kind==='house'&&destructibleStructure(s))consider(structureBoxes(s),s.id);
 const half=range*.5;
 for(const lot of cityCollisionCandidates(origin[0]+direction[0]*half,origin[2]+direction[2]*half,half+radius+8)){
  if(Math.abs(lot.x-origin[0])>range+radius+8||Math.abs(lot.z-origin[2])>range+radius+8)continue;
  consider(cityBoxes(lot,world),lot.id,lot.index);
 }
 return first;
}
// Read-only contact geometry on the LOCAL animation clock. No HP, mana, hit
// locks, rewards, destruction or other gameplay is written by this function.
export function previewActorContacts(data,targets,fromMs,toMs){
 const weapon=itemById(data.weapon);if(!weapon||!data.origin||!data.direction||data.range<=0)return [];
 if(data.ultimate&&(['giraffe','goldfish','fan'].includes(weapon.id)||weapon.family==='wave'))return [];
 // Target-seeking beams are not approximated as a forward ray.
 if(data.channel&&(weapon.family==='beam'||/^tide-[1-5]$/.test(weapon.id)))return [];
 const flight=Math.max(1,data.flightMs||projectileFlightMs(weapon,!!data.ultimate,data.range));
 const prev=clamp(fromMs/flight,0,1),next=clamp(toMs/flight,0,1),area=data.area;
 const pan=/^pan-[1-5]$/.test(weapon.id)&&data.ultimate;
 const palm=/^palm-[1-5]$/.test(weapon.id)&&data.ultimate;
 const fullRay=data.channel&&!data.fusionEcho&&weapon.family==='fire'&&!weapon.exotic;
 const lanes=weapon.pattern==='scatter'?calicoPellets(data.direction,!!data.ultimate,data.time||0):[{direction:data.direction,radius:data.radius}];
 const contact=[];
 for(const target of targets){
  if(!target?.position||target.key===data.owner||target.hp<=0||target.immune||target.kind==='player'&&insideSafeZone(target.position))continue;
  const player=target.kind==='player',radius=player?1.02:target.bodyRadius||ENEMY_RADIUS;
  const ground=[target.position[0],target.position[1]+(player?1:1.25),target.position[2]];
  let hit=false;
  if(area?.mode==='sector'){
   const crest=t=>weapon.family==='saber'?saberWaveCrest(data.range,t):clamp((t*2.18-.2)/1.98,0,1)**2*(3-2*clamp((t*2.18-.2)/1.98,0,1))*data.range;
   const along=(ground[0]-area.apex[0])*area.forward[0]+(ground[2]-area.apex[2])*area.forward[1];
   hit=next>prev&&insideChargedArea(area,ground,radius)&&along+radius>=crest(prev)&&along-radius<=crest(next);
  }else if(area?.mode==='area'){
   if(area.shape==='ice-line')hit=iceEruptionContact(area,ground,radius,toMs);
   else if(palm||toMs>=flight*(pan?Math.max(0,.5-PAN_BLAST_DETONATION_ADVANCE_MS/flight):1))
    hit=insideChargedArea(area,ground,radius);
  }
  if(!hit&&area?.mode!=='sector'&&!pan&&!palm&&area?.shape!=='ice-line'&&!(data.fusionEcho&&area?.mode==='area')&&next>=prev){
   for(const lane of lanes){
    const lo=fullRay?0:prev,hi=fullRay?1:next;
    const start=data.origin.map((v,i)=>v+lane.direction[i]*lo*data.range);
    const length=(hi-lo)*data.range,rr=(lane.radius??data.radius)*(weapon.pattern==='scatter'?(data.qualityScale||1):1);
    if(player?rayCylinderDistance(start,lane.direction,length,target.position,1.02+rr,2.35)!==null:monsterRayDistance(start,lane.direction,length,target,rr)!==null){hit=true;break;}
   }
  }
  if(hit)contact.push(target.key||target.id);
 }
 return contact;
}

function cityWeaponHits(world,origin,direction,range,area,damage,now,scatter=false,radius=0,due=()=>true,elapsed=Infinity,offset=0,totalRange=range,sourceKey=null){
 const impactDamage=point=>scatter?Math.round(damage*shotgunDistanceScale(Math.max(0,offset+project(origin,direction,point)),totalRange)):damage;
 const hits=[],destroyed=[];
 if(area&&['area','sector'].includes(area.mode)){
  const center=area.mode==='sector'?area.apex:area.center;
  for(const lot of cityCollisionCandidates(center[0],center[2],(area.mode==='sector'||area.shape==='ice-line'?area.range:area.radius)+8)){
   if(!due(lot.id)||(world.cityDamage?.[lot.id]?.hp??CITY_MAX_HP)<=0)continue;
   const point=cityBoxes(lot,world).map(b=>areaBoxPoint(area,b,elapsed)).find(Boolean);if(!point)continue;
   const result=damageCityLot(world,lot,'masonry',impactDamage(point),now,point,sourceKey);
   if(result){hits.push(result.event);if(result.destroyed)destroyed.push(result.destroyed);}
   if(result&&!result.destroyed&&area.shape!=='ice-line')for(const sign of citySignSpecs(lot)){const p=signWorldPosition(lot,sign);if((world.cityDamage[lot.id]?.parts?.[sign.id]??SIGN_HP)>0&&insideChargedArea(area,p,0)){const hit=damageCityLot(world,lot,sign.id,impactDamage(p),now,p,sourceKey);if(hit)hits.push(hit.event);}}
  }
 }else{
  const at=origin.map((v,i)=>v+direction[i]*range*.5);
  const candidates=cityCollisionCandidates(at[0],at[2],range*.5+radius+8);
  let target=null;
  for(const lot of candidates){
   if(!due(lot.id))continue;
   const hit=nearestBoxContact(cityBoxes(lot,world),origin,direction,range,radius);
   if(hit&&(!target||hit.distance<target.distance)){
    const [x,y,z]=boxLocal(hit.box,hit.position),roof=cityRoofHeightAtHp(lot,world.cityDamage?.[lot.id]?.hp??CITY_MAX_HP);
    const level=Math.min(lot.floors-1,Math.max(0,Math.floor(y/(lot.height/lot.floors))));
    const windowIndex=Math.min(2,Math.max(0,Math.round(x/(hit.box.w/4)+1)));
    const part=Math.abs(y-roof)<1e-6&&y>roof*.66?'sheets-roof':
     Math.abs(Math.abs(x)-hit.box.w/2)<1e-6?'pillars-'+(x<0?0:1):
     Math.abs(z-hit.box.d/2)<1e-6&&y>1&&y<roof*.85?'windows-'+level+'-'+windowIndex:'masonry';
    target={lot,...hit,part};
   }
   for(const sign of citySignSpecs(lot)){
    if(!due(lot.id+':'+sign.id)||(world.cityDamage?.[lot.id]?.parts?.[sign.id]??SIGN_HP)<=0||(world.cityDamage?.[lot.id]?.hp??CITY_MAX_HP)<=0)continue;
    const distance=signRayDistance(lot,sign,origin,direction,range);
    if(distance!==null&&(!target||distance<target.distance))target={lot,distance,part:sign.id,position:signWorldPosition(lot,sign)};
   }
  }
  if(target){const result=damageCityLot(world,target.lot,target.part,impactDamage(target.position),now,target.position,sourceKey);if(result){hits.push(result.event);if(result.destroyed)destroyed.push(result.destroyed);}}
 }
 return {hits,destroyed};
}
// Reuse the original damage coefficients only after the rendered trajectory arrives.
function advancePrimaryHouseContacts(world,fx,weapon,now,prev,next,flight,panBlast,palmStorm){
 const primary=fx.primaryHouse;if(!playerHouseAttack(fx.owner)||!primary||fx.houseContactResolved||primary.tuningRatio===0||!(primary.damage+primary.bonus*.1*primary.tuningRatio>0))return false;
 const area=fx.area,seen=fx.houseContactIds??=[],due=key=>!seen.includes(key),fire=fx.channel&&weapon.family==='fire'&&!weapon.exotic;
 let changed=false;
 const resolve=(origin,direction,range,radius,footprint=null,offset=0)=>{
  const result=immediateStructureDamage(world,weapon,{...primary,range,radius,ultimate:fx.charge>=1},footprint,origin,direction,fx.charge,primary.bonus,primary.tuningRatio,now,'house',due,now-fx.createdAt,offset,fx.range,fx.owner);
  for(const event of result.structureHits){const key=event.part?.startsWith('sign-')?event.structureId+':'+event.part:event.structureId;if(!seen.includes(key))seen.push(key);queueBuildingHit(world,event);changed=true;}
  for(const event of result.structureDestroyedEvents){world.pendingArtworkVisualEvents??=[];world.pendingArtworkVisualEvents.push({kind:'structure-destroyed',event});}
 };
 if(area?.mode==='sector'){
  const crest=t=>weapon.family==='saber'?saberWaveCrest(fx.range,t):clamp((t*2.18-.2)/1.98,0,1)**2*(3-2*clamp((t*2.18-.2)/1.98,0,1))*fx.range;
  const reach=crest(next);if(reach>crest(prev))resolve(fx.origin,fx.direction,fx.range,fx.radius,{...area,range:reach});
 }else if(area?.mode==='area'){
  const ready=fx.iceGround?now>=fx.createdAt+280&&now<fx.expiresAt:palmStorm||next>=(panBlast?Math.max(0,.5-PAN_BLAST_DETONATION_ADVANCE_MS/flight):1);
  if(ready){resolve(fx.origin,fx.direction,fx.range,fx.radius,area);if(!fx.iceGround)fx.houseContactResolved=true;}
 }else if(fire||next>prev){
  const from=fire?0:prev*fx.range,to=fire?fx.range:next*fx.range;
  for(const lane of fx.pellets||[{direction:fx.direction,radius:fx.radius}]){
   const radius=fx.charge<1&&isChannelStaff(weapon)&&weapon.id!=='clam'?STAFF_ORB_SHELL_RADIUS*(1+STAFF_ORB_SHELL_PULSE)*staffOrbVisualScale(fx.qualityScale):lane.radius;
   const origin=fx.origin.map((v,i)=>v+lane.direction[i]*from);
   resolve(origin,lane.direction,to-from,radius,null,from);
  }
  if(changed||fire||next>=1)fx.houseContactResolved=true;
 }
 return changed;
}

// No horizontal side collider exists on a disc or stair. An impact impulse
// is measured from the actual ground explosion centre, not from the caster.
function advancePanBlastMonster(mob,now){
 const flight=mob?.panBlastFlight;
 if(!flight||!mob.active)return false;
 const sample=samplePanBlastPosition(flight,now);
 mob.lastPosition=[...mob.position];
 mob.position=sample.position;
 if(sample.completed)delete mob.panBlastFlight;
 return true;
}

// A caught monster is moved by the same half-walk-speed vortex as players.
// Use server elapsed time rather than render frames; never let AI overwrite it.
function advanceWhipPullMonster(world,mob,now){
 const pull=mob?.whipPull;
 if(!pull||!mob.active)return false;
 const until=pull.time+pull.durationMs;
 const from=Math.max(pull.time,pull.updatedAt||pull.time);
 const to=Math.min(now,until);
 if(to>from){
  const center=[pull.center[0],mob.position[1],pull.center[1]];
  const distance=Math.hypot(center[0]-mob.position[0],center[2]-mob.position[2]);
  if(distance>.0001)moveMonster(world,mob,center,
   Math.min(distance,(pull.speed??WHIP_PULL_SPEED)*(to-from)/1000));
 }
 pull.updatedAt=to;
 if(now>=until)delete mob.whipPull;
 return true;
}

function advanceVortexMonster(world,mob,now){
 const spin=mob?.vortexSpin;
 if(!spin||!mob.active)return false;
 const point=vortexSpinPoint(spin,now);
 if(point&&now<spin.time+(spin.durationMs??VORTEX_SPIN_MS))
  moveMonster(world,mob,point,Math.hypot(point[0]-mob.position[0],point[2]-mob.position[2]));
 else delete mob.vortexSpin;
 return true;
}

function blastDirection(center,position,fallback=[0,0,1]){
 const dx=position[0]-center[0],dz=position[2]-center[2],length=Math.hypot(dx,dz);
 if(length>.0001)return [dx/length,0,dz/length];
 const fallbackLength=Math.hypot(fallback[0],fallback[2])||1;
 return [-fallback[0]/fallbackLength,0,-fallback[2]/fallbackLength];
}


export {PRISM_DAMAGE_TICK_MS};
export function prismDamageMultiplier(durationMs){
 // Each complete second permanently adds 20% to the LOCKED victim's DPS,
 // compounded as requested, with an absolute 5x ceiling.
 return Math.min(5,1.2**Math.max(0,Math.floor((Number(durationMs)||0)/1000)));
}
function guidedHousePulse(world,weapon,params,endpoints,now,sourceKey){
 const pulse=params.housePulse;if(!playerHouseAttack(sourceKey)||!pulse||pulse.done||pulse.tuningRatio===0)return false;
 pulse.done=true;
 const start=pulse.origin,seen=new Set();let changed=false;
 const ends=endpoints.length?endpoints:[start.map((v,i)=>v+params.direction[i]*params.range)];
 for(const end of ends){
  const delta=end.map((v,i)=>v-start[i]),len=Math.hypot(...delta);if(len<1e-6)continue;
  const curved=weapon.family==='beam'&&endpoints.length>0,side=Math.hypot(delta[0],delta[2]),right=side>1e-6?[-delta[2]/side,0,delta[0]/side]:[1,0,0];
  const n=curved?8:1;let a=start;
  for(let j=1;j<=n;j++){
   const t=j/n,b=start.map((v,i)=>v+delta[i]*t+(curved?right[i]*.62*6*(t*t*(3-2*t)-t):0));
   const d=b.map((v,i)=>v-a[i]),range=Math.hypot(...d);if(range<1e-6)continue;
   // The luminous Tide core is 0.36m; Prism uses its native beam radius.
   const radius=weapon.family==='water'?.36:channelVisualRadius(weapon);
   const result=immediateStructureDamage(world,weapon,{damage:pulse.damage,range,radius,ultimate:true},null,a,d.map(v=>v/range),1,pulse.bonus,pulse.tuningRatio,now,'house',key=>!seen.has(key),Infinity,0,range,sourceKey);
   for(const event of result.structureHits){seen.add(event.kind==='house-sign'?event.structureId+':'+event.part:event.structureId);queueBuildingHit(world,event);changed=true;}
   for(const event of result.structureDestroyedEvents)world.pendingArtworkVisualEvents.push({kind:'structure-destroyed',event});
   a=b;
  }
 }
 return changed;
}
export function tickPrismChannels(world,actors,now=Date.now(),rng=Math.random,sources=actors){
 const locks=world.prismLocks??={};
 let changed=false;
 // Every live caster has one channel and at most one locked target.
 const active=new Set();
 for(const caster of sources){
  const profile=caster.paperCaster||world.profiles[caster.key],weapon=itemById(profile?.channelWeapon);
  if(caster.role!=='fighter'||!profile||insideSafeZone(caster.position)||profile.focusMode===true||profile.hp<=0||profile.deadUntil>now||
     !weapon||weapon.family!=='beam'||weapon.exotic||
     profile.equipment.weapon!==weapon.id||!isLiveStaffChannel(profile,now,world))continue;
  active.add(caster.key);
  const params=profile.prismChannelStats;
  if(!params)continue; // A charged channel must emit its first authenticated pulse.
  const range=Math.max(2,Number(params.range)||12);
  const living=[...(caster.paperCaster&&!profile.guard?[]:world.monster?.active?[{kind:'monster',value:world.monster}]:[]),
    ...(world.monsters||[]).filter(m=>m.active&&m.hp>0&&!drawingSanctuaryStaging(m)&&!guardFocusProtected(world,m)&&(caster.paperCaster&&!profile.guard?wildGuardianTarget(world,m):!profile.guard||!m.paperBrain?.owner||profile.guard.assist===m.id)).map(value=>({kind:'monster',value})),
    ...actors.filter(a=>a.role==='fighter'&&a.key!==caster.key&&(!profile.guard||profile.guard.rival===a.key)&&artworkWorkDamageRatio(world,world.profiles[a.key],now)>0&&!sameCombatTeam(world,caster.key,a.key)&&
     world.profiles[a.key]?.hp>0&&world.profiles[a.key]?.deadUntil<=now&&
     !insideSafeZone(a.position)&&!insideArtSanctuary(a.position))
     .map(value=>({kind:'player',value}))];
  const targets=living.map(t=>{
   const v=t.value,point=[v.position[0],v.position[1]+(t.kind==='monster'?(v.bodyHeight||ENEMY_HEIGHT)*.54:1.13),v.position[2]];
   const dx=point[0]-caster.position[0],dy=point[1]-(caster.position[1]+1.16),dz=point[2]-caster.position[2];
   return {...t,key:v.id||v.key,point,distance:Math.hypot(dx,dy,dz)};
  }).filter(t=>t.distance<=range);
  const prior=locks[caster.key];
  const retaliation=caster.paperCaster&&!profile.guard?
   targets.find(t=>t.kind==='monster'&&t.key===profile.wildAggroTarget&&wildGuardianTarget(world,t.value)):null;
  const target=retaliation||targets.find(t=>prior?.targetKey===t.key&&prior?.kind===t.kind)||
    targets.sort((a,b)=>a.distance-b.distance)[0];
  changed=guidedHousePulse(world,weapon,params,target?[target.point]:[],now,caster.key)||changed;
  if(!target){
   if(prior){delete locks[caster.key];changed=true;}
   continue;
  }
  let lock=prior;
  if(!lock||lock.targetKey!==target.key||lock.kind!==target.kind){
   lock={targetKey:target.key,kind:target.kind,since:now,lastHitAt:now,
    range,position:[...target.point]};
   locks[caster.key]=lock;changed=true;
  }
  const drift=Math.hypot(...lock.position.map((v,i)=>v-target.point[i]));
  if(drift>.02){lock.position=[...target.point];changed=true;}
  lock.range=range;
  const elapsed=now-lock.lastHitAt;
  const interval=params.intervalMs??PRISM_DAMAGE_TICK_MS;
  if(elapsed<interval)continue;
  // Limit the backlog from a suspended tab: the beam cannot cause multiple
  // seconds of invisible retroactive damage on a single frame.
  const sample=Math.min(elapsed,Math.max(500,interval));
  lock.lastHitAt=now;
  const t=equipmentTuning(world,tunedEquipment(world,equippedItem(profile,weapon)));
  const rawMultiplier=t.ramp===undefined&&t.rampCap===undefined?prismDamageMultiplier(now-lock.since):Math.min(t.rampCap??5,(t.ramp??1.2)**Math.max(0,Math.floor((now-lock.since)/1000)));const multiplier=1+(rawMultiplier-1)*(t.effectPower??1);
  const base=target.kind==='monster'?params.monsterDps:params.pvpDps;
  const dps=Math.max(0,Number(base)||0)*multiplier;
  if(dps<=0)continue;
  const amount=dps*sample/1000;
  if(target.kind==='monster'){
   damageMonster(world,profile,amount,now,rng,'prism-lock',target.value,target.point);
  }else{
   damagePlayer(world,profile,target.value,amount,now,'prism',caster.position,
    'prism-lock',target.point,false,false,true);
  }
  changed=true;
 }
 for(const key of Object.keys(locks))if(!active.has(key)){
  delete locks[key];changed=true;
 }
 return changed;
}

// Dedicated triple-target tide channels: server decides every target and
// applies DPS on a bounded 250ms cadence. Never trust client-side VFX hits.
export function tickTidalChannels(world,actors,now=Date.now(),rng=Math.random,sources=actors){
 const locks=world.tidalLocks??={};
 let changed=false;
 const active=new Set();
 const monsterTargets=[
  ...(world.monster?.active&&world.monster.hp>0?[{kind:'monster',value:world.monster}]:[]),
  ...(world.monsters||[]).filter(m=>m.active&&m.hp>0&&!drawingSanctuaryStaging(m)&&!guardFocusProtected(world,m)).map(value=>({kind:'monster',value}))
 ];
 for(const {value} of monsterTargets){
  const push=value.tidePush;if(!push)continue;
  const progress=Math.min(1,Math.max(0,(now-push.time)/push.durationMs)),delta=Math.max(0,progress-(push.progress||0));
  if(delta>0){const moved=[value.position[0]+push.vector[0]*push.distance*delta,value.position[1],value.position[2]+push.vector[2]*push.distance*delta];if(insideArena(moved,-2)&&!insideArtSanctuary(moved)&&!cityBlocked(moved[0],moved[2],moved[1],world.cityDamage||{},.5))value.position=moved;push.progress=progress;changed=true;}
  if(progress>=1)delete value.tidePush;
 }
 for(const caster of sources){
  const profile=caster.paperCaster||world.profiles[caster.key],weapon=itemById(profile?.channelWeapon);
  if(caster.role!=='fighter'||!profile||insideSafeZone(caster.position)||profile.focusMode===true||profile.hp<=0||profile.deadUntil>now||
     !weapon||!/^tide-[1-5]$/.test(weapon.id)||
     profile.equipment.weapon!==weapon.id||!isLiveStaffChannel(profile,now,world))continue;
  active.add(caster.key);
  const stats=profile.tidalChannelStats;
  if(!stats)continue;
  const range=Math.max(2,Number(stats.range)||12);
  const candidates=[...(profile.guard?monsterTargets.filter(t=>!t.value.paperBrain?.owner||profile.guard.assist===t.value.id):caster.paperCaster?monsterTargets.filter(t=>wildGuardianTarget(world,t.value)):monsterTargets),
   ...actors.filter(a=>a.role==='fighter'&&a.key!==caster.key&&(!profile.guard||profile.guard.rival===a.key)&&artworkWorkDamageRatio(world,world.profiles[a.key],now)>0&&!sameCombatTeam(world,caster.key,a.key)&&
    world.profiles[a.key]?.hp>0&&world.profiles[a.key]?.deadUntil<=now&&
    !insideSafeZone(a.position))
   .map(value=>({kind:'player',value}))]
   .map(t=>{
    const v=t.value,point=[v.position[0],v.position[1]+
     (t.kind==='monster'?(v.bodyHeight||ENEMY_HEIGHT)*.54:1.13),v.position[2]];
    const distance=Math.hypot(point[0]-caster.position[0],
     point[1]-(caster.position[1]+1.16),point[2]-caster.position[2]);
    return {...t,key:v.id||v.key,point,distance};
   }).filter(t=>t.distance<=range).sort((a,b)=>a.distance-b.distance);
  const prior=locks[caster.key]?.targets||[];
  const selected=[];
  // A guardian that just hit the wild caster takes priority over stale
  // owner locks, without reducing the authored three-target water skill.
  if(caster.paperCaster&&!profile.guard){
   const retaliation=candidates.find(t=>t.kind==='monster'&&t.key===profile.wildAggroTarget&&wildGuardianTarget(world,t.value));
   if(retaliation)selected.push(retaliation);
  }
  // Preserve valid locks first so target order doesn't flicker when monsters move.
  for(const old of prior){
   const live=candidates.find(t=>t.kind===old.kind&&t.key===old.targetKey);
   if(live&&selected.length<3&&!selected.includes(live))selected.push(live);
  }
  for(const candidate of candidates){
   if(selected.length>=3)break;
   if(!selected.some(t=>t.key===candidate.key&&t.kind===candidate.kind))
    selected.push(candidate);
  }
  changed=guidedHousePulse(world,weapon,stats,selected.slice(0,3).map(t=>t.point),now,caster.key)||changed;
  if(!selected.length){
   if(locks[caster.key]){delete locks[caster.key];changed=true;}
   continue;
  }
  const targets=selected.slice(0,3).map(t=>{
   const previous=prior.find(p=>p.targetKey===t.key&&p.kind===t.kind);
   const lastHitAt=previous?.lastHitAt??now;
   return {targetKey:t.key,kind:t.kind,position:[...t.point],lastHitAt};
  });
  if(prior.length!==targets.length||targets.some((t,i)=>
   t.targetKey!==prior[i]?.targetKey||t.position.some((v,j)=>Math.abs(v-(prior[i]?.position?.[j]??v))>.02)))changed=true;
  const nextPushAt=locks[caster.key]?.nextPushAt??now+TIDE_PUSH_INTERVAL_MS;
  const pushNow=now>=nextPushAt;
  locks[caster.key]={targets,nextPushAt:pushNow?now+TIDE_PUSH_INTERVAL_MS:nextPushAt};
  if(pushNow){
   for(const t of selected.slice(0,3)){
    const victim=t.kind==='player'?world.profiles[t.value.key]:t.value;
    if(!victim||victim.hp<=0||(t.kind==='player'&&(victim.spawnProtectedUntil>now||(victim.admin&&victim.gmInvincible!==false))))continue;
    const dx=t.value.position[0]-caster.position[0],dz=t.value.position[2]-caster.position[2],len=Math.hypot(dx,dz);if(len<.001)continue;
    const pushTuning=equipmentTuning(world,equippedItem(profile,weapon));
    victim.tidePush={id:id(),time:now,durationMs:TIDE_PUSH_DURATION_MS,distance:TIDE_PUSH_DISTANCE,vector:[dx/len,0,dz/len]};
    victim.tidePush.durationMs=Math.max(1,Math.round(TIDE_PUSH_DURATION_MS*(pushTuning.effectDuration??1)));
    victim.tidePush.distance=(pushTuning.pushDistance??TIDE_PUSH_DISTANCE)*(pushTuning.effectPower??1);changed=true;
   }
  }
  for(let i=0;i<targets.length;i++){
   const target=selected[i],lock=targets[i];
   const elapsed=now-lock.lastHitAt;
   const interval=stats.intervalMs??TIDE_DAMAGE_TICK_MS;
   if(elapsed<interval)continue;
   const count=Math.min(2,Math.floor(elapsed/interval));
   // Keep the fractional remainder and cap backlog at two contacts.
   lock.lastHitAt=elapsed>2*interval?now-(elapsed%interval):lock.lastHitAt+count*interval;
   const dps=Math.max(0,Number(target.kind==='monster'?stats.monsterDps:stats.pvpDps)||0);
   const amount=dps*interval/1000;
   if(amount<=0)continue;
   for(let pulse=0;pulse<count;pulse++){
    if(target.kind==='monster'){
     if(!target.value.active||target.value.hp<=0)break;
     damageMonster(world,profile,amount,now,rng,'tidal-lock',target.value,target.point);
    }else{
     if(world.profiles[target.value.key]?.hp<=0)break;
     damagePlayer(world,profile,target.value,amount,now,'tide',caster.position,
      'tidal-lock',target.point,false,false,true);
    }
    changed=true;
   }
  }
 }
 for(const key of Object.keys(locks))if(!active.has(key)){
  delete locks[key];changed=true;
 }
 return changed;
}

// Health is applied once per contact bundle, but every actual fish must
// display its own floating damage number. Split the single server event
// after damage resolution; do not create additional damage or HP changes.
function splitGoldfishDamageNumbers(world,originalEventCount,contacts,center){
 if(contacts<2||!Array.isArray(world.damageEvents)||world.damageEvents.length<=originalEventCount)return;
 const event=world.damageEvents[world.damageEvents.length-1];
 if(!event||!(event.amount>0))return;
 const total=Number(event.amount);
 const share=Math.floor(total*100/contacts)/100;
 const amounts=Array(contacts).fill(share);
 // Exactly preserve authoritative total after decimal rounding.
 amounts[contacts-1]=+(total-share*(contacts-1)).toFixed(2);
 event.amount=amounts[0];
 for(let i=1;i<contacts;i++){
  world.damageSequence=(world.damageSequence||0)+1;
  world.damageEvents.push({...event,id:world.damageSequence,
   amount:amounts[i],position:[
    center[0]+Math.sin(i*2.39996)*(.12+Math.sqrt(i)*.12),
    center[1]+(.08*(i%6)),center[2]+Math.cos(i*2.39996)*(.12+Math.sqrt(i)*.12)
   ]});
 }
 if(world.damageEvents.length>128)world.damageEvents.splice(0,world.damageEvents.length-128);
}

// Timed server-owned abilities: a returning giraffe can hit each target once
// on the outward leg AND once on its return. Four independent fan vortices
// wander for longer at higher qualities. Never trust a client hit report.
function tickPersistentAttacks(world,actors,now,rng){
 const attacks=world.persistentAttacks||[];
 if(!attacks.length)return false;
 let changed=false;
 const potentialTargets=[...(world.monster?.active?[{kind:'monster',value:world.monster}]:[]),
  ...(world.monsters||[]).filter(v=>v.active&&!drawingSanctuaryStaging(v)&&!guardFocusProtected(world,v)).map(value=>({kind:'monster',value})),
  ...actors.filter(v=>v.role==='fighter'&&artworkWorkDamageRatio(world,world.profiles[v.key],now)>0&&!insideSafeZone(v.position)).map(value=>({kind:'player',value}))];
 for(const fx of attacks){
  // The primary cast owns the endpoint; each borrowed skill retains its own
  // area, directional collider, and independently applied damage rules.
  const owner=world.profiles[fx.owner]||paperFxOwner(world,fx.owner,now);
  const teams=combatTeams.get(world);
  const targets=fx.owner?.startsWith?.('paper:')?
   potentialTargets.filter(t=>owner&&(owner.guard?
    (t.kind==='monster'?(!t.value.paperBrain?.owner||owner.guard.assist===t.value.id):t.value.key===owner.guard.rival):t.kind==='player'||t.kind==='monster'&&wildGuardianTarget(world,t.value))):
   teams?.has(fx.owner)?potentialTargets.filter(t=>t.kind!=='player'||!sameCombatTeam(world,fx.owner,t.value.key)):potentialTargets;
  if(fx.channel&&!owner?.channelWeapon){fx.expiresAt=now;fx.lastAt=now;continue;}
  // Persistent hazards must not cause a final phantom hit AFTER the visual
  // has vanished. Ordinary short projectiles still sweep on a late tick.
  if(fx.kind==='projectile'&&fx.flightMs&&
     fx.expiresAt>fx.createdAt+fx.flightMs&&now>=fx.expiresAt){
    fx.lastAt=now;continue;
  }
  const flight=fx.kind==='projectile'&&(Number(fx.flightMs)||0)>0?fx.flightMs:fx.expiresAt-fx.createdAt;
  const prev=Math.max(0,Math.min(1,(fx.lastAt-fx.createdAt)/flight));
  const next=Math.max(0,Math.min(1,(now-fx.createdAt)/flight));
  if(!owner||owner.focusMode===true||fx.hubCast||actors.some(a=>a.key===fx.owner&&insideSafeZone(a.position))){fx.lastAt=now;fx.expiresAt=now;continue;}
  if(fx.kind==='projectile'){
   const baseWeapon=itemById(fx.weapon),weapon=baseWeapon?{...baseWeapon,gmTuning:fx.gmTuning||{}}:null;
   if(!weapon){fx.lastAt=now;continue;}
   const panBlast=!fx.echo&&/^pan-[1-5]$/.test(weapon.id)&&fx.charge>=1;
   const palmStorm=/^palm-[1-5]$/.test(weapon.id)&&fx.charge>=1&&fx.area?.mode==='area';
   const alreadyHit=new Set(fx.hits||[]);
   const contactMs=(fx.charge>=1?fx.gmTuning?.ultimateIntervalMs:null)??(palmStorm?PALM_STORM_TICK_MS:contactDamageIntervalMs(weapon));
   changed=advancePrimaryHouseContacts(world,fx,weapon,now,prev,next,flight,panBlast,palmStorm)||changed;
   if(fx.echo||weapon.id==='jellybrella'&&fx.charge>=1){
    const damage=fx.damageRatio===0?0:fx.damage;
    const area=fx.area,interval=contactMs;
    if(area?.mode==='area'){
     const ready=fx.iceGround?now>=fx.createdAt+280:weapon.id==='jellybrella'||palmStorm||next>=1;
     if(ready&&now<fx.expiresAt&&now>=(fx.nextBuildingScanAt||0)){
      fx.nextBuildingScanAt=now+(fx.iceGround?100:interval);
      changed=persistentBuildingContacts(world,fx,now,{area},damage,fx.iceGround?Infinity:interval)||changed;
     }
    }else if(area?.mode==='sector'){
     const crest=t=>weapon.family==='saber'?saberWaveCrest(fx.range,t):clamp((t*2.18-.2)/1.98,0,1)**2*(3-2*clamp((t*2.18-.2)/1.98,0,1))*fx.range;
     const reach=crest(next);
     if(reach>crest(prev))changed=persistentBuildingContacts(world,fx,now,{area:{...area,range:reach}},damage)||changed;
    }else if(fx.channel||next>prev){
     const a=fx.origin.map((v,i)=>v+fx.direction[i]*(fx.channel?0:prev*fx.range));
     const b=fx.origin.map((v,i)=>v+fx.direction[i]*(fx.channel?fx.range:next*fx.range));
     changed=sweptBuildingContacts(world,fx,now,a,b,fx.radius,damage,fx.channel?interval:Infinity)||changed;
    }else if(area?.mode==='corridor'&&next>=1&&now<fx.expiresAt){
     changed=sweptBuildingContacts(world,fx,now,fx.origin,fx.origin.map((v,i)=>v+fx.direction[i]*fx.range),fx.radius,damage,interval)||changed;
    }
   }
   const outcome=(target,position,impact,pellet=null,along=0)=>{
    const enemy=target.value,key=(enemy.id||enemy.key),isPlayer=target.kind==='player';
    if(enemy.key===fx.owner||(isPlayer&&insideSafeZone(enemy.position)))return false;
    // Each echo collider decides eligibility; the primary supplies only its endpoint.
    const hitKey=pellet===null?key:pellet+':'+key;
    const interval=contactMs;
    fx.hitTimes??={}; // Per visible projectile, not just the first contact.
    const channelKey=fx.owner+':'+weapon.id+':'+(fx.echo?'echo'+(fx.fusionSlot??0):'main')+':'+hitKey;
    const due=fx.channel?(world.channelContactLocks?.[channelKey]||0):(fx.hitTimes[hitKey]||0);
    if(now<due)return false;
    const modifiers=directHitModifiers(Number.isFinite(fx.critChance)?{...weapon,critChance:fx.critChance}:weapon,{origin:fx.origin,direction:pellet===null?fx.direction:fx.pellets[pellet].direction,range:fx.range},
      {...enemy,island:true,visualScale:isPlayer?1:ENEMY_HEIGHT/1.575},position,now,rng);
    const power=isPlayer?fx.pvpDamage:fx.damage;
    const critical=isPlayer?Math.min(1.14,modifiers.multiplier):modifiers.multiplier;
    const proximity=clamp(1-along/Math.max(.001,fx.range),0,1);
    const spread=pellet===null?1:(isPlayer?(.76+.48*proximity)*(.28+1.12*rng()):1.35*(1+1.7*proximity)*(.55+2.45*rng()));
    // The first eligible frost strike freezes for 3s and hits 1.5x.
    // Subsequent ice circles during the target's 6s freeze immunity
    // still deal normal damage and apply a 30% locomotion slow.
    const statusTarget=isPlayer?world.profiles[enemy.key]:enemy;
    const frostProc=weapon.family==='ice'&&fx.charge>=1&&
      !(statusTarget?.effectLocks?.freeze>now);
    const rawDamage=power*critical*spread/(pellet===null?1:fx.pellets.length);
    // No uncharged weapon may bypass the 8-hit baseline through a lucky
    // crit or a ten-ball shotgun burst. The pellets remain individually
    // damaging, with a full 5x+ per-pellet random damage window.
    const pvpCap=weapon.id==='black-cat'?(fx.charge>=1?42:96):
      fx.charge>=1?(pellet===null?29.5:2.95):(pellet===null?13.9:1.39);
    const scatter=weapon.pattern==='scatter'&&pellet!==null;
    const falloff=scatter?shotgunDistanceScale(along,fx.range):1;
    const shotgunPellet=!fx.echo&&isPlayer&&scatter;
    const ratio=fx.damageRatio??1;
    const damage=(shotgunPellet?5+15*rng():isPlayer&&!isBalancedStaff(weapon)?Math.min(rawDamage,pvpCap*ratio*(fx.pvpCapScale??1)):rawDamage)*(frostProc?1.5:1)*(shotgunPellet?1:falloff);
    const lethalHeadshot=!fx.echo&&fx.charge<1&&!fx.shoulderSpread&&isPlayer&&weapon.id==='black-cat'&&sniperHitsHead(
     fx.origin,fx.direction,fx.range,enemy.position);
    const hitKind=lethalHeadshot?(modifiers.critical?'critical-headshot':'headshot'):modifiers.kind;
    let applied;
    if(isPlayer)applied=damagePlayer(world,owner,enemy,damage,now,'pvp',fx.origin,hitKind,position,lethalHeadshot,shotgunPellet?{scale:falloff*ratio*(fx.shotgunPowerScale??1)}:false);
    else applied=damageMonster(world,owner,damage,now,rng,modifiers.kind,enemy,position);
    if(isPlayer&&weapon.id==='black-cat'&&!fx.echo&&applied&&!applied.immune&&!applied.defeated&&applied.damage>0){
     const reaction=world.profiles[enemy.key]?.hitReaction;
     if(reaction?.time===now)Object.assign(reaction,{vector:blastDirection(fx.origin,enemy.position,fx.direction.map(v=>-v)),knockbackDistance:6,panBlast:true,stunMs:100});
    }
    if(applied&&!applied.immune){
     if(fx.channel){
      world.channelContactLocks??={};world.channelContactLocks[channelKey]=now+interval;
     }else fx.hitTimes[hitKey]=now+interval;
     if(pellet===null&&!alreadyHit.has(key)){alreadyHit.add(key);fx.hits.push(key);}
     else if(pellet!==null){const history=fx.pelletHits[pellet]??=[];if(!history.includes(key))history.push(key);}
    }
    if(applied&&!applied.immune&&!applied.defeated&&fx.charge>=1){
     // Elemental debuffs and elemental damage occur only on charged impact.
     const statusKey=enemy.id||enemy.key;
     if(!(fx.statusHits||[]).includes(statusKey)){
      fx.statusHits??=[];fx.statusHits.push(statusKey);
      const targetStatus=isPlayer?world.profiles[enemy.key]:enemy;
      if(fx.echo)applyElementalHit(targetStatus,owner,weapon,now,.2);
      else applyStatus(world,owner,targetStatus,weapon,{
       direction:fx.direction,charge:fx.charge,ultimate:fx.charge>=1,
       damage:isPlayer?Math.min(12,fx.pvpDamage):fx.damage,
       qualityDuration:fx.qualityDuration
      },now);
     }
    }
    if(applied&&!applied.immune&&!applied.defeated&&!fx.echo&&fx.charge>=1&&
       /^whip-[1-5]$/.test(weapon.id)&&fx.area?.mode==='area'&&
       !(fx.pullHits||[]).includes(key)){
      const victim=isPlayer?world.profiles[enemy.key]:enemy;
      if(victim){
       // Exactly one tier-timed pull per player OR monster per cast; later
       // damage-over-time contacts cannot refresh the suction window.
       fx.pullHits??=[];fx.pullHits.push(key);
       const whipPull={id:id(),time:now,center:[fx.area.center[0],fx.area.center[2]],
        durationMs:Math.round(whipPullDurationMs(fx.tier||weapon.tier)*(fx.gmTuning?.effectDuration??1)),speed:(fx.gmTuning?.pullSpeed??WHIP_PULL_SPEED)*(fx.gmTuning?.effectPower??1)};
       victim.whipPull=whipPull;
       // Preserve roots cast by OTHER players while clearing the whip's
       // own root; monsters are pulled server-side despite their AI status.
       if(victim.effects?.root?.owner===fx.owner){
        delete victim.effects.root;
        if(victim.effectLocks?.root)delete victim.effectLocks.root;
       }
       if(isPlayer){
        if(victim.hitReaction?.time===now)
         Object.assign(victim.hitReaction,{whipPull,stunMs:0});
        else victim.hitReaction={id:id(),time:now,stunMs:0,vector:[0,0,0],whipPull};
       }
      }
    }
    return !!applied;
   };
   // Palm defaults to contact at cast and 2s. GM cadence cannot extend
   // the original 3s lifetime. Inherited fusion palm echoes use
   // their existing reduced damage. Skip moving ray and one-shot detonation.
   if(palmStorm){
    fx.pulseCount??=0;
    if(now>=fx.createdAt&&now<fx.expiresAt&&fx.pulseCount<Math.ceil(PALM_STORM_DURATION_MS/contactMs)&&
       now>=(fx.nextPulseAt??fx.createdAt)){
     fx.pulseCount++;
     fx.nextPulseAt=now+contactMs;
     for(const target of targets){
      const enemy=target.value;
      if(enemy.key===fx.owner||(target.kind==='player'&&insideSafeZone(enemy.position)))continue;
      const point=[enemy.position[0],enemy.position[1]+(target.kind==='player'?1:1.25),enemy.position[2]];
      if(!insideChargedArea(fx.area,point,target.kind==='player'?1.02:ENEMY_RADIUS))continue;

      const center=[enemy.position[0],enemy.position[1]+(target.kind==='player'?1:ENEMY_HEIGHT*.5),enemy.position[2]];
      if(outcome(target,center,point,null,fx.area.travel))changed=true;
     }
    }
    fx.lastAt=now;
    continue;
   }
   // Charged music-note cyclone sweeps its visible travelling volume each tick.
   // Each touched target has its own cooldown, one second by default.
   const accordionTornado=weapon.id==='accordion'&&fx.charge>=1;
   if(accordionTornado&&now<fx.expiresAt){
    const tip=fx.range*next;
    const tail=Math.max(0,tip-Math.max(5,fx.radius*1.15));
    const start=fx.origin.map((v,i)=>v+fx.direction[i]*tail);
    const length=tip-tail;
    if(length>.001)for(const target of targets){
     const enemy=target.value;
     if(enemy.key===fx.owner||(target.kind==='player'&&insideSafeZone(enemy.position)))continue;
     const distance=target.kind==='player'
      ?rayCylinderDistance(start,fx.direction,length,enemy.position,1.02+fx.radius,2.35)
      :monsterRayDistance(start,fx.direction,length,enemy,fx.radius);
     if(distance===null)continue;
     const center=target.kind==='player'
      ?[enemy.position[0],enemy.position[1]+1,enemy.position[2]]
      :[enemy.position[0],enemy.position[1]+ENEMY_HEIGHT*.5,enemy.position[2]];

     const impact=start.map((v,i)=>v+fx.direction[i]*distance);
     if(outcome(target,center,impact,null,tail+distance))changed=true;
    }
   }
   // Native #73 flame contacts the full nozzle-to-tip ray. Reuse the
    // existing per-target channel cooldown and authoritative damage pipeline.
    if(fx.channel&&!fx.echo&&weapon.family==='fire'&&!weapon.exotic){
     if(now<fx.expiresAt)for(const target of targets){
      const enemy=target.value;
      if(enemy.key===fx.owner)continue;
      const distance=target.kind==='player'
       ?rayCylinderDistance(fx.origin,fx.direction,fx.range,enemy.position,1.02+fx.radius,2.35)
       :monsterRayDistance(fx.origin,fx.direction,fx.range,enemy,fx.radius);
      if(distance===null)continue;
      const center=[enemy.position[0],enemy.position[1]+(target.kind==='player'?1:ENEMY_HEIGHT*.5),enemy.position[2]];
      const impact=fx.origin.map((v,i)=>v+fx.direction[i]*distance);
      if(outcome(target,center,impact,null,distance))changed=true;
     }
     fx.lastAt=now;continue;
    }
    // Each travelling sphere uses its own independent ray. The server sweeps
   // all travelled segments, so no damage can occur before contact.
   const lanes=fx.pellets||[{direction:fx.direction,radius:fx.radius}];
   const segmentLength=Math.max(0,(next-prev)*fx.range);
   if((segmentLength>.00001||now===fx.createdAt&&fx.lastAt===fx.createdAt)&&!accordionTornado&&fx.area?.mode!=='sector'&&!panBlast&&
       !(fx.echo&&fx.area?.mode==='area')&&
       !(weapon.family==='ice'&&fx.charge>=1&&fx.area?.mode==='area')){
    lanes.forEach((pellet,index)=>{
     const start=fx.origin.map((v,j)=>v+pellet.direction[j]*prev*fx.range);
     for(const target of targets){
      const enemy=target.value;
      if(enemy.key===fx.owner)continue;
      const radius=pellet.radius;
      const t=target.kind==='player'
       ?rayCylinderDistance(start,pellet.direction,segmentLength,enemy.position,1.02+radius,2.35)
       :monsterRayDistance(start,pellet.direction,segmentLength,enemy,radius);
      if(t===null)continue;
      const impact=start.map((v,j)=>v+pellet.direction[j]*t);
      const pos=target.kind==='player'?[enemy.position[0],enemy.position[1]+1,enemy.position[2]]:
        [enemy.position[0],enemy.position[1]+ENEMY_HEIGHT*.5,enemy.position[2]];
      if(outcome(target,pos,impact,fx.pellets?index:null,prev*fx.range+t))changed=true;
     }
    });
   }
   // The original tidal wave #33 takes 200ms to grow and 2.18s to advance.
   // Sweep the warned 90-degree sector only when its crest reaches each
   // enemy's physical body. Never grant an instantaneous cone-wide hit.
   if(fx.area?.mode==='sector'){
    const crest=f=>{
     if(weapon.family==='saber')return saberWaveCrest(fx.range,f);
     const t=clamp((f*2.18-.2)/1.98,0,1);
     return t*t*(3-2*t)*fx.range;
    };
    const from=crest(prev),to=crest(next);
    if(to>from+.00001){
     for(const target of targets){
      const enemy=target.value,key=enemy.id||enemy.key;
      if(enemy.key===fx.owner)continue;
      const radius=target.kind==='player'?1.02:ENEMY_RADIUS;
      const center=target.kind==='player'
       ?[enemy.position[0],enemy.position[1]+1,enemy.position[2]]
       :[enemy.position[0],enemy.position[1]+ENEMY_HEIGHT*.5,enemy.position[2]];
      // A 6x human enemy is ~9.45m tall. An on-ground wave strikes
      // its legs first; checking the model's centre (4.7m above ground)
      // would incorrectly make a visibly touching crest miss entirely.
      const contactY=enemy.position[1]+(target.kind==='monster'?1.25:1);
      if(!insideChargedArea(fx.area,[center[0],contactY,center[2]],radius))continue;
      const along=(center[0]-fx.area.apex[0])*fx.area.forward[0]+
       (center[2]-fx.area.apex[2])*fx.area.forward[1];
      if(along+radius<from||along-radius>to)continue;
      if(outcome(target,center,center,null,along))changed=true;
     }
    }
   }
   // Ground-targeted charged area explosions are evaluated only once their
   // visible travel has completed; targets that have moved away evade damage.
   // Begin pan launch 200ms earlier than the former halfway detonation.
   // Damage and the authoritative flight impulse share that exact contact.
   if(fx.area?.mode==='area'&&
      (fx.iceGround?now>=fx.createdAt+280&&now<fx.expiresAt:
       next>=(panBlast?Math.max(0,.5-PAN_BLAST_DETONATION_ADVANCE_MS/flight):1))&&
      (!panBlast||!fx.areaResolved)){
     // The pan's explosion physically strikes midway through its expansion,
     // not after the entire travelling animation. It resolves exactly once.
     fx.areaResolved=true;
     const caster=panBlast?actors.find(a=>a.key===fx.owner&&a.role==='fighter'):null;
     const blastTargets=caster&&!targets.some(t=>t.value.key===caster.key)
      ?[...targets,{kind:'player',value:caster}]:targets;
    for(const target of blastTargets){
     const enemy=target.value,key=enemy.id||enemy.key;
     const self=panBlast&&enemy.key===fx.owner;
     if(enemy.key===fx.owner&&!self)continue;
     const pos=target.kind==='player'
      ?[enemy.position[0],enemy.position[1]+1,enemy.position[2]]:
       [enemy.position[0],enemy.position[1]+ENEMY_HEIGHT*.5,enemy.position[2]];
     // A ground-borne AoE physically touches a sixfold human model at
     // its legs first; testing only the torso centre at y=4.725 wrongly
     // rejects valid visible contact. Display digits on the torso instead.
     const groundContact=[pos[0],enemy.position[1]+(target.kind==='player'?1:1.25),pos[2]];
     const contactRadius=target.kind==='player'?1.02:ENEMY_RADIUS;
     if(!self&&!(fx.area.shape==='ice-line'?iceEruptionContact(fx.area,groundContact,contactRadius,now-fx.createdAt):insideChargedArea(fx.area,groundContact,contactRadius)))continue;

     if(fx.iceGround&&(fx.iceHits||[]).includes(key))continue;
     if(self){
      // Detonation always recoils back onto the caster, even when the
      // forward-placed explosion circle is beyond their current feet.
      // This bypasses armour and shields, but an enabled GM god-mode remains immune.
      const hit=damagePlayer(world,owner,enemy,15,now,'pan-self-blast',enemy.position,
       'pan-self-blast',pos,false,false,true);
      if(hit){
       const reaction=world.profiles[enemy.key]?.hitReaction;
       if(reaction)Object.assign(reaction,{vector:blastDirection(fx.area.center,enemy.position,fx.direction),
        knockbackDistance:fx.area.radius,panBlast:true,stunMs:100});
       changed=true;
      }
     }else if(outcome(target,pos,groundContact,null,fx.area.travel)){
      if(fx.iceGround)(fx.iceHits??=[]).push(key);
      changed=true;
      if(panBlast&&target.kind==='player'){
       const reaction=world.profiles[enemy.key]?.hitReaction;
       if(reaction)Object.assign(reaction,{vector:blastDirection(fx.area.center,enemy.position,fx.direction),
        knockbackDistance:fx.area.radius,panBlast:true,stunMs:100});
      }else if(panBlast&&target.kind==='monster'&&enemy.active){
       const [x,,z]=blastDirection(fx.area.center,enemy.position,fx.direction);
       const nextPosition=[enemy.position[0]+x*fx.area.radius,enemy.position[1],
        enemy.position[2]+z*fx.area.radius];
       // Damage is authoritative at detonation; physical motion is animated
       // over the same original launch + three-bounce timeline as players.
       // Never teleport the monster to its landing point in one server tick.
       const safe=insideArena(nextPosition,-1)&&!insideArtSanctuary(nextPosition);
       delete enemy.whipPull;
       enemy.panBlastFlight={
        origin:[...enemy.position],vector:[x,0,z],
        distance:safe?fx.area.radius:0,startAt:now
       };
      }
     }
    }
   }
   // A persistent forward corridor remains dangerous only while its authored
   // ultimate effect is visible. Check actual target volumes on every tick.
   if(!accordionTornado&&fx.area?.mode==='corridor'&&fx.charge>=1&&next>=1&&
      now<fx.expiresAt&&fx.expiresAt>fx.createdAt+flight){
    for(const target of targets){
     const enemy=target.value,key=enemy.id||enemy.key;
     if(enemy.key===fx.owner||(target.kind==='player'&&insideSafeZone(enemy.position)))continue;
     const dist=target.kind==='player'
      ?rayCylinderDistance(fx.origin,fx.direction,fx.range,enemy.position,1.02+fx.radius,2.35)
      :monsterRayDistance(fx.origin,fx.direction,fx.range,enemy,fx.radius);
     if(dist===null)continue;
     const center=[enemy.position[0],enemy.position[1]+(target.kind==='monster'?ENEMY_HEIGHT*.5:1),enemy.position[2]];
     if(outcome(target,center,center,null,dist))changed=true;
    }
   }
  }else if(fx.kind==='vortex'){
   // Continuous server-owned homing trajectory: target seeking, radius and
   // each 500ms hit always use this single physical vortex center.
   const candidates=targets.filter(t=>t.value.key!==fx.owner&&t.value.hp!==0&&
    !(t.kind==='player'&&insideSafeZone(t.value.position)));
   const viable=candidates.filter(t=>Math.hypot(t.value.position[0]-fx.position[0],
    t.value.position[2]-fx.position[2])<fx.range*.85+6);
   const aim=viable.find(t=>(t.value.id||t.value.key)===fx.targetId)||
    viable.sort((a,b)=>Math.hypot(a.value.position[0]-fx.position[0],a.value.position[2]-fx.position[2])-
      Math.hypot(b.value.position[0]-fx.position[0],b.value.position[2]-fx.position[2]))[0];
   if(aim)fx.targetId=aim.value.id||aim.value.key;
   const start=[...fx.position],elapsed=Math.max(0,Math.min(now,fx.expiresAt)-fx.lastAt);
   advanceHomingVortex(fx,aim?.value,elapsed,VORTEX_FLIGHT_MS);
   if(Math.hypot(fx.position[0]-start[0],fx.position[2]-start[2])>.001)changed=true;
   const vortexInterval=fx.gmTuning?.ultimateIntervalMs??VORTEX_DAMAGE_INTERVAL_MS;
   const radius=Math.max(2.1*(fx.gmTuning?.radiusScale??1),Math.min(7*(fx.gmTuning?.radiusScale??1),fx.radius*.5));
   changed=sweptBuildingContacts(world,fx,now,start,fx.position,radius,fx.damageRatio===0?0:fx.channel&&!fx.echo?fx.damage:fx.damage*.18,vortexInterval)||changed;
   const spinMs=Math.max(1,Math.round(VORTEX_SPIN_MS*(fx.gmTuning?.effectDuration??1)));
   for(const target of candidates){
    const victim=target.value,key=victim.id||victim.key;
    const victimRadius=target.kind==='monster'?(victim.bodyRadius||ENEMY_RADIUS):1.02;
    const channelKey=fx.owner+':'+fx.weapon+':'+(fx.echo?'echo'+(fx.fusionSlot??0):'main')+':'+key;
    if(vortexSegmentDistance(start,fx.position,victim.position)>radius+victimRadius||
     Math.abs(victim.position[1]-fx.position[1])>8||(fx.hitTimes?.[key]||0)>now||
     (fx.channel&&(world.channelContactLocks?.[channelKey]||0)>now))continue;
    const point=[victim.position[0],victim.position[1]+(target.kind==='monster'?ENEMY_HEIGHT*.5:1),victim.position[2]];
    const hit=target.kind==='monster'?
     damageMonster(world,owner,fx.channel&&!fx.echo?fx.damage:fx.damage*.12*1.5,now,rng,'vortex',victim,point):
     damagePlayer(world,owner,victim,fx.channel&&!fx.echo?(fx.pvpDamage??3):(fx.pvpDamage??12)*.18*1.5,now,'vortex',fx.origin,'vortex',point);
    if(!hit||hit.immune)continue;
    fx.hitTimes??={};fx.hitTimes[key]=now+vortexInterval;
    if(fx.channel){world.channelContactLocks??={};world.channelContactLocks[channelKey]=now+vortexInterval;}
    changed=true;
    if(!fx.locked){
     // Capture the first real hit once. The vortex remains the fixed orbit center.
     fx.locked=true;fx.position=[victim.position[0],fx.position[1],victim.position[2]];
     fx.lockedAt=now;fx.expiresAt=Math.max(fx.expiresAt,now+spinMs);
    }
    if(hit.defeated)continue;
    const status=target.kind==='monster'?victim:world.profiles[victim.key];
    if(status&&now>=(status.vortexSpinCooldownUntil||0)&&now+spinMs<=fx.expiresAt){
     status.vortexSpin={id:id(),time:now,durationMs:spinMs,power:fx.gmTuning?.effectPower??1,
      center:[fx.position[0],fx.position[2]],start:[...victim.position]};
     status.vortexSpinCooldownUntil=now+VORTEX_SPIN_LOCK_MS;
    }
   }
  }else if(fx.kind==='giraffe'){
   const houses=playerHouseAttack(fx.owner);
   for(const [leg,lo,hi] of [['out',0,.5],['back',.5,1]]){
    const from=Math.max(prev,lo),to=Math.min(next,hi);
    if(to<=from)continue;
    const travel=p=>Math.sin(Math.PI*p)*fx.range; // same continuous path as the displayed giraffe
    const a=fx.origin.map((v,j)=>v+fx.direction[j]*travel(from));
    const b=fx.origin.map((v,j)=>v+fx.direction[j]*travel(to));
    const ray=b.map((v,j)=>v-a[j]),length=Math.hypot(...ray);
    if(length<.001)continue;
    const direction=ray.map(v=>v/length),seen=leg==='out'?fx.outHits:fx.backHits;
    for(const target of targets){
     const value=target.value;if(value.key===fx.owner||seen.includes(value.id||value.key))continue;
     if(target.kind==='player'&&insideSafeZone(value.position))continue; // only the protected 9m WRITE hub is immune
     // A distinct outbound or returning physical contact gets one hit per pass.
     const contact=target.kind==='monster'?monsterRayDistance(a,direction,length,value,1.35*fx.radius):
      rayCylinderDistance(a,direction,length,value.position,1+fx.radius,2.35);
     if(contact===null)continue;
     seen.push(value.id||value.key);
     // Each leg has its own seen set, preventing repeated hits while allowing both passes.
     const center=[value.position[0],value.position[1]+(target.kind==='monster'?ENEMY_HEIGHT*.5:1),value.position[2]];
     const hit=target.kind==='monster'
      ?damageMonster(world,owner,fx.damage*.53,now,rng,leg==='out'?'boomerang-out':'boomerang-return',value,center)
      :damagePlayer(world,owner,value,(fx.pvpDamage??12)*.62,now,'boomerang',fx.origin,leg==='out'?'boomerang-out':'boomerang-return',center);
     if(hit&&!hit.immune&&!hit.defeated)applyElementalHit(
      target.kind==='monster'?value:world.profiles[value.key],owner,
      {family:'lightning',element:'electric',gmTuning:fx.gmTuning},now,fx.echo?.2:1);
     changed=true;
    }
    // The revolving soft rod can also strike the real building footprint.
    // Check along the identical sine-wave outbound/return path, rather
    // than damaging houses at the instant the player presses A.
    const stepCount=Math.max(1,Math.ceil(length/.75));
    // One real building contact per outward and RETURN pass; not one for both.
    const structureSeen=leg==='out'?(fx.structureOutHitIds??=[]):(fx.structureBackHitIds??=[]);
    const citySeen=leg==='out'?(fx.cityOutHitIds??=[]):(fx.cityBackHitIds??=[]);
    for(let j=0;j<=stepCount;j++){
     const t=j/stepCount,point=a.map((v,i)=>v+(b[i]-v)*t);
     for(const structure of [...(world.structures||[])]){
      if(!destructibleStructure(structure)||(!houses&&structure.kind==='house')||structureSeen.includes(structure.id))continue;
      if(Math.abs(point[1]-(structure.position[1]+structureHeight(structure)*.5))>
        structureHeight(structure)*.5+fx.radius)continue;
      if(Math.hypot(point[0]-structure.position[0],point[2]-structure.position[2])>
        fx.radius+structureRadius(structure))continue;
      structureSeen.push(structure.id);
      if(structure.house?.bookstore){queueBuildingHit(world,shopContact(structure,now));changed=true;continue;}
      structure.maxHp??=structure.kind==='house'?220:structure.kind==='tree'?90:140;
      const damage=Math.max(8,Math.round(fx.damage*.5));
      const limited=setStructureHealth(world,structure,Math.max(0,structure.hp-damage),fx.owner,now);
      const hit={id:id(),structureId:structure.id,kind:structure.kind,position:[...structure.position],
       hp:structure.hp,maxHp:structure.maxHp,damage:limited??damage,time:now};
      world.pendingArtworkVisualEvents??=[];
      world.pendingArtworkVisualEvents.push({kind:'structure-hit',event:hit});
      if(structure.hp<=0){
       const destroyed=structureEvent(structure,now,world);
       world.pendingArtworkVisualEvents.push({kind:'structure-destroyed',event:destroyed});
       retireStructure(world,structure);
      }
      changed=true;
     }
     // Broadphase prevents a 432-house scan during each boomerang step.
     if(houses)for(const lot of cityCollisionCandidates(point[0],point[2],fx.radius)){
      if(citySeen.includes(lot.id)||(world.cityDamage?.[lot.id]?.hp??CITY_MAX_HP)<=0)continue;
      const [u,v]=cityLocal(lot,point[0],point[2]);
      const hp=world.cityDamage?.[lot.id]?.hp??CITY_MAX_HP;
      if(Math.abs(u)>lot.width*.5+fx.radius||Math.abs(v)>lot.depth*.5+fx.radius||
       point[1]<-fx.radius||point[1]>cityRoofHeightAtHp(lot,hp)+fx.radius)continue;
      const hitPoint=nearestBoxContact(cityBoxes(lot,world),point,[0,0,1],0,fx.radius)?.position;if(!hitPoint)continue;
      citySeen.push(lot.id);
      const impact=damageCityLot(world,lot,'masonry',Math.max(8,Math.round(fx.damage*.5)),now,hitPoint,fx.owner);
      if(impact){
       world.pendingArtworkVisualEvents??=[];
       world.pendingArtworkVisualEvents.push({kind:'structure-hit',event:impact.event});
       if(impact.destroyed)
        world.pendingArtworkVisualEvents.push({kind:'structure-destroyed',event:impact.destroyed});
       changed=true;
      }
     }
    }
   }
  }else if(fx.kind==='goldfish'){
   // Prioritize real living players, not the shooter, even off-axis/behind.
   // Once acquired, keep a valid target until it dies or leaves homing reach.
   const nearby=targets.filter(t=>{
    const value=t.value,p=t.kind==='player'?world.profiles[value.key]:null;
    if(value.key===fx.owner||value.id===fx.owner)return false;
    if(t.kind==='player'&&(!p||p===owner||p.hp<=0||p.deadUntil>now||p.spawnProtectedUntil>now||
      (p.admin&&p.gmInvincible!==false)||insideSafeZone(value.position)))return false;
    if(t.kind==='monster'&&(!value.active||value.hp<=0))return false;
    return Math.hypot(value.position[0]-fx.position[0],value.position[2]-fx.position[2])<=fx.range+GOLDFISH_SCHOOL_RADIUS*2*(fx.gmTuning?.radiusScale??1);
   });
   const players=nearby.filter(t=>t.kind==='player'),pool=players.length?players:nearby;
   const aim=pool.find(t=>(t.value.key||t.value.id)===fx.targetId)||
    pool.sort((a,b)=>Math.hypot(a.value.position[0]-fx.position[0],a.value.position[2]-fx.position[2])-
     Math.hypot(b.value.position[0]-fx.position[0],b.value.position[2]-fx.position[2]))[0];
   if(aim)fx.targetId=aim.value.key||aim.value.id;else delete fx.targetId;
   const previous=[...fx.position],heading=[...fx.direction];
   advanceGoldfishSchool(fx,aim?.value,Math.max(0,Math.min(now,fx.expiresAt)-fx.lastAt),flight);
   const travelled=Math.hypot(fx.position[0]-previous[0],fx.position[1]-previous[1],fx.position[2]-previous[2]);
   if(travelled>.001){changed=true;changed=sweptBuildingContacts(world,fx,now,previous,fx.position,fx.radius,fx.damageRatio===0?0:fx.damage,contactDamageIntervalMs({id:'goldfish'}))||changed;}
   // One authoritative flight; thirty swept fish bodies with independent,
   // once-per-victim hit histories. Each body deals exactly 20% of the old
   // fish's hit damage. One knockback/status per victim avoids 30 teleports.
   if(travelled>.001){
    fx.fishConsumed??=[];
    for(const target of targets){
     const value=target.value,key=value.key||value.id;
     if(value.key===fx.owner||value.id===fx.owner||value.hp===0||
         (target.kind==='player'&&(!world.profiles[value.key]||world.profiles[value.key]===owner||world.profiles[value.key].hp<=0||world.profiles[value.key].deadUntil>now||world.profiles[value.key].spawnProtectedUntil>now||(world.profiles[value.key].admin&&world.profiles[value.key].gmInvincible!==false)||insideSafeZone(value.position))))continue;
     let contacts=0;
     for(let i=0;i<GOLDFISH_SCHOOL_COUNT;i++){
      if(fx.fishConsumed.includes(i))continue;
      const radiusScale=fx.gmTuning?.radiusScale??1;
      const a=goldfishSchoolPosition(previous,heading,i,radiusScale);
      const b=goldfishSchoolPosition(fx.position,fx.direction,i,radiusScale);
      const delta=b.map((v,j)=>v-a[j]),length=Math.hypot(...delta);
      if(length<.0001)continue;
      const direction=delta.map(v=>v/length),radius=GOLDFISH_CONTACT_RADIUS*Math.max(.7,fx.tier*.15+.6)*radiusScale;
      const collision=target.kind==='monster'
       ?monsterRayDistance(a,direction,length,value,radius)
       :rayCylinderDistance(a,direction,length,value.position,1.02+radius,2.35+radius);
      if(collision===null)continue;
      fx.fishConsumed.push(i);contacts++;
      world.goldfishImpactEvents??=[];
      world.goldfishImpactEvents.push({
       attackId:fx.id,fishIndex:i,time:now,position:a.map((v,j)=>v+direction[j]*collision)
      });
      if(world.goldfishImpactEvents.length>128)
       world.goldfishImpactEvents.splice(0,world.goldfishImpactEvents.length-128);
     }
     if(!contacts)continue;
     const center=[value.position[0],value.position[1]+(target.kind==='monster'?ENEMY_HEIGHT*.5:1),value.position[2]];
     const first=!(fx.hitTimes?.[key]);
     fx.hitTimes??={};fx.hitTimes[key]=now;
     // T1 normal direct damage = at most 3 per fish, 90 for all 30.
     // Persistent hit tracking already grants each fish ONE hit per target.
     // Preserve the 20%-strength rule for an inherited fusion echo.
     fx.damageSpent??={};
     const totalBudget=goldfishDirectHitBudget(fx.tier,fx.echo)*(fx.goldfishPowerScale??1);
     const remaining=Math.max(0,totalBudget-(fx.damageSpent[key]||0));
     const perFishCap=GOLDFISH_T1_DAMAGE_PER_FISH*Math.max(1,Math.min(5,fx.tier||1))*(fx.echo?.2:1)*(fx.goldfishPowerScale??1);
     const baseFish=fx.damage*1.25*GOLDFISH_DAMAGE_PER_FISH;
     const direct=Math.min(remaining,contacts*Math.min(perFishCap,baseFish));
     if(direct<=0)continue;
     const damageEventStart=world.damageEvents?.length||0;
     if(target.kind==='monster'){
      // Soaked/exposed damage multipliers cannot bypass the new budget.
      const amplification=(1+(effectActive(value,'expose',now)?.power||0))*
       (1+(effectActive(value,'soaked',now)?.power||0));
      const raw=Math.min(direct,remaining/Math.max(.001,amplification));
      const result=damageMonster(world,owner,raw,now,rng,'giant-goldfish',value,center);
      fx.damageSpent[key]=(fx.damageSpent[key]||0)+raw*amplification;
      if(result&&!result.defeated&&first){
       if(fx.echo)applyElementalHit(value,owner,{...itemById('goldfish'),gmTuning:fx.gmTuning},now,.2);
       else applyStatus(world,owner,value,itemById('goldfish'),{
        direction:fx.direction,charge:1,damage:fx.damage,qualityDuration:1
       },now);
       const moved=[value.position[0]+fx.direction[0]*(3+fx.tier*.7)*(fx.echo?.2:1)*(fx.gmTuning?.effectPower??1),value.position[1],value.position[2]+fx.direction[2]*(3+fx.tier*.7)*(fx.echo?.2:1)];
       if(insideArena(moved,-2)&&!insideArtSanctuary(moved))value.position=moved;
       value.effects??={};value.effects.stun={owner:fx.owner,power:fx.echo?.2:1,until:now+Math.round((fx.echo?160:800)*(fx.gmTuning?.effectDuration??1)),next:now+1000};
      }
     }else{
      const pvpDirect=Math.min(direct,contacts*(fx.pvpDamage??12)*1.08*GOLDFISH_DAMAGE_PER_FISH);
      const hit=damagePlayer(world,owner,value,pvpDirect,now,'goldfish',fx.origin,'giant-goldfish',center);
      fx.damageSpent[key]=(fx.damageSpent[key]||0)+pvpDirect;
      if(hit&&!hit.immune&&first){
       const profile=world.profiles[value.key];
       if(profile?.hp>0){
        if(fx.echo)applyElementalHit(profile,owner,{...itemById('goldfish'),gmTuning:fx.gmTuning},now,.2);
        else applyStatus(world,owner,profile,itemById('goldfish'),{
         direction:fx.direction,charge:1,damage:fx.pvpDamage,qualityDuration:1
        },now);
       }
       if(profile?.hitReaction){profile.hitReaction.stunMs=(fx.echo?100:300)*(fx.gmTuning?.effectDuration??1);profile.hitReaction.knockback=(fx.echo?2.8:14)*(fx.gmTuning?.effectPower??1);}
      }
     }
     splitGoldfishDamageNumbers(world,damageEventStart,contacts,center);
     changed=true;
    }
    if(fx.fishConsumed.length>=GOLDFISH_SCHOOL_COUNT)fx.expiresAt=now;
   }
  }else if(fx.kind==='fan'){
   // Each of the four tornado tracks has a deterministic, independently
   // wandering trajectory; collision and client animation use the same seed.
   for(let i=0;i<4;i++){
    const progress=Math.max(0,Math.min(1,next));
    const seed=i*1.618+fx.createdAt*.0003;
    const travel=fx.range*progress;
    const side=Math.sin(seed+progress*12)*2.8+Math.sin(seed*2.7+progress*27)*1.5;
    const right=[fx.direction[2],0,-fx.direction[0]];
    const p=fx.origin.map((v,j)=>v+fx.direction[j]*travel+right[j]*side);
    changed=sweptBuildingContacts(world,fx,now,p,p,(fx.echo?1.2:2.4)+fx.radius*.48,fx.damageRatio===0?0:fx.damage*.18,(fx.gmTuning?.ultimateIntervalMs??contactDamageIntervalMs({id:'fan'})))||changed;
    for(const target of targets){
     const value=target.value;if(value.key===fx.owner)continue;
     if(target.kind==='player'&&insideArtSanctuary(value.position))continue;
     const pos=value.position,dist=Math.hypot(pos[0]-p[0],pos[2]-p[2]),id2=value.id||value.key,key=id2; // All four tornadoes share a per-victim cooldown.
     // The rendered tornado is a finite 3-D column, not an infinite 2-D
     // hazard: a fighter flying above the visible vortex cannot be struck.
     const tornadoTop=p[1]+10*(1+(fx.tier-1)*.19),victimHeight=target.kind==='monster'?(value.bodyHeight||ENEMY_HEIGHT):2.35;
     if(pos[1]>tornadoTop||pos[1]+victimHeight<p[1]-1)continue;
     if(dist>(fx.echo?1.2:2.4)+fx.radius*.48||now-(fx.fanHits[key]||0)<(fx.gmTuning?.ultimateIntervalMs??contactDamageIntervalMs({id:'fan'})))continue;
     fx.fanHits[key]=now;
     const center=[value.position[0],value.position[1]+(target.kind==='monster'?ENEMY_HEIGHT*.5:1),value.position[2]];
     if(target.kind==='monster')damageMonster(world,owner,fx.damage*.18,now,rng,'tornado',value,center);
     else damagePlayer(world,owner,value,(fx.pvpDamage??10)*.10,now,'tornado',fx.origin,'tornado',center);
     const victim=target.kind==='monster'?value:world.profiles[value.key];
     if(victim){
      victim.effects??={};
      victim.effects.slow={owner:fx.owner,power:fx.echo?.08:.4,until:now+Math.round(1300*(1+(fx.tier-1)*.3)*(fx.echo?.2:1)),next:now+1000};
     }
     changed=true;
    }
   }
  }
  fx.lastAt=now;
 }
 const old=attacks.length;
 world.persistentAttacks=attacks.filter(v=>now<v.expiresAt);
 return changed||world.persistentAttacks.length!==old;
}

function damageMonster(world,profile,amount,now,rng,kind='normal',monster=world.monster,hitPosition=null,guardHit=!!profile?.guard,drawnSource=null,drawnOwner=null,drawnBossLevel=0,drawnWildLevel=0){
 if(guardFocusProtected(world,monster)||focusGuardSource(world,profile,drawnOwner))return null;
 const bossLevel=monster?.paperBrain?.owner?attackingBossLevel(world,profile,drawnSource,drawnBossLevel):0;
 const wildLevel=monster?.paperBrain?.owner&&!bossLevel?attackingWildLevel(world,profile,drawnSource,drawnWildLevel):0;
 const winner=drawnSource||profile?.key;
 if(profile?.guard){profile=world.profiles[profile.guard.owner];kind='monster';}
 if(monster?.paperBrain?.owner){
  if(insideArtSanctuary(monster.position)||monster.paperBrain.owner===profile?.key||sameCombatTeam(world,monster.paperBrain.owner,profile?.key))return null;
  if(profile?.ambientNpc)profile=null;
 }
 if(!monster?.active||drawingSanctuaryStaging(monster)||profile?.focusMode===true||profile?.ambientNpc===true)return null;
 if(monster.paperBrain)amount/=levelAttributeScale(monster.level);
 amount*=1+(effectActive(monster,'expose',now)?.power||0);amount*=1+(effectActive(monster,'soaked',now)?.power||0);
 if(bossLevel)amount=balancedBossDamage(monster,amount,now,bossLevel,true);
 else if(wildLevel)amount=balancedWildDamage(monster,amount,now,wildLevel,true);
 const hpLost=Math.min(monster.hp,amount);monster.hp=Math.max(0,monster.hp-hpLost);recordTempleDamage(world,{amount,kind,position:hitPosition||[monster.position[0],monster.position[1]+ENEMY_HEIGHT*.6,monster.position[2]],owner:profile?.key,target:monster.id,guardHit},now);monster.lastHitAt=now;
 // Damage credit still belongs to the owner, but aggro must identify the
 // physical source of the hit. A later status tick keeps the same paper ID.
 const guardianId=guardHit&&!monster.paperBrain?.owner?(typeof winner==='string'&&winner.startsWith('paper:')?winner.slice(6):winner?.paperBrain?.owner?winner.id:null):null;
 const attacker=guardianId||profile?.key;
 if(hpLost>0&&attacker){monster.aggroTarget=attacker;monster.aggroUntil=now+26000;}
 if(monster.hp>0)return {monsterId:monster.id,position:[monster.position[0],monster.position[1]+ENEMY_HEIGHT*.5,monster.position[2]],damage:+amount.toFixed(1),hp:monster.hp,defeated:false};
 const keeper=monster.paperBrain?.owner&&world.profiles[monster.paperBrain.owner];
 const boss=monster.boss===true&&!keeper;
 const coin=boss?9999+Math.min(40001,Math.floor(rng()*40002)):
  Math.floor(ECONOMY.monsterCoinMin+rng()*(ECONOMY.monsterCoinMax-ECONOMY.monsterCoinMin+1));
 const gear=boss?bossWeaponDrop(world,monster.level,rng):
  (monster.paperBrain&&!keeper?wildWeaponDrop(world,rng):null)??monsterDropRoll(rng,world.delistedShopItems,world.relistedShopItems);
 world.groundDrops.push({id:id(),kind:'coin',amount:coin,...(boss?{bossReward:true}:{}),position:[monster.position[0]-1,.4,monster.position[2]],createdAt:now,expiresAt:now+ECONOMY.groundDropLifetimeMs});
 if(gear)world.groundDrops.push({id:id(),...gear,...(boss?{bossReward:true}:{}),position:[monster.position[0]+1,.4,monster.position[2]],createdAt:now,expiresAt:now+ECONOMY.groundDropLifetimeMs});
 // Drawing scroll is a persistent entitlement, not a catalog item. Grant
 // it once to the real victorious player (also when their guardian lands
 // the fatal status hit); the normal coin/weapon loot still drops in-world.
 if(boss){
  const victor=profile&&!profile.ambientNpc?profile:drawnOwner&&world.profiles[drawnOwner];
  if(victor&&!victor.ambientNpc){
   const reward=bossArtistReward(world,monster,rng);
   if(reward){world.groundDrops.push({id:id(),...(reward.rewardKind==='monster'?{kind:'artist-boss-monster-reward',sourceId:reward.id,bossSpawnId:bossRewardSpawnId(world,monster),rewardMedia:reward.record.paper.media,name:reward.name,artistName:reward.artistName}:{kind:'artist-boss-reward',itemId:reward.id,bossSpawnId:bossRewardSpawnId(world,monster),artistName:reward.artistName||monster.artistName||''}),bossReward:true,position:[monster.position[0],.4,monster.position[2]+1],createdAt:now,expiresAt:now+ECONOMY.groundDropLifetimeMs});world.activity.itemsSpawned++;}
   else grantDrawing(victor,'gm-boss-scroll',now,'boss-defeat');
  }
 }
 monster.active=false;monster.defeatedAt=now;
 if(keeper)packGuard(world,keeper,monster,now,true);
 else if(monster.wildSpawnId)wildDrawingDefeated(world,monster,now);
 else if(monster.gmTest){world.monsters=world.monsters.filter(m=>m!==monster);}else monster.nextSpawnAt=now+ECONOMY.monsterIntervalMs;world.activity.itemsSpawned+=gear?2:1;
 world.monsterDeathEvents??=[];
 world.monsterDeathEvents.push({id:id(),monsterId:monster.id,time:now,position:[monster.position[0],monster.position[1]+ENEMY_HEIGHT*.5,monster.position[2]],...(boss?{boss:true}:{})});
 if(world.monsterDeathEvents.length>48)world.monsterDeathEvents.splice(0,world.monsterDeathEvents.length-48);
 drawnKillReward(world,winner,monster.level,120,now,drawnOwner);
 if(profile)awardPlayerKillXp(world,profile,120,now,guardHit);return {monsterId:monster.id,position:[monster.position[0],monster.position[1]+ENEMY_HEIGHT*.5,monster.position[2]],damage:+amount.toFixed(1),hp:0,defeated:true};}
// Both ambient patrol and combat pathfinding share these server-owned solid
// house colliders. Sweep each stride to prevent tunnelling across thin walls;
// deterministic sliding preserves movement without entering a facade.
export function moveMonster(world,monster,target,distance,guardPeers=null){
 const position=monster.position,dx=target[0]-position[0],dz=target[2]-position[2];
 if(Math.hypot(dx,dz)<1e-6||distance<=0)return false;
 const angle=Math.atan2(dz,dx),radius=Math.max(.35,Math.min(1.2,(monster.bodyRadius||.65)*.8));
 const startX=position[0],startZ=position[2];
 // All tested points are within the stride plus the existing 18m escape
 // search of the original position. Filter once, then retain precisely the
 // same circle test for every sweep/recovery sample. Never skip a collider.
 // In a crowded exhibition this avoids hundreds of repeated complete house
 // scans per embedded creature, without changing the search or its result.
 const reach=18+distance,nearby=[];
 for(const s of world.structures||[]){
  const r=structureRadius(s)+1.1,x=s.position?.[0]||0,z=s.position?.[2]||0;
  if(Math.abs(x-startX)<=reach+r&&Math.abs(z-startZ)<=reach+r)nearby.push({position:s.position,r});
 }
 const guardian=!!monster.paperBrain?.owner;
 const valid=(x,z)=>{
  const p=[x,position[1]||0,z];
  if(!insideArena(p,-2)||(!guardian&&insideArtSanctuary(p))||
    monster.wildSpawnId&&!keepWildSpacing(world,monster,p,7))return null;
  if(nearby.some(s=>distance2d(p,s.position)<s.r))return null;
  return guardian?cityGuardianTraversalHeight(x,z,p[1],world.cityDamage||{},radius):
   cityBlocked(x,z,p[1],world.cityDamage||{},radius)?null:p[1];
 };
 // Historical saves/spawn locations may already sit inside a house. Move
 // an embedded monster to the nearest reachable exterior before pathing.
 if(valid(startX,startZ)===null){
  for(let r=1;r<=18;r+=.75){
   let recovered=false;
   for(let a=0;a<16;a++){
    const theta=a*Math.PI/8,ex=startX+Math.cos(theta)*r,ez=startZ+Math.sin(theta)*r;
    const height=valid(ex,ez);if(height!==null){position[0]=ex;position[2]=ez;if(guardian)position[1]=height;recovered=true;break;}
   }
   if(recovered)break;
  }
  if(valid(position[0],position[2])===null)return false;
 }
 // A companion may slide past (or actively move out of) an already
 // overlapping sibling. Never let its next stride move closer if they
 // start inside the clearance. Restrict only sibling movement, not hits,
 // casts, wild monsters, or other owners.
 const separated=(x,z)=>{
  for(const peer of guardPeers){
   if(peer===monster||!peer.active||!(peer.hp>0))continue;
   const dx=peer.position[0]-position[0],dz=peer.position[2]-position[2];
   const before=dx*dx+dz*dz,after=(peer.position[0]-x)**2+(peer.position[2]-z)**2;
   const gap=Math.max(1.8,Math.min(5,((monster.bodyRadius||ENEMY_RADIUS)+(peer.bodyRadius||ENEMY_RADIUS))*.8));
   if(before<gap*gap?after<=before+1e-8:after<gap*gap)return false;
  }
  return true;
 };
 for(const offset of [0,.68,-.68,1.2,-1.2,Math.PI]){
  const dirX=Math.cos(angle+offset),dirZ=Math.sin(angle+offset);
  const steps=Math.max(1,Math.ceil(distance/.5));
  let safe=true,height=position[1]||0;
  for(let j=1;j<=steps;j++){
   const x=position[0]+dirX*distance*j/steps,z=position[2]+dirZ*distance*j/steps;
   const sampleHeight=valid(x,z);
   if(sampleHeight===null||guardPeers?.length&&!separated(x,z)){safe=false;break;}
   height=sampleHeight;
  }
  if(!safe)continue;
  position[0]+=dirX*distance;position[2]+=dirZ*distance;
  if(guardian)position[1]=height;
  return true;
 }
 return false;
}
function hashString(value){let hash=2166136261;for(const char of String(value)){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619);}return hash>>>0;}

export const CATALOG_VIEW=Object.freeze(ITEMS.map(item=>Object.freeze({...item})));
export const SHOP_VIEW=Object.freeze(SHOP_ITEMS.map(item=>Object.freeze({...item})));

export function setSkyBaseColor(world,isGM,color){
 if(!isGM)return {error:'GM only'};
 if(typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color))return {error:'Invalid sky color'};
 world.environment={...world.environment,skyBaseColor:color.toLowerCase()};
 world.revision=(world.revision||0)+1;
 return {notice:'Sky color saved for all players',environment:clone(world.environment)};
}
export function removeSelectedArtworks(world,isGM,ids){
 if(!isGM)return {error:'GM only'};
 if(!Array.isArray(ids)||!ids.length||ids.length>128||ids.some(id=>typeof id!=='string'))return {error:'Select artwork to delete'};
 const selected=new Set(ids),records=world.customArtworks||[],originals=new Set(PLATFORMS.map(p=>p.id)),available=new Set(artworkDefinitions(world).map(p=>p.id));
 if([...selected].some(id=>!available.has(id)))return {error:'Artwork list changed. Reload and retry.'};
 // Original packaged media stays in the repository; tombstones suppress only
 // its display/interaction, not its platform or coin. Uploaded media may be
 // deleted only when no other retained artwork references it.
 world.removedArtworkIds=[...new Set([...(world.removedArtworkIds||[]),...[...selected].filter(id=>originals.has(id))])];
 world.customArtworks=records.filter(a=>!selected.has(a.id));
 const retained=new Set(world.customArtworks.map(a=>a.mediaId));
 const media=[...new Set(records.filter(a=>selected.has(a.id)).map(a=>a.mediaId).filter(id=>id&&!retained.has(id)))];
 for(const id of selected){delete world.artworks?.[id];delete world.artworkLayout?.[id];delete world.artworkLayoutHistory?.[id];}
 world.pendingArtworkFlights=(world.pendingArtworkFlights||[]).filter(f=>!selected.has(f.event?.platformId));
 world.revision=(world.revision||0)+1;
 return {notice:selected.size+' artwork(s) removed',removedArtworks:selected.size,removedArtworkIds:[...selected],removedArtworkMediaIds:media};
}

export function removeOwnArtwork(world,actor,id){
 if(actor.role!=='fighter'||typeof id!=='string')return {error:'Join as a fighter to delete your artwork'};
 const record=(world.customArtworks||[]).find(a=>a.id===id&&a.owner===actor.key);
 if(!record)return {error:'You can only delete your own uploaded artwork'};
 if(world.artworks?.[id]?.holder||(world.pendingArtworkFlights||[]).some(f=>f.event?.platformId===id))return {error:'Wait until the artwork is no longer held or in flight'};
 return removeSelectedArtworks(world,true,[id]);
}
