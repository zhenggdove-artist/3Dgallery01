// Generate only at upload, without a WebGL context or retained canvas.
export async function makeCollectThumbnail(source){
 const w=source.videoWidth||source.width,h=source.videoHeight||source.height;if(!w||!h)return null;
 const c=document.createElement('canvas');try{
 const s=Math.min(1,96/Math.max(w,h));c.width=Math.max(1,Math.round(w*s));c.height=Math.max(1,Math.round(h*s));
 const ctx=c.getContext('2d',{alpha:false});if(!ctx)return null;ctx.fillStyle='#dedede';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(source,0,0,c.width,c.height);
 for(const q of [.68,.48,.3]){const b=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',q));if(b?.type==='image/jpeg'&&b.size<=8192)return b;}return null;
 }catch{return null;}finally{c.width=c.height=0;}
}
export async function thumbnailForEncoded(blob){
 if(blob.type.startsWith('image/')){let bitmap;try{bitmap=await createImageBitmap(blob);return await makeCollectThumbnail(bitmap);}catch{return null;}finally{bitmap?.close();}}
 if(!blob.type.startsWith('video/'))return null;
 const v=document.createElement('video'),url=URL.createObjectURL(blob);v.muted=true;v.playsInline=true;v.preload='auto';
 try{const ready=await new Promise(resolve=>{const finish=value=>{clearTimeout(timer);v.onloadeddata=v.onerror=null;resolve(value);};const timer=setTimeout(()=>finish(false),4000);v.onloadeddata=()=>finish(true);v.onerror=()=>finish(false);v.src=url;});return ready?await makeCollectThumbnail(v):null;}
 catch{return null;}finally{v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(url);}
}
export async function publishCollectThumbnail(network,id,thumbnail){
 if(!thumbnail)return false;try{return (await fetch(network.base+'/api/collect-thumb/'+encodeURIComponent(id),{method:'POST',headers:{Authorization:'Bearer '+network.token,'Content-Type':'image/jpeg'},body:thumbnail,signal:AbortSignal.timeout(5000)})).ok;}catch{return false;}
}
