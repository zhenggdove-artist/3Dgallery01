// Isolated room handover integration. Call against a detached authoritative
// room state only after its authenticated source lease is frozen. Commit the
// resulting profile changes while holding the canonical writer fence.
// Do not accept client-provided guard records or a complete room snapshot.
import {reconcileGuardPresence} from '../src/shared/temple-rules.js';

export function parkRoomGuardians(world,profile,now){
 if(typeof profile!=='string'||!Object.hasOwn(world.profiles,profile))return false;
 return reconcileGuardPresence(world,[],now,profile);
}
export function resumeRoomGuardians(world,actor,now){
 if(actor?.role!=='fighter'||typeof actor.key!=='string'||!Object.hasOwn(world.profiles,actor.key))return false;
 return reconcileGuardPresence(world,[actor],now,actor.key);
}
