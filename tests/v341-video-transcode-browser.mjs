import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'temple-video-')),src=join(dir,'source.mov'),dst=join(dir,'result.mp4');
let browser;
try{
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=24:duration=2','-f','lavfi','-i','sine=frequency=440:duration=2','-c:v','mpeg4','-q:v','2','-c:a','pcm_s16le',src]);
 const source=readFileSync(src),cap=65536;assert.ok(source.length>cap);
 const large=join(dir,'large.mov');
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=30:duration=3','-f','lavfi','-i','sine=frequency=440:duration=3','-c:v','rawvideo','-pix_fmt','rgb24','-threads','1','-c:a','pcm_s16le',large]);
 // MOV does not support raw yuv420p without a suitable FourCC. Prove the
 // fixture decodes before testing the application's actual WASM conversion.
 execFileSync('ffmpeg',['-v','error','-xerror','-i',large,'-f','null','-']);
 const nativeSourcePath=join(dir,'native.mp4');
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=24:duration=2','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',nativeSourcePath]);
 const nativeSource=readFileSync(nativeSourcePath);
 const audioSource=join(dir,'native-audio.mov');
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=24:duration=2','-f','lavfi','-i','sine=frequency=440:duration=2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-b:a','64000','-movflags','+faststart',audioSource]);
 const pcmSource=join(dir,'native-pcm.mov');
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=24:duration=2','-f','lavfi','-i','sine=frequency=440:duration=2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','pcm_s16le',pcmSource]);
 // A valid H.264 + AAC source over the *real* player cap, not a remux-only
 // fixture. CBR filler makes its input size deterministic without random pixels.
 const nativeLargePath=join(dir,'native-large.mov');
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=size=640x360:rate=24:duration=6','-f','lavfi','-i','sine=frequency=440:duration=6','-c:v','libx264','-pix_fmt','yuv420p','-b:v','14000k','-minrate','14000k','-maxrate','14000k','-bufsize','14000k','-x264-params','nal-hrd=cbr','-threads','1','-c:a','aac','-b:a','64000','-movflags','+faststart',nativeLargePath]);
 const nativeLarge=readFileSync(nativeLargePath);assert.ok(nativeLarge.length>8388608&&nativeLarge.length<128*1024*1024);
 const largeSource=readFileSync(large);assert.ok(largeSource.length>8*1024*1024&&largeSource.length<128*1024*1024);
 const engine=process.argv[2]==='webkit'?webkit:chromium;
 browser=await engine.launch(engine===chromium?{channel:'chrome',headless:true}:{headless:true});
 const page=await browser.newPage();page.setDefaultTimeout(330000);
 await page.route('**/v341-test-source.mov',route=>route.fulfill({body:source,contentType:'video/quicktime'}));
 await page.route('**/v341-large-source.mov',route=>route.fulfill({body:largeSource,contentType:'video/quicktime'}));
 await page.route('**/v343-native-source.mp4',route=>route.fulfill({body:nativeSource,contentType:'video/mp4'}));
 await page.route('**/v344-native-aac.mov',r=>r.fulfill({body:readFileSync(audioSource),contentType:'video/quicktime'}));
 await page.route('**/v344-native-pcm.mov',r=>r.fulfill({body:readFileSync(pcmSource),contentType:'video/quicktime'}));
 await page.route('**/v344-native-large.mov',r=>r.fulfill({body:nativeLarge,contentType:'video/quicktime'}));
 await page.goto('http://127.0.0.1:8000');
 // Verify the real gallery can resume decoding original cached H.264
 // frames. A clock that advances while the texture stays black must fail.
 const resumed=await page.evaluate(async()=>{
  const {loadArtworkVideo}=await import('/src/artwork-surface.js');
  const m=await import('/src/artwork-video-view.js');
  const url=URL.createObjectURL(await (await fetch('/v343-native-source.mp4')).blob());
  const root={};let v;
  try{
   v=await loadArtworkVideo(url,'moving pattern');
   const texture=await m.createArtworkVideo(root,v),s=m.artworkVideoOwners.get(root);
   const first=texture.image.data;
   s.mobileSource=url;
   if(!m.parkArtworkVideo(s))throw Error('Idle decoder was not released');
   const end=performance.now()+12000;
   while(performance.now()<end){
    m.setArtworkVideoPlaying(s,true,performance.now());m.updateArtworkVideoFrame(s,true);
    if(s.copies>=3&&texture.image.data.some((x,i)=>Math.abs(x-first[i])>10))
     return {copies:s.copies,route:s.route,width:s.width,height:s.height};
    await new Promise(resolve=>setTimeout(resolve,45));
   }
   throw Error('No new pixels after video wake: '+JSON.stringify([s.copies,s.error,v.readyState,v.currentTime]));
  }finally{
   m.releaseArtworkVideo(root);if(v){v.pause();v.removeAttribute('src');v.load();}
   URL.revokeObjectURL(url);
  }
 });
 assert.equal(resumed.width,320);assert.equal(resumed.height,180);
 console.log('V377 H264 resumed pixels',resumed);
 let coreRequests=0;page.on('request',r=>{if(r.url().includes('@ffmpeg/core@'))coreRequests++;});
 const same=await page.evaluate(async()=>{
  const {prepareArtwork}=await import('/src/artwork-upload.js');
  const file=await (await fetch('/tests/fixtures/artwork-video.webm')).blob();
  const output=await prepareArtwork([new File([file],'existing.webm',{type:'video/webm'})]);
  return output.blob.type==='video/webm'&&output.blob.size===file.size;
 });
 // WebKit builds without native VP8 decoding may transcode the existing WebM.
 if(engine===chromium){assert.equal(same,true);assert.equal(coreRequests,0);}
 const result=await page.evaluate(async cap=>{
  const {prepareArtwork}=await import('/src/artwork-upload.js');
  const input=await(await fetch('/v341-test-source.mov')).blob();
  const {createArtworkUploadProgress}=await import('/src/artwork-upload-progress.js');
  const indicator=createArtworkUploadProgress('en'),events=[];
  try{const {blob}=await prepareArtwork([new File([input],'source.mov',{type:'video/quicktime'})],{maxBytes:cap,onProgress:p=>{indicator.update(p);events.push({...p,visible:!!document.querySelector('#artwork-upload-progress'),label:document.querySelector('.artwork-upload-progress-label')?.textContent});}});
   return {type:blob.type,size:blob.size,bytes:Array.from(new Uint8Array(await blob.arrayBuffer())),events};
  }finally{indicator.close();}
 },cap);
 assert.equal(await page.locator('#artwork-upload-progress').count(),0);
 assert.ok(result.events.every(e=>e.visible));assert.ok(result.events.some(e=>e.stage==='converter'));assert.ok(result.events.some(e=>e.stage==='encode'&&e.percent>0));assert.ok(result.events.some(e=>e.stage==='check-video'));console.log('V342 actual conversion progress and cleanup PASS');
 assert.equal(result.type,'video/mp4');assert.ok(result.size>0&&result.size<=cap);writeFileSync(dst,Buffer.from(result.bytes));
 const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',dst],{encoding:'utf8'}));
 assert.equal(info.streams.find(s=>s.codec_type==='video').codec_name,'h264');
 assert.equal(info.streams.find(s=>s.codec_type==='audio').codec_name,'aac');
 assert.ok(Math.abs(Number(info.format.duration)-2)<.2);
 assert.ok(Math.abs(info.streams.find(s=>s.codec_type==='video').width/info.streams.find(s=>s.codec_type==='video').height-16/9)<.03);
 const big=await page.evaluate(async()=>{const {prepareArtwork}=await import('/src/artwork-upload.js');const input=await(await fetch('/v341-large-source.mov')).blob();const {blob}=await prepareArtwork([new File([input],'large.mov',{type:'video/quicktime'})]);return {before:input.size,after:blob.size,type:blob.type};});
 assert.ok(big.before>8388608&&big.after>0&&big.after<8388608);assert.equal(big.type,'video/mp4');console.log('V341 default player 8 MiB automatic conversion PASS',big);
 const native=await page.evaluate(async()=>{const {preferNativeVideoTranscode,transcodeArtworkVideo}=await import('/src/artwork-upload.js');const mobile=preferNativeVideoTranscode({userAgent:'iPhone',platform:'iPhone',maxTouchPoints:5})&&preferNativeVideoTranscode({userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:5})&&!preferNativeVideoTranscode({userAgent:'Desktop',platform:'MacIntel',maxTouchPoints:0});const file=await(await fetch('/v343-native-source.mp4')).blob();const capable=typeof VideoEncoder==='function'&&typeof VideoDecoder==='function'&&(await VideoEncoder.isConfigSupported({codec:'avc1.42001f',width:320,height:180,bitrate:300000,framerate:24})).supported;if(!capable)return {mobile,capable};const events=[];const blob=await transcodeArtworkVideo(file,8388608,p=>events.push(p),{native:true});const {validateArtworkBytes}=await import('/src/shared/artwork-media-format.js');validateArtworkBytes(new Uint8Array(await blob.arrayBuffer()),blob.type);return {mobile,capable,type:blob.type,size:blob.size,events};});
 assert.equal(native.mobile,true);if(native.capable){assert.equal(native.type,'video/mp4');assert.ok(native.size>0&&native.size<8388608);assert.ok(native.events.some(e=>e.stage==='encode'));console.log('V343 native worker PASS',native.size);}else console.log('V343 native codec unavailable on CI engine; device test required');
 if(native.capable){for(const name of ['aac','pcm']){const result=await page.evaluate(async name=>{const {transcodeArtworkVideo}=await import('/src/artwork-upload.js');const input=await(await fetch('/v344-native-'+name+'.mov')).blob();const blob=await transcodeArtworkVideo(input,8388608,undefined,{native:true});return {size:blob.size,bytes:Array.from(new Uint8Array(await blob.arrayBuffer()))};},name);assert.ok(result.size>0&&result.size<8388608);writeFileSync(dst,Buffer.from(result.bytes));const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',dst],{encoding:'utf8'}));assert.equal(info.streams.find(s=>s.codec_type==='video').codec_name,'h264');assert.equal(info.streams.find(s=>s.codec_type==='audio').codec_name,'aac');assert.ok(Math.abs(Number(info.format.duration)-2)<.2);console.log('V344 native audio preserved PASS',name,result.size);}}
 if(native.capable){
  const compressed=await page.evaluate(async()=>{
   const {prepareArtwork}=await import('/src/artwork-upload.js');
   const {createArtworkUploadProgress}=await import('/src/artwork-upload-progress.js');
   const input=await(await fetch('/v344-native-large.mov')).blob(),events=[];
   const original=Object.getOwnPropertyDescriptor(navigator,'userAgent');
   Object.defineProperty(navigator,'userAgent',{configurable:true,value:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)'});
   let failure=false;
   const indicator=createArtworkUploadProgress('en');
   try{
    // A rejected file must not retain the worker/lock and prevent next upload.
    try{await prepareArtwork([new File([new Uint8Array(4096)],'invalid.mov',{type:'video/quicktime'})]);}catch{failure=true;}
    const {blob}=await prepareArtwork([new File([input],'large.mov',{type:'video/quicktime'})],{onProgress:p=>{indicator.update(p);events.push({...p});}});
    const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';
    for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return {failure,before:input.size,after:blob.size,type:blob.type,base64:btoa(binary),events};
   }finally{indicator.close();if(original)Object.defineProperty(navigator,'userAgent',original);else delete navigator.userAgent;}
  });
  assert.equal(compressed.failure,true);assert.equal(await page.locator('#artwork-upload-progress').count(),0);
  assert.ok(compressed.before>8388608&&compressed.after>0&&compressed.after<8388608);
  assert.equal(compressed.type,'video/mp4');assert.ok(compressed.events.some(e=>e.stage==='encode'&&e.percent>0));assert.ok(compressed.events.some(e=>e.stage==='check-video'));
  writeFileSync(dst,Buffer.from(compressed.base64,'base64'));
  const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',dst],{encoding:'utf8'}));
  assert.equal(info.streams.find(s=>s.codec_type==='video').codec_name,'h264');assert.equal(info.streams.find(s=>s.codec_type==='audio').codec_name,'aac');
  assert.ok(Math.abs(Number(info.format.duration)-6)<.2);
  assert.equal(info.streams.find(s=>s.codec_type==='video').width,640);assert.equal(info.streams.find(s=>s.codec_type==='video').height,360);
  execFileSync('ffmpeg',['-v','error','-xerror','-i',dst,'-f','null','-']);
  console.log('V344 native over-8MiB preparation and recovery PASS',{before:compressed.before,after:compressed.after,duration:info.format.duration});
 }
 console.log('V341 real MOV with PCM audio to bounded MP4 PASS',{before:source.length,after:result.size,duration:info.format.duration,engine:process.argv[2]});
}finally{await browser?.close();rmSync(dir,{recursive:true,force:true});}