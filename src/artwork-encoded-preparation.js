import {GIF_MAX_BYTES,parseArtworkGif} from './shared/artwork-gif.js';
import {validateArtworkBytes,fastStartMP4} from './shared/artwork-media-format.js';
import {losslessPNG} from './artwork-png-lossless.js';

// Same encoded bytes/validation as before; no renderer, canvas or live game state.
// MP4 fastStartMP4 already inspects the input, so never parse its tables twice.
export async function prepareEncodedArtwork(file,ext,maxBytes){
 if(ext==='gif'){
  if(file.size>Math.min(GIF_MAX_BYTES,maxBytes))throw Error('GIF exceeds 2 MB');
  parseArtworkGif(await file.arrayBuffer());
  return new Blob([file],{type:'image/gif'});
 }
 if(['png','jpg','jpeg','webp'].includes(ext)){
  const type=ext==='png'?'image/png':ext==='webp'?'image/webp':'image/jpeg';
  const bytes=new Uint8Array(await file.arrayBuffer()),{width,height}=validateArtworkBytes(bytes,type);
  const blob=ext==='png'?await losslessPNG(file,width,height,bytes):file;
  return blob.type===type?blob:new Blob([blob],{type});
 }
 if(ext==='mp4'||ext==='webm'){
  const type=ext==='mp4'?'video/mp4':'video/webm',bytes=new Uint8Array(await file.arrayBuffer());
  if(ext==='webm')validateArtworkBytes(bytes,type);
  return new Blob([ext==='mp4'?fastStartMP4(bytes):bytes],{type});
 }
 throw Error('Unsupported artwork format');
}
