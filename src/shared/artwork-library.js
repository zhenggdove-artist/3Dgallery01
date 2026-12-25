import {grantExhibitionBossScroll} from './collect-reward.js';
import {PLATFORMS,ARENA_RADIUS,insideSafeZone} from './arena.js';
export const ARTWORK_CENTRAL_ZONE_ERROR='Artworks cannot be placed inside the central WRITE circle.';
export const insideArtworkNoPlacementZone=position=>Array.isArray(position)&&position.length===3&&position.every(Number.isFinite)&&insideSafeZone(position);
export const ARTWORK_MAX_SCALE=20;
export const ARTWORK_LAYOUT_BOUNDS=Object.freeze({radius:ARENA_RADIUS+5,minY:-2,maxY:60});
export const LABEL_STYLE_DEFAULTS=Object.freeze({labelBackground:'#000000',labelColor:'#ffffff',labelFontSize:44,labelWidth:3.5,labelHeight:.492,labelOffsetX:0,labelOffsetY:0,labelRevealDistance:12,labelNearFadeDistance:3,labelNearMinOpacity:0});
export const LABEL_STYLE_BATCH_FIELDS=Object.freeze(['labelBackground','labelColor','labelFontSize','labelWidth','labelHeight']);
export const APPEARANCE_DEFAULTS={depth:.1,brightness:1,contrast:1,saturation:1,blackPoint:0,tint:'#ffffff',...LABEL_STYLE_DEFAULTS};
export const PNG_APPEARANCE_DEFAULTS=Object.freeze({depth:0,brightness:.4,contrast:1,saturation:1.43,blackPoint:.1,tint:'#ffffff',...LABEL_STYLE_DEFAULTS});
export const artworkAppearanceDefaults=record=>record?.format==='png'||record?.mime==='image/png'||record?.type==='image/png'||record?.mimeType==='image/png'?PNG_APPEARANCE_DEFAULTS:APPEARANCE_DEFAULTS;
export function validateAppearance(value={},record=null){
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const out={...artworkAppearanceDefaults(record),...value};
 for(const [key,min,max] of [
  ['depth',0,2],['brightness',0,3],['contrast',0,3],['saturation',0,3],
  ['blackPoint',0,.95],['labelFontSize',18,120],['labelWidth',.5,12],
  ['labelHeight',.18,4],['labelOffsetX',-10,10],['labelOffsetY',-10,10],['labelRevealDistance',3,80],['labelNearFadeDistance',0,20],['labelNearMinOpacity',0,1]
 ])if(typeof out[key]!=='number'||!Number.isFinite(out[key])||out[key]<min||out[key]>max)return null;
 for(const key of ['tint','labelBackground','labelColor'])
  if(!/^#[0-9a-f]{6}$/i.test(out[key]))return null;
 return out;
}
export function labelStyleOnly(appearance){
 return Object.fromEntries(LABEL_STYLE_BATCH_FIELDS.map(key=>[key,appearance[key]]));
}
// Interactive pickup radius grows with a GM-scaled artwork's physical footprint.
// Client and server share the same reach contract; the server adds only
// a 1m synchronization allowance to the horizontal distance;
// neither side changes the authoritative artwork layout or throw mechanics.
export function artworkPickupReach(layout){
 const scale=Array.isArray(layout?.scale)?layout.scale:[1,1,1];
 const horizontalScale=Math.max(1,Number(scale[0])||1,Number(scale[2])||1);
 const verticalScale=Math.max(1,Number(scale[1])||1);
 return {
  horizontal:Math.min(12,4.2+1.2*(Math.min(20,horizontalScale)-1)),
  vertical:Math.min(16,Math.max(8,2.5*Math.min(20,verticalScale)+1.5))
 };
}
// Match the uploaded IMAGE FILENAME, not only the editable display title.
// Existing rooms use both '22' and '22.png' (possibly including a path),
// so the former title-only migration could silently skip the stuck work.
export function isArtwork22(record){
 if(!record||typeof record!=='object')return false;
 const names=[record.title,record.fileName,record.filename,record.originalName,
  record.originalFilename,record.sourceFilename,record.mediaFilename,
  record.media?.filename,record.media?.name];
 return names.some(v=>typeof v==='string'&&
  /(?:^|[\\/])22(?:\.(?:png|jpe?g|webp|gif|avif))?$/i.test(v.trim()));
}
export function artworkDefinitions(world){return [...PLATFORMS.filter(p=>!(world?.removedArtworkIds||[]).includes(p.id)),...(world?.customArtworks||[]).map((a,index)=>({id:a.id,index:PLATFORMS.length+index,artPosition:a.position,position:[a.position[0],0,a.position[2]],artYaw:0,size:[4,4,4]}))];}
export function addArtwork(world,profile,actor,body,now){
 if(!profile.admin)return {error:'GM only'};const record=body.artwork,media=body.verifiedArtMedia;
 if(!record||!media||!['image/png','image/jpeg','image/webp','image/gif','video/mp4','video/webm','model/gltf-binary'].includes(media.type))return {error:'Validated artwork upload required'};
 const p=record.position;if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)||Math.hypot(p[0],p[2])>ARENA_RADIUS||p[1]<0||p[1]>50)return {error:'Invalid artwork position'};
 if(insideArtworkNoPlacementZone(p))return {error:ARTWORK_CENTRAL_ZONE_ERROR};
 const appearance=validateAppearance(record.appearance,media);if(!appearance)return {error:'Invalid artwork appearance'};
 const id='art-'+crypto.randomUUID(),entry={id,title:String(record.title||'Untitled').slice(0,120),author:String(record.author||'').trim().slice(0,100),mediaId:media.id,type:media.type.startsWith('image/')?'image':media.type.startsWith('video/')?'video':'model',mime:media.type,position:[...p],createdAt:now,owner:actor.key,uploaderName:String(profile.name||actor.name||'').slice(0,100),version:1};
 if(entry.type==='video')entry.audioEnabled=record.audioEnabled===true;
 world.customArtworks??=[];world.customArtworks.push(entry);world.artworks[id]={availableAt:0,holder:null,throwEvent:null};world.artworkLayout[id]={position:[...p],rotation:[0,0,0],scale:[1,1,1],appearance,revision:1,updatedAt:now};world.revision++;
 if(world.profiles?.[entry.owner]===profile&&profile.key===entry.owner)grantExhibitionBossScroll(profile,now);
 return {notice:'Artwork published',artwork:entry};
}
