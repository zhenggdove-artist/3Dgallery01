import {prepareEncodedArtwork} from './artwork-encoded-preparation.js';
import {prepareGifPlayback} from './shared/artwork-gif.js';
function defaultWorker(){
 if(typeof Worker!=='function')return null;
 const url=new URL('./artwork-upload-worker.js',import.meta.url);
 url.search=new URL(import.meta.url).search;
 return new Worker(url,{type:'module'});
}
function runPreparation(payload,local,resultKey,valid,createWorker,signal){
 if(signal?.aborted)return Promise.reject(signal.reason||Error('Artwork preparation cancelled'));
 let worker;
 try{worker=createWorker();}catch{}
 if(!worker)return Promise.resolve().then(local);
 return new Promise((resolve,reject)=>{
  let settled=false;
  const abort=()=>finish(signal.reason||Error('Artwork preparation cancelled'));
  const finish=(error,result,fallback=false)=>{
   if(settled)return;settled=true;clearTimeout(timer);
   signal?.removeEventListener('abort',abort);
   worker.onmessage=worker.onerror=worker.onmessageerror=null;
   worker.terminate();
   if(fallback){Promise.resolve().then(local).then(resolve,reject);return;}
   if(error)reject(error);else resolve(result);
  };
  const timer=setTimeout(()=>finish(Error('Artwork preparation timed out')),45000);
  signal?.addEventListener('abort',abort,{once:true});
  if(signal?.aborted){abort();return;}
  worker.onmessage=({data})=>{
   if(data?.error!==undefined){finish(Error(data.error));return;}
   if(!valid(data?.[resultKey])){finish(Error('Invalid artwork preparation response'));return;}
   finish(null,data[resultKey]);
  };
  // A browser that cannot load module workers keeps the original code path.
  worker.onerror=()=>finish(null,null,true);
  worker.onmessageerror=()=>finish(Error('Artwork preparation response could not be read'));
  try{worker.postMessage(payload);}catch{finish(null,null,true);}
 });
}
export function prepareEncodedArtworkOnce(file,ext,maxBytes,createWorker=defaultWorker){
 return runPreparation({file,ext,maxBytes},()=>prepareEncodedArtwork(file,ext,maxBytes),'blob',v=>v instanceof Blob,createWorker);
}
export function prepareGifPlaybackOnce(bytes,signal,createWorker=defaultWorker){
 return runPreparation({gifBytes:bytes},()=>prepareGifPlayback(bytes),'gif',v=>!!v?.frames?.length,createWorker,signal);
}
