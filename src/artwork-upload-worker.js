import {prepareEncodedArtwork} from './artwork-encoded-preparation.js';
// One request per worker instance. The caller terminates the worker on every
// terminal path; no global cache, background loop or retained media buffers.
self.onmessage=async({data:{file,ext,maxBytes}})=>{
 try{self.postMessage({blob:await prepareEncodedArtwork(file,ext,maxBytes)});}
 catch(error){self.postMessage({error:String(error?.message||error)});}
};
