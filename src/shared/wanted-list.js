import {normalizeZalgo,normalizeWantedAlign} from './wanted-style.js';
import {insideArena,PLATFORMS,seededHouse,gmHouseBlocked} from './arena.js';
import {cityBlocked,cityGroundHeight} from './city-layout.js';
export const WANTED_PAGE_SIZE=6;
export function normalizeWantedBackgroundCrop(value){const axis=v=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(100,v)):50;return {x:axis(value?.x),y:axis(value?.y)};}
export function normalizeWantedZoom(v){return typeof v==='number'&&Number.isFinite(v)?Math.max(1,Math.min(3,Math.round(v*100)/100)):1;}
export function normalizeWantedFlash(v){return {enabled:v?.enabled===true,color:/^#[0-9a-f]{6}$/i.test(v?.color||'')?v.color.toLowerCase():'#ffffff',hz:typeof v?.hz==='number'&&Number.isFinite(v.hz)?Math.max(.25,Math.min(2,Math.round(v.hz*100)/100)):1};}
export function wantedSettings(world){const s=world.wantedSettings||{};return {label:s.label||'Wanted List',background:s.background||null,color:/^#[0-9a-f]{6}$/i.test(s.color||'')?s.color:'#422943',fontSize:Math.max(8,Math.min(30,Number(s.fontSize)||13)),backgroundCrop:normalizeWantedBackgroundCrop(s.backgroundCrop),backgroundZoom:normalizeWantedZoom(s.backgroundZoom),flash:normalizeWantedFlash(s.flash),align:normalizeWantedAlign(s.align),zalgo:normalizeZalgo(s.zalgo),revision:Math.max(0,Number(s.revision)||0)};}
const authorKey=v=>String(v||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
export function wantedArtworks(world,key,index=null){
 const profile=world.profiles?.[key],name=authorKey(profile?.wanted?.name);
 const records=index||buildWantedArtworkIndex(world);
 const credited=[],legacy=[],all=records.all;
 // Resolve the known exhibition credit to its unique registered handle,
 // independently of title. Navigation does not transfer ownership or edit rights.
 const aliasCredit='e_missed(daria zhernakova)',aliasHandle='e_missed';
 const aliasName=v=>authorKey(v).replace(/\s*\(\s*/g,'(').replace(/\s*\)\s*/g,')');
 let linkAlias=false,otherCredits=null;
 if(name===aliasHandle){
  const profiles=Object.values(world.profiles||{});
  const handles=profiles.filter(p=>authorKey(p.wanted?.name)===aliasHandle);
  const hasExactCredit=profiles.some(p=>aliasName(p.wanted?.name)===aliasCredit);
  linkAlias=handles.length===1&&handles[0]===profile&&!hasExactCredit;
  if(linkAlias)otherCredits=new Set(profiles.filter(p=>p!==profile&&p.wanted).map(p=>aliasName(p.wanted.name)));
 }
 if(!linkAlias){
  if(name)credited.push(...(records.byCredit.get(name)||[]));
  if(profile?.admin===true)legacy.push(...records.originalUncredited);
  legacy.push(...(records.byOwner.get(key)||[]));
 }else for(const art of all){
  const layout=world.artworkLayout?.[art.id],author=authorKey(layout?.author??art.author);
  const credit=linkAlias?aliasName(author):author;
  // Include this artist's own older-credit uploads, but never override
  // another registered artist's explicit credit.
  if(author&&name&&(author===name||linkAlias&&(credit===aliasCredit||
     art.owner===key&&!otherCredits.has(credit))))credited.push(art);
  else if(!author&&(art.owner===key||art.original&&profile?.admin===true))legacy.push(art);
 }
 // Explicit displayed credit takes priority. Original uncredited gallery works
 // are legacy GM works; never treat a differently credited work as the GM's.
 const works=[...credited,...legacy],order=profile?.wantedArtworkOrder;
 if(!Array.isArray(order)||!order.length)return works;
 const rank=new Map(order.map((id,i)=>[id,i]));
 return works.sort((a,b)=>(rank.get(a.id)??Infinity)-(rank.get(b.id)??Infinity));
}
// Build once per page request: no extra reads, no profile × artwork scan.
function buildWantedArtworkIndex(world){
 const removed=new Set(world.removedArtworkIds||[]),all=[
  ...PLATFORMS.filter(p=>!removed.has(p.id)).map(p=>({id:p.id,position:p.artPosition,original:true,platform:p})),
  ...(world.customArtworks||[]).filter(a=>!removed.has(a.id))
 ];
 const byCredit=new Map(),byOwner=new Map(),originalUncredited=[];
 const add=(map,key,art)=>{let list=map.get(key);if(!list)map.set(key,list=[]);list.push(art);};
 for(const art of all){
  const credit=authorKey(world.artworkLayout?.[art.id]?.author??art.author);
  if(credit)add(byCredit,credit,art);
  else if(art.original)originalUncredited.push(art);
  else add(byOwner,art.owner,art);
 }
 return {all,byCredit,byOwner,originalUncredited};
}
const artworkSummary=(world,a)=>({id:a.id,title:String(world.artworkLayout?.[a.id]?.title||a.title||a.platform?.title||a.id)});
export function wantedArtworkSummaries(world,key){
 return wantedArtworks(world,key).map(a=>artworkSummary(world,a));
}
export function setWantedArtworkOrder(world,key,ids){
 const profile=world.profiles?.[key];if(!profile?.wanted)throw Error('Register in Wanted List first');
 const current=wantedArtworks(world,key).map(a=>a.id),allowed=new Set(current);
 if(!Array.isArray(ids)||ids.length!==current.length||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!allowed.has(id)))throw Error('Artwork list changed. Reopen Wanted List and try again.');
 if(current.every((id,i)=>id===ids[i]))return false;
 profile.wantedArtworkOrder=ids.slice();return true;
}
export function wantedPage(world,page=0,seed=0){
 const profiles=Object.values(world.profiles||{}).filter(p=>p.wanted&&!p.wanted.hidden).sort((a,b)=>a.wanted.createdAt-b.wanted.createdAt||a.key.localeCompare(b.key));
 // Resolve credits once, before slicing. Preserve seeded random exposure
 // among exhibiting artists; empty profiles are never in the random pool.
 const records=buildWantedArtworkIndex(world),worksByKey=new Map(),exhibiting=[],empty=[];
 for(const p of profiles){const works=wantedArtworks(world,p.key,records);worksByKey.set(p.key,works);(works.length?exhibiting:empty).push(p);}
 if(exhibiting.length>WANTED_PAGE_SIZE){let state=(Number(seed)>>>0)||0x9e3779b9;const pool=[...exhibiting],first=[];for(let i=0;i<WANTED_PAGE_SIZE;i++){state=(Math.imul(state,1664525)+1013904223)>>>0;first.push(pool.splice(Math.floor(state/4294967296*pool.length),1)[0]);}exhibiting.splice(0,exhibiting.length,...first,...pool);}
 const ordered=exhibiting.concat(empty),pages=Math.max(1,Math.ceil(ordered.length/WANTED_PAGE_SIZE)),index=Math.max(0,Math.min(pages-1,Math.floor(Number(page)||0)));
 return {page:index,pages,total:ordered.length,entries:ordered.slice(index*WANTED_PAGE_SIZE,(index+1)*WANTED_PAGE_SIZE).map(p=>{const works=worksByKey.get(p.key);return {key:p.key,...p.wanted,level:p.level||1,kills:p.wantedKills||0,deaths:p.wantedDeaths||0,hasArtwork:works.length>0,artworkIds:works.map(a=>a.id).filter(id=>typeof id==='string'&&id.length),artworkSummaries:works.filter(a=>typeof a.id==='string'&&a.id.length).map(a=>artworkSummary(world,a))};}),settings:wantedSettings(world)};
}
export function wantedProfile(input,previous,now){
 const name=String(input.name||'').trim(),website=String(input.website||'').trim(),quote=String(input.quote||'').trim();
 if(!name||name.length>24||/[<>\x00-\x1f]/.test(name))throw Error('Artist name: 1–24 characters');
 if(quote.length>160||website.length>300)throw Error('Statement or website too long');
 if(website){let u;try{u=new URL(website)}catch{throw Error('Enter a complete HTTPS or HTTP website URL')};if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw Error('Invalid website URL');}
 const crop=input.crop||{},n=(v,d)=>Number.isFinite(Number(v))?Math.min(100,Math.max(0,Number(v))):d;
 return {name,website,quote,avatar:input.avatar??previous?.avatar??null,crop:{x:n(crop.x,50),y:n(crop.y,50)},useName:input.useName===true,hidden:previous?.hidden===true,createdAt:previous?.createdAt||now};
}
export function wantedDestination(world,key,now=Date.now(),rng=Math.random,previousId=null,selectedId=undefined){
 const candidates=wantedArtworks(world,key);
 // An explicit target never falls back to another artwork. Retain the old
 // random route only for older clients that omit the target entirely.
 if(selectedId!==undefined){if(typeof selectedId!=='string'||!selectedId)return null;const art=candidates.find(a=>a.id===selectedId);return art?destinationForCandidates(world,[art],now,false):null;}for(let i=candidates.length-1;i>0;i--){const j=Math.min(i,Math.max(0,Math.floor(rng()*(i+1))));[candidates[i],candidates[j]]=[candidates[j],candidates[i]];}
 const previous=candidates.findIndex(a=>a.id===previousId);if(previous>=0)candidates.push(candidates.splice(previous,1)[0]);
 return destinationForCandidates(world,candidates,now,false);
}
export function gmArtworkDestination(world,id,now=Date.now()){
 if(typeof id!=='string'||(world.removedArtworkIds||[]).includes(id))return null;
 const p=PLATFORMS.find(p=>p.id===id),art=(world.customArtworks||[]).find(a=>a.id===id)||(p?{id,position:p.artPosition,platform:p}:null);
 if(!art)return null;return destinationForCandidates(world,[art],now,true);
}
export function availableOwnArtwork(world,key,id,now=Date.now()){
 const art=(world.customArtworks||[]).find(a=>a.id===id&&a.owner===key);
 if(!art||(world.removedArtworkIds||[]).includes(id))return null;
 const state=world.artworks?.[id];
 if(state?.holder||Number(state?.availableAt)>now)return null;
 return art;
}
export function ownArtworkDestination(world,key,id,now=Date.now()){
 const art=availableOwnArtwork(world,key,id,now);
 return art?destinationForCandidates(world,[art],now,false):null;
}
function destinationForCandidates(world,candidates,now,allowUnavailable){
 const dims={cube:[2,2,2],bar:[6,2,2],cylinder:[2,2,2],wall:[5,2.5,.45],column:[1.4,4,1.4],platform:[4,.7,4],house:[5,3.8,4],tree:[1.2,4,1.2]};
 for(const art of candidates){
  const state=world.artworks?.[art.id],unavailable=!!state?.holder||Number(state?.availableAt)>now;if(unavailable&&!allowUnavailable)continue;
  const layout=world.artworkLayout?.[art.id],p=layout?.position||art.position;
  if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))continue;
  const rawYaw=layout?.rotation?.[1]??art.platform?.artYaw??0,yaw=Number.isFinite(rawYaw)?rawYaw:0;
  const reach=Math.max(4,Math.min(12,3+Math.abs(layout?.scale?.[2]||1)));
  for(const distance of [reach,reach+2,reach+4])for(const angle of [yaw,yaw+Math.PI/4,yaw-Math.PI/4,yaw+Math.PI/2,yaw-Math.PI/2,yaw+Math.PI]){
   const x=p[0]+Math.sin(angle)*distance,z=p[2]+Math.cos(angle)*distance;
   let y=cityGroundHeight(x,z,p[1]+.5,world.cityDamage||{});
   // Exhibition decks are fixed fixtures, not attached to a moved artwork.
   // Respect the current GM overrides and never use the old procedural discs.
   for(const deck of PLATFORMS){const k='display:'+deck.id;if((world.removedPlatformIds||[]).includes(k)||(world.removedArtworkIds||[]).includes(deck.id))continue;const override=world.platformOverrides?.[k],center=override?.position||[deck.position[0],deck.size[1],deck.position[2]],radius=override?.radius??world.artworkLayout?.[deck.id]?.platformRadius??4.8;if(center[1]<=p[1]+.5&&Math.hypot(x-center[0],z-center[2])<radius)y=Math.max(y,center[1]);}
   for(const d of world.floatingPlatforms||[])if(Math.hypot(x-d.position[0],z-d.position[2])<d.radius*2&&d.position[1]<=p[1]+.5)y=Math.max(y,d.position[1]);
   const pos=[x,y,z];
   if(!pos.every(Number.isFinite)||!insideArena(pos,-2)||cityBlocked(x,z,y+.002,world.cityDamage||{},.5))continue;
   if(gmHouseBlocked(world.structures,x,z,y,.5)||(world.structures||[]).some(s=>{if(seededHouse(s))return false;const d=dims[s.kind]||[2,2,2];return y<d[1]&&Math.abs(x-s.position[0])<d[0]/2+.5&&Math.abs(z-s.position[2])<d[2]/2+.5;}))continue;
   return {id:art.id,position:pos,rotation:Math.atan2(p[0]-x,p[2]-z),lookAt:p,...(allowUnavailable&&unavailable?{savedLocation:true}:{})};
  }
 }
 return null;
}
export function countWantedDeath(target,source){target.wantedDeaths=(target.wantedDeaths||0)+1;if(source&&source.key!==target.key)source.wantedKills=(source.wantedKills||0)+1;}
