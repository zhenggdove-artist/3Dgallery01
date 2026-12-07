import * as THREE from 'three';
import {cachedArtworkResponse,acquireArtworkAsset,releaseArtworkAssets} from './artwork-media-cache.js';
import {registerRenderOwner,releaseWearable} from './shared-render-resources.js';
import {GifCompositor,GIF_MAX_BYTES} from './shared/artwork-gif.js';
import {prepareGifPlaybackOnce} from './artwork-upload-task.js';
export const artworkGifOwners=new WeakMap();
async function readPreparedGif(url,signal){
 const controller=new AbortController(),cancel=()=>controller.abort(signal?.reason);if(signal?.aborted)cancel();else signal?.addEventListener('abort',cancel,{once:true});const timer=setTimeout(()=>controller.abort(Error('GIF download timed out')),30000);let size=0;const chunks=[];try{const response=await cachedArtworkResponse(url,{signal:controller.signal});if(!response.ok)throw Error('GIF download failed');const reader=response.body?.getReader();if(!reader)throw Error('GIF data missing');try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>GIF_MAX_BYTES){await reader.cancel();throw Error('GIF exceeds 2 MB');}chunks.push(value);}}finally{reader.releaseLock();}}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
 const data=new Uint8Array(size);let offset=0;for(const c of chunks){data.set(c,offset);offset+=c.length;}
 if(signal?.aborted)throw signal.reason||Error('GIF load cancelled');
 return prepareGifPlaybackOnce(data,signal);
}
export async function loadGifArtwork(root,url,signal){
 // Each exhibit retains its original independent canvas, compositor and clock.
 // Identical media IDs share only the immutable prepared frame data.
 const gif=await acquireArtworkAsset(root,'gif:'+url,sharedSignal=>readPreparedGif(url,sharedSignal),signal);
 if(signal?.aborted)throw signal.reason||Error('GIF load cancelled');
 const canvas=document.createElement('canvas'),texture=new THREE.CanvasTexture(canvas);
 texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;
 const state={gif,canvas,texture,farSince:null,dormant:false,compositor:null,ctx:null,image:null,index:0,repeats:0,nextAt:null,finished:false};
 try{wakeGif(state);}catch(e){texture.dispose();canvas.width=canvas.height=0;releaseArtworkAssets(root);throw e;}
 registerRenderOwner(state,'gif');artworkGifOwners.set(root,state);return {texture,width:gif.width,height:gif.height};
}
function wakeGif(s){
 s.canvas.width=s.gif.width;s.canvas.height=s.gif.height;s.ctx=s.canvas.getContext('2d',{alpha:true});
 if(!s.ctx)throw Error('GIF canvas unavailable');
 s.image=s.ctx.createImageData(s.gif.width,s.gif.height);s.compositor=new GifCompositor(s.gif,s.image.data);s.index=0;s.repeats=0;s.nextAt=null;s.finished=false;
 s.compositor.draw(0);s.ctx.putImageData(s.image,0,0);s.texture.needsUpdate=true;
}
export function pauseGif(s){s.nextAt=null;}
export function retireGif(s){if(!s.compositor)return;s.texture.dispose();s.canvas.width=s.canvas.height=0;s.compositor=s.image=s.ctx=null;s.nextAt=null;}
export function resumeGif(s){wakeGif(s);}
export function releaseGifArtwork(root){const s=artworkGifOwners.get(root);if(!s)return;artworkGifOwners.delete(root);releaseWearable(s,()=>{retireGif(s);s.gif=null;releaseArtworkAssets(root);});}
// Called by the existing render/residency frame, never by a private RAF/timer.
// Bound catch-up work to two frames; pause the playback clock off-screen.
export function tickGif(s,now,visible){
 if(!visible||s.dormant||!s.compositor){pauseGif(s);return;}
 if(s.finished||s.gif.frames.length<2)return;
 if(s.nextAt===null){s.nextAt=now+s.gif.frames[s.index].delay;return;}
 let changed=false;
 for(let i=0;i<2&&now>=s.nextAt;i++){
  if(s.index+1===s.gif.frames.length){
   if(s.gif.loops===null||s.gif.loops!==0&&s.repeats>=s.gif.loops){s.finished=true;break;}
   s.repeats++;s.index=0;s.compositor.reset();
  }else s.index++;
  s.compositor.draw(s.index);s.nextAt+=s.gif.frames[s.index].delay;changed=true;
 }
 if(changed){s.ctx.putImageData(s.image,0,0);s.texture.needsUpdate=true;}
 if(!s.finished&&now>=s.nextAt)s.nextAt=now+s.gif.frames[s.index].delay;
}
