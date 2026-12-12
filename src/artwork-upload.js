import {makeCollectModelThumbnail} from './collect-model-thumbnail.js';
import {makeCollectThumbnail,thumbnailForEncoded,publishCollectThumbnail} from './collect-thumbnail.js';
import {readArtworkPrefix} from './artwork-prepared-preview.js';
import {prepareEncodedArtworkOnce} from './artwork-upload-task.js';
import {buildArtworkLOD,publishArtworkLOD} from './artwork-lod.js';
import {isStaticArtworkImage} from './artwork-image-residency.js';
import {nativeImageHeader} from './artwork-peak-budget.js';
import {staticJPEGKind} from './shared/static-artwork-jpeg.js';
import {deduplicateGLB} from './shared/artwork-media-format.js';
import {loadArtworkVideo} from './artwork-surface.js';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
const VIDEO_EXT=/\.(mp4|webm|mov|m4v|mkv|avi|mpeg|mpg|mts|m2ts|3gp|3g2|wmv|flv|ogv|ts|vob|asf|mxf)$/i;
const isVideoFile=file=>VIDEO_EXT.test(file.name)||/^video\//i.test(file.type);
export const ART_ACCEPT='.png,.jpg,.jpeg,.webp,.gif,video/*,.mp4,.webm,.mov,.m4v,.mkv,.avi,.mpeg,.mpg,.mts,.m2ts,.3gp,.3g2,.wmv,.flv,.ogv,.ts,.vob,.asf,.mxf,.glb,.gltf,.fbx,.bin';
let activeVideoTranscode=false;
// Web Workers isolate execution, not the mobile browser's process memory.
// Never fall back to the large software codec heap on mobile/touch Apple.
export function preferNativeVideoTranscode(nav=globalThis.navigator){
 return /iPhone|iPad|iPod|Android|Mobile/i.test(nav?.userAgent||'')||(/Mac/i.test(nav?.platform||'')&&(nav?.maxTouchPoints||0)>1);
}
// The expensive converter is never initialized during startup or playback.
// Compatible bytes continue through the original strict preparation path.
async function checkVideoArtwork(blob,title){
 globalThis.templeIphoneDiag?.mark('art-upload-native-check',blob.size);
 const url=URL.createObjectURL(blob);let video;
 try{
  video=await loadArtworkVideo(url,title,undefined,15000);
  if(video.videoWidth>3840||video.videoHeight>2160)throw Error('Video resolution exceeds the current gallery limit.');
 }finally{if(video){video.pause();video.removeAttribute('src');video.load();}URL.revokeObjectURL(url);globalThis.templeIphoneDiag?.mark('art-upload-native-check-end',Number(!!video));}
}
export async function transcodeArtworkVideo(file,maxBytes,onProgress,{native=preferNativeVideoTranscode()}={}){
 if(activeVideoTranscode)throw Error('Finish the current video conversion first.');
 if(typeof Worker!=='function')throw Error('Video conversion requires a browser with Web Workers.');
 activeVideoTranscode=true;let worker;
 try{
  globalThis.templeIphoneDiag?.mark('art-upload-video-start',file.size,maxBytes,Number(native));
  const url=new URL(native?'./artwork-video-native-worker.js':'./artwork-video-transcode-worker.js',import.meta.url);url.search=new URL(import.meta.url).search;
  worker=new Worker(url);
  onProgress?.({stage:'converter'});
  return await new Promise((resolve,reject)=>{
   let done=false;const finish=(error,blob)=>{if(done)return;done=true;clearTimeout(timer);globalThis.removeEventListener('pagehide',cancel);worker.onmessage=worker.onerror=worker.onmessageerror=null;if(error)reject(error);else resolve(blob);};
   const cancel=()=>finish(Error('Video conversion cancelled.'));
   const timer=setTimeout(()=>finish(Error('Video conversion exceeded the safe time limit. No partial video was uploaded.')),300000);
   globalThis.addEventListener('pagehide',cancel,{once:true});
   worker.onmessage=({data})=>{
    if(data?.progress){const p=data.progress;if(p.stage==='codec'){globalThis.templeIphoneDiag?.mark('art-upload-codec',p.videoCodec,p.audioCodec,p.hasAudio);return;}if(p.stage==='codec-rejected'){globalThis.templeIphoneDiag?.mark('art-upload-codec-rejected',p.videoReason,p.audioReason,p.attempt);return;}if(['probe','encode','check-video'].includes(p.stage)){onProgress?.(p);const diag=globalThis.templeIphoneDiag;if(p.stage==='encode'){if(p.percent===0)diag?.mark('art-upload-encode-start',p.attempt||1,p.width||0,p.height||0);else diag?.rare('art-upload-encode-progress',p.attempt||1,p.percent,p.bytes||0);}else diag?.mark('art-upload-'+p.stage,p.width||0,p.height||0,p.durationMs||0);}return;}
    if(data?.error){globalThis.templeIphoneDiag?.mark('art-upload-converter-error',Number(native));finish(Error(data.error));return;}
    const blob=data?.blob;
    if(!(blob instanceof Blob)||blob.type!=='video/mp4'||!blob.size||blob.size>=maxBytes){finish(Error('Video conversion did not produce a complete file within the upload limit.'));return;}
    globalThis.templeIphoneDiag?.mark('art-upload-converter-done',blob.size,Number(native));finish(null,blob);
   };
   worker.onerror=()=>finish(Error('Video converter could not start on this device.'));
   worker.onmessageerror=()=>finish(Error('Video conversion response could not be read.'));
   try{worker.postMessage({file,maxBytes});}catch(error){finish(error);}
  });
 }finally{if(worker)worker.terminate();activeVideoTranscode=false;globalThis.templeIphoneDiag?.mark('art-upload-converter-release',Number(native));}
}
export async function prepareVideoArtwork(file,ext,maxBytes,title,onProgress){
 if((ext==='mp4'||ext==='webm')&&file.size<maxBytes){
  try{globalThis.templeIphoneDiag?.mark('art-upload-encoded-check',file.size);const blob=await prepareEncodedArtworkOnce(file,ext,maxBytes);await checkVideoArtwork(blob,title);return blob;}catch{globalThis.templeIphoneDiag?.mark('art-upload-convert-required');/* incompatible codec/container/resolution: convert once below */}
 }
 const converted=await transcodeArtworkVideo(file,maxBytes,onProgress);
 onProgress?.({stage:'check-video'});
 const blob=await prepareEncodedArtworkOnce(converted,'mp4',maxBytes);
 await checkVideoArtwork(blob,title);
 return blob;
}
// Only over-limit still images are transformed. Animation and model/video
// payloads are never silently flattened. This runs once at upload, not in the
// renderer; the published LOD is baked from the actual persisted pixels.
export async function fitStaticArtwork(file,type,maxBytes,onProgress){
 const original=file.type===type?file:new Blob([file],{type});
 const dim=await nativeImageHeader(original);
 if(!dim)return original; // the existing strict byte validator reports corruption
 if(dim.width<=4096&&dim.height<=4096&&original.size<=maxBytes)return original;
 if(dim.width>16384||dim.height>16384||dim.width*dim.height>67108864)throw Error('Source image exceeds the safe 64 megapixel decode limit.');
 if(type==='image/jpeg'?await staticJPEGKind(original)!==1:!await isStaticArtworkImage(original,type))throw Error('Oversized animated or multi-image artwork cannot be safely resized as a still image.');
 onProgress?.({stage:'image-compress',attempt:1});
 const scale=Math.min(1,4096/Math.max(dim.width,dim.height),Math.sqrt(8388608/(dim.width*dim.height)));
 const axis=dim.width>=dim.height?'resizeWidth':'resizeHeight';
 const bitmap=await createImageBitmap(original,{[axis]:Math.max(1,Math.floor(Math.max(dim.width,dim.height)*scale)),resizeQuality:'high'});
 const canvas=document.createElement('canvas');
 try{
  const factor=Math.min(1,4096/Math.max(bitmap.width,bitmap.height),Math.sqrt(8388608/(bitmap.width*bitmap.height)));
  let width=Math.max(1,Math.floor(bitmap.width*factor)),height=Math.max(1,Math.floor(bitmap.height*factor));
  const encode=(mime,quality)=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Image encoding failed')),mime,quality));
  for(let attempt=0;attempt<9;attempt++){
   if(attempt)onProgress?.({stage:'image-compress',attempt:attempt+1});
   canvas.width=width;canvas.height=height;
   const ctx=canvas.getContext('2d',{alpha:true});if(!ctx)throw Error('Image resize unavailable');
   ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,width,height);
   let output=await encode(type,.95);
   if(output.size<=maxBytes)return output;
   // WebP supports alpha; if the browser cannot encode it, PNG remains
   // the fallback. Prefer high-quality encoding to unnecessary rescaling.
   if(type!=='image/jpeg'){
    const candidate=await encode('image/webp',.95);
    if(candidate.type==='image/webp'&&candidate.size<=maxBytes)return candidate;
    if(candidate.size<output.size)output=candidate;
   }else{
    const candidate=await encode('image/jpeg',.88);
    if(candidate.size<=maxBytes)return candidate;
    if(candidate.size<output.size)output=candidate;
   }
   const shrink=Math.min(.85,Math.sqrt(maxBytes/output.size)*.95);
   width=Math.max(1,Math.floor(width*shrink));height=Math.max(1,Math.floor(height*shrink));
  }
  throw Error('Image could not be fitted safely to the upload limit.');
 }finally{bitmap.close();canvas.width=canvas.height=0;}
}
export async function prepareArtwork(files,{maxBytes=8*1024*1024,onProgress}={}){
 onProgress?.({stage:'validate'});
 const file=files.find(f=>/\.(glb|gltf|fbx)$/i.test(f.name))||files.find(f=>/\.(png|jpe?g|webp|gif)$/i.test(f.name)||isVideoFile(f));if(!file)throw Error('Choose PNG / JPEG / WebP / GIF, a video, or GLB / glTF / FBX.');
 const ext=file.name.split('.').pop().toLowerCase(),title=file.name.replace(/\.[^.]+$/,'');let blob=file,lod=null,collectThumb=null;
 const still=['png','jpg','jpeg','webp'].includes(ext),video=!still&&ext!=='gif'&&!['glb','gltf','fbx'].includes(ext)&&isVideoFile(file),sourceLimit=(still||video?128:64)*1024*1024;
 if(files.reduce((n,f)=>n+f.size,0)>sourceLimit)throw Error('Selected files exceed the safe source limit of '+sourceLimit/1024/1024+' MB.');
 if(video){blob=await prepareVideoArtwork(file,ext,maxBytes,title,onProgress);}
 else if(['gif','png','jpg','jpeg','webp'].includes(ext)){
  const type=ext==='png'?'image/png':ext==='webp'?'image/webp':'image/jpeg';
  const input=still?await fitStaticArtwork(file,type,maxBytes,onProgress):file;
  onProgress?.({stage:'prepare'});
  const encodedExt=still?({'image/png':'png','image/webp':'webp','image/jpeg':'jpg'}[input.type]||ext):ext;
  blob=await prepareEncodedArtworkOnce(input,encodedExt,maxBytes);
  // Preserve the original browser-native decode checks. The worker only
  // handles encoded bytes, not the browser's image/video decoder contract.
  if(['png','jpg','jpeg','webp'].includes(ext)){
   onProgress?.({stage:'image-preview'});
   const image=await createImageBitmap(blob);try{if(!image.width||!image.height)throw Error('Image has no pixels.');try{if(await isStaticArtworkImage(blob,blob.type))lod=buildArtworkLOD(image);collectThumb=await makeCollectThumbnail(image);}catch{}}finally{image.close();}
  }
 }
 else{
  onProgress?.({stage:'model-convert'});
  const urls=[],manager=new THREE.LoadingManager(),errors=[];let pending=0,finish;const done=new Promise(r=>finish=r),start=manager.itemStart.bind(manager),end=manager.itemEnd.bind(manager);manager.itemStart=url=>{pending++;start(url);};manager.itemEnd=url=>{end(url);pending--;if(!pending)finish();};manager.onError=url=>errors.push(url);
  manager.setURLModifier(url=>{if(/^(data:|blob:)/.test(url))return url;const name=decodeURIComponent(url).replace(/\\/g,'/').split('/').pop(),asset=files.find(f=>f.name===name);if(!asset)throw Error('Missing model dependency: '+name+'. Select its textures / BIN together with the model.');const blobURL=URL.createObjectURL(asset);urls.push(blobURL);return blobURL;});
  let root,animations=[];const draco=new DRACOLoader();draco.setDecoderPath('./vendor/three/examples/jsm/libs/draco/');
  try{if(ext==='fbx'){root=new FBXLoader(manager).parse(await file.arrayBuffer(),'');animations=root.animations||[];if(pending)await Promise.race([done,new Promise((_,reject)=>setTimeout(()=>reject(Error('Model textures timed out')),20000))]);}else{const loader=new GLTFLoader(manager).setDRACOLoader(draco),asset=await loader.parseAsync(ext==='gltf'?await file.text():await file.arrayBuffer(),'');root=asset.scene;animations=asset.animations||[];}if(errors.length)throw Error('A model texture failed to decode.');let triangles=0,meshes=0;root.traverse(o=>{if(o.isMesh){meshes++;triangles+=(o.geometry.index?.count||o.geometry.attributes.position?.count||0)/3;}});if(!meshes||!Number.isFinite(triangles))throw Error('Model contains no valid mesh.');if(triangles>500000)throw Error('Model exceeds 500,000 triangles. Simplify it before upload.');if(meshes>200)throw Error('Model exceeds 200 mesh objects. Merge materials / meshes first.');const binary=await new GLTFExporter().parseAsync(root,{binary:true,animations,maxTextureSize:2048});blob=new Blob([deduplicateGLB(new Uint8Array(binary))],{type:'model/gltf-binary'});collectThumb=await makeCollectModelThumbnail(root);}finally{urls.forEach(URL.revokeObjectURL);draco.dispose();if(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});textures.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());geometries.forEach(g=>g.dispose());}}
 }
 if(!blob||blob.size>maxBytes)throw Error('Prepared artwork exceeds '+Math.round(maxBytes/1024/1024)+' MB. Use a smaller file, resolution, or model.');return {blob,title,lod,collectThumb};
}
export async function uploadArtwork(network,files,{maxBytes=8*1024*1024,onProgress}={}){
 globalThis.templeIphoneDiag?.mark('art-upload-start',files.reduce((n,f)=>n+f.size,0),maxBytes);
 onProgress?.({stage:'connect'});
 // Check the deployed Worker first. A successful GitHub Pages update cannot
 // make an old Cloudflare Durable Object understand /api/art-media.
 let health;
 try{
  const response=await fetch(network.base+'/health',{cache:'no-store'});
  health=response.ok?await response.json():null;
 }catch(error){throw Error('Could not connect to the artwork upload server: '+error.message);}
 if(health?.features?.artMediaUpload!==true||health?.features?.artBombPlace!==true)
  throw Error('Artwork upload API is not available on the deployed server. Please try again after deployment.');
 const {blob,title,lod,collectThumb}=await prepareArtwork(files,{maxBytes,onProgress});
 if(blob.type==='image/gif'&&health?.features?.artworkGifDeleteV164!==true)throw Error('GIF upload requires the V164 backend');
 onProgress?.({stage:'upload'});
 globalThis.templeIphoneDiag?.mark('art-upload-send',blob.size);
 let response;
 try{response=await fetch(network.base+'/api/art-media',{method:'POST',headers:{Authorization:'Bearer '+network.token,'Content-Type':blob.type},body:blob});}
 catch(error){throw Error('Cloudflare upload could not connect. '+error.message);}
 onProgress?.({stage:'verify'});
 globalThis.templeIphoneDiag?.mark('art-upload-response',response.status);
 const media=await response.json().catch(()=>null);
 if(!response.ok){
  if(response.status===404||response.status===405)throw Error('The live Cloudflare Worker does not support player artwork uploads yet. Deploy the matching backend first.');
  throw Error(media?.error||'Artwork upload failed (HTTP '+response.status+')');
 }
 if(!media?.id||media?.type!==blob.type||media?.size!==blob.size)throw Error('Worker did not confirm the artwork bytes or format');
 if(media.sha256){const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()),expectedHash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');if(media.sha256!==expectedHash)throw Error('Worker artwork SHA-256 mismatch');}
 // Do not show PLACE as available until the saved bytes can be retrieved.
 let verify;
 try{verify=await fetch(network.base+'/api/art-media/'+encodeURIComponent(media.id),{headers:{Range:'bytes=0-31'}});}
 catch(error){throw Error('Uploaded artwork could not be read back: '+error.message);}
 if(!(verify.status===206||verify.status===200))throw Error('Backend saved an artwork ID but its file cannot be read (HTTP '+verify.status+')');
 const expected=new Uint8Array(await blob.slice(0,32).arrayBuffer()),sample=await readArtworkPrefix(verify,expected.length);
 if(sample.length<expected.length||!expected.every((v,i)=>sample[i]===v))throw Error('Backend artwork bytes failed readback verification');
 if((verify.headers.get('Content-Type')||'').split(';')[0]!==media.type)throw Error('Backend returned the wrong media format');
 // Reuse the validation bitmap's tiny LOD pyramid, no second decoder or GL context.
 if(lod&&media.sha256){onProgress?.({stage:'publish-preview'});const saved=await publishArtworkLOD(network,media.id,lod,media.sha256);globalThis.templeIphoneDiag?.mark('artwork-lod-published',Number(saved));}
 // A tiny derivative is created only during upload; failure cannot prevent publication.
  try{const thumb=collectThumb||(!lod?await thumbnailForEncoded(blob):null);if(thumb)await publishCollectThumbnail(network,media.id,thumb);}catch{}
  globalThis.templeIphoneDiag?.mark('art-upload-verified',blob.size);
 return {title,mediaId:media.id,mediaType:media.type,mediaSize:media.size};
}
