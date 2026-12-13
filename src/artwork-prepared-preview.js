// Transfer only a fully prepared, static local preview to a newly confirmed
// authoritative record. A video/GIF/model has independent playback state and
// must retain its existing creation path. No cache, timer or resource owner.
export function claimPreparedStaticArtwork(group,record){
 const draft=group?.userData;
 if(!draft?.actualArtwork||!draft.publishOwner||!draft.publishKnownIds||
    !record?.bomb||record.owner!==draft.publishOwner||
    draft.publishKnownIds.has(record.id)||record.type!=='image'||
    !['image/png','image/jpeg','image/webp'].includes(record.mime))return null;
 const root=group.children[0],source=root?.userData?.record;
 if(!source||source.mediaId!==record.mediaId||source.mime!==record.mime||
    source.type!=='image'||!root.userData.depthParts)return null;
 root.removeFromParent();
 return root;
}

// A range response may legally be a full 200 response. Read just the
// verified prefix instead of allocating a second complete downloaded file.
export async function readArtworkPrefix(response,length){
 if(!length)return new Uint8Array(0);
 const reader=response.body?.getReader();
 if(!reader)return new Uint8Array(await response.arrayBuffer()).subarray(0,length);
 const out=new Uint8Array(length);let offset=0,done=false;
 try{
  while(offset<length){
   const next=await reader.read();done=next.done;
   if(done)break;
   const chunk=next.value.subarray(0,length-offset);
   out.set(chunk,offset);offset+=chunk.length;
  }
  // A complete bounded verification range may still be waiting for the
  // stream's final done signal in Chromium. Never drain a full-file 200.
  if(!done&&response.status===206&&response.headers.get('Content-Length')===String(length)){
   done=(await reader.read()).done;
  }
  return out.subarray(0,offset);
 }finally{
  if(!done){try{await reader.cancel();}catch{}}
  reader.releaseLock();
 }
}

// A nearby active owner with no far observation cannot have a queued
// retirement: updateResidency cancels it before clearing farSince.
export function needsArtworkResidencyPass(state,far){
 return far||state.dormant===true||state.farSince!=null;
}
