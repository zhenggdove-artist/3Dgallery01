import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';

const root=new URL('../',import.meta.url);
const browser=await chromium.launch({headless:true,...(existsSync(chromium.executablePath())?{}:{channel:'chrome'})});
try{
 for(const mobile of [false,true]){
  const page=await browser.newPage({isMobile:mobile,hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1280,height:720}});
  await page.route('**/*',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>'});
   if(!/^\/(src|vendor)\//.test(path))return route.abort();
   return route.fulfill({contentType:'application/javascript',body:await readFile(new URL(path.slice(1),root))});
  });
  await page.goto('http://127.0.0.1/');
  const result=await page.evaluate(async()=>{
   const {NativeArtworkLoadQueue,STATIC_INSTALL_PRIORITY}=await import('/src/native-artwork-load-queue.js');
   const {loadArtworkVideo}=await import('/src/artwork-surface.js');
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
   canvas.width=canvas.height=64;
   const stream=canvas.captureStream(30),recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'});
   const recording=new Promise(resolve=>{recorder.ondataavailable=e=>resolve(URL.createObjectURL(e.data));});
   const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
   recorder.start();
   for(let i=0;i<8;i++){ctx.fillRect(i,0,4,4);await frame();}
   recorder.stop();const url=await recording;stream.getTracks().forEach(t=>t.stop());
   const queue=new NativeArtworkLoadQueue();
   let aborted=0,decoded=0,installed=0,frames=0;
   for(let round=0;round<20;round++){
    let pressure=true,started;
    const startedFrame=new Promise(resolve=>{started=resolve;});
    const video=queue.enqueue('video',async wait=>{
     const v=await wait(signal=>{
      signal.addEventListener('abort',()=>aborted++,{once:true});
      started();return loadArtworkVideo(url,'probe',null,5000,signal);
     },{interruptible:true});
     if(v.videoWidth===64&&v.readyState>=2)decoded++;
     v.pause();v.removeAttribute('src');v.load();
    });
    await startedFrame;
    const images=Array.from({length:18},(_,i)=>queue.enqueue(i,()=>installed++,STATIC_INSTALL_PRIORITY,null,()=>STATIC_INSTALL_PRIORITY,
     {staticInstall:true,defer:()=>pressure&&aborted<64}));
    await frame();frames++;
    await video;
    pressure=false;queue.drain();await Promise.all(images);
   }
   URL.revokeObjectURL(url);
   return {frames,decoded,installed,aborted,pending:queue.pending.length,idle:!queue.active&&!queue.waiting};
  });
  console.log({mobile,...result});
  assert.deepEqual(result,{frames:20,decoded:20,installed:360,aborted:0,pending:0,idle:true});
  await page.close();
 }
}finally{await browser.close();}
