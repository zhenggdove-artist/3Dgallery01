import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const engine=process.argv[2]||'chromium',site='http://127.0.0.1:8000';
for(let i=0;i<80;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'});
 await page.route('**/v306-probe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script><body></body>'}));
 await page.goto(site+'/v306-probe.html');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{loadCustomArtwork,artworkImageResidency,disposeArtworkRoot,createFlatArtworkMaterial,applyArtworkAppearance}=await import('/src/artwork-surface.js'),{LargeArtworkUploads,originalImageResidencyStats}=await import('/src/artwork-image-residency.js');
  // Verify the production browser encoder (not just the WASM node fixture).
  const {compileArtworkRender}=await import('/src/artwork-render-compiler.js');
  const {inspectRenderAsset}=await import('/src/shared/artwork-render-format.js');
  const cc=document.createElement('canvas');cc.width=cc.height=64;const cx=cc.getContext('2d');cx.fillStyle='#804020';cx.fillRect(0,0,64,32);cx.fillStyle='#204080';cx.fillRect(0,32,64,32);const cb=await new Promise(r=>cc.toBlob(r,'image/png'));cc.width=cc.height=0;
  let encodeFailure='';const asset=await compileArtworkRender(cb,{onFailure:reason=>encodeFailure=reason});if(typeof OffscreenCanvas==='function'&&!asset)throw Error('Browser UASTC encoder failed: '+encodeFailure);
  if(asset){
   const meta=inspectRenderAsset(new Uint8Array(await asset.arrayBuffer()));if(meta.width!==64||meta.height!==64||meta.levels!==7)throw Error('Invalid browser encoder output');
   const {RENDER_HEADER}=await import('/src/shared/artwork-render-format.js'),{KTX2Loader}=await import('/vendor/three/examples/jsm/loaders/KTX2Loader.js');
   const {loadArtworkRender,supportsArtworkRender}=await import('/src/artwork-render-texture.js'),{releaseArtworkAssets}=await import('/src/artwork-media-cache.js');
   const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(8,8,false);
   let texture,loader,rootA,rootB,url;
   try{
    if(supportsArtworkRender(renderer)){
     const originalFetch=window.fetch;
     try{
      window.fetch=async(input,init)=>String(input).startsWith('https://render-fixture.invalid/')?new Response(asset):originalFetch(input,init);
      const arena={renderer,artworkRenderEnabled:true,renderAssetAvailability:new Map([['a',true],['b',true]]),renderAssetHashes:new Map([['a','fixture'],['b','fixture']])};
      rootA=new T.Group();rootB=new T.Group();
      const a=await loadArtworkRender(rootA,arena,{mime:'image/png',mediaId:'a'},'https://render-fixture.invalid'),b=await loadArtworkRender(rootB,arena,{mime:'image/png',mediaId:'b'},'https://render-fixture.invalid');
      if(!a||!b||a.texture!==b.texture)throw Error('GPU artwork did not share its immutable texture');texture=a.texture;
     }finally{window.fetch=originalFetch;}
    }else{
     // CI software GPU may expose only RGBA fallback. Still verify that the
     // exact r160 transcoder can load the real uploaded KTX2 data.
     loader=new KTX2Loader().setTranscoderPath('/vendor/three/examples/jsm/libs/basis/').setWorkerLimit(1).detectSupport(renderer);
     url=URL.createObjectURL(asset.slice(RENDER_HEADER));texture=await loader.loadAsync(url);
    }
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);camera.position.z=2;
    const material=createFlatArtworkMaterial(texture),geometry=new T.PlaneGeometry(2,2);scene.add(new T.Mesh(geometry,material));renderer.render(scene,camera);
    const gl=renderer.getContext(),sample=y=>{const p=new Uint8Array(4);gl.readPixels(4,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);return [...p];};
    const top=sample(6),bottom=sample(1);if(gl.getError()||top[0]<top[2]+45||bottom[2]<bottom[0]+45)throw Error('UASTC GPU orientation or color failure: '+JSON.stringify({top,bottom}));
    geometry.dispose();material.dispose();
   }finally{
    if(rootA){releaseArtworkAssets(rootA);releaseArtworkAssets(rootB);}else texture?.dispose();loader?.dispose();if(url)URL.revokeObjectURL(url);renderer.dispose();renderer.forceContextLoss();
   }
  }
  // Render the same image with two radically different room-light settings.
  const lightInvariant=(()=>{const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(8,8,false);const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);camera.position.z=2;const map=new T.DataTexture(new Uint8Array([128,64,32,255]),1,1);map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;const material=createFlatArtworkMaterial(map);const geometry=new T.PlaneGeometry(2,2);const mesh=new T.Mesh(geometry,material);const group=new T.Group();group.add(mesh);scene.add(group);applyArtworkAppearance(group,{});const light=new T.PointLight(0xff0000,0);light.position.set(0,0,1);scene.add(light);const gl=renderer.getContext(),pixel=()=>{renderer.render(scene,camera);const p=new Uint8Array(4);gl.readPixels(4,4,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);return [...p];};const a=pixel();light.intensity=1000;light.color.set(0x0000ff);const b=pixel();applyArtworkAppearance(group,{brightness:.5});const c=pixel();const error=gl.getError();material.dispose();map.dispose();geometry.dispose();renderer.dispose();renderer.forceContextLoss();return {a,b,c,error};})();
  if(lightInvariant.a.some((v,i)=>v!==lightInvariant.b[i])||lightInvariant.a.slice(0,3).some((v,i)=>Math.abs(v-[128,64,32][i])>2)||lightInvariant.c[0]>=lightInvariant.a[0]||lightInvariant.error)throw Error('Unlit artwork pixel invariant '+JSON.stringify(lightInvariant));
  console.log('V308_UNLIT_PIXELS',JSON.stringify(lightInvariant));
  const wait=async renderer=>{const gl=renderer.getContext(),f=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);if(!f)return false;try{gl.flush();const deadline=performance.now()+30000;while(performance.now()<deadline){if(gl.isContextLost())return false;const status=gl.clientWaitSync(f,0,0);if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED)return true;if(status!==gl.TIMEOUT_EXPIRED)return false;await new Promise(r=>setTimeout(r,10));}return false;}finally{gl.deleteSync(f);}};
  // V313: actual transparent native PNG/WebP pixel parity before/after a
  // certified release and a re-decode from the original encoded bytes.
  const nativeParity=[];
  for(const mime of ['image/png','image/webp','image/jpeg']){
   const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=1024;
   const ctx=canvas.getContext('2d');ctx.fillStyle='rgba(45,145,210,1)';ctx.fillRect(40,50,900,600);ctx.fillStyle='rgba(214,63,80,.6)';ctx.fillRect(700,300,700,680);
   let blob=await new Promise(r=>canvas.toBlob(r,mime,.9));canvas.width=canvas.height=0;
   if(!blob||blob.type!==mime){if(mime!=='image/webp')throw Error('Native encoder missing');continue;}
   if(mime==='image/jpeg'){
    const {makeMPF}=await import('/tests/fixtures/mpf-jpeg.js'),{staticJPEGKind}=await import('/src/shared/static-artwork-jpeg.js');
    const small=document.createElement('canvas');small.width=small.height=32;small.getContext('2d').fillRect(0,0,32,32);const auxiliary=await new Promise(r=>small.toBlob(r,'image/jpeg',.9));small.width=small.height=0;blob=makeMPF(blob,auxiliary);if(await staticJPEGKind(blob)!==2)throw Error('MPF fixture invalid');
   }
   const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(64,48,false);
   const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,64/48,.1,100);camera.position.set(0,1,5);camera.lookAt(0,1,0);
   const originalFetch=window.fetch,record={id:'native-'+mime,mediaId:'native-'+mime,title:'Native transparent artwork',type:'image',mime,position:[0,1,0]};let root;
   const draw=()=>{renderer.render(scene,camera);const gl=renderer.getContext(),p=new Uint8Array(64*48*4);gl.readPixels(0,0,64,48,gl.RGBA,gl.UNSIGNED_BYTE,p);if(gl.getError())throw Error('Native parity GL error');return p;};
   try{
    window.fetch=async(input,init)=>String(input).includes('/api/art-media/native-')?new Response(blob,{headers:{'Content-Type':blob.type}}):originalFetch(input,init);
    root=await loadCustomArtwork({world:{}},record,location.origin);scene.add(root);const baseline=draw();disposeArtworkRoot(root);root=null;
    const uploads=new LargeArtworkUploads(renderer,{wait});root=await loadCustomArtwork({world:{},largeArtworkUploads:uploads},record,location.origin);
    const member=artworkImageResidency.get(root),source=member.texture.source,version=source.version;member.liveLODNear=()=>true;
    if(!await uploads.upload(member)||!uploads.releaseConfirmed(member)||source.data!==null)throw Error('V313 native release not certified '+mime);
    uploads.useNativeMip(member);scene.add(root);const released=draw();
    // Force a legal cold retirement without altering texture settings, then
    // exercise the real native reconstruction and original GPU upload path.
    member.texture.dispose();member.dormant=false;
    if(!await uploads.upload(member)||!uploads.releaseConfirmed(member)||source.data!==null)throw Error('V313 native restore not certified '+mime);
    uploads.useNativeMip(member);const restored=draw();let changed=0;for(let i=0;i<baseline.length;i++)if(baseline[i]!==released[i]||baseline[i]!==restored[i])changed++;
    if(changed||source.version!==version)throw Error('Native image parity failed '+mime+' pixels '+changed);
    nativeParity.push({mime,changed,nativeBytes:0,width:1536,height:1024});
   }finally{window.fetch=originalFetch;if(root)disposeArtworkRoot(root);renderer.dispose();renderer.forceContextLoss();}
  }
  console.log('V313_NATIVE_PARITY '+JSON.stringify(nativeParity));
  const dims=[[3530,2527],[3695,2688],[2631,2616],...Array.from({length:9},()=>[1025,1025])],blobs=[];
  // EXIF orientation 6 and a valid generated sRGB ICC profile, inserted as
  // JPEG APP markers; the entropy-coded pixels are unchanged.
  const exif=Uint8Array.from([255,225,0,34,69,120,105,102,0,0,73,73,42,0,8,0,0,0,1,0,18,1,3,0,1,0,0,0,6,0,0,0,0,0,0,0]);
  const profile=Uint8Array.from(atob('AAACTGxjbXMEQAAAbW50clJHQiBYWVogB+oADAAIABAAHwA2YWNzcEFQUEwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPbWAAEAAAAA0y1sY21zAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALZGVzYwAAAQgAAAA2Y3BydAAAAUAAAABMd3RwdAAAAYwAAAAUY2hhZAAAAaAAAAAsclhZWgAAAcwAAAAUYlhZWgAAAeAAAAAUZ1hZWgAAAfQAAAAUclRSQwAAAggAAAAgZ1RSQwAAAggAAAAgYlRSQwAAAggAAAAgY2hybQAAAigAAAAkbWx1YwAAAAAAAAABAAAADGVuVVMAAAAaAAAAHABzAFIARwBCACAAYgB1AGkAbAB0AC0AaQBuAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAADAAAAAcAE4AbwAgAGMAbwBwAHkAcgBpAGcAaAB0ACwAIAB1AHMAZQAgAGYAcgBlAGUAbAB5WFlaIAAAAAAAAPbWAAEAAAAA0y1zZjMyAAAAAAABDEIAAAXe///zJQAAB5MAAP2Q///7of///aIAAAPcAADAblhZWiAAAAAAAABvoAAAOPUAAAOQWFlaIAAAAAAAACSfAAAPhAAAtsNYWVogAAAAAAAAYpcAALeHAAAY2XBhcmEAAAAAAAMAAAACZmYAAPKnAAANWQAAE9AAAApbY2hybQAAAAAAAwAAAACj1wAAVHsAAEzNAACZmgAAJmYAAA9c'),c=>c.charCodeAt(0));
  const icc=new Uint8Array(18+profile.length);icc.set([255,226,(profile.length+16)>>8,(profile.length+16)&255,...Array.from('ICC_PROFILE',c=>c.charCodeAt(0)),0,1,1]);icc.set(profile,18);
  for(let i=0;i<dims.length;i++){const canvas=document.createElement('canvas');[canvas.width,canvas.height]=dims[i];const c=canvas.getContext('2d',{alpha:false});c.fillStyle='#274aa3';c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle='#d65b32';c.fillRect(0,0,canvas.width*.57,canvas.height*.36);c.fillStyle='#77ad44';c.fillRect(canvas.width*.35,canvas.height*.5,canvas.width*.64,canvas.height*.45);c.fillStyle='white';c.fillText('JPEG '+i,10,20);const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.9));if(!blob||blob.type!=='image/jpeg')throw Error('JPEG encoder unavailable');blobs.push(i===1?new Blob([blob.slice(0,2),exif,blob.slice(2)],{type:blob.type}):i===2?new Blob([blob.slice(0,2),icc,blob.slice(2)],{type:blob.type}):blob);canvas.width=canvas.height=0;}
  const small=document.createElement('canvas');small.width=small.height=64;const sc=small.getContext('2d');sc.fillStyle='#9933cc';sc.fillRect(0,0,32,32);blobs.push(await new Promise(r=>small.toBlob(r,'image/png')));small.width=small.height=0;
  blobs.push(new Blob([Uint8Array.from(atob('R0lGODdhBAAEAIEAANwoRh7SWgAAAAAAACwAAAAABAAEAAAIDAABBBA4cKBAggcDAgA7'),c=>c.charCodeAt(0))],{type:'image/gif'}));
  const nativeFetch=window.fetch;let requests=0,activeDecode=0,decodePeak=0,nativeDecodes=0;
  const nativeLoad=T.TextureLoader.prototype.loadAsync;T.TextureLoader.prototype.loadAsync=async function(url,...args){if(!String(url).startsWith('blob:'))return nativeLoad.call(this,url,...args);activeDecode++;decodePeak=Math.max(decodePeak,activeDecode);nativeDecodes++;try{return await nativeLoad.call(this,url,...args);}finally{activeDecode--;}};
  window.fetch=async(url,options)=>{const match=String(url).match(/\/api\/art-media\/fixture-(\d+)$/);if(!match)return nativeFetch(url,options);requests++;const blob=blobs[Number(match[1])];return new Response(blob,{headers:{'Content-Type':blob.type}});};
  const run=async(candidate)=>{
   const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(128,96,false);document.body.append(renderer.domElement);
   decodePeak=0;nativeDecodes=0;const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,128/96,.1,100);camera.position.set(0,1,9);camera.lookAt(0,1,0);
   scene.add(new T.AmbientLight(0xffffff,2));const uploads=candidate?new LargeArtworkUploads(renderer,{wait}):null,arena={world:{},largeArtworkUploads:uploads},roots=[];
   const load=async(i,id)=>{const root=await loadCustomArtwork(arena,{id,title:'fixture '+id,mediaId:'fixture-'+i,type:'image',mime:blobs[i].type,position:[(i%3-1)*3,1,0]},location.origin);roots.push(root);scene.add(root);if(candidate&&i<12){const m=artworkImageResidency.get(root);m.liveLODNear=()=>true;if(!await uploads.upload(m))throw Error('upload fence failed');uploads.maintain();uploads.useNativeMip(m);}return root;};
   const stats=()=>originalImageResidencyStats(roots,artworkImageResidency);
   const submit=()=>{uploads?.begin();try{renderer.render(scene,camera);}finally{uploads?.end();}uploads?.afterSubmission();};
   const draw=()=>{submit();const data=new Uint8Array(128*96*4);renderer.getContext().readPixels(0,0,128,96,renderer.getContext().RGBA,renderer.getContext().UNSIGNED_BYTE,data);return data;};
   const frames=[],intervals=[];let last=0;
   for(let i=0;i<3;i++)await load(i,'a'+i);
   const duplicate=await load(0,'duplicate');duplicate.position.set(0,1,-2);const png=await load(12,'png');png.position.set(6,1,0);const gif=await load(13,'gif');gif.position.set(-6,1,0);
   if(candidate){if(uploads.flight)await uploads.flight;uploads.maintain();}
   const initial=stats(),before=stats().largeJPEG;last=performance.now();
   for(let i=0;i<20;i++){await new Promise(requestAnimationFrame);camera.rotation.y=(i%2===0?-.18:.18);camera.updateMatrixWorld(true);frames.push(draw());const now=performance.now();intervals.push(now-last);last=now;}
   if(candidate){if(uploads.flight)await uploads.flight;uploads.maintain();}
   const after=stats().largeJPEG;const colors=new Set();for(let p=0;p<frames[0].length;p+=4)colors.add(frames[0][p]+','+frames[0][p+1]+','+frames[0][p+2]);if(colors.size<5)throw Error('nontrivial artwork frame required');
   let restored=null,restoreRequests=0;
   if(candidate){
    const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_lose_context');if(!ext)throw Error('WEBGL_lose_context unavailable');
    const lost=new Promise(r=>renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();uploads.invalidate(true);r();},{once:true}));
    ext.loseContext();await lost;const ready=new Promise(r=>renderer.domElement.addEventListener('webglcontextrestored',()=>{uploads.invalidate(false);r();},{once:true}));await new Promise(r=>setTimeout(r,100));ext.restoreContext();await ready;
    const req=requests;for(const root of roots){if(root.userData.record.mime!=='image/jpeg')continue;const m=artworkImageResidency.get(root);if(m.lod&&!await uploads.restoreLODProxy(m))throw Error('proxy restore failed');if(!await uploads.upload(m))throw Error('restore upload failed');uploads.maintain();uploads.useNativeMip(m);}restoreRequests=requests-req;restored=draw();
   }
   for(let i=3;i<12;i++){const root=await load(i,'a'+i);root.position.set((i%4-1.5)*4,1,Math.floor(i/4)*-4);}
   if(candidate){if(uploads.flight)await uploads.flight;uploads.maintain();}
   // Warm both paths against the same twelve unique images before timing.
   for(const root of roots){if(root.userData.record.mime!=='image/jpeg')continue;const member=artworkImageResidency.get(root);if(!candidate)renderer.initTexture(member.texture);}
   if(!await wait(renderer))throw Error('benchmark warmup fence failed');
   const routes={};for(const [name,z] of [['centre',9],['periphery',18]]){
    camera.position.z=z;camera.lookAt(0,1,0);submit();if(!await wait(renderer))throw Error('benchmark route warmup failed');
    const samples=[];let at=performance.now();for(let i=0;i<40;i++){await new Promise(requestAnimationFrame);camera.rotation.y=(i%2?-.35:.35);camera.updateMatrixWorld(true);submit();const now=performance.now();samples.push(now-at);at=now;}
    samples.sort((a,b)=>a-b);routes[name]={p95:samples[Math.ceil(samples.length*.95)-1],over50:samples.filter(v=>v>50).length};
   }
   const final=stats(),errors=renderer.getContext().getError(),peak=decodePeak,decodes=nativeDecodes;for(const root of roots)disposeArtworkRoot(root);renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
   intervals.sort((a,b)=>a-b);return {frames,initial,before,after,restored,restoreRequests,final,errors,peak,decodes,routes,p95:intervals[Math.ceil(intervals.length*.95)-1],over50:intervals.filter(v=>v>50).length,colors:colors.size};
  };
  const baseline=await run(false),candidate=await run(true);
  const slower=(a,b)=>['centre','periphery'].some(k=>b.routes[k].p95>a.routes[k].p95*1.25&&b.routes[k].p95-a.routes[k].p95>10);let repeatedRegression=false,reversed=null;
  if(slower(baseline,candidate)){const c=await run(true),b=await run(false);repeatedRegression=slower(b,c);reversed={baseline:b.routes,candidate:c.routes};}
  let changed=0,restoreChanged=0;for(let f=0;f<baseline.frames.length;f++)for(let i=0;i<baseline.frames[f].length;i++)if(baseline.frames[f][i]!==candidate.frames[f][i])changed++;
  const last=candidate.frames.at(-1);for(let i=0;i<last.length;i++)if(last[i]!==candidate.restored[i])restoreChanged++;
  const summary=x=>({initial:x.initial,before:x.before,after:x.after,final:x.final,errors:x.errors,p95:x.p95,over50:x.over50,colors:x.colors,peak:x.peak,decodes:x.decodes,routes:x.routes});
  return {changed,restoreChanged,restoreRequests:candidate.restoreRequests,baseline:summary(baseline),candidate:summary(candidate),requests,repeatedRegression,reversed};
 });
 console.log('V306_JPEG='+JSON.stringify({engine,...result}));
 assert.equal(result.changed,0);assert.equal(result.restoreChanged,0);assert.equal(result.restoreRequests,0);assert.equal(result.candidate.initial.largeJPEG.gpuAndBlobOnly,3);assert.equal(result.candidate.final.largeJPEG.gpuAndBlobOnly,12);assert.equal(result.candidate.final.largeJPEG.estimatedNativeBytes,0);assert.equal(result.candidate.before.uploads,result.candidate.after.uploads);assert.equal(result.candidate.before.decodes,result.candidate.after.decodes);assert.equal(result.baseline.errors,0);assert.equal(result.candidate.errors,0);assert.ok(result.candidate.peak<=1);assert.equal(result.repeatedRegression,false,'repeatable p95 regression after reversed ordering');
}finally{await browser.close();}
