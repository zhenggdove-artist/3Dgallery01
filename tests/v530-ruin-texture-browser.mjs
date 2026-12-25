// Real Three shader screenshot/pixel regression for lower and raised player-built
// ruins. The only A/B variable is the original archived bay=-1 versus the
// new final-ruin bay marker. Same camera, mesh, tint, light and geometry.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {mkdir} from 'node:fs/promises';
const engine=process.argv[2]||'chromium';
for(let i=0;i<80;i++){try{if((await fetch('http://127.0.0.1:8000')).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({headless:true,channel:'chrome',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
await mkdir('output/temple-ui-smoke',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:720}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|Shader Error/.test(m.text()))errors.push(m.text());});
 await page.route('**/v530-rubble-fixture',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><style>body{margin:0;background:#202227;color:white;font:18px sans-serif}main{display:flex;gap:8px;padding:6px}section{flex:1}img{width:100%;height:auto}h3{margin:8px}</style><script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/examples/jsm/"}}</script><main></main>'}));
 await page.goto('http://127.0.0.1:8000/v530-rubble-fixture');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{RuinView}=await import('/src/ruin-view.js'),{recordRuin,pendingRuins}=await import('/src/shared/ruin-record.js'),{playerRuinTexture,houseTileTexture,PLAYER_RUIN_BAY}=await import('/src/build-style.js'),{stuffBatch}=await import('/src/stuff-house.js');
  const scene=new T.Scene(),world={},view=new RuinView(scene),house=(id,x,y,seed)=>({kind:'house',stuff:true,id,seed,position:[x,y,0],rotation:0,hp:220,maxHp:220});
  // Raised and ground-level remnants, plus identical intact house reference.
  recordRuin(world,house('lower',-3,0,777));recordRuin(world,house('upper',3,4.5,778));
  const bytes=Uint8Array.from(pendingRuins(world).flatMap(a=>Array.from(a)));view.append(new DataView(bytes.buffer));
  const intact=stuffBatch([house('intact',16,0,777)],()=>0);scene.add(intact);
  scene.add(new T.HemisphereLight(0xffffff,0x726a60,2.2));const sun=new T.DirectionalLight(0xfff2e5,2.4);sun.position.set(12,17,10);scene.add(sun);
  const width=700,height=590,renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(1);renderer.setSize(width,height);renderer.setClearColor(0x202227,0);
  const camera=new T.OrthographicCamera(-8.8,8.8,7.42,-7.42,.1,100);camera.position.set(10,11,20);camera.lookAt(0,2.5,0);
  const gl=renderer.getContext(),archive=view.geometry,attribute=archive.attributes.bay;
  const pixels=()=>{renderer.render(scene,camera);const data=new Uint8Array(width*height*4);renderer.getContext().readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);return {data,url:renderer.domElement.toDataURL('image/png'),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures};};
  const candidate=pixels();attribute.array.fill(-1);attribute.needsUpdate=true;const baseline=pixels();
  // Pixel difference across the same opaque fragment silhouette; compare lower
  // and raised remnants individually using the projected center of each lot.
  const compare=(a,b,minY,maxY)=>{let covered=0,changed=0,sum=0;for(let y=minY;y<maxY;y++)for(let x=0;x<width;x++){const k=(y*width+x)*4;if(a[k+3]<250||b[k+3]<250)continue;covered++;const delta=(Math.abs(a[k]-b[k])+Math.abs(a[k+1]-b[k+1])+Math.abs(a[k+2]-b[k+2]))/3;sum+=delta;if(delta>6)changed++;}return {covered,changed,mean:sum/Math.max(1,covered)};};
  const lower=compare(candidate.data,baseline.data,0,Math.floor(height*.52)),upper=compare(candidate.data,baseline.data,Math.floor(height*.52),height);
  attribute.array.fill(PLAYER_RUIN_BAY);attribute.needsUpdate=true;const restored=pixels();
  const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  // The intact house's bay values never change, and a camera focused only
  // on it renders exactly the same pixels regardless of ruin state.
  camera.position.set(26,8,20);camera.lookAt(16,2,0);camera.left=-3.9;camera.right=3.9;camera.top=3.29;camera.bottom=-3.29;camera.updateProjectionMatrix();
  const intactNew=pixels();attribute.array.fill(-1);attribute.needsUpdate=true;const intactOld=pixels();attribute.array.fill(PLAYER_RUIN_BAY);attribute.needsUpdate=true;
  for(const [title,url] of [['V523 — tint only',baseline.url],['Distressed soot and scuffs',candidate.url]]){const section=document.createElement('section'),label=document.createElement('h3'),img=document.createElement('img');label.textContent=title;img.src=url;section.append(label,img);document.querySelector('main').append(section);}
  await Promise.all([...document.images].map(i=>i.decode()));
  const extension=renderer.getContext().getExtension('WEBGL_lose_context');let contextRestored=null;
  if(extension){
   const before=playerRuinTexture().image.data;
   const lost=new Promise(resolve=>renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();resolve();},{once:true}));
   extension.loseContext();await lost;
   const restoredEvent=new Promise(resolve=>renderer.domElement.addEventListener('webglcontextrestored',resolve,{once:true}));await new Promise(r=>setTimeout(r,150));extension.restoreContext();await Promise.race([restoredEvent,new Promise((_,reject)=>setTimeout(()=>reject(Error('fixture restore timed out')),10000))]);
   camera.left=-8.8;camera.right=8.8;camera.top=7.42;camera.bottom=-7.42;camera.updateProjectionMatrix();camera.position.set(10,11,20);camera.lookAt(0,2.5,0);
   const again=pixels();contextRestored={retainedSource:playerRuinTexture().image.data===before,exactPixels:same(restored.data,again.data),lost:renderer.getContext().isContextLost(),glError:renderer.getContext().getError()};
  }
  const summary={lower,upper,sameRestored:same(candidate.data,restored.data),intactEqual:same(intactNew.data,intactOld.data),candidate:{calls:candidate.calls,triangles:candidate.triangles,geometries:candidate.geometries,textures:candidate.textures},baseline:{calls:baseline.calls,triangles:baseline.triangles,geometries:baseline.geometries,textures:baseline.textures},archiveShared:[...view.cells.values()].every(m=>m.geometry===archive&&m.material===view.material&&m.material.map===houseTileTexture()),textureBytes:playerRuinTexture().image.data.byteLength,attributes:Object.keys(archive.attributes),glError:renderer.getContext().getError(),contextRestored};
  renderer.dispose();return summary;
 });
 await page.screenshot({path:'output/temple-ui-smoke/v530-rubble-comparison-'+engine+'.png'});
 console.log('V530_RUIN_TEXTURE '+JSON.stringify(result));
 assert.ok(result.lower.covered>100&&result.upper.covered>100,'both lower and raised remains visible');for(const area of [result.lower,result.upper]){assert.ok(area.changed/area.covered>.12&&area.mean>2,'distressed surface must produce nontrivial visual texture change');}
 assert.equal(result.sameRestored,true);assert.equal(result.intactEqual,true);assert.deepEqual(result.candidate,result.baseline,'same draw calls, triangles, shared geometry and texture handles for A/B shader pass');assert.equal(result.archiveShared,true);assert.equal(result.textureBytes,65536);assert.deepEqual(result.attributes,['position','normal','uv','bay']);assert.equal(result.glError,0);
 if(result.contextRestored){assert.equal(result.contextRestored.retainedSource,true);assert.equal(result.contextRestored.lost,false);assert.equal(result.contextRestored.glError,0);assert.equal(result.contextRestored.exactPixels,true);}
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
