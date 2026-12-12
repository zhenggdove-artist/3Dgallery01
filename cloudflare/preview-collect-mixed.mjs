// Preview-only, offline extraction from public exhibition media. Actual image
// bytes are isolated from production. Every fallback is explicitly a fixture.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import {MeshoptDecoder} from 'meshoptimizer';
import {modelPreviewTriangles,modelPreviewPixels} from '../src/shared/collect-model-preview.js';
const BASE='https://temple-arena.zhenggdove-artist.workers.dev',LIMIT=8*1024*1024;
async function readMedia(id){
 const r=await fetch(BASE+'/api/art-media/'+encodeURIComponent(id),{signal:AbortSignal.timeout(15000),redirect:'error'});
 if(!r.ok||!r.body||Number(r.headers.get('content-length'))>LIMIT)throw Error('Media unavailable');
 const reader=r.body.getReader(),parts=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>LIMIT){await reader.cancel();throw Error('Media too large');}parts.push(value);}}finally{reader.releaseLock();}
 return Buffer.concat(parts);
}
const ff=(args,input)=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-threads','1',...args],{input,maxBuffer:10*1024*1024,timeout:25000});
async function modelThumb(raw,io,limit){
 const doc=await io.readBinary(new Uint8Array(raw)),meshes=[];
 for(const node of doc.getRoot().listNodes()){
  const mesh=node.getMesh();if(!mesh)continue;const m=node.getWorldMatrix();
  for(const primitive of mesh.listPrimitives()){
   const p=primitive.getAttribute('POSITION'),idx=primitive.getIndices();if(!p||primitive.getMode()!==4||meshes.length>=200)continue;
   const a=p.getArray(),indices=idx?.getArray(),color=(primitive.getMaterial()?.getBaseColorFactor()||[.7,.7,.7]).slice(0,3).map(x=>Math.max(.08,Math.pow(Math.max(0,x),1/2.2)));
   meshes.push({count:indices?.length||p.getCount(),color,point:i=>{const j=(indices?indices[i]:i)*3,x=a[j],y=a[j+1],z=a[j+2];return [m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];}});
  }
 }
 const p=modelPreviewPixels(modelPreviewTriangles(meshes,limit));if(!p||!p.pixels.some((v,i)=>i%4<3&&v!==222))throw Error('No previewable model geometry');
 return ff(['-f','rawvideo','-pixel_format','rgba','-video_size','96x96','-i','pipe:0','-frames:v','1','-c:v','mjpeg','-q:v','8','-f','image2pipe','pipe:1'],Buffer.from(p.pixels));
}
async function videoCopy(raw){
 const dir=mkdtempSync(join(tmpdir(),'collect-video-')),src=join(dir,'source'),out=join(dir,'preview.mp4');
 try{
  writeFileSync(src,raw);
  ff(['-y','-i',src,'-t','6','-an','-vf','scale=384:384:force_original_aspect_ratio=decrease:force_divisible_by=2','-c:v','libx264','-preset','fast','-crf','28','-pix_fmt','yuv420p','-movflags','+faststart',out]);
  const media=readFileSync(out),thumb=ff(['-ss','0.3','-i',out,'-frames:v','1','-vf','scale=96:96:force_original_aspect_ratio=decrease','-c:v','mjpeg','-q:v','8','-f','image2pipe','pipe:1']);
  if(!thumb.length||thumb.length>8192||media.length>LIMIT)throw Error('Invalid video preview');return {media,thumb};
 }finally{rmSync(dir,{recursive:true,force:true});}
}
function fixtureVideo(){
 const dir=mkdtempSync(join(tmpdir(),'collect-fixture-')),out=join(dir,'test.mp4');
 try{ff(['-y','-f','lavfi','-i','testsrc2=size=256x256:rate=12','-t','3','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',out]);return readFileSync(out);}finally{rmSync(dir,{recursive:true,force:true});}
}
async function fixtureModel(io){
 const {Document}=await import('@gltf-transform/core');const d=new Document(),buffer=d.createBuffer(),scene=d.createScene();
 const positions=new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0,0,0,1.6]),indices=new Uint16Array([0,1,4,1,2,4,2,3,4,3,0,4,0,3,2,0,2,1]);
 const p=d.createAccessor().setType('VEC3').setArray(positions).setBuffer(buffer),i=d.createAccessor().setType('SCALAR').setArray(indices).setBuffer(buffer);
 const material=d.createMaterial().setBaseColorFactor([.75,.24,.58,1]).setDoubleSided(true);
 const primitive=d.createPrimitive().setAttribute('POSITION',p).setIndices(i).setMaterial(material);
 scene.addChild(d.createNode().setMesh(d.createMesh().addPrimitive(primitive)));
 return Buffer.from(await io.writeBinary(d));
}
async function modelIO(){await MeshoptDecoder.ready;return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder':await draco3d.createDecoderModule(),'meshopt.decoder':MeshoptDecoder});}
 // Render the actual optimized SinTower used by ArenaView, never a fixture or the 83MB source.
 // More triangle samples are safe here: this happens only on the build machine.
 export async function buildBuiltinCollectThumbnail(){
  const thumb=await modelThumb(readFileSync('models/model_0004.temple.glb'),await modelIO(),12000);
  if(!thumb.length||thumb.length>8192)throw Error('Invalid SinTower Collect snapshot');
  return thumb;
 }
export async function buildMixedCollectSnapshot(){
 const io=await modelIO();
 let records=[];try{const r=await fetch(BASE+'/api/gallery-media-manifest?prepare=1',{signal:AbortSignal.timeout(12000)});if(r.ok)records=(await r.json()).artworks||[];}catch{}
 const rows=[];
 for(const kind of ['video','model']){
  let row=null;
  for(const a of records.filter(a=>a.type===kind&&/^[a-zA-Z0-9_-]{1,128}$/.test(a.mediaId||'')).slice(0,6)){
   try{
    const raw=await readMedia(a.mediaId),data=kind==='video'?await videoCopy(raw):{media:raw,thumb:await modelThumb(raw,io)};
    if(!data.thumb.length||data.thumb.length>8192||data.media.length>2*1024*1024)continue;
    row={title:String(a.title||'Untitled').slice(0,100),author:String(a.author||'').slice(0,100),source:'public',kind,mime:kind==='video'?'video/mp4':'model/gltf-binary',media:data.media.toString('base64'),thumb:data.thumb.toString('base64')};break;
   }catch{}
  }
  if(!row){const raw=kind==='video'?fixtureVideo():await fixtureModel(io),data=kind==='video'?await videoCopy(raw):{media:raw,thumb:await modelThumb(raw,io)};row={title:'Collect '+kind+' test',author:'Preview fixture',source:'fixture',kind,mime:kind==='video'?'video/mp4':'model/gltf-binary',media:data.media.toString('base64'),thumb:data.thumb.toString('base64')};}
  rows.push(row);
 }
 console.log('Collect mixed preview: '+rows.map(r=>r.kind+'='+r.source).join(', '));return rows;
}
