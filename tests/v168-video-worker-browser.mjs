import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base='http://127.0.0.1:8000';
for(let i=0;i<80;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();
 await page.route('**/v168-video-probe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script>'}));
 await page.goto(base+'/v168-video-probe.html');
 const result=await page.evaluate(async()=>{
  // Validate an asymmetric, odd-height, mixed-alpha image byte-for-byte.
  const source=new OffscreenCanvas(5,3),sourceCtx=source.getContext('2d');
  const pattern=sourceCtx.createImageData(5,3);for(let i=0;i<pattern.data.length;i+=4){pattern.data[i]=i*3%256;pattern.data[i+1]=i*7%256;pattern.data[i+2]=i*11%256;pattern.data[i+3]=i%12===0?128:255;}sourceCtx.putImageData(pattern,0,0);
  const expectedCtx=new OffscreenCanvas(5,3).getContext('2d',{willReadFrequently:true});expectedCtx.globalCompositeOperation='copy';expectedCtx.drawImage(source,0,0);const expectedRows=expectedCtx.getImageData(0,0,5,3).data;
  const reflectedCtx=new OffscreenCanvas(8,6).getContext('2d',{willReadFrequently:true});reflectedCtx.globalCompositeOperation='copy';reflectedCtx.setTransform(1,0,0,-1,0,3);reflectedCtx.drawImage(source,0,0,5,3);const reflectedRows=reflectedCtx.getImageData(0,0,5,3).data;
  for(let y=0;y<3;y++)for(let x=0;x<20;x++)if(expectedRows[y*20+x]!==reflectedRows[(2-y)*20+x])throw Error('Native reflection changed pixel data');
  const T=await import('three'),{loadArtworkVideo}=await import('/src/artwork-surface.js'),{createArtworkVideo,artworkVideoOwners,setArtworkVideoPlaying,updateArtworkVideoFrame,releaseArtworkVideo}=await import('/src/artwork-video-view.js');
  const video=await loadArtworkVideo('/tests/fixtures/artwork-video.webm','worker fixture'),root={};
  const texture=await createArtworkVideo(root,video),s=artworkVideoOwners.get(root);
  const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;
  const ctx=canvas.getContext('2d');ctx.drawImage(video,0,0);const expected=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  const actual=texture.image.data,w=canvas.width,h=canvas.height;let maxDelta=0,sumDelta=0;
  for(let y=0;y<h;y++)for(let x=0;x<w*4;x++){const delta=Math.abs(expected[y*w*4+x]-actual[(h-1-y)*w*4+x]);maxDelta=Math.max(maxDelta,delta);sumDelta+=delta;}
  const renderer=new T.WebGLRenderer({antialias:false});renderer.setSize(64,64);const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);camera.position.z=2;const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({map:texture}));scene.add(mesh);
  const gl=renderer.getContext(),stableFrame=new Uint8Array(64*64*4),nativeFrame=new Uint8Array(stableFrame.length);
  const direct=new T.VideoTexture(video);direct.colorSpace=T.SRGBColorSpace;direct.minFilter=direct.magFilter=T.LinearFilter;direct.generateMipmaps=false;
  let nativeProbe;
  try{renderer.render(scene,camera);gl.readPixels(0,0,64,64,gl.RGBA,gl.UNSIGNED_BYTE,stableFrame);
   mesh.material.map=direct;mesh.material.needsUpdate=true;direct.needsUpdate=true;renderer.render(scene,camera);gl.readPixels(0,0,64,64,gl.RGBA,gl.UNSIGNED_BYTE,nativeFrame);
   let changed=0,max=0;for(let i=0;i<stableFrame.length;i++){const d=Math.abs(stableFrame[i]-nativeFrame[i]);if(d)changed++;max=Math.max(max,d);}nativeProbe={changed,max,glError:gl.getError(),contextLost:gl.isContextLost()};
  }finally{mesh.material.map=texture;mesh.material.needsUpdate=true;direct.dispose();}
  setArtworkVideoPlaying(s,true,performance.now());const begin=performance.now();let updates=0;
  while(performance.now()-begin<1600){await new Promise(requestAnimationFrame);if(updateArtworkVideoFrame(s,true))updates++;renderer.render(scene,camera);}
  const out={nativeProbe,route:s.route,sourceKind:s.sourceKind,updates,copies:s.copies,failures:s.copyFailures,width:texture.image.width,height:texture.image.height,sourceWidth:video.videoWidth,sourceHeight:video.videoHeight,dataTexture:texture.isDataTexture===true,maxDelta,meanDelta:sumDelta/actual.length,contextLost:renderer.getContext().isContextLost()};
  releaseArtworkVideo(root);video.removeAttribute('src');video.load();mesh.geometry.dispose();mesh.material.dispose();renderer.dispose();return out;
 });
 assert.equal(result.route,'worker',JSON.stringify(result));assert.equal(result.dataTexture,true);assert.equal(result.width,result.sourceWidth);assert.equal(result.height,result.sourceHeight);assert.ok(result.updates>0,JSON.stringify(result));assert.equal(result.failures,0);assert.equal(result.contextLost,false);assert.ok(result.meanDelta<4,JSON.stringify(result));console.log(JSON.stringify(result));
}finally{await browser.close();}
