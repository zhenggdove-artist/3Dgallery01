import {prepareEncodedArtwork} from './artwork-encoded-preparation.js';
export function prepareEncodedArtworkOnce(file,ext,maxBytes,createWorker=()=>{
 if(typeof Worker!=='function')return null;
 const url=new URL('./artwork-upload-worker.js',import.meta.url);
 url.search=new URL(import.meta.url).search;
 return new Worker(url,{type:'module'});
}){
 let worker;
 try{worker=createWorker();}catch{}
 if(!worker)return prepareEncodedArtwork(file,ext,maxBytes);
 return new Promise((resolve,reject)=>{
  let settled=false;
  const finish=(error,blob,fallback=false)=>{
   if(settled)return;settled=true;clearTimeout(timer);
   worker.onmessage=worker.onerror=worker.onmessageerror=null;
   worker.terminate();
   if(fallback){prepareEncodedArtwork(file,ext,maxBytes).then(resolve,reject);return;}
   if(error)reject(error);else resolve(blob);
  };
  const timer=setTimeout(()=>finish(Error('Artwork preparation timed out')),45000);
  worker.onmessage=({data})=>{
   if(data?.error!==undefined){finish(Error(data.error));return;}
   if(!(data?.blob instanceof Blob)){finish(Error('Invalid artwork preparation response'));return;}
   finish(null,data.blob);
  };
  // A browser that cannot load module workers keeps the original code path.
  worker.onerror=()=>finish(null,null,true);
  worker.onmessageerror=()=>finish(Error('Artwork preparation response could not be read'));
  try{worker.postMessage({file,ext,maxBytes});}catch{finish(null,null,true);}
 });
}
