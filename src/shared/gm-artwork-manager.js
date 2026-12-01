import {PLATFORMS} from './arena.js';
// Group by authenticated uploader identity, never editable author credit.
export function gmArtworkGroups(world,players=[],known=new Map()){
 const names=new Map(known);for(const p of players)if(p?.key&&p.name)names.set(p.key,p);
 const groups=new Map(),removed=new Set(world?.removedArtworkIds||[]);
 const records=[...PLATFORMS.map((p,i)=>({id:p.id,title:'Original '+(i+1),original:true})),...(world?.customArtworks||[])];
 for(const a of records){if(removed.has(a.id))continue;const key=a.original?'original':a.owner?'owner:'+a.owner:'unknown';
  const label=a.original?'Original Artworks':names.get(a.owner)?.name||a.uploaderName||'Unknown Uploader';
  let group=groups.get(key);if(!group)groups.set(key,group={key,label,works:[]});
  const l=world?.artworkLayout?.[a.id];group.works.push({id:a.id,title:l?.title??a.title,author:l?.author??a.author??'',original:!!a.original});
 }
 return [...groups.values()].sort((a,b)=>Number(a.key==='original')-Number(b.key==='original')||a.label.localeCompare(b.label,'zh-Hant')||a.key.localeCompare(b.key));
}
