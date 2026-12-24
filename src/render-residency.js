import {staticAttributeArchiveInfo,staticAttributeArchiveKey} from './static-texture-archive.js';
import * as THREE from 'three';
import {originalArtworkDimensions} from './artwork-image-residency.js';
import {outfitTextureResources,wearableResourceSnapshot} from './shared-render-resources.js';
// Keep a guard band and the full native bounding sphere. Never retire any
// resource that could be drawn by the current camera. Retirement distance
// is independent of the actual camera far plane: large fog distances must not
// pin every offscreen artwork/paint texture in GPU memory.
const sphere=new THREE.Sphere(),matrix=new THREE.Matrix4(),frustum=new THREE.Frustum(),eye=new THREE.Vector3();
const guardMatrix=new THREE.Matrix4(),guardFrustum=new THREE.Frustum(),artworkGuardMatrix=new THREE.Matrix4(),artworkGuardFrustum=new THREE.Frustum();
let artworkGuardCurrent=false;
// A small conservative clip-space guard avoids repeated index/instance buffer
// compaction when the camera moves by a few pixels or a skill shakes it.
// It affects submission only, never the camera, picking or visible pixels.
export function visibilityGuard(matrix,outMatrix,outFrustum,scale=1.08){
 outMatrix.copy(matrix);const e=outMatrix.elements;
 for(let i=0;i<16;i+=4){e[i]/=scale;e[i+1]/=scale;}
 return outFrustum.setFromProjectionMatrix(outMatrix);
}
const view={matrix,frustum,guardFrustum,artworkGuardFrustum,eye,distance:0};
const lastViewMatrix=new THREE.Matrix4(),lastProjection=new THREE.Matrix4();let lastViewCamera=null;
const sampleRef=value=>typeof WeakRef==='function'?new WeakRef(value):value;
const sampleNode=ref=>typeof WeakRef==='function'&&ref instanceof WeakRef?ref.deref():ref;
export function residencyView(camera,retirementDistance=Infinity,prepareArtworkGuard=Number.isFinite(retirementDistance)){
 camera.updateWorldMatrix(true,false);
 if(lastViewCamera!==camera||!lastViewMatrix.equals(camera.matrixWorld)||!lastProjection.equals(camera.projectionMatrix)){
  lastViewCamera=camera;lastViewMatrix.copy(camera.matrixWorld);lastProjection.copy(camera.projectionMatrix);
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  visibilityGuard(matrix,guardMatrix,guardFrustum);artworkGuardCurrent=false;
  eye.setFromMatrixPosition(camera.matrixWorld);
 }
 if(prepareArtworkGuard&&!artworkGuardCurrent){visibilityGuard(matrix,artworkGuardMatrix,artworkGuardFrustum,1.35);artworkGuardCurrent=true;}
 view.distance=Math.min(camera.far,retirementDistance);return view;
}
export function farMesh(mesh,v,margin=12,worldMatrixReady=false){
 const g=mesh.geometry;if(!g)return false;
 if(!g.boundingSphere)g.computeBoundingSphere();
 if(!g.boundingSphere||!Number.isFinite(g.boundingSphere.radius))return false;
 if(!worldMatrixReady)mesh.updateWorldMatrix(true,false);sphere.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld);
 if(!Number.isFinite(sphere.radius)||mesh.frustumCulled===false||sphere.center.distanceToSquared(v.eye)<=(v.distance+margin+sphere.radius)**2)return false;
 sphere.radius+=margin;return !v.frustum.intersectsSphere(sphere);
}
export function updateResidency(state,far,now,suspend,resume,allowSuspend=true,manager=null,kind='scene',isLive=null){
 if(!far){manager?.cancelSceneRetirement?.(state);state.farSince=null;if(state.dormant){resume();state.dormant=false;manager?.recordWake(kind);}return false;}
 if(state.farSince==null)state.farSince=now;
 if(!state.dormant&&allowSuspend&&now-state.farSince>=15000){if(manager?.deferSceneRetirement){if(!manager.renewSceneRetirement?.(state,kind)){const since=state.farSince;manager.queueSceneRetirement(state,kind,()=>{suspend();state.dormant=true;},()=>!state.dormant&&state.farSince===since&&(!isLive||isLive()));}return false;}if(manager&&!manager.retire(kind,suspend))return false;if(!manager)suspend();state.dormant=true;return true;}
 return false;
}
// Lossless per-tile packing: solid tiles need only one word. Preserve
// all four RGBA bytes, even unused tiles and transparent pixel channels.
export function packTile(pixels,side,tile,x,y){
 const words=new Uint32Array(pixels.buffer,pixels.byteOffset,pixels.byteLength/4),first=words[y*side+x];
 let solid=true;
 for(let row=0;row<tile&&solid;row++)for(let col=0;col<tile;col++)if(words[(y+row)*side+x+col]!==first){solid=false;break;}
 if(solid)return first;
 const data=new Uint32Array(tile*tile);
 for(let row=0;row<tile;row++)data.set(words.subarray((y+row)*side+x,(y+row)*side+x+tile),row*tile);
 return data;
}
export function unpackTile(packed,pixels,side,tile,x,y){
 const words=new Uint32Array(pixels.buffer,pixels.byteOffset,pixels.byteLength/4);
 for(let row=0;row<tile;row++){const start=(y+row)*side+x;if(typeof packed==='number')words.fill(packed,start,start+tile);else words.set(packed.subarray(row*tile,(row+1)*tile),start);}
}
export function packAtlas(pixels,side,tile){
 const result=[];for(let y=0;y<side;y+=tile)for(let x=0;x<side;x+=tile)result.push(packTile(pixels,side,tile,x,y));return result;
}
export function unpackAtlas(packed,side,tile){
 const pixels=new Uint8Array(side*side*4),grid=side/tile;
 for(let i=0;i<packed.length;i++)unpackTile(packed[i],pixels,side,tile,(i%grid)*tile,Math.floor(i/grid)*tile);return pixels;
}

/** Unified memory maintenance. No visual, active-effect, or frame-rate caps.
 * Owner-specific disposers and warmed reserves remain authoritative.
 */
// Frees native model/video GL storage or decoder backing, not a rebuild.
const mediaRetirement=kind=>kind==='artworkModel'||kind==='videoScratch'||kind==='videoTexture'||kind==='artwork';
const archiveRetirement=kind=>kind==='videoFrameArchive';
export class RenderMemoryManager{
 constructor({mobile=false,deferSceneRetirement=false}={}){
  this.deferSceneRetirement=deferSceneRetirement;this.sceneRetirements=new Map();this.frameSerial=0;this.retirementQueued=0;this.retirementCancelled=0;this.visibilityEpoch=0;this.visibilityOpen=false;
  this.retireLimit=mobile?2:4;this.maintenanceMs=mobile?1.5:3;
  this.counts=Object.create(null);this.wakes=Object.create(null);this.retirementCosts=Object.create(null);this.sceneRetryAt=new WeakMap();this.lastRetirementError=null;
  this.poolSnapshot={idle:0,reserved:0,surplus:0,eligible:0,estimatedBufferBytes:0};
  this.accountNodeLimit=mobile?48:96;this.accounting=null;this.accountedNodes=0;this.sceneSnapshot=null;this.retireCandidates=[];this.poolScan=null;
  this.beginFrame();
 }
 beginFrame(){this.frameSerial++;this.beginMaintenance();}
 // A skipped GPU frame observes no new visibility. Keep the latest valid
 // candidates until the next actual visibility pass rather than losing them.
 beginVisibilityPass(){if(this.visibilityOpen)this.endVisibilityPass();this.visibilityEpoch++;this.visibilityOpen=true;this.observedViewValid=false;}
 // Capture the exact final camera used for resource visibility, not a mutable
 // global view. GPU backpressure can skip rendering while the camera moves.
 rememberVisibilityView(matrix){(this.observedView??=new THREE.Matrix4()).copy(matrix);this.observedViewValid=true;}
 retirementViewCurrent(camera){
  if(!this.observedViewValid)return false;
  camera.updateWorldMatrix(true,false);
  return (this.retirementView??=new THREE.Matrix4()).multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).equals(this.observedView);
 }
 endVisibilityPass(){if(!this.visibilityOpen)return;this.visibilityOpen=false;for(const [key,job] of this.sceneRetirements)if(job.epoch!==this.visibilityEpoch)this.cancelSceneRetirement(key);}
 beginMaintenance(){this.frameRetires=0;this.frameMaintenanceMs=0;}
 // Observed candidates are scoped to the last live frame, never a long-lived
 // queue of resources that could become visible or be deleted in the meantime.
 renewSceneRetirement(key,kind){
  const job=this.sceneRetirements.get(key);
  if(!job||job.kind!==kind)return false;
  job.epoch=this.visibilityEpoch;return true;
 }
 queueSceneRetirement(key,kind,dispose,valid){
  if((this.sceneRetryAt.get(key)||0)>performance.now())return false;
  if(this.sceneRetirements.size>=32&&!this.sceneRetirements.has(key)){
   // Hundreds of historical rubble lots must not monopolize the 32 slots
   // while 3D model/texture allocations remain pinned. Replace at most one
   // lower-value candidate; its cold state is observed again normally.
   if(!mediaRetirement(kind))return false;
   let displaced=null;for(const [candidate,job] of this.sceneRetirements)if(job.kind==='rubble'||job.kind==='rubbleSeed'||archiveRetirement(job.kind)){displaced=candidate;break;}
   if(displaced===null)return false;this.cancelSceneRetirement(displaced);
  }
  const job=this.sceneRetirements.get(key);
  // Preserve FIFO order and reuse the entry if the same cold resource is
  // observed again. Stale visibility is removed at the end of the pass.
  if(job){job.kind=kind;job.dispose=dispose;job.valid=valid;job.epoch=this.visibilityEpoch;}
  else{this.retirementQueued++;this.sceneRetirements.set(key,{kind,dispose,valid,epoch:this.visibilityEpoch});}
  return true;
 }
 cancelSceneRetirement(key){if(this.sceneRetirements.delete(key))this.retirementCancelled++;}
 advanceSceneRetirement(limit=Infinity,camera=null,{idleArchive=true,mediaFirst=false}={}){this.endVisibilityPass();if(camera&&this.sceneRetirements.size&&!this.retirementViewCurrent(camera))return 0;let n=0;
  // Pressure boundary and expired idle probes may free actual storage, but
  // never run synchronous video deflate on the next skill/world submission.
  // A second bounded pass is needed only while the finite queue is pressured.
  for(const urgent of mediaFirst?[true,false]:[false])for(const [key,job] of this.sceneRetirements){
   if(n>=limit)return n;
   if(mediaFirst&&mediaRetirement(job.kind)!==urgent||!idleArchive&&archiveRetirement(job.kind))continue;
   try{
    if(!job.valid()){this.cancelSceneRetirement(key);continue;}
    if(!this.retire(job.kind,job.dispose))return n;
    this.sceneRetirements.delete(key);this.sceneRetryAt.delete(key);n++;
   }catch(error){
    this.cancelSceneRetirement(key);this.sceneRetryAt.set(key,performance.now()+1000);
    this.lastRetirementError={kind:job.kind,message:String(error?.message||error),at:Date.now()};
   }
  }return n;
 }
 // An actively moving camera may never match the previous idle callback's
 // matrix. Under measured memory pressure, retire one freshly certified
 // cold owner at the actual submission boundary, not in an unrelated tick.
 // The exact visibility epoch is still authoritative and the existing cost
 // bounds apply. Normal frames pay no retirement work.
 retireAtPressureBoundary(now,camera,pressure){
  if(!pressure||!this.sceneRetirements.size||now<(this.nextPressureRetirementAt??0))return 0;
  if(!this.retirementViewCurrent(camera))return 0;
  this.nextPressureRetirementAt=now+250;
  this.beginMaintenance();const retired=this.advanceSceneRetirement(1,camera,{idleArchive:false,mediaFirst:true});
  if(retired)globalThis.templeIphoneDiag?.rare('scene-pressure-retired',this.sceneRetirements.size);
  return retired;
 }
 hasPendingMaintenance(){return this.sceneRetirements.size>0||this.retireCandidates.length>0||!!this.accounting||!!this.poolScan;}
 retire(kind,dispose){
  if(this.frameRetires>=this.retireLimit||this.frameMaintenanceMs>=this.maintenanceMs)return false;
  const cost=this.retirementCosts[kind]??={calls:0,failures:0,totalMs:0,maxMs:0};
  const t=performance.now();try{dispose();}catch(error){cost.failures++;this.lastRetirementError={kind,message:String(error?.message||error),at:Date.now()};throw error;}finally{const ms=performance.now()-t;this.frameMaintenanceMs+=ms;this.frameRetires++;cost.calls++;cost.totalMs+=ms;cost.maxMs=Math.max(cost.maxMs,ms);}
  this.counts[kind]=(this.counts[kind]||0)+1;return true;
 }
 recordWake(kind){this.wakes[kind]=(this.wakes[kind]||0)+1;}
 // Incremental discovery cannot starve while the GPU is saturated. A forced
 // slice inspects at most the caller's number of entries/groups. No global
 // sorting or accounting walk; reserved and active objects are never retired.
 beginPoolScan(groups,now){
  if(this.poolScan)return false;
  this.poolScan={groups,now,group:0,index:0,idle:0,reserved:0,candidates:[]};
  return true;
 }
 advancePoolScan(maxChecks=32){
  const s=this.poolScan;if(!s)return 0;let checks=0;
  while(s.group<s.groups.length&&checks<maxChecks){
   const g=s.groups[s.group];
   if(s.index===0){s.idle+=g.list.length;s.reserved+=Math.min(g.keep,g.list.length);}
   if(s.index>=g.list.length){s.group++;s.index=0;checks++;continue;}
   const i=s.index++,e=g.list[i];checks++;
   if((g.isReserved?g.isReserved(i):i<g.keep)||g.root(e)?.parent)continue;
   const since=g.since(e);if(Number.isFinite(since)&&s.now-since>=g.idleMs)s.candidates.push({g,ref:sampleRef(e),since});
  }
  if(s.group>=s.groups.length){
   this.retireCandidates=s.candidates;
   this.poolSnapshot={...this.poolSnapshot,idle:s.idle,reserved:s.reserved,surplus:Math.max(0,s.idle-s.reserved),eligible:s.candidates.length};
   this.poolScan=null;
  }
  return checks;
 }
 sweepPools(groups,now,scene=null,account=true,limit=Infinity){
  this.poolScan=null;const candidates=[];let idle=0,reserved=0;
  for(const g of groups){
   idle+=g.list.length;reserved+=Math.min(g.keep,g.list.length);
   for(let i=0;i<g.list.length;i++){
    const e=g.list[i],root=g.root(e);
    if((g.isReserved?g.isReserved(i):i<g.keep)||root?.parent)continue;
    const since=g.since(e);if(Number.isFinite(since)&&now-since>=g.idleMs)candidates.push({g,ref:sampleRef(e),since});
   }
  }
  candidates.sort((a,b)=>a.since-b.since);
  this.retireCandidates=candidates;
  this.poolSnapshot={...this.poolSnapshot,idle,reserved,surplus:Math.max(0,idle-reserved),eligible:candidates.length};
  const retired=this.advancePoolRetirement(limit);
  if(account&&!this.accounting){const roots=[];for(const g of groups)for(const e of g.list){const root=g.root(e);if(root&&!root.parent)roots.push(sampleRef(root));}this.accounting={stack:roots,seen:new WeakSet(),bytes:0,nodes:0,scene,phase:'pools',textures:new WeakSet(),textureCount:0,textureBytes:0};}
  return retired;
 }
 // Finish already eligible retirement over later frames, not only at 5-second
 // sampling boundaries. Revalidate pool membership, age and reserved count.
 advancePoolRetirement(limit=Infinity,maxChecks=Infinity){
  let retired=0,checks=0;
  while(retired<limit&&checks<maxChecks&&this.retireCandidates.length&&this.frameRetires<this.retireLimit&&this.frameMaintenanceMs<this.maintenanceMs){
   checks++;
   const {g,ref,since}=this.retireCandidates[0],e=sampleNode(ref),i=e?g.list.indexOf(e):-1;
   if(i<0||(g.isReserved?g.isReserved(i):i<g.keep)||g.root(e)?.parent||g.since(e)!==since){this.retireCandidates.shift();continue;}
   if(!this.retire(g.kind,()=>{g.list.splice(i,1);g.dispose(e);}))break;
   this.retireCandidates.shift();retired++;
  }
  this.poolSnapshot.idle=Math.max(0,this.poolSnapshot.idle-retired);
  this.poolSnapshot.surplus=Math.max(0,this.poolSnapshot.surplus-retired);
  this.poolSnapshot.eligible=this.retireCandidates.length;
  return retired;
 }
 // Incremental observational accounting. Never traverses an entire scene in one call;
 // active effects and owner-specific disposal remain authoritative.
 advanceAccounting(){
  const a=this.accounting;if(!a)return 0;
  const available=Math.min(this.maintenanceMs-this.frameMaintenanceMs,.5);if(available<=0)return 0;
  const start=performance.now();let n=0;
  const add=attribute=>{const b=attribute?.buffer;if(b&&!a.seen.has(b)){a.seen.add(b);a.bytes+=b.byteLength;}};
  while(a.stack.length&&n<this.accountNodeLimit&&performance.now()-start<available){
   const o=sampleNode(a.stack.pop());if(!o)continue;n++;const g=o.geometry;
   if(g){add(g.index?.array);for(const attr of Object.values(g.attributes||{})){const archived=staticAttributeArchiveInfo(attr);if(archived){const key=staticAttributeArchiveKey(attr);if(!a.seen.has(key)){a.seen.add(key);a.bytes+=archived.bytes;}}else add(attr.array||attr.data?.array);}}
   add(o.instanceMatrix?.array);add(o.instanceColor?.array);
   if(a.phase==='scene')for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){
    for(const value of Object.values(m))if(value?.isTexture)accountTexture(a,value);
    for(const uniform of Object.values(m.uniforms||{}))if(uniform?.value?.isTexture)accountTexture(a,uniform.value);
   }
   for(const child of o.children||[])a.stack.push(sampleRef(child));
  }
  a.nodes+=n;this.frameMaintenanceMs+=performance.now()-start;
  if(!a.stack.length){
   if(a.phase==='pools'){this.poolSnapshot.estimatedBufferBytes=a.bytes;this.accountedNodes=a.nodes;if(a.scene){a.stack=[sampleRef(a.scene)];a.phase='scene';a.seen=new WeakSet();a.bytes=0;a.nodes=0;}else this.accounting=null;}
   else{this.sceneSnapshot={nodes:a.nodes,estimatedGeometryBytes:a.bytes,textureCount:a.textureCount,estimatedTextureBytes:a.textureBytes};this.accounting=null;}
  }
  return n;
 }
 snapshot(){return {retired:{...this.counts},wakes:{...this.wakes},pools:{...this.poolSnapshot,accountingPending:!!this.accounting,accountedNodes:this.accountedNodes},pendingSceneRetirements:this.sceneRetirements.size,retirementQueued:this.retirementQueued,retirementCancelled:this.retirementCancelled,retirementCosts:Object.fromEntries(Object.entries(this.retirementCosts).map(([kind,cost])=>[kind,{...cost}])),lastRetirementError:this.lastRetirementError,sharedOutfitTextures:outfitTextureResources.snapshot(),wearables:wearableResourceSnapshot(),scene:this.sceneSnapshot};}
}

// Estimate logical texture payload, not WebKit process memory or actual GPU allocation.
// Includes mip overhead for common formats; unknown/compressed layouts are not inferred.
function accountTexture(a,t){
 if(a.textures.has(t))return;a.textures.add(t);a.textureCount++;
 const image=t.image||originalArtworkDimensions(t),w=image?.videoWidth||image?.width||0,h=image?.videoHeight||image?.height||0;
 if(!w||!h)return;
 const channels=t.format===THREE.RedFormat||t.format===THREE.RedIntegerFormat?1:t.format===THREE.RGFormat||t.format===THREE.RGIntegerFormat?2:4;
 const unit=t.type===THREE.FloatType?4:t.type===THREE.HalfFloatType?2:1;
 a.textureBytes+=Math.ceil(w*h*channels*unit*(t.generateMipmaps?4/3:1));
}
