import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
const root=new URL('../',import.meta.url);
const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://localhost').pathname;if(path==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>');return;}if(!path.startsWith('/src/')&&!path.startsWith('/vendor/')){res.writeHead(404);res.end();return;}try{const data=await readFile(new URL(path.slice(1),root));res.writeHead(200,{'Content-Type':'application/javascript'});res.end(data);}catch{res.writeHead(404);res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:320,height:320}});page.on('console',m=>console.log('BROWSER',m.text()));page.on('pageerror',e=>console.log('PAGE',e.message));page.on('requestfailed',r=>console.log('REQ',r.url(),r.failure()));
 await page.goto(origin+'/');
 const report=await page.evaluate(async()=>{
  const T=await import('three'),{CITY_LOTS}=await import('/src/shared/city-layout.js');
  const {buildBrokenStructure,packStaticRubblePiece,packedRubbleMaterial}=await import('/src/city-ruins-vfx.js');
  const {archiveLazyStaticRubbleAttribute,staticAttributeArchiveInfo}=await import('/src/static-texture-archive.js');
  const {installContextDisposalIsolation}=await import('/src/context-disposal-isolation.js');
  const renderer=new T.WebGLRenderer({antialias:false});installContextDisposalIsolation(renderer);renderer.setSize(192,192,false);const gl=renderer.getContext();
  const scene=new T.Scene();scene.background=new T.Color('#30303b');scene.add(new T.AmbientLight('#ffffff',2));const light=new T.DirectionalLight('#ffffff',3);light.position.set(4,7,8);scene.add(light);
  const material=packedRubbleMaterial();const piece=buildBrokenStructure(CITY_LOTS[0],0,4,3,2,'#b3b4b5');const {mesh}=packStaticRubblePiece(piece,material);scene.add(piece);
  const center=new T.Box3().setFromObject(piece).getCenter(new T.Vector3()),cam=new T.PerspectiveCamera(42,1,.1,100);cam.position.copy(center).add(new T.Vector3(5,4,7));cam.lookAt(center);
  const target=new T.WebGLRenderTarget(192,192);
  function capture(){renderer.setRenderTarget(target);renderer.render(scene,cam);const bytes=new Uint8Array(192*192*4);renderer.readRenderTargetPixels(target,0,0,192,192,bytes);return bytes;}
  const original=capture(),base=original.slice(0,4),detailed=original.some((v,i)=>i%4!==3&&v!==base[i%4]);
  mesh.geometry.dispose();let saved=0,attrs=[];
  for(const key of ['normal','color','rubbleLocal','rubbleSurface']){const attr=mesh.geometry.attributes[key];const n=archiveLazyStaticRubbleAttribute(attr);saved+=n;if(n)attrs.push(attr);}
  const same=[],packed=[];
  for(let i=0;i<3;i++){const result=capture();same.push(result.every((v,j)=>v===original[j]));packed.push(attrs.every(a=>staticAttributeArchiveInfo(a).bytes<staticAttributeArchiveInfo(a).rawBytes));mesh.geometry.dispose();}
  // V489: a permanently cold lot releases its private CPU/GPU root, then
  // rebuilds with the original exact seed and matrices when it is visible.
  const {OuterCity}=await import('/src/outer-city.js'),{RenderMemoryManager,residencyView}=await import('/src/render-residency.js');
  const manager=new RenderMemoryManager({mobile:true,deferSceneRetirement:true});
  const city=Object.assign(Object.create(OuterCity.prototype),{chunks:new Map(),preparedChunks:new Map(),preparingChunks:new Map(),chunkBuildQueue:[],root:new T.Group(),mobile:true,rubbleMaterial:material,visibilityBatches:[],ambientEnabled:false,memoryManager:manager});
  piece.removeFromParent();scene.add(city.root);const lot={...CITY_LOTS[2],x:0,z:65,yaw:0};
  city.createChunks(lot,3,false);for(let i=0;i<lot.floors+5;i++)city.stepChunkPreparation();
  const coldCam=new T.PerspectiveCamera(55,1,.1,250);coldCam.position.set(0,4,0);coldCam.lookAt(0,1,65);
  const drawCold=()=>{renderer.setRenderTarget(target);renderer.render(scene,coldCam);const pixels=new Uint8Array(192*192*4);renderer.readRenderTargetPixels(target,0,0,192,192,pixels);return pixels;};
  let createdBuffers=0;const createBuffer=gl.createBuffer.bind(gl);gl.createBuffer=()=>{createdBuffers++;return createBuffer();};
  const before=drawCold(),firstBuffers=createdBuffers,countBefore=renderer.info.memory.geometries,rubbleVisible=before.some((v,j)=>j%4!==3&&v!==before[j%4]);const effect=city.chunks.get(lot.index);
  coldCam.lookAt(0,4,-10);effect.lastVisibleAt=performance.now()-21000;
  manager.beginVisibilityPass();const view=residencyView(coldCam);city.prepareVisibility(coldCam,view,true);manager.rememberVisibilityView(view.matrix);manager.endVisibilityPass();
  const parked=manager.advanceSceneRetirement(1,coldCam);const countCold=renderer.info.memory.geometries;
  coldCam.lookAt(0,1,65);for(let i=0;i<600&&!city.chunks.has(lot.index);i++){city.stepChunkPreparation(coldCam,true);await new Promise(r=>setTimeout(r,10));}if(!city.chunks.has(lot.index))throw Error('Worker rubble did not complete '+JSON.stringify({q:city.chunkBuildQueue.length,step:city.chunkBuildCurrent?.step,failed:city.historicalRubble?.failed,worker:!!city.historicalRubble?.worker,pending:city.historicalRubble?.pending&&{id:city.historicalRubble.pending.id,step:city.historicalRubble.pending.step,result:!!city.historicalRubble.pending.result,elapsed:performance.now()-city.historicalRubble.pending.started}}));const workerUsed=!!city.historicalRubble&&!city.historicalRubble.failed;createdBuffers=0;const after=drawCold(),recoveryBuffers=createdBuffers;gl.createBuffer=createBuffer;
  const rubbleSame=before.every((v,j)=>v===after[j]);city.disposePreparedChunks(city.chunks.get(lot.index));city.historicalRubble?.dispose();city.root.removeFromParent();
  // Native-resolution frozen video frame, actual GPU upload after archive.
  const {stepParkedVideoFrameArchive,staticTextureArchiveBytes,forgetStaticTexture}=await import('/src/static-texture-archive.js');
  const pixels=new Uint8Array(512*512*4);for(let y=0;y<512;y++)for(let x=0;x<512;x++){const i=(y*512+x)*4;pixels.set([x>>3,y>>3,(x+y)>>4,255],i);}
  const texture=new T.DataTexture(pixels,512,512);texture.userData.templeArtworkVideo=true;texture.needsUpdate=true;
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({map:texture}));scene.add(plane);cam.position.set(0,0,4);cam.lookAt(0,0,0);
  const videoOriginal=capture();texture.dispose();let work=null,result;do{result=stepParkedVideoFrameArchive(texture,work);work=result.work;}while(!result.done);
  texture.needsUpdate=true;const videoAfter=capture(),videoSame=videoOriginal.every((v,j)=>v===videoAfter[j]);
  const frameArchived=staticTextureArchiveBytes(texture.source);forgetStaticTexture(texture);texture.dispose();plane.material.dispose();
  // V491: desktop original JPEG is installed as an encoded Blob + certified
  // rectangle. The first visible restore must render the exact same native
  // pixels as eager TextureLoader, not the mobile display proxy.
  const {LargeArtworkUploads,prepareOriginalImageSource,registerOriginalImageMember,releaseOriginalImageSource,removeOriginalImageMember}=await import('/src/artwork-image-residency.js');
  const jpegCanvas=document.createElement('canvas');jpegCanvas.width=1200;jpegCanvas.height=1300;const cx=jpegCanvas.getContext('2d');cx.fillStyle='#b74a82';cx.fillRect(0,0,1200,1300);cx.fillStyle='#47bc93';cx.fillRect(150,123,950,750);cx.fillStyle='#1d498d';cx.fillRect(40,40,360,720);
  const blob=await new Promise(resolve=>jpegCanvas.toBlob(resolve,'image/jpeg',.92));jpegCanvas.width=jpegCanvas.height=0;
  const url=URL.createObjectURL(blob),eager=await new T.TextureLoader().loadAsync(url);URL.revokeObjectURL(url);eager.colorSpace=T.SRGBColorSpace;
  plane.material=new T.MeshBasicMaterial({map:eager,toneMapped:false});const eagerPixels=capture();eager.dispose();plane.material.dispose();
  const source=new T.Source(null),native=new T.Texture();native.source=source;native.colorSpace=eager.colorSpace;native.needsUpdate=true;
  const uploads=new LargeArtworkUploads(renderer,{wait:async()=>{gl.finish();return !gl.isContextLost();},manageOriginals:true,budgetBytes:192*1024*1024});
  await prepareOriginalImageSource(source,blob,'image/jpeg',uploads,null,{width:1200,height:1300});const member={texture:native,liveVisibility:()=>2};registerOriginalImageMember(member,uploads);
  const noEagerDecode=source.data===null,fullReady=await uploads.upload(member);uploads.releaseConfirmed(member);plane.material=new T.MeshBasicMaterial({map:native,toneMapped:false});
  const nativePixels=capture(),jpegSame=eagerPixels.every((v,j)=>v===nativePixels[j]);
  removeOriginalImageMember(member);releaseOriginalImageSource(source);native.dispose();plane.material.dispose();
  // V494: actual native context loss/restoration, not a simulated ready flag.
  const {archiveStaticTexture,recoverStaticTexture,archiveUploadedAttribute,recoverStaticAttribute,staticTextureSavedBytes}=await import('/src/static-texture-archive.js');
  const {createVHS}=await import('/src/reletter-vhs.js');
  const atlas=new T.DataTexture(pixels.slice(),512,512);atlas.needsUpdate=true;
  plane.material=new T.MeshBasicMaterial({map:atlas,toneMapped:false});
  plane.geometry.dispose();plane.geometry=new T.PlaneGeometry(2,2,180,180);
  const attr=plane.geometry.attributes.normal;
  const beforeLoss=capture(),stored=await archiveStaticTexture(atlas,renderer,async()=>{gl.finish();return !gl.isContextLost();}),vertexSaved=archiveUploadedAttribute(attr);
  const vhs=createVHS(renderer);
  const recoveryRuns=[];
  for(let cycle=0;cycle<2;cycle++){
   const lost=new Promise(resolve=>renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();resolve();},{once:true}));
   renderer.forceContextLoss();await lost;await new Promise(resolve=>setTimeout(resolve,200));
   const restored=new Promise(resolve=>renderer.domElement.addEventListener('webglcontextrestored',resolve,{once:true}));
   renderer.forceContextRestore();await Promise.race([restored,new Promise((_,reject)=>setTimeout(()=>reject(Error('Native context restore timed out')),8000))]);
   recoverStaticTexture(atlas);recoverStaticAttribute(attr);
   const warm=await vhs.prepareRestoredWorld(scene,cam,{budgetMs:5000});
   const afterLoss=capture(),lossDrawError=gl.getError(),lossSame=afterLoss.every((value,j)=>value===beforeLoss[j]),atlasStillArchived=staticTextureSavedBytes(atlas)===stored,vertexStillArchived=staticAttributeArchiveInfo(attr)?.rawBytes-staticAttributeArchiveInfo(attr)?.bytes===vertexSaved;
   recoveryRuns.push({lossSame,atlasStillArchived,vertexStillArchived,warm,lossDrawError});
  }
  const {lossSame,atlasStillArchived,vertexStillArchived,warm,lossDrawError}=recoveryRuns.at(-1);
  forgetStaticTexture(atlas);atlas.dispose();plane.material.dispose();plane.geometry.dispose();
  const error=gl.getError();renderer.setRenderTarget(null);target.dispose();material.dispose();renderer.dispose();
  return {same,packed,saved,detailed,error,parked,countBefore,countCold,rubbleSame,workerUsed,rubbleVisible,firstBuffers,recoveryBuffers,lossSame,atlasStillArchived,vertexStillArchived,stored,vertexSaved,warm,lossDrawError,recoveryRuns,videoSame,videoSaved:result.saved,frameArchived,noEagerDecode,fullReady,jpegSame};
 });
 assert.equal(report.detailed,true,'reference rendering has actual rubble pixels');
 assert.ok(report.saved>0);assert.deepEqual(report.same,[true,true,true]);assert.deepEqual(report.packed,[true,true,true]);assert.equal(report.error,0);
 assert.equal(report.noEagerDecode,true);assert.equal(report.fullReady,true);assert.equal(report.jpegSame,true);
 assert.equal(report.parked,1);assert.ok(report.countCold<report.countBefore);assert.equal(report.rubbleVisible,true);assert.equal(report.rubbleSame,true);assert.equal(report.workerUsed,true);assert.ok(report.recoveryBuffers<report.firstBuffers,'interleaving must decrease actual GL buffers');assert.equal(report.lossSame,true);assert.equal(report.lossDrawError,0);assert.equal(report.recoveryRuns.length,2);for(const r of report.recoveryRuns){assert.equal(r.lossDrawError,0);assert.ok(r.lossSame&&r.atlasStillArchived&&r.vertexStillArchived);}assert.equal(report.atlasStillArchived,true);assert.equal(report.vertexStillArchived,true);assert.ok(report.stored>0&&report.vertexSaved>0&&report.warm.prepared>0);assert.equal(report.videoSame,true);assert.ok(report.videoSaved>0);assert.ok(report.frameArchived<512*512*4);
 console.log('V475_RUBBLE_ARCHIVE_WEBGL_OK',JSON.stringify(report));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
