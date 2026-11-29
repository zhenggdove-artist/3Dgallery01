import * as THREE from 'three';
// HTMLVideoElement is the decoder only. Never let WebGL import a live video
// surface: on WebKit that import may synchronously wait for the media/GPU
// processes. An ordinary, native-resolution canvas is the texture source.
export const artworkVideoOwners=new WeakMap();
export function createArtworkVideo(root,video){
 const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;
 const ctx=canvas.getContext('2d',{alpha:true});
 if(!ctx){canvas.width=canvas.height=0;throw Error('Video frame canvas unavailable');}
 ctx.globalCompositeOperation='copy';
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
 texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;
 const state={video,canvas,ctx,texture,wanted:false,copyVisible:false,request:null,pending:null,dirty:false,decoded:false,lastFrame:null,lastTime:null,retryAt:0,disposed:false,copies:0,copyFailures:0,maxCopyMs:0,error:null};
 try{ctx.drawImage(video,0,0,canvas.width,canvas.height);state.copies=1;state.lastTime=video.currentTime;state.lastFrame=video.getVideoPlaybackQuality?.().totalVideoFrames??null;}
 catch(error){texture.dispose();canvas.width=canvas.height=0;throw error;}
 artworkVideoOwners.set(root,state);return texture;
}
function cancelFrame(s){if(s.request!==null){try{s.video.cancelVideoFrameCallback?.(s.request);}catch{}s.request=null;}}
function observeFrame(s){
 if(s.disposed||!s.wanted||!s.copyVisible||s.request!==null||typeof s.video.requestVideoFrameCallback!=='function')return;
 try{s.request=s.video.requestVideoFrameCallback(()=>{s.request=null;if(s.disposed||!s.wanted||!s.copyVisible)return;s.dirty=true;s.decoded=true;observeFrame(s);});}
 catch(error){s.callbackFailed=true;}
}
// Preserve the prior distance-based playback policy. Frustum visibility gates
// only texture transfers, never changes the video's near-player playhead.
export function setArtworkVideoPlaying(s,wanted,now){
 if(!s||s.disposed)return;
 const v=s.video;
 if(!wanted){if(s.wanted||!v.paused){s.wanted=false;cancelFrame(s);v.pause();}return;}
 if(!s.wanted){s.wanted=true;s.dirty=true;}
 if(!v.paused||s.pending||now<s.retryAt)return;
 let result;try{result=v.play();}catch(error){s.retryAt=now+1000;return;}
 const pending=Promise.resolve(result);s.pending=pending;
 pending.then(()=>{if(!s.disposed&&!s.wanted)v.pause();},()=>{if(!s.disposed&&s.wanted)s.retryAt=performance.now()+1000;}).finally(()=>{if(s.pending===pending)s.pending=null;});
}
export function updateArtworkVideoFrame(s,visible){
 if(!s||s.disposed)return false;
 const was=s.copyVisible;s.copyVisible=visible;
 if(!visible){cancelFrame(s);return false;}
 if(!was)s.dirty=true;
 const v=s.video;if(v.readyState<2)return false;
 if(s.wanted)observeFrame(s);else cancelFrame(s);
 // Older Safari does not expose requestVideoFrameCallback. A decoded-frame
 // counter (when present) prevents duplicate canvas uploads; media time is
 // the fallback, not the game's frame rate.
 if(typeof v.requestVideoFrameCallback!=='function'||s.callbackFailed){
  const frame=v.getVideoPlaybackQuality?.().totalVideoFrames??null,time=v.currentTime;
  if(s.wanted&&(frame!==null&&frame>0?frame!==s.lastFrame:time!==s.lastTime))s.dirty=true;
 }
 if(!s.dirty)return false;
 const decoded=s.decoded;s.dirty=false;s.decoded=false;
 const time=v.currentTime,frame=v.getVideoPlaybackQuality?.().totalVideoFrames??null,resize=v.videoWidth!==s.canvas.width||v.videoHeight!==s.canvas.height;
 if(!decoded&&!resize&&time===s.lastTime&&(frame===null||frame===s.lastFrame))return false;
 const started=performance.now();
 try{
  // Source dimensions and filtering are identical to the original VideoTexture.
  // Copy exactly once per displayed decoded frame, before WebGL rendering.
  if(resize){if(!v.videoWidth||!v.videoHeight)return false;s.texture.dispose();s.canvas.width=v.videoWidth;s.canvas.height=v.videoHeight;s.ctx.globalCompositeOperation='copy';}
  s.ctx.drawImage(v,0,0,s.canvas.width,s.canvas.height);s.texture.needsUpdate=true;
  s.lastTime=time;s.lastFrame=frame;s.copies++;s.error=null;return true;
 }catch(error){s.copyFailures++;if(!s.error)console.warn('Artwork video frame copy failed',error);s.error=String(error.message||error);return false;}
 finally{s.maxCopyMs=Math.max(s.maxCopyMs,performance.now()-started);}
}
export function releaseArtworkVideo(root){
 const s=artworkVideoOwners.get(root);if(!s)return null;
 artworkVideoOwners.delete(root);s.disposed=true;s.wanted=false;cancelFrame(s);s.video.pause();
 s.texture.dispose();s.canvas.width=s.canvas.height=0;s.ctx=null;
 return s.texture;
}
