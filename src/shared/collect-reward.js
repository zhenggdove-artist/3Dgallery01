export const COLLECT_TARGET=10;
export function distinctSales(profile){return Object.keys(profile?.collectorSoldArtworks||{}).length;}
export function grantCollectionCanvas(profile,comments,sales,now=Date.now()){
 if(!profile||profile.collectRewardGranted||Math.max(comments,sales)<COLLECT_TARGET)return false;
 profile.collectRewardGranted=true;
 profile.wingDesignCredits=(Number(profile.wingDesignCredits)||0)+1;
 if(profile.key?.startsWith('guest:'))profile.gmGuestWingCredits=(Number(profile.gmGuestWingCredits)||0)+1;
 profile.lastWingCanvasGrant={id:crypto.randomUUID(),time:now,quantity:1,source:'collect'};
 return true;
}

// One free personalised wing entitlement per persistent profile, granted on join.
export function grantWelcomeWing(profile,now=Date.now()){
 if(!profile||profile.welcomeWingGrantedV1===true)return false;
 profile.wingDesignCredits=(Number(profile.wingDesignCredits)||0)+1;
 if(profile.key?.startsWith('guest:'))profile.gmGuestWingCredits=(Number(profile.gmGuestWingCredits)||0)+1;
 profile.welcomeWingGrantedV1=true;
 profile.lastWingCanvasGrant={id:crypto.randomUUID(),time:now,quantity:1,source:'welcome'};
 return true;
}

// New entrants get three monster scrolls alongside the existing welcome wing.
export function grantWelcomeMonster(profile,firstEntry){
 if(!profile||firstEntry!==true||profile.welcomeMonsterGrantedV1===true)return false;
 const count=Number.isSafeInteger(profile.monsterScrolls)?Math.max(0,profile.monsterScrolls):0;
 if(count>Number.MAX_SAFE_INTEGER-3)return false;
 profile.monsterScrolls=count+3;
 profile.welcomeMonsterGrantedV1=true;
 return true;
}

// One first-login grant, never replenished on a saved-account reconnect or
// after spending them. Existing profiles retain their exact balances.
export function grantWelcomeMask(profile,firstEntry){
 if(!profile||firstEntry!==true||profile.welcomeMaskGrantedV484===true)return false;
 const count=Number.isSafeInteger(profile.maskScrolls)?Math.max(0,profile.maskScrolls):0;
 if(count>Number.MAX_SAFE_INTEGER-3)return false;
 profile.maskScrolls=count+3;profile.welcomeMaskGrantedV484=true;return true;
}

// Exhibition participation is a separate, permanent entitlement. It is
// independent of GM gifts and boss loot and survives spending/deleting works.
export function grantExhibitionBossScroll(profile,now=Date.now()){
 if(!profile||typeof profile.key!=='string'||!profile.key||profile.ambientNpc||profile.exhibitionBossScrollGrantedV506===true)return false;
 const count=Number.isSafeInteger(profile.bossScrolls)?Math.max(0,profile.bossScrolls):0;
 if(count>=Number.MAX_SAFE_INTEGER)return false;
 profile.bossScrolls=count+1;
 profile.exhibitionBossScrollGrantedV506=true;
 profile.lastWingCanvasGrant={id:'exhibition-boss-v506',time:now,quantity:1,source:'exhibition',reward:'boss'};
 return true;
}

// Backfill every currently exhibiting account once, including offline artists.
// Match the authoritative uploader/owner key, never editable artist names.
export function migrateExhibitionBossScrolls(world,now=Date.now()){
 if(world.exhibitionBossScrollMigrationV506===true)return 0;
 const removed=new Set(world.removedArtworkIds||[]);
 let granted=0;
 for(const record of world.customArtworks||[]){
  if(!record.owner||removed.has(record.id)||!Object.hasOwn(world.profiles||{},record.owner))continue;
  const profile=world.profiles[record.owner];
  if(profile?.key===record.owner&&grantExhibitionBossScroll(profile,now))granted++;
 }
 world.exhibitionBossScrollMigrationV506=true;
 if(granted)world.revision=(world.revision||0)+1;
 return granted;
}
