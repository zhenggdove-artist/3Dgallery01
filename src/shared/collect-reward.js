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
