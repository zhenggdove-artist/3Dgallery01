import {prepareEncodedArtwork} from './artwork-encoded-preparation.js';
import {prepareGifPlayback} from './shared/artwork-gif.js';
// One request per worker instance. The caller terminates the worker on every
// terminal path; no global cache, background loop or retained media buffers.
self.onmessage=async({data:{file,ext,maxBytes,gifBytes}})=>{
 try{
  if(gifBytes){
   const gif=prepareGifPlayback(gifBytes),buffers=new Set();
   if(gif.global)buffers.add(gif.global.buffer);
   for(const f of gif.frames)for(const v of [f.colors,f.data,f.indices])if(v)buffers.add(v.buffer);
   self.postMessage({gif},[...buffers]);return;
  }
  self.postMessage({blob:await prepareEncodedArtwork(file,ext,maxBytes)});
 }catch(error){self.postMessage({error:String(error?.message||error)});}
};
