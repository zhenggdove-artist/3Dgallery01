import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const site=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const baseline=execFileSync('git',['show','4abb133a8281fd761b8e9793b9be08e6ccf2f368:src/reletter-vhs.js'],{encoding:'utf8'});
const skyBaseline=execFileSync('git',['show','d2ee975171dacf69352d68eae9ec00590e2af228:src/night-sky.js'],{encoding:'utf8'});
for(let i=0;i<80;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage();await page.route('**/v218-vhs.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>'}));
 await page.route('**/src/reletter-vhs.js?v217-baseline',r=>r.fulfill({contentType:'text/javascript',body:baseline}));
 await page.route('**/src/night-sky.js?v304-baseline',r=>r.fulfill({contentType:'text/javascript',body:skyBaseline}));
 await page.goto(site+'/v218-vhs.html');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{createVHS:old}=await import('/src/reletter-vhs.js?v217-baseline'),{createVHS:fresh}=await import('/src/reletter-vhs.js');
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(390,220,false);
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.82;
  const gl=renderer.getContext(),scene=new T.Scene(),camera=new T.Camera();
  const geometry=new T.PlaneGeometry(2,2),material=new T.ShaderMaterial({vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 v;void main(){gl_FragColor=vec4(v.x,v.y,.5+.5*sin(v.x*100.),1.);}'});
  scene.add(new T.Mesh(geometry,material));const a=old(renderer),b=fresh(renderer);
  const pixels=new Uint8Array(390*220*4),q=new Uint8Array(pixels.length);let worst=0,max=0;
  for(const dizzy of [0,1])for(const time of [0,1.25,10.1,123.4]){
   a.setDizzy(dizzy);b.setDizzy(dizzy);a.render(scene,camera,time);gl.readPixels(0,0,390,220,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   b.render(scene,camera,time);gl.readPixels(0,0,390,220,gl.RGBA,gl.UNSIGNED_BYTE,q);
   let total=0;for(let i=0;i<pixels.length;i++){const d=Math.abs(pixels[i]-q[i]);total+=d;max=Math.max(max,d);}
   worst=Math.max(worst,total/pixels.length);
  }
  const {createMoonlitSky:oldSky}=await import('/src/night-sky.js?v304-baseline'),{createMoonlitSky:newSky}=await import('/src/night-sky.js');
  const before=new T.Scene(),after=new T.Scene(),skyCamera=new T.PerspectiveCamera(65,390/220,.1,1000);
  const aSky=oldSky(before,renderer,{mobile:true}),bSky=newSky(after,renderer,{mobile:true});
  let skyMax=0,skyChanged=0;
  for(const time of [0,1.25,123.4]){
   skyCamera.rotation.set(.25,time*.031,0);aSky.update(skyCamera,time);bSky.update(skyCamera,time);
   renderer.render(before,skyCamera);gl.readPixels(0,0,390,220,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   renderer.render(after,skyCamera);gl.readPixels(0,0,390,220,gl.RGBA,gl.UNSIGNED_BYTE,q);
   for(let i=0;i<pixels.length;i++){const d=Math.abs(pixels[i]-q[i]);if(d)skyChanged++;skyMax=Math.max(skyMax,d);}
  }
  aSky.dispose();bSky.dispose();
  const {acquireAuxiliaryRenderer,releaseAuxiliaryRenderer,renderAuxiliaryPortrait}=await import('/src/auxiliary-renderer.js');
  const portraitScene=new T.Scene(),portraitCamera=new T.Camera();portraitScene.add(new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:0x5634af})));
  const original=new T.WebGLRenderer({alpha:false,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});original.setSize(128,160,false);original.setClearColor(0xf5f4f7,1);original.render(portraitScene,portraitCamera);
  const originalCanvas=document.createElement('canvas'),copy=document.createElement('canvas');originalCanvas.width=128;originalCanvas.height=160;const ctx=originalCanvas.getContext('2d',{alpha:false});ctx.drawImage(original.domElement,0,0);
  const shared=acquireAuxiliaryRenderer();shared.setSize(192,192,false);renderAuxiliaryPortrait(portraitScene,portraitCamera,copy,128,160,1);
  const same=acquireAuxiliaryRenderer()===shared;releaseAuxiliaryRenderer(shared);
  const expected=ctx.getImageData(0,0,128,160).data,actual=copy.getContext('2d').getImageData(0,0,128,160).data;let portraitMax=0;
  for(let i=0;i<expected.length;i++)portraitMax=Math.max(portraitMax,Math.abs(expected[i]-actual[i]));
  const restored=shared.domElement.width===192&&shared.domElement.height===192;releaseAuxiliaryRenderer(shared);original.dispose();original.forceContextLoss();
  const {acquireHudRenderer,renderAuxiliaryHud,auxiliaryRendererDiagnostics,bindAuxiliaryHudDisplay}=await import('/src/auxiliary-renderer.js');
  const hud=acquireHudRenderer(1.5),borrow=acquireAuxiliaryRenderer(),hudCanvas=document.createElement('canvas'),hudOriginal=document.createElement('canvas');
  const hudScene=new T.Scene(),hudCamera=new T.Camera();hudScene.add(new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:0x8833aa,transparent:true,opacity:.65})));
  const hudOld=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});hudOld.setSize(48,96);hudOld.setPixelRatio(1.5);hudOld.render(hudScene,hudCamera);
  hudOriginal.width=72;hudOriginal.height=144;hudOriginal.getContext('2d').drawImage(hudOld.domElement,0,0);
  borrow.setPixelRatio(1);borrow.setSize(192,192,false);
  renderAuxiliaryHud(hud,hudScene,hudCamera,hudCanvas,1.5);
  const hp=hudCanvas.getContext('2d').getImageData(0,0,72,144).data,op=hudOriginal.getContext('2d').getImageData(0,0,72,144).data;let hudMax=0;
  for(let i=0;i<hp.length;i++)hudMax=Math.max(hudMax,Math.abs(hp[i]-op[i]));
  const hudShared=hud===borrow&&auxiliaryRendererDiagnostics().contexts===1&&borrow.domElement.width===192;
  releaseAuxiliaryRenderer(borrow);const hudRestored=hud.domElement.width===72&&hud.domElement.height===144;releaseAuxiliaryRenderer(hud);hudOld.dispose();hudOld.forceContextLoss();
  // Real HUD direct display has exactly the old pixels, and avoids repeated
  // inter-context copies. Borrowing the same renderer freezes one exact
  // frame; restoring the HUD must not display preview pixels.
  const direct=acquireHudRenderer(1.5),host=document.createElement('div'),fallback=document.createElement('canvas');
  document.body.append(host);host.append(fallback);bindAuxiliaryHudDisplay(direct,fallback,host);
  let copies=0;const drawImage=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=function(...args){copies++;return drawImage.apply(this,args);};
  for(let frame=0;frame<60;frame++)renderAuxiliaryHud(direct,hudScene,hudCamera,fallback,1.5);
  const recurringCopies=copies,liveVisible=direct.domElement.style.display!=='none'&&fallback.style.display==='none';
  const directBorrow=acquireAuxiliaryRenderer(),borrowCopies=copies,freezeVisible=fallback.style.display!=='none'&&direct.domElement.style.display==='none';
  const fp=fallback.getContext('2d').getImageData(0,0,72,144).data;
  let directHudMax=0;for(let i=0;i<hp.length;i++)directHudMax=Math.max(directHudMax,Math.abs(fp[i]-hp[i]));
  directBorrow.setSize(128,160,false);directBorrow.render(portraitScene,portraitCamera);
  const retained=fallback.getContext('2d').getImageData(0,0,72,144).data.every((v,i)=>v===fp[i]);
  releaseAuxiliaryRenderer(directBorrow);renderAuxiliaryHud(direct,hudScene,hudCamera,fallback,1.5);
  const restoredLive=direct.domElement.style.display!=='none'&&fallback.style.display==='none'&&direct.domElement.width===72&&direct.domElement.height===144;
  CanvasRenderingContext2D.prototype.drawImage=drawImage;releaseAuxiliaryRenderer(direct);host.remove();
  // Native observer still hydrates the visible cells in large BAGs without
  // querying every cell's layout synchronously during the mount.
  const {hydrateItemPreviews,releaseInventoryPreviews}=await import('/src/item-preview.js');
  const bag=document.createElement('div'),grid=document.createElement('div');
  bag.style.cssText='position:fixed;left:0;top:0;width:320px;height:160px';grid.id='bag-items';grid.style.cssText='width:320px;height:160px;overflow:auto;display:grid;grid-template-columns:repeat(4,80px);grid-auto-rows:64px';bag.append(grid);document.body.append(bag);
  const src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="purple"/></svg>');
  let layoutReads=0;const thumbs=[];
  for(let i=0;i<300;i++){const cell=document.createElement('button');cell.className='bag-cell';const img=document.createElement('img');img.dataset.preview='fixture-'+i;img.dataset.previewSrc=src;const bounds=cell.getBoundingClientRect.bind(cell);cell.getBoundingClientRect=()=>{layoutReads++;return bounds();};cell.append(img);grid.append(cell);thumbs.push(img);}
  await hydrateItemPreviews(bag);const mountReads=layoutReads;
  const waitFor=async predicate=>{for(let i=0;i<120;i++){if(predicate())return true;await new Promise(r=>requestAnimationFrame(r));}return false;};
  const firstVisible=await waitFor(()=>thumbs[0].getAttribute('src')===src),lastUnloaded=!thumbs.at(-1).hasAttribute('src');grid.scrollTop=grid.scrollHeight;
  const lastVisible=await waitFor(()=>thumbs.at(-1).getAttribute('src')===src),firstReleased=await waitFor(()=>!thumbs[0].hasAttribute('src'));
  releaseInventoryPreviews(bag);bag.remove();const bagObserver={mountReads,firstVisible,lastUnloaded,lastVisible,firstReleased};


  const {prepareOriginalImageSource,registerOriginalImageMember,retireOriginalArtworkImage,wakeOriginalArtworkImage,originalImageResidencyStats,releaseOriginalImageSource}=await import('/src/artwork-image-residency.js');
  // Use actual encoded native image elements for all supported still formats.
  const imageFixtureCanvas=document.createElement('canvas');imageFixtureCanvas.width=128;imageFixtureCanvas.height=64;const ic=imageFixtureCanvas.getContext('2d',{alpha:false});ic.fillStyle='#4876aa';ic.fillRect(0,0,128,64);ic.fillStyle='#dd9933';ic.fillRect(12,19,61,26);
  const imageChecks=[];
  for(const mime of ['image/png','image/jpeg','image/webp']){
   const blob=await new Promise(resolve=>imageFixtureCanvas.toBlob(resolve,mime,.96));if(!blob||blob.type!==mime){imageChecks.push({mime,unsupported:true});continue;}
   const url=URL.createObjectURL(blob),texture=await new T.TextureLoader().loadAsync(url);URL.revokeObjectURL(url);const source=texture.source;texture.colorSpace=T.SRGBColorSpace;
   await prepareOriginalImageSource(source,blob,mime);const member={texture,dormant:false},other={texture:texture.clone(),dormant:false};registerOriginalImageMember(member);registerOriginalImageMember(other);
   const originalScene=new T.Scene(),imageMaterial=new T.MeshBasicMaterial({map:texture,toneMapped:false});originalScene.add(new T.Mesh(new T.PlaneGeometry(2,2),imageMaterial));
   renderer.render(originalScene,camera);gl.readPixels(0,0,390,220,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   retireOriginalArtworkImage(member);member.dormant=true;const activePreserved=source.data!==null;
   retireOriginalArtworkImage(other);other.dormant=true;const packed=source.data===null;
   wakeOriginalArtworkImage(member);renderer.render(originalScene,camera);gl.readPixels(0,0,390,220,gl.RGBA,gl.UNSIGNED_BYTE,q);
   let imageMax=0;for(let i=0;i<q.length;i++)imageMax=Math.max(imageMax,Math.abs(q[i]-pixels[i]));
   imageChecks.push({mime,activePreserved,packed,imageMax});texture.dispose();other.texture.dispose();releaseOriginalImageSource(source);imageMaterial.dispose();
  }
  // Translucent pixels must never enter the opaque archive.
  const alphaCanvas=document.createElement('canvas');alphaCanvas.width=32;alphaCanvas.height=32;const ac=alphaCanvas.getContext('2d');ac.fillStyle='rgba(40,90,130,.5)';ac.fillRect(0,0,16,32);
  const alphaBlob=await new Promise(resolve=>alphaCanvas.toBlob(resolve,'image/png')),alphaURL=URL.createObjectURL(alphaBlob),alphaTexture=await new T.TextureLoader().loadAsync(alphaURL);URL.revokeObjectURL(alphaURL);
  await prepareOriginalImageSource(alphaTexture.source,alphaBlob,'image/png');const alphaMember={texture:alphaTexture,dormant:false};registerOriginalImageMember(alphaMember);retireOriginalArtworkImage(alphaMember);const alphaPreserved=alphaTexture.source.data!==null;releaseOriginalImageSource(alphaTexture.source);
  renderer.dispose();renderer.forceContextLoss();return {worst,max,skyMax,skyChanged,portraitMax,same,restored,hudMax,hudShared,hudRestored,directHudMax,recurringCopies,borrowCopies,liveVisible,freezeVisible,retained,restoredLive,bagObserver,imageChecks,alphaPreserved};
 });
 console.log('V218_VHS_PARITY='+JSON.stringify(result));assert.ok(result.worst<.01&&result.max<=2);assert.equal(result.skyChanged,0,'sky branch optimization must preserve every pixel');assert.equal(result.portraitMax,0,'shared auxiliary context must preserve opaque portrait pixels');assert.equal(result.same,true);assert.equal(result.restored,true);assert.equal(result.hudMax,0,'transparent HUD output must remain identical');assert.equal(result.hudShared,true);assert.equal(result.hudRestored,true);assert.equal(result.directHudMax,0,'direct HUD retained frame must be pixel identical');assert.equal(result.recurringCopies,0,'no recurring WebGL-to-2D copies');assert.equal(result.borrowCopies,1,'only one copy when borrowing');assert.ok(result.liveVisible&&result.freezeVisible&&result.retained&&result.restoredLive,'borrow must never show preview pixels');assert.deepEqual(result.bagObserver,{mountReads:0,firstVisible:true,lastUnloaded:true,lastVisible:true,firstReleased:true},'large BAG native observer preserves visible images and releases offscreen images');assert.equal(result.alphaPreserved,true);assert.ok(result.imageChecks.some(x=>x.packed),'at least one actual encoded image must qualify for cold storage');for(const x of result.imageChecks.filter(x=>!x.unsupported)){assert.equal(x.activePreserved,true);assert.equal(x.imageMax,0,JSON.stringify(x));}
}finally{await browser.close();}
