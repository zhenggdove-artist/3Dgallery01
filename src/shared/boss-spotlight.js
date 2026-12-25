import {bossArtistRewardCandidates} from './artist-market.js';
import {normalizeEntrySettings} from './entry-settings.js';

// Only public credits and IDs are returned. The original artist's private
// account key, unrelated inventory and paper rig are not exposed.
export function bossSpotlightView(world){
 const {seasonBossId:selected,bossArtistTitle,bossFoil}=normalizeEntrySettings(world.entrySettings);
 const entries=world.wildMonsterSpawns||[];
 const eligible=b=>b?.boss===true&&b.enabled===true&&typeof b.paper?.media==='string';
 const boss=selected?entries.find(b=>b.id===selected&&eligible(b)):entries.findLast(eligible);
 if(!boss)return {boss:null};
 const p=world.profiles?.[boss.artistKey],wanted=p?.wanted&&!p.wanted.hidden?p.wanted:null;
 const artist={name:wanted?.name||boss.artistName||'',quote:wanted?.quote||'',avatar:wanted?.avatar||null,crop:wanted?.crop||null,website:wanted?.website||''};
 const rewards=bossArtistRewardCandidates(world,boss);
 const reward=rewards[0];
 return {boss:{id:boss.id,name:boss.name,media:boss.paper.media,artist,artistTitle:bossArtistTitle,foil:bossFoil,
  reward:reward?{id:reward.id,name:reward.name,kind:reward.rewardKind==='monster'?'monster':reward.design==='painted-mask'?'headwear':'wing',artistName:reward.artistName||artist.name,...(reward.rewardKind==='monster'?{media:reward.record.paper.media}:{}),count:rewards.length}:null}};
}
