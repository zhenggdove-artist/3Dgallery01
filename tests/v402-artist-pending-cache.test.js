import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeCombatWorld,forkCombatWorld} from '../cloudflare/combat-world-cache.js';

test('offline artist earnings remain lazy and byte-identical in unrelated combat ticks',()=>{
 const buyers=Object.fromEntries(Array.from({length:1000},(_,i)=>['buyer-'+i,true]));
 const gift={id:'gift',coins:1000,count:1000,buyers};
 const initial={profiles:{artist:{key:'artist',hp:100,wallet:25,artistMarketPending:gift},fighter:{key:'fighter',hp:100}}};
 const encoded=encodeCombatWorld(initial),copy=forkCombatWorld(encoded);
 assert.equal(typeof Object.getOwnPropertyDescriptor(copy.profiles.artist,'artistMarketPending').get,'function');
 copy.profiles.fighter.hp=90;
 const updated=encodeCombatWorld(copy,encoded);
 assert.equal(updated.profiles.get('artist'),encoded.profiles.get('artist'));
 assert.deepEqual(JSON.parse(updated.payload).profiles.artist.artistMarketPending,gift);
 assert.equal(typeof Object.getOwnPropertyDescriptor(copy.profiles.artist,'artistMarketPending').get,'function');
 const edit=forkCombatWorld(updated);edit.profiles.artist.artistMarketPending.coins+=25;edit.profiles.artist.artistMarketPending.buyers.newBuyer=true;
 const edited=encodeCombatWorld(edit,updated);
 assert.equal(JSON.parse(edited.payload).profiles.artist.artistMarketPending.coins,1025);
 assert.equal(JSON.parse(edited.payload).profiles.artist.artistMarketPending.buyers.newBuyer,true);
 assert.deepEqual(JSON.parse(updated.payload).profiles.artist.artistMarketPending,gift);
 const claimed=forkCombatWorld(edited);delete claimed.profiles.artist.artistMarketPending;
 assert.equal(JSON.parse(encodeCombatWorld(claimed,edited).payload).profiles.artist.artistMarketPending,undefined);
});
