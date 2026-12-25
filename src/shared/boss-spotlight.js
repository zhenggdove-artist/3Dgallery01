import {bossArtistRewardCandidates} from './artist-market.js';
import {normalizeEntrySettings} from './entry-settings.js';

// Only public credits and IDs are returned. The original artist's private
// account key, unrelated inventory and paper rig are not exposed.
function featuredBoss(world){
 const {seasonBossId:selected}=normalizeEntrySettings(world.entrySettings);
 const entries=world.wildMonsterSpawns||[];
 const eligible=b=>b?.boss===true&&b.enabled===true&&typeof b.paper?.media==='string';
 return selected?entries.find(b=>b.id===selected&&eligible(b)):entries.findLast(eligible);
}
const artRevision=item=>item.updatedAt||item.createdAt||0;
export function bossRewardArtView(world,id,revision){
 if(typeof id!=='string'||!Number.isSafeInteger(revision)||revision<0)return null;
 const boss=featuredBoss(world),item=boss&&bossArtistRewardCandidates(world,boss)[0];
 if(!item||item.id!==id||artRevision(item)!==revision||!['painted-wing','painted-mask'].includes(item.design))return null;
 const {design,strokes}=item;
 // This is exactly the currently displayed reward, not a catalogue or owner lookup.
 // Project only rendering fields. Do not expose profile keys or item stats.
 if(design==='painted-mask')return {id,design,artRevision:revision,strokes:strokes||[]};
 const {color,outline,contours,shape,scaleX,scaleY,offsetX,offsetY}=item;
 return {id,design,artRevision:revision,color,outline,contours,shape,scaleX,scaleY,offsetX,offsetY,strokes:strokes||[]};
}
export function bossSpotlightView(world){
 const {bossArtistTitle,bossFoil,revision:foilRevision}=normalizeEntrySettings(world.entrySettings),boss=featuredBoss(world);
 if(!boss)return {boss:null};
 const p=world.profiles?.[boss.artistKey],wanted=p?.wanted&&!p.wanted.hidden?p.wanted:null;
 const artist={name:wanted?.name||boss.artistName||'',quote:wanted?.quote||'',avatar:wanted?.avatar||null,crop:wanted?.crop||null,website:wanted?.website||''};
 const rewards=bossArtistRewardCandidates(world,boss);
 const reward=rewards[0];
 return {boss:{id:boss.id,name:boss.name,media:boss.paper.media,artist,artistTitle:bossArtistTitle,foil:bossFoil,foilRevision,
  reward:reward?{id:reward.id,name:reward.name,kind:reward.rewardKind==='monster'?'monster':reward.design==='painted-mask'?'headwear':'wing',artistName:reward.artistName||artist.name,...(reward.rewardKind==='monster'?{media:reward.record.paper.media}:{artRevision:artRevision(reward)}),count:rewards.length}:null}};
}
