import {awaitNativeWarmGpu} from './weapon-vfx.js';
import {estimateExternalArtworkBytes} from './artwork-peak-budget.js';
import {markMergedUpdateRange} from './visible-spans.js';
import {NativeArtworkLoadQueue,STATIC_INSTALL_PRIORITY} from './native-artwork-load-queue.js';
import {createMipDemandSnapshot,createRegionalMipSnapshot,nativeMipDemand,classifyArtworkDepth} from './artwork-mip-demand.js';
import {supportsNativeMipTail,exactImplicitMipLevel} from './artwork-native-mip-pages.js';
import {artworkLODNear} from './artwork-lod.js';
import {TERRAIN_DEFAULTS} from './shared/terrain-style.js';
import {artworkRenderClass,artworkWithinRange,deferColdArtworkInstall,ART_RANGE,ART_SURFACE,ART_LABEL} from './artwork-visibility.js';
import {claimPreparedStaticArtwork,needsArtworkResidencyPass} from './artwork-prepared-preview.js';
import {equalHttpSceneValue} from './shared/world-patch.js';
import {useStablePaintPixels,snapshotLabelTexture} from './paint-texture-source.js';
import {artworkGifOwners,tickGif,pauseGif,retireGif,resumeGif} from './artwork-gif-view.js';
import {artworkVideoOwners,parkArtworkVideo,releaseParkedArtworkVideoSource,setArtworkVideoPlaying,updateArtworkVideoFrame,retireArtworkVideoScratch,retireOutgoingArtworkVideoTexture,retireVideoWorkerScratch,videoScratchDiagnostics,sampleArtworkVideoAudio,setArtworkVideoAudio} from './artwork-video-view.js';
import {disposeGardenModel} from './reletter/garden-art.js';
import * as THREE from 'three';
import {registerRenderOwner} from './shared-render-resources.js';
import {syncBossRewardGlows} from './golden-burst.js';
import {farMesh,updateResidency,residencyView} from './render-residency.js';
import {GrassField} from './grass-field.js';
import {OuterCity} from './outer-city.js';
import {loadSignPortraits,signPortraitSeed} from './sign-art.js';
import {cityGroundHeight,cityBlocked,structureSignSpecs,signWorldPosition} from './shared/city-layout.js';
import {DisplayPlatforms} from './display-platforms.js';
import {artworkPosition,artworkLanding,artworkRenderFlight} from './shared/artwork-flight.js';
import {artworkDefinitions,artworkPickupReach,ARTWORK_MAX_SCALE} from './shared/artwork-library.js';
import {createFlatArtworkMaterial,addArtworkDepth,applyArtworkAppearance,loadCustomArtwork,loadBuiltinNativeTexture,updateArtworkTitleVisibility,updateArtworkTitleResidency,updateArtworkModelResidency,disposeArtworkRoot,artworkImageResidency,prepareNativeMipGallery,prunePreparedNativeMips,hasPreparedNativeMip,preparedNativeMipStats,prepareBuiltinNativeMips,adoptPreparedMip} from './artwork-surface.js';
import {retireOriginalArtworkImage,wakeOriginalArtworkImage,originalImageResidencyStats,originalArtworkDimensions,LargeArtworkUploads,largeArtworkMember,ensureOriginalImageSource} from './artwork-image-residency.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js';
import {installIslandSkinBounds} from './reletter/island-actors.js';
import {clone as cloneSkeleton} from 'three/addons/utils/SkeletonUtils.js';
import {PLATFORMS,SAFE_ZONE,distance2d,nearbySnapshotRows} from './shared/arena.js';
import {itemById,groundDropVisualKind} from './shared/catalog.js';
import {createCashDropGeometry,cashDropMaterial} from './comfort-cash-art.js';
import {buildReletterEnvironment,reletterPlatformMaterial,ReletterPresentation,disposeVisual} from './reletter-presentation.js';
import {AdventureView} from './adventure-view.js';
import {PickupPreviewLedger} from './pickup-preview.js';
import {IslandEnemies} from './island-enemies.js';
import {createHeart} from './heart-model.js';
import {createPlantInsects} from './reletter/plant-insects.js';
import artworkDelivery from '../artwork-delivery.json' with {type:'json'};
import {ARTWORK_DISCS,discGroundHeight} from './shared/artwork-discs.js';
import {samplePanBlastPosition} from './shared/pan-blast-flight.js';
import {houseFloor,gmHouseBlocked,seededHouse,stuffPlan} from './shared/arena.js';
import {spacePaintMoveFraction,spacePaintFloor} from './shared/space-paint-collision.js';
import {stuffBatch,syncHomeTiers,disposeStuffUtility,groundUtilityPreview,queueHouseBirths,animateHouseBirths} from './stuff-house.js';
import {animateBookBurst,originalBuildSizes,buildGeometry,buildMaterial,facadeMaterial,facadeBox,createGmHouseMesh,disposeGmHouseMesh,retireUnusedBuildTextures,buildTextureCount} from './build-style.js';
import {inPlaceLocomotion} from './locomotion-clips.js';
import {updateStructureInstanceBases,animateStructureInstanceHits} from './structure-instance-visuals.js';

const touch=matchMedia('(pointer:coarse)').matches;
const tempMatrix=new THREE.Matrix4(),tempPosition=new THREE.Vector3(),tempQuaternion=new THREE.Quaternion(),tempScale=new THREE.Vector3(),tempEuler=new THREE.Euler();
const EMPTY_CITY_DAMAGE=Object.freeze({}),EMPTY_PLANTS=Object.freeze([]),STATIC_ARTWORK_FLIGHT=Object.freeze({event:null,local:false,waiting:false});
const DEFAULT_PICKUP_REACH=Object.freeze(artworkPickupReach(null));
const BUILD_COLLISION_DIMS=Object.freeze({cube:[2,2,2],bar:[6,2,2],cylinder:[2,2,2],wall:[5,2.5,.45],column:[1.4,4,1.4],platform:[4,.7,4],house:[5,3.8,4],tree:[1.2,4,1.2]});
const BUILD_COLLISION_FALLBACK=Object.freeze([2,2,2]),BUILD_COLLISION_RADIUS=3+.35;
export function localBuildBlocked(structures,x,z,y,fromX,fromZ){
 // GM houses use their own rotated, variable-width predicate first.
 if(gmHouseBlocked(structures,x,z,y,.35,fromX,fromZ))return true;
 // Maximum authored half-width is 3m (bar); use the existing conservative
 // cell query, then the original strict axis and height checks unchanged.
 for(const s of nearbySnapshotRows(structures,x,z,BUILD_COLLISION_RADIUS)){
  if(s.gmHouse||s.stuff&&s.kind==='house')continue;
  const dims=BUILD_COLLISION_DIMS[s.kind]||BUILD_COLLISION_FALLBACK;
  if(y<dims[1]&&Math.abs(x-s.position[0])<dims[0]/2+.35&&Math.abs(z-s.position[2])<dims[2]/2+.35)return true;
 }
 return false;
}
// Depth meshes are direct children of the artwork root. Update their
// ancestor chain once; retain the original frustum and sphere checks.
export function artworkDepthVisible(root,p,frustum){
 root.updateWorldMatrix(true,false);
 // The original OR predicate short-circuits. Do not update transforms for
 // invisible parts or parts after a visible hit; the renderer updates them
 // normally if needed for drawing. Exact same sphere/frustum tests and order.
 for(let i=0;i<3;i++){
  const part=i===0?p.front:i===1?p.back:p.side;
  if(!part.visible)continue;
  part.updateWorldMatrix(part.parent!==root,false);
  if(frustum.intersectsObject(part))return true;
 }
 return false;
}

// Use the same conservative retirement distance as ordinary artwork textures.
// rootReady avoids repeating the root transform after the visibility test.
export function artworkDepthFar(root,p,view,rootReady=false){
 if(!rootReady)root.updateWorldMatrix(true,false);
 for(let i=0;i<3;i++){
  const part=i===0?p.front:i===1?p.back:p.side;
  part.updateWorldMatrix(part.parent!==root,false);
  if(!farMesh(part,view,12,true))return false;
 }
 return true;
}
// Use the authored retirement radius and complete world-space bounds, but
// deliberately omit the view direction. Camera yaw is not a resource event.
const noDirectionalIntersection=Object.freeze({intersectsSphere:()=>false});
export function artworkDepthInRegion(root,depth,anchor,distance){
 if(!anchor||!depth)return false;
 return !artworkDepthFar(root,depth,{eye:anchor,distance,frustum:noDirectionalIntersection});
}
// Never start another expensive entry-time GPU allocation while Safari is
// backgrounded. This is event-driven and leaves the foreground path unchanged.
export function waitForEntryForeground(doc=globalThis.document){
  if(!doc?.hidden)return undefined;
  return new Promise(resolve=>{
    const resume=()=>{if(doc.hidden)return;doc.removeEventListener('visibilitychange',resume);resolve();};
    doc.addEventListener('visibilitychange',resume);
    resume();
  });
}
export class TempleArena{
  constructor(scene,renderer){
    this.scene=scene;this.renderer=renderer;this.appleGalleryGuard=useStablePaintPixels();this.artworkRenderDistance=TERRAIN_DEFAULTS.artworkRenderDistance;this.largeArtworkUploads=useStablePaintPixels()?new LargeArtworkUploads(renderer,{wait:awaitNativeWarmGpu,budgetBytes:192*1024*1024,peakBudgetBytes:384*1024*1024,strictScenePressure:true,overflowWorkingSetBytes:96*1024*1024,externalBytes:members=>estimateExternalArtworkBytes(scene,renderer,members),verifiedSavings:()=>this.outerCity?.signPixelSavings()||0,verifiedBufferSavings:()=>(this.outerCity?.wallAttributeSavings()||0)+(this.islandEnemies?.immutableAttributeSavings()||0)}):null;this.dracoLoader=new DRACOLoader();this.dracoLoader.setDecoderPath('./vendor/three/examples/jsm/libs/draco/');if(useStablePaintPixels())this.dracoLoader.setWorkerLimit(1);this.loader=new GLTFLoader().setDRACOLoader(this.dracoLoader);this.modelDecodeJobs=0;this.bootModelsLoaded=false;this.decoderWorkersReleased=0;this.clock=0;this.world=null;this.players=[];this.dropMeshes=[];
    this.heartDrops=new Map();this.artworks=new Map();
    // The first interactive frame and diagnostic probes can precede native decode.
    this.customLoads=new Map();this.localArtworkFlights=new Map();this.coinMesh=null;this.dropMesh=null;this.dropIds=[];this.dropCoinFlights=[];this.coinFlights=new Map();this.pickupPreviews=new PickupPreviewLedger(entry=>this.cancelPickupPreview(entry));this.structureGroup=new THREE.Group();this.structureGroup.name='Persistent structures';scene.add(this.structureGroup);this.plantGroup=new THREE.Group();this.plantGroup.name='Permanent message plants';scene.add(this.plantGroup);
    this.mixers=[];this.lightPool=[];this.lastLightUpdate=0;this.stairs=[];this.shared={};this.monster=null;this.monsterMixer=null;this.throwClones=[];this.buildPreview=null;this.debrisBursts=[];this.collapsingShells=[];this.destroyedEffects=new Set();this.structureHitTimes=new Map();this.seenStructureHits=new Set();this.presentation=new ReletterPresentation(scene);this.grass=null;this.defaultLayout={};this.adventure=new AdventureView(scene,id=>this.pickupPreviews.has('pickup-drop',id));this.islandEnemies=new IslandEnemies(scene);
  }
  async load(progress=()=>{}){
    const readArt=()=>fetch('./state.min.json').then(r=>{if(!r.ok)throw Error('Artwork state missing');return r.json();});
    let earlyArt=null;if(this.largeArtworkUploads){earlyArt=await readArt();await prepareBuiltinNativeMips(this,(earlyArt.artworks||[]).slice(0,PLATFORMS.length).filter(r=>r.type!=='model').map(r=>artworkDelivery[r.src]||r.src),(done,total)=>progress(.08,`Preparing built-in gallery ${done}/${total}`));}
    progress(.08,'Loading sign portraits');await loadSignPortraits();await this.buildEnvironment(progress);
    const phase=async(code,load)=>{globalThis.templeIphoneDiag?.mark('entry-asset-stage',code,0);const value=await load();globalThis.templeIphoneDiag?.mark('entry-asset-stage',code,1);return value;};
    const loadArt=()=>phase(4,()=>Promise.resolve(earlyArt||readArt()).then(state=>this.loadArtworks(state.artworks||[],value=>progress(.1+value*.65,'Loading 13 artworks'))));
    const loadCharacter=()=>phase(1,()=>this.loader.loadAsync('./temple-assets/character.temple.glb'));
    const loadCoin=()=>phase(2,()=>this.loader.loadAsync('./temple-assets/coin_small.temple.glb'));
    const loadMonsters=()=>phase(3,()=>this.islandEnemies.load());
    let character,coin;
    if(useStablePaintPixels()){
      character=await loadCharacter();
      coin=await loadCoin();
      await loadMonsters();
      await loadArt();
    }else{
      [character,coin]=await Promise.all([loadCharacter(),loadCoin(),loadMonsters(),loadArt()]);
    }
    // Built-ins keep their original boot path. Stream desktop uploads through
    // the existing native queue and retain exact native maps, never proxies.
    if(!this.largeArtworkUploads&&this.renderer.capabilities?.isWebGL2){
      // Non-Apple now shares peak accounting and cold-resource pressure
      // handling. Preserve the desktop 192 MiB original-map working set;
      // a larger scene envelope is not a claim about physical GPU VRAM.
      const compact=globalThis.matchMedia?.('(pointer:coarse)')?.matches===true;
      this.largeArtworkUploads=new LargeArtworkUploads(this.renderer,{wait:awaitNativeWarmGpu,manageOriginals:true,budgetBytes:192*1024*1024,peakBudgetBytes:(compact?384:768)*1024*1024,overflowWorkingSetBytes:(compact?96:192)*1024*1024,strictScenePressure:true,desktopPredictiveGuard:compact?null:()=>this.deferColdGallery!==true,externalBytes:members=>estimateExternalArtworkBytes(this.scene,this.renderer,members)});
    }
    character.animations=character.animations.map(inPlaceLocomotion);
    this.characterAsset=character;this.coinAsset=coin;this.createCoinInstances();this.bootModelsLoaded=true;this.releaseIdleModelDecoder();progress(.85,'All models loaded');
  }
  // GLTFLoader resolves only after its meshes have been decoded and the
  // transferred typed arrays belong to the geometry. Terminate idle Draco
  // WASM workers instead of keeping their native linear memory for gameplay.
  // A fresh decoder is installed for subsequent uploads; never terminate a
  // decoder while any model parse is still using it.
  releaseIdleModelDecoder(){
    const old=this.dracoLoader;
    if(!this.bootModelsLoaded||this.modelDecodeJobs||!old?.workerPool.length||old.workerPool.some(worker=>worker._taskLoad>0))return 0;
    const count=old.workerPool.length;
    old.dispose();
    this.decoderWorkersReleased+=count;
    this.dracoLoader=new DRACOLoader().setDecoderPath('./vendor/three/examples/jsm/libs/draco/');
    if(useStablePaintPixels())this.dracoLoader.setWorkerLimit(1);
    this.loader.setDRACOLoader(this.dracoLoader);
    return count;
  }
  async parseArtworkModel(buffer){
    this.modelDecodeJobs++;
    try{return await this.loader.parseAsync(buffer,'');}
    finally{this.modelDecodeJobs--;this.releaseIdleModelDecoder();}
  }
  async buildEnvironment(progress=()=>{}){
    const staged=globalThis.window?.TEMPLE_CONFIG?.preview===true||useStablePaintPixels();
    // Reuse the tested staged city startup on the low-peak Apple route.
    // Gameplay never observes a partially built arena; every original
    // geometry and texture is retained, with a yield between allocations.
    const step=async(value,label,code)=>{progress(value,label);globalThis.templeIphoneDiag?.mark('entry-build-stage',code);if(staged)await new Promise(resolve=>setTimeout(resolve,0));};
    await step(.081,'Building arena',1);
    this.insects=createPlantInsects(this.scene);
    buildReletterEnvironment(this.scene,this.renderer);
    const rings=new THREE.Mesh(new THREE.RingGeometry(SAFE_ZONE.radius-1,SAFE_ZONE.radius,64),new THREE.MeshBasicMaterial({color:'#b9ac70',transparent:true,opacity:.34,side:THREE.DoubleSide,depthWrite:false,forceSinglePass:true}));rings.rotation.x=-Math.PI/2;rings.position.y=.025;this.scene.add(rings);
    this.buildPlatforms();this.buildDust();await step(.084,'Building grass field',2);this.grass=new GrassField(this.scene,{mobile:touch,lod:touch,stable:touch,stableInner:true,distantMeadow:true,groupedMeadow:touch,denseGroundCover:true});await step(.087,'Building city',3);this.outerCity=new OuterCity(this.scene,{mobile:touch,renderer:this.renderer,deferEntry:staged});
    if(staged)await this.outerCity.finishEntry((index)=>step(.087+.012*index/8,'Building city '+index+'/8',10+index));
    for(let i=0;i<(touch?3:5);i++){const light=new THREE.PointLight('#e6d49a',0,18,2);this.scene.add(light);this.lightPool.push(light);}
  }
  buildCentralPlant(){
    const root=new THREE.Group();root.name='Message plant';const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.2,.5,3.8,9),new THREE.MeshStandardMaterial({color:'#3b3425',roughness:1}));trunk.position.y=1.9;root.add(trunk);
    const leafGeo=new THREE.IcosahedronGeometry(.58,1),leafMat=new THREE.MeshStandardMaterial({color:'#708661',roughness:.85});const leaves=new THREE.InstancedMesh(leafGeo,leafMat,28);for(let i=0;i<28;i++){const a=i*2.39996,r=.7+(i%7)*.19,y=1.2+(i%6)*.58;tempPosition.set(Math.cos(a)*r,y,Math.sin(a)*r);tempQuaternion.setFromEuler(new THREE.Euler(a*.2,a,0));tempScale.setScalar(.55+(i%4)*.12);tempMatrix.compose(tempPosition,tempQuaternion,tempScale);leaves.setMatrixAt(i,tempMatrix);}root.add(leaves);this.scene.add(root);
  }
  buildPlatforms(){this.displayPlatforms=new DisplayPlatforms(this);this.displayPlatforms.sync();}
  buildDust(){const count=touch?500:1200,positions=new Float32Array(count*3),seed=new Float32Array(count);for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*100;positions[i*3+1]=Math.random()*22;positions[i*3+2]=(Math.random()-.5)*100;seed[i]=Math.random();}const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('seed',new THREE.BufferAttribute(seed,1));const material=new THREE.PointsMaterial({color:'#d8cfac',size:touch?.025:.035,transparent:true,opacity:.42,depthWrite:false});this.dust=new THREE.Points(geometry,material);this.dust.frustumCulled=false;this.scene.add(this.dust);}
  createCoinInstances(){let mesh;this.coinAsset.scene.traverse(node=>{if(!mesh&&node.isMesh)mesh=node;});if(!mesh)throw Error('Original RELETTER coin mesh missing');this.coinAsset.scene.updateMatrixWorld(true);const geometry=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld),material=mesh.material.clone();material.side=THREE.DoubleSide;material.metalness=.8;material.roughness=.2;material.emissive.set('#FFD700');material.emissiveIntensity=.3;this.coinMesh=new THREE.InstancedMesh(geometry,material,PLATFORMS.length);this.coinMesh.name='Original RELETTER platform coins';this.coinMesh.frustumCulled=false;this.scene.add(this.coinMesh);}
  async loadArtworks(records,onProgress){
    const selected=records.slice(0,PLATFORMS.length);if(selected.length!==13)throw Error(`Expected 13 artworks, found ${selected.length}`);let complete=0;
    const loadOne=async(record,index)=>{
      await this.loadBuiltinArtwork(record,index);
      onProgress(++complete/selected.length);
    };
    if(useStablePaintPixels()){
      this.pendingEntryImages=[];
      for(const [index,record] of selected.entries()){
        if(record.type==='model')await loadOne(record,index);
        else this.pendingEntryImages.push({index,record});
      }
    }else if(touch){for(let i=0;i<selected.length;i+=2)await Promise.all(selected.slice(i,i+2).map((record,j)=>loadOne(record,i+j)));}
    else await Promise.all(selected.map(loadOne));
  }
  async loadBuiltinArtwork(record,index){
    const platform=PLATFORMS[index],root=new THREE.Group();root.name=`Artwork ${record.title}`;root.userData={platformId:platform.id,record,base:platform.artPosition};
    if(record.type==='model'){const gltf=await this.loader.loadAsync('./models/model_0004.temple.glb'),model=gltf.scene;fitObject(model,Math.min(5.2,Math.max(3.2,record.size?.h*.7||4)));root.add(model);root.userData.model=true;}
    else{const displaySource=artworkDelivery[record.src]||record.src,texture=await loadBuiltinNativeTexture(root,this,displaySource);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(4,this.renderer.capabilities.getMaxAnisotropy());const dimensions=originalArtworkDimensions(texture)||texture.image,aspect=record.naturalAspect||dimensions.width/dimensions.height,height=Math.min(4.8,Math.max(2.2,(record.size?.h||3)*.68)),width=height*aspect,geometry=new THREE.PlaneGeometry(width,height),material=createFlatArtworkMaterial(texture,{transparent:!!record.transparent,alphaTest:record.transparent?.035:0,side:THREE.DoubleSide});const art=new THREE.Mesh(geometry,material);art.name=record.title;root.add(art);root.userData.displaySize=[width,height];addArtworkDepth(root,texture,width,height,texture.image,this.largeArtworkUploads??null);if(this.largeArtworkUploads)adoptPreparedMip(this,root,{mediaId:'builtin:'+displaySource});}
    root.position.fromArray(platform.artPosition);root.rotation.y=platform.artYaw;if(record.type==='model')registerRenderOwner(root,'artwork');this.scene.add(root);this.artworks.set(platform.id,root);this.bindArtworkBudget(root);
    return root;
  }
  async prepareEntryImages(onProgress){
    const pending=this.pendingEntryImages;
    if(!pending?.length)return;
    const total=pending.length;
    while(pending.length){
      const pause=waitForEntryForeground();if(pause)await pause;
      const {index,record}=pending[0];
      globalThis.templeIphoneDiag?.mark('boot-artwork-item-start',index,pending.length);
      const root=this.artworks.get(PLATFORMS[index].id)||await this.loadBuiltinArtwork(record,index);
      const pauseAfterDecode=waitForEntryForeground();if(pauseAfterDecode)await pauseAfterDecode;
      const image=artworkImageResidency.get(root),uploads=this.largeArtworkUploads;
      if(largeArtworkMember(image)){
        const speculative=uploads.visibility(image)<2;
        if(image.nativeMipTail?.confirmed&&(uploads.useNativeMip(image)||speculative))uploads.selectMip(image,true);
        else if(await uploads.upload(image,{speculative}))uploads.releaseConfirmed(image);
        else if(!speculative||!uploads.parkUnseen(image))throw Error('Graphics context interrupted while loading gallery. Please retry.');
      }else if(await this.warmArtworkTextures([root])!==1)throw Error('Graphics context interrupted while loading gallery. Please retry.');
      pending.shift();
      globalThis.templeIphoneDiag?.mark('boot-artwork-item-ready',index,pending.length);
      onProgress(total-pending.length,total);
    }
  }
  createPlayer(color='#43b59a',admin=false,name='Pilgrim'){
    const root=new THREE.Group(),model=cloneSkeleton(this.characterAsset.scene);model.scale.setScalar(100);model.updateMatrixWorld(true);const poseCache=this.avatarIdlePose?.asset===this.characterAsset?this.avatarIdlePose:null;model.position.y=poseCache?poseCache.baseY:-new THREE.Box3().setFromObject(model).min.y;const baseY=model.position.y,boundedSkins=[];tintCharacter(model,color,admin,boundedSkins);root.add(model);
    const ring=new THREE.Mesh(new THREE.RingGeometry(.46,.53,24),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.65,side:THREE.DoubleSide,depthWrite:false,forceSinglePass:true}));ring.rotation.x=-Math.PI/2;ring.position.y=.03;root.add(ring);const label=makeNameSprite(name,admin);label.position.y=-.25;root.add(label);const weaponMount=new THREE.Group();weaponMount.position.set(.48,1.05,.1);weaponMount.rotation.set(0,0,-.55);root.add(weaponMount);const mixer=new THREE.AnimationMixer(model),actions={};mixer.templeSkins=boundedSkins;for(const clip of this.characterAsset.animations)actions[clip.name]=mixer.clipAction(clip);actions.idle?.play();mixer.update(.001);model.updateMatrixWorld(true);let chatHeadY;if(poseCache){model.position.y=poseCache.idleY;model.updateMatrixWorld(true);chatHeadY=poseCache.chatHeadY;}else{const idleBounds=new THREE.Box3().setFromObject(model,true);model.position.y-=idleBounds.min.y;model.updateMatrixWorld(true);chatHeadY=idleBounds.max.y-idleBounds.min.y+.4;this.avatarIdlePose={asset:this.characterAsset,baseY,idleY:model.position.y,chatHeadY};}root.userData={model,mixer,actions,current:'idle',ring,label,displayName:name,weaponMount,weaponId:null,chatHeadY,portraitBase:{position:model.position.clone(),quaternion:model.quaternion.clone(),scale:model.scale.clone()}};this.mixers.push(mixer);return root;
  }
  setPlayerName(root,name,admin){if(!root||root.userData.displayName===name)return;const old=root.userData.label;if(old){const label=makeNameSprite(name,admin);label.position.copy(old.position);root.add(label);old.removeFromParent();disposeNameSprite(old);root.userData.label=label;}root.userData.displayName=name;}
  setPlayerEquipment(root,equipment){if(root)this.presentation.equipment(root,equipment);}
  removePlayer(root){
   const {model,mixer,ring,label}=root.userData;
   this.setPlayerEquipment(root,{});
   this.presentation.players.delete(root);
   const index=this.mixers.indexOf(mixer);if(index>=0)this.mixers.splice(index,1);
   mixer?.stopAllAction();if(model)mixer?.uncacheRoot(model);
   const skeletons=new Set();
   model?.traverse(o=>{
    if(o.isSkinnedMesh)skeletons.add(o.skeleton);
    if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();
   });
   skeletons.forEach(s=>s.dispose());
   ring?.geometry.dispose();ring?.material.dispose();
   if(label)disposeNameSprite(label);
   root.removeFromParent();
  }
  setBuildPreview(kind,position,rotation=0,valid=true,size=1,previewFile=null,seed){if(!this.buildPreview||this.buildPreview.userData.kind!==kind||this.buildPreview.userData.seed!==seed){this.clearBuildPreview();const group=new THREE.Group();group.userData.kind=kind;group.userData.seed=seed;const material=new THREE.MeshStandardMaterial({color:kind==='house'?'#2455b5':'#85d9bd',transparent:true,opacity:kind==='house'?.43:.34,depthWrite:false,roughness:.5,emissive:kind==='house'?'#142e76':'#2c705c',emissiveIntensity:.3});for(const mesh of previewMeshes(kind,material,true,seed))group.add(mesh);
   if(kind==='art-bomb'&&previewFile?.type?.startsWith('image/')&&previewFile.type!=='image/gif'&&!/\.gif$/i.test(previewFile.name||'')){
    const url=URL.createObjectURL(previewFile);
    new THREE.TextureLoader().load(url,texture=>{
     URL.revokeObjectURL(url);
     if(this.buildPreview!==group||!group.parent||group.userData.actualArtwork){texture.dispose();return;}
     texture.colorSpace=THREE.SRGBColorSpace;
     const face=group.children[0];
     face.material.map=texture;
     face.material.needsUpdate=true;
     const aspect=texture.image?.width&&texture.image?.height?texture.image.width/texture.image.height:1;
     face.scale.x=Math.max(.33,Math.min(3,aspect));
     group.userData.previewTexture=texture;
    },undefined,()=>URL.revokeObjectURL(url));
   }
   group.name='Build placement preview';this.scene.add(group);this.buildPreview=group;}this.buildPreview.position.fromArray(position);this.buildPreview.rotation.y=rotation;this.buildPreview.scale.setScalar(kind==='art-bomb'?Math.max(1,Math.min(ARTWORK_MAX_SCALE,size)):1);for(const child of this.buildPreview.children){if(this.buildPreview.userData.actualArtwork)break;if(kind==='house')groundUtilityPreview(child,position[1]);child.material?.color?.set(valid?(kind==='house'?'#2455b5':'#85d9bd'):'#e7776d');child.material?.emissive?.set(valid?(kind==='house'?'#142e76':'#2c705c'):'#702b28');if(child.material?.color&&child.userData.utilityWires)child.userData.utilityWires.material.color.copy(child.material.color);}this.buildPreview.userData.valid=valid;}
  clearBuildPreview(){if(!this.buildPreview)return;this.buildPreview.userData.gifAbort?.abort();this.buildPreview.userData.previewTexture?.dispose();disposeChildren(this.buildPreview);this.buildPreview.removeFromParent();this.buildPreview=null;}
  async previewUploadedArtwork(upload,base){
   // Read the player's actual PNG/video/GLB from the Temple Worker before PLACE.
   if(!this.buildPreview||this.buildPreview.userData.kind!=='art-bomb')return;
   const group=this.buildPreview;group.userData.gifAbort?.abort();const record={id:'pending-upload-'+crypto.randomUUID(),title:upload.title||'Uploaded artwork',mediaId:upload.mediaId,
    type:upload.mediaType?.startsWith('image/')?'image':upload.mediaType?.startsWith('video/')?'video':'model',mime:upload.mediaType,position:[0,0,0],appearance:{labelBackground:upload.labelBackground||'#000000'}};
   const abort=new AbortController();group.userData.gifAbort=abort;
   let root;try{const load=()=>loadCustomArtwork(this,record,base,abort?.signal);root=await (this.largeArtworkUploads?(this.nativeArtworkQueue??=new NativeArtworkLoadQueue()).enqueue(record.id,load,true):load());}catch(error){if(abort?.signal.aborted)return;throw error;}finally{if(group.userData.gifAbort===abort)delete group.userData.gifAbort;}
   if(this.buildPreview!==group||abort.signal.aborted){disposeArtworkRoot(root);return;}
   group.userData.previewTexture?.dispose();delete group.userData.previewTexture;
   disposeChildren(group);
   root.position.set(0,1.5,0);root.rotation.set(0,0,0);
   group.add(root);group.userData.actualArtwork=true;
   setArtworkVideoPlaying(artworkVideoOwners.get(root),!document.hidden,performance.now());
  }
  previewStructureContact(event,inputId){
   if(event?.cityLotIndex!==undefined){this.outerCity?.previewDamage(event,inputId);return;}
   if(!event?.structureId)return;
   // Existing in-place hit tint/shake only; no fake detachment or deletion.
   const now=performance.now();this.structureHitTimes.set(event.structureId,{start:now,until:now+550});
  }
  applyStructureEvents(hits=[],broken=[]){
   this.fastStructureRecords??=new Map();let changed=false;
   const revision=this.world?.revision??-1;
   for(const event of hits){
    if(event?.cityLotIndex===undefined&&event?.structureId&&Number.isFinite(event.revision)&&event.revision>revision&&event.revision>=(this.fastStructureRecords.get(event.structureId)?.revision??-1)&&Object.hasOwn(event,'structureRecord')){
     this.fastStructureRecords.set(event.structureId,{revision:event.revision,record:event.structureRecord});changed=true;
    }
    this.showStructureHit(event);
   }
   for(const event of broken){
    if(event?.cityLotIndex===undefined&&event?.kind!=='house-sign'&&Number.isFinite(event?.revision)&&event.revision>revision&&event.revision>=(this.fastStructureRecords.get(event.structureId||event.id)?.revision??-1)){
     this.fastStructureRecords.set(event.structureId||event.id,{revision:event.revision,record:null});changed=true;
    }
    this.showStructureBreak(event);
   }
   if(changed)this.syncStructures();
  }
  showStructureHit(event){
    if(event?.cityLotIndex!==undefined){this.outerCity?.applyDamageEvent(event);return;}
   if(!event?.structureId||!Array.isArray(event.position)||this.seenStructureHits.has(event.id))return;
   this.seenStructureHits.add(event.id);
   if(this.seenStructureHits.size>128)this.seenStructureHits.delete(this.seenStructureHits.values().next().value);
   const now=performance.now();
   this.structureHitTimes.set(event.structureId,{start:now,until:now+550});
   if(event.bookstore)return;
   // Every hit sheds small chips; a final sign hit throws colored sign fragments.
   const home=this.world?.structures?.find(s=>s.stuff&&s.kind==='house'&&s.id===event.structureId);
   let position=event.position;
   if(home){
    const [x,y,z]=home.position,angle=home.rotation||0;
    const reach=seededHouse(home)?stuffPlan(home.seed).depth/2:1.95;
    position=[x+Math.sin(angle)*reach,y+.56,z+Math.cos(angle)*reach];
    const lot=this.stuffMesh?.userData.homes.get(home.id);
    if(lot&&this.outerCity?.splinters){
     this.outerCity.splinters.burst(lot,lot.tier,position,hashText(event.id),touch?3:6);
     return;
    }
   }
   this.showStructureBreak({...event,position,id:'chips-'+event.id,minor:!event.partDestroyed});
  }
  animateStructureHits(){
   const now=performance.now();
   for(const [id,h] of this.structureHitTimes)if(now>=h.until)this.structureHitTimes.delete(id);
   for(const mesh of this.structureGroup.children){
    if(mesh.userData.gmHouseId){
     const hit=this.structureHitTimes.get(mesh.userData.gmHouseId),wasHit=mesh.userData.gmHouseFlashing;
     if(mesh.bookstoreAsset){
      if(hit||mesh.bookBurst?.visible)animateBookBurst(mesh,hit,now);
      continue;
     }
     if(hit||wasHit){const age=hit?Math.min(1,(now-hit.start)/550):1;for(const mat of mesh.userData.gmHouseMaterials||[]){if(mat.userData.damageColor)mat.color.copy(mat.userData.damageColor).lerp(new THREE.Color('#ff253d'),(1-age)*.75);}mesh.userData.gmHouseFlashing=!!hit;}
     continue;
    }
    animateStructureInstanceHits(mesh,this.structureHitTimes,now);
    if(mesh.userData.births?.size)animateHouseBirths(mesh,this.structureHitTimes,now);
   }
  }
  showStructureBreak(event){
    if(event?.cityLotIndex!==undefined)return; // The city uses volumetric custom chunks.
    if(!event?.position||this.destroyedEffects.has(event.id))return;
    this.destroyedEffects.add(event.id);
    if(this.destroyedEffects.size>80)this.destroyedEffects.delete(this.destroyedEffects.values().next().value);
    if(event.stuff&&event.kind==='house'){
     if(event.ruined){
      this.outerCity?.fireField?.finalHome?.(event);
      const lot=this.stuffMesh?.userData.homes.get(event.id);
      if(lot&&lot.tier<10){
       lot.ordinal=event.ruinOrdinal??this.lastRuinCount??0;
       this.outerCity?.beginCollapse?.(lot,lot.tier,10,event);
      }
     }
     return;
    }
    const count=event.minor?(touch?3:6):(touch?12:24),geometry=event.kind==='house-sign'?new THREE.BoxGeometry(.21,.28,.08):new THREE.BoxGeometry(.34,.28,.32);
    const material=new THREE.MeshStandardMaterial({color:event.kind==='house-sign'?event.signColor||'#964b42':event.kind==='tree'?'#536344':'#777064',roughness:.9,transparent:true});
    const mesh=new THREE.InstancedMesh(geometry,material,count),random=seededRandom(hashText(event.id)),pieces=[];
    for(let i=0;i<count;i++)pieces.push({
      position:new THREE.Vector3(event.position[0]+(random()-.5)*1.2,event.position[1]+.5+random()*2,event.position[2]+(random()-.5)*1.2),
      velocity:new THREE.Vector3((random()-.5)*4,2.5+random()*4,(random()-.5)*4),
      spin:new THREE.Vector3(random()*4,random()*4,random()*4)
    });
    mesh.userData={pieces,age:0};this.scene.add(mesh);this.debrisBursts.push(mesh);
    if(!event.minor&&event.kind!=='house-sign')this.startStructureCollapse(event);
  }
  startStructureCollapse(event){
    // Keep a transient shell after the authoritative structure disappears.
    if(this.collapsingShells.length>=12)disposeVisual(this.collapsingShells.shift());
    const shell=new THREE.Group(),base=buildMaterial(event.surface||null);
    shell.name='Collapsing '+(event.kind||'structure');
    for(const part of previewMeshes(event.kind,base,!!event.stuff)){
      part.material.transparent=true;
      part.material.depthWrite=false;
      shell.add(part);
    }
    base.dispose();
    shell.position.fromArray(event.position);
    shell.rotation.y=event.rotation||0;
    shell.userData.age=0;
    shell.userData.direction=hashText(event.id)%2?1:-1;
    this.scene.add(shell);this.collapsingShells.push(shell);
  }
  prepareNativeMipGallery(records,base,onProgress){return prepareNativeMipGallery(this,records,base,onProgress);}
  async loadCustomArtworks(records,base,{background=false,onlyId=null,layouts=this.world?.artworkLayout,preparing=false,preparedOnly=false,navigationDemand=false,onProgress=()=>{}}={}){
   this.customLoads??=new Map();this.customGifAborts??=new Map();this.failedArtworkMedia??=new Map();prunePreparedNativeMips(this,records,base);
   const live=new Set((records||[]).map(record=>record.id));
   this.expectedCustomIds=live;const previousMedia=this.expectedCustomMedia;this.expectedCustomMedia=new Map((records||[]).map(r=>[r.id,r.mediaId]));
   if(previousMedia)for(const id of this.customLoads.keys())if(previousMedia.get(id)!==this.expectedCustomMedia.get(id))this.customLoads.delete(id);
   for(const [id,abort] of this.customGifAborts)if(abort.mediaId!==undefined&&this.expectedCustomMedia.get(id)!==abort.mediaId){abort.abort();this.customGifAborts.delete(id);this.customLoads.delete(id);}
   for(const id of this.failedArtworkMedia.keys())if(!live.has(id))this.failedArtworkMedia.delete(id);
   for(const [id,abort] of this.customGifAborts)if(!live.has(id)){abort.abort();this.customGifAborts.delete(id);}
   const defaults=new Set(PLATFORMS.map(p=>p.id));
   // RESET must remove deleted artwork immediately, including cached assets.
   for(const [id,root] of this.artworks){
    if(defaults.has(id)||live.has(id))continue;
    disposeArtworkRoot(root);this.artworks.delete(id);this.customLoads.delete(id);this.localArtworkFlights.delete(id);
   }
   let preparedCount=0;const count=records?.length||0;
   const jobs=(records||[]).map(record=>{
    const video=record.type==='video';
    if(preparedOnly&&!hasPreparedNativeMip(this,record.mediaId,base))return;
    if(onlyId&&record.id!==onlyId)return;
    const priorFailure=this.failedArtworkMedia.get(record.id);
    if(background&&priorFailure?.mediaId===record.mediaId&&(priorFailure.retries>=1||!priorFailure.retryAt||performance.now()<priorFailure.retryAt))return;
    if(this.artworks.has(record.id)&&this.artworks.get(record.id).userData.record?.mediaId!==record.mediaId){disposeArtworkRoot(this.artworks.get(record.id));this.artworks.delete(record.id);}
    if(this.artworks.has(record.id)){
     const root=this.artworks.get(record.id);
     if(!root.userData.editing&&!equalHttpSceneValue(root.userData.record,record)){
      // A snapshot can allocate new JSON objects for every unchanged artwork.
      // Keep the original mounted record and appearance work unless it changed.
      root.userData.record=record;
      applyArtworkAppearance(root,layouts?.[record.id]?.appearance);
     }
     return;
    }
    // Explicit Wanted video demand outranks unrelated static installs, but
    // never visible native restores (priority 3) or an in-flight decoder.
    if(!background)this.nativeArtworkQueue?.prioritize(record.id,navigationDemand&&video?2.75:2,{allowDeferred:true});
    if(!this.customLoads.has(record.id)){
     // Publication of our completed static preview is authoritative now.
     // Move the existing owner, native pixels, GPU texture and geometry;
     // never clone, re-register or dispose the transferred resource.
     const prepared=claimPreparedStaticArtwork(this.buildPreview,record);
     if(prepared){
      const layout=layouts?.[record.id],d=prepared.userData;
      d.record=record;d.platformId=record.id;d.base=record.position;
      d.titleOverride=layout?.title;d.authorOverride=layout?.author;
      prepared.name='Artwork '+record.title;
      prepared.position.fromArray(layout?.position||record.position);
      prepared.rotation.set(...(layout?.rotation||[0,0,0]));
      prepared.scale.fromArray(layout?.scale||[1,1,1]);
      applyArtworkAppearance(prepared,layout?.appearance);
      this.bindArtworkBudget(prepared);this.scene.add(prepared);this.artworks.set(record.id,prepared);
      this.failedArtworkMedia.delete(record.id);
      return;
     }
     const current=()=>this.expectedCustomMedia?.get(record.id)===record.mediaId;
     const load=async(waitForMedia)=>{if(!current())return null;if(this.largeArtworkUploads&&record.type!=='model'&&record.type!=='video'&&(record.type!=='image'||record.mime==='image/gif')&&!await this.largeArtworkUploads.beforeDecode())throw Error('Artwork GPU retirement not confirmed');if(!current())return null;const diag=globalThis.templeIphoneDiag;diag?.rare(video?'art-video-load':'art-media-load',this.customLoads.size,this.artworks.size);const abort=new AbortController();abort.mediaId=record.mediaId;this.customGifAborts.set(record.id,abort);try{
      try{return await loadCustomArtwork(this,record,base,abort.signal,waitForMedia);}catch(error){
       if(!video||abort.signal.aborted||!this.expectedCustomIds?.has(record.id)||error.code!=='ART_VIDEO_TIMEOUT')throw error;
       // One bounded retry for a slow first frame; no polling or retry storm.
        diag?.rare('art-video-timeout',this.customLoads.size,this.artworks.size);
        diag?.rare('art-video-retry-start',this.customLoads.size,this.artworks.size);
       try{const result=await loadCustomArtwork(this,record,base,abort.signal,waitForMedia);diag?.rare('art-video-retry-result',1);return result;}catch(retryError){diag?.rare('art-video-retry-result',abort.signal.aborted?2:retryError.code==='ART_VIDEO_TIMEOUT'?3:0);throw retryError;}
      }
     }catch(error){if(abort?.signal.aborted||!this.expectedCustomIds?.has(record.id))return null;throw error;}finally{if(this.customGifAborts.get(record.id)===abort)this.customGifAborts.delete(record.id);}};
     const install=async root=>{
      if(!root)return;
      if(!current()){disposeArtworkRoot(root);return;}
      // Restore V164's shader prewarm for video artworks, without making it an entry requirement.
      const layout=layouts?.[record.id],d=root.userData;d.titleOverride=layout?.title;d.authorOverride=layout?.author;
      if(layout){root.position.fromArray(layout.position||record.position);root.rotation.set(...(layout.rotation||[0,0,0]));root.scale.fromArray(layout.scale||[1,1,1]);applyArtworkAppearance(root,layout.appearance);}
      if(preparing){try{await this.warmCustomArtwork(root);}catch(error){disposeArtworkRoot(root);throw error;}}
      else if(video&&this.artworkCamera&&this.renderer.compileAsync){try{if(this.prepareArtworkShaders)await this.prepareArtworkShaders(root);else await this.renderer.compileAsync(root,this.artworkCamera,this.scene);}catch(error){console.warn('Artwork shader prewarm failed',error);}}
      const image=artworkImageResidency.get(root),depth=root.userData.depthParts;
      this.bindArtworkBudget(root,image,depth);
      if(largeArtworkMember(image)&&!image.lod&&this.artworkCamera&&depth&&image.liveVisibility()===2&&!this.largeArtworkUploads.useNativeMip(image)){try{const generation=this.largeArtworkUploads.generation;const dimensions=originalArtworkDimensions(image.texture);globalThis.templeIphoneDiag?.mark('image-gpu-upload-start',dimensions?.width||0,dimensions?.height||0,this.renderer.info.memory.textures);const uploaded=await this.largeArtworkUploads.upload(image);globalThis.templeIphoneDiag?.mark('image-gpu-upload-ready',Number(uploaded),this.renderer.info.memory.textures);if(!uploaded&&generation===this.largeArtworkUploads.generation&&!this.renderer.getContext().isContextLost())throw Error('Artwork installation upload unconfirmed');if(uploaded)this.largeArtworkUploads.releaseConfirmed(image);}catch(error){if(!this.renderer.getContext().isContextLost()){disposeArtworkRoot(root);throw error;}}}
      if(!current()){disposeArtworkRoot(root);return;}
      // Keep nearby guarded images ready for a turn, but do not retain the
      // decoded pixels of never-submitted artwork outside that wider guard.
      // The existing exact visibility gate restores full original pixels
      // before a newly visible draw; already resident GPU maps stay resident.
      if(largeArtworkMember(image)&&!image.lod&&this.artworkCamera&&depth&&!root.userData.editing){
       const uploads=this.largeArtworkUploads,rank=image.liveVisibility();
       // A denied guard upload must not leave full decoded pixels parked in
       // RAM. Try only no-eviction admission, then keep the original Blob.
       if(!image.nativeMipTail?.confirmed&&!uploads.ready(image)&&rank<2){
        try{
         if((rank===1||uploads.inRegion(image)&&uploads.regionalFits())&&await uploads.upload(image,{speculative:true}))uploads.releaseConfirmed(image);
         else if(image.liveVisibility()<2)uploads.parkUnseen(image);
        }catch(error){disposeArtworkRoot(root);throw error;}
       }
      }
      if(!current()){disposeArtworkRoot(root);return;}
      if(video&&this.artworkCamera&&this.artworkCamera.position.distanceToSquared(root.position)>=900&&!record.audioEnabled){
       const state=artworkVideoOwners.get(root);
       parkArtworkVideo(state);
       if(this.largeArtworkUploads?.scenePressure())releaseParkedArtworkVideoSource(state);
      }
      this.scene.add(root);this.artworks.set(record.id,root);this.failedArtworkMedia.delete(record.id);const diag=globalThis.templeIphoneDiag;diag?.rare(video?'art-video-installed':'art-media-installed',this.customLoads.size,this.artworks.size);if(diag){const dim=image&&(originalArtworkDimensions(image.texture)||image.texture.image);diag.mark('art-installed-size',dim?.width||root.userData.video?.videoWidth||0,dim?.height||root.userData.video?.videoHeight||0,Number(!!root.userData.gpuCompressed),this.artworks.size,this.renderer.info.memory.textures);}
     };
     let pending;
     if(preparing||touch||this.largeArtworkUploads){
      // Avoid overlapping high-resolution image, model and video native
      // allocations. The queue includes installation and shader warmup.
      const queue=this.nativeArtworkQueue??=new NativeArtworkLoadQueue();
      const staticInstall=!video;
      const defer=background?()=>{if(this.galleryRecoveryHold)return true;const pressure=this.appleGalleryGuard&&this.largeArtworkUploads?.scenePressure()===true;if(!this.deferColdGallery&&!pressure||!this.artworkCamera)return false;const position=this.world?.artworkLayout?.[record.id]?.position??layouts?.[record.id]?.position??record.position;// Under severe pressure park only jobs outside the unchanged actual render range.
       return deferColdArtworkInstall(position,this.artworkCamera.position,this.artworkRenderDistance,{busy:this.deferColdGallery,pressure,guardRange:pressure&&this.largeArtworkUploads?.sceneSeverePressure()?this.artworkRenderDistance:75});}:null;
      pending=queue.enqueue(record.id,async waitForMedia=>install(await load(waitForMedia)),staticInstall?STATIC_INSTALL_PRIORITY:navigationDemand?2.75:!background,null,staticInstall?()=>current()?STATIC_INSTALL_PRIORITY:0:null,{staticInstall,defer});
     }else{
      const lanes=video?(this.customVideoLanes??=Array.from({length:1},()=>Promise.resolve())):(this.customLoadLanes??=Array.from({length:2},()=>Promise.resolve()));
      const lane=(this.customLoadIndex=(this.customLoadIndex||0)+1)%lanes.length;
      pending=lanes[lane].then(load).then(install);
      lanes[lane]=pending.then(()=>{},()=>{});
     }
     const task=pending.catch(error=>{if(current()&&!preparedOnly){const message=String(error.message||error),transient=video||/timed out|failed to fetch|network error|retirement not confirmed|upload unconfirmed|proxy upload|context interrupted/i.test(message),retries=priorFailure?.mediaId===record.mediaId?(priorFailure.retries||0)+1:0;this.failedArtworkMedia.set(record.id,{mediaId:record.mediaId,title:record.title,error:message,retries,retryAt:transient&&retries<1?performance.now()+3000:0});}throw error;}).finally(()=>{if(this.customLoads.get(record.id)===task)this.customLoads.delete(record.id);});
     this.customLoads.set(record.id,task);
     // Observe background errors once per task; explicit callers can still await it.
     task.catch(error=>{
      console.warn('Gallery artwork unavailable:',record.title,error);
      // A stable room can go indefinitely without a new manifest. Retry a
      // failed video once through the same serialized native install queue.
      const failure=this.failedArtworkMedia.get(record.id);
      if(!background||!video||!current()||!failure?.retryAt)return;
      setTimeout(()=>{
       const latest=this.world?.customArtworks;
       if(this.failedArtworkMedia.get(record.id)!==failure||!current()||
          !latest?.some(a=>a.id===record.id&&a.mediaId===record.mediaId))return;
       void this.loadCustomArtworks(latest,base,{background:true,onlyId:record.id}).catch(console.warn);
      },3100);
     });
    }
    if(background)return;
    return this.customLoads.get(record.id);
   });
   if(preparing){let failed=0;await Promise.allSettled(jobs.map(job=>Promise.resolve(job).then(()=>onProgress(++preparedCount,count,failed),error=>{failed++;onProgress(preparedCount,count,failed);throw error;})));if(this.renderer.getContext().isContextLost())throw Error('Graphics context lost during gallery preparation; reload to recover');return {total:count,prepared:preparedCount,failed};}
   else if(preparedOnly)await Promise.allSettled(jobs);
   else await Promise.all(jobs);
  }
  galleryMipUsageDiagnostics(){let attached=0,selected=0,drawn=0,bytes=0;for(const root of this.artworks.values()){const m=artworkImageResidency.get(root),t=m?.nativeMipTail;if(!t?.confirmed)continue;attached++;bytes+=t.bytes;if(m.nativeMipSelected===t.texture)selected++;if(m.nativeMipDrawn)drawn++;}return [attached,selected,drawn,bytes,this.largeArtworkUploads?.nativeMipHits||0];}
  galleryLifecycleDiagnostics(){const prepared=preparedNativeMipStats(this);let installed=0;for(const [id,media] of this.expectedCustomMedia||[])if(this.artworks.get(id)?.userData.record?.mediaId===media)installed++;const q=this.nativeArtworkQueue;return [this.expectedCustomIds?.size||0,installed,this.customLoads?.size||0,this.failedArtworkMedia?.size||0,prepared.count,prepared.valid,prepared.bytes,this.largeArtworkUploads?.nativeMipBytes||0,q?.pending.length||0,Number(!!q?.waiting)];}
  async attachPreparedGallery(records,base,layouts){if(!this.preparedNativeMips?.size)return;await this.loadCustomArtworks(records,base,{preparedOnly:true,layouts});globalThis.templeIphoneDiag?.mark('gallery-prepared-attached',...this.galleryLifecycleDiagnostics());}
  bindArtworkBudget(root,image=artworkImageResidency.get(root),depth=root.userData.depthParts){
   if(!largeArtworkMember(image)||!depth||image.liveVisibility)return;
   if(image.lod){const worldPosition=new THREE.Vector3(),scale=new THREE.Vector3();let near=false;
    image.liveLODNear=()=>{if(image.removed||!root.visible)return false;if(!root.userData.editing&&this.artworkCamera&&!artworkWithinRange(root,this.artworkCamera.position,this.artworkRenderDistance))return false;const eye=this.artworkResidencyAnchor?.()||this.artworkCamera?.position;if(!eye)return !!root.userData.editing;root.getWorldPosition(worldPosition);root.getWorldScale(scale);const radius=Math.hypot(image.width*Math.abs(scale.x),image.height*Math.abs(scale.y))*.5;near=artworkLODNear(Math.max(0,eye.distanceTo(worldPosition)-radius),near,!!root.userData.editing);return near;};
    image.liveVisibility=()=>image.liveLODNear()?2:0;image.liveRegion=image.liveLODNear;image.liveRestoreRank=image.liveVisibility;
    image.liveLODVisible=()=>{if(root.userData.editing||!this.artworkCamera)return true;return !!(artworkRenderClass(root,residencyView(this.artworkCamera,75),this.artworkRenderDistance)&ART_SURFACE);};
    image.liveRegionalDistance=()=>{const eye=this.artworkResidencyAnchor?.()||this.artworkCamera?.position;if(!eye)return 0;root.getWorldPosition(worldPosition);root.getWorldScale(scale);return Math.max(0,eye.distanceTo(worldPosition)-Math.hypot(image.width*Math.abs(scale.x),image.height*Math.abs(scale.y))*.5);};return;}
   image.liveVisibility=()=>{if(image.removed||root.userData.editing||!this.artworkCamera)return 2;if(!root.visible||!artworkWithinRange(root,this.artworkCamera.position,this.artworkRenderDistance))return 0;const v=residencyView(this.artworkCamera,75);return classifyArtworkDepth(root,depth,v.frustum)===2?2:artworkDepthVisible(root,depth,v.artworkGuardFrustum)?1:0;};
   image.liveRegion=()=>!image.removed&&root.visible&&!!this.artworkCamera&&artworkWithinRange(root,this.artworkCamera.position,this.artworkRenderDistance)&&artworkDepthInRegion(root,depth,this.artworkResidencyAnchor?.()||this.artworkCamera.position,Math.min(this.artworkCamera.far,75));
   // The old needed() and liveVisibility() callbacks repeated the same
   // current-view test at each async boundary. Preserve the exact rejection
   // for a sphere-only hit, and compute the restore rank once instead.
   image.liveRestoreRank=()=>{if(artworkImageResidency.get(root)!==image||!root.visible||!this.artworkCamera)return 0;if(root.userData.editing)return 2;if(!artworkWithinRange(root,this.artworkCamera.position,this.artworkRenderDistance))return 0;const view=residencyView(this.artworkCamera,75);const classification=classifyArtworkDepth(root,depth,view.frustum);if(classification)return classification===2?2:0;return this.largeArtworkUploads.inRegion(image)||artworkDepthVisible(root,depth,view.artworkGuardFrustum)?1:0;};
   const worldPosition=new THREE.Vector3();image.liveRegionalDistance=()=>{const anchor=this.artworkResidencyAnchor?.()||this.artworkCamera?.position;return anchor?root.getWorldPosition(worldPosition).distanceTo(anchor):0;};
   // Already-validated static original images with the unchanged 1x sampler.
   // Animated media, nonintegral mip footprints and anisotropic maps retain
   // the original path. Alpha depth geometry is preserved exactly.
   if(supportsNativeMipTail(this.renderer,image.texture)){
    const dim=originalArtworkDimensions(image.texture),level=dim&&exactImplicitMipLevel(dim.width,dim.height);
    if(level){image.nativeMipMaterials=[depth.front.material,depth.back.material,depth.side.material];
     const demands=[null,...Array.from({length:level},(_,i)=>createMipDemandSnapshot(depth,dim.width,dim.height,i+1,image.texture.anisotropy))];
     image.liveMipDemand=(l=image.nativeMipTail?.level||level)=>!root.userData.editing&&root.visible&&!!this.artworkCamera&&!!demands[l]?.(residencyView(this.artworkCamera,75),this.renderer.domElement.width,this.renderer.domElement.height);
     image.liveMipRejection=()=>{const report={};if(this.artworkCamera)nativeMipDemand(depth,residencyView(this.artworkCamera,75),this.renderer.domElement.width,this.renderer.domElement.height,dim.width,dim.height,image.nativeMipTail?.level||level,image.texture.anisotropy,report);return report;};
     const regional=[null,...Array.from({length:level},(_,i)=>createRegionalMipSnapshot(depth,dim.width,dim.height,i+1,image.texture.anisotropy))];
     image.liveRegionalMipDemand=(l=image.nativeMipTail?.level||level)=>{if(root.userData.editing||!root.visible)return false;const envelope=this.artworkResidencyEnvelope?.();return !!regional[l]?.(this.artworkCamera,this.renderer.domElement.width,this.renderer.domElement.height,envelope?.center,envelope?.radius||0);};}
   }
   // Actual camera draw, not every visibility test. Retain any authored
   // hook, and do not count offscreen shader warmups as camera use.
   for(const part of [depth.front,depth.back,depth.side]){const previous=part.onBeforeRender;part.onBeforeRender=(renderer,scene,camera,...args)=>{previous?.call(part,renderer,scene,camera,...args);if(camera===this.artworkCamera&&!image.removed){image.largeOwner.used(image);if(image.nativeMipTail?.confirmed&&part.material.map===image.nativeMipTail.texture)image.nativeMipDrawn=true;}};}
  }
  async warmCustomArtwork(root){
   const renderer=this.renderer,camera=this.artworkCamera;if(!camera)return;
   if(renderer.getContext().isContextLost())throw Error('Graphics context interrupted during gallery preparation');
   // Compile real material variants against the actual scene, and upload each
   // original texture once, including labels, GIF first frames and models.
   const image=artworkImageResidency.get(root),uploads=this.largeArtworkUploads;
   this.bindArtworkBudget(root,image,root.userData.depthParts);
   const exactTail=largeArtworkMember(image)&&uploads.useNativeMip(image);
   if(this.prepareArtworkShaders)await this.prepareArtworkShaders(root);else await renderer.compileAsync(root,camera,this.scene);
   // A distant offscreen image may otherwise fill the Apple GPU before entry.
   // Reuse the existing exact bounds and residency distance, not a new cap.
   const depth=root.userData.depthParts;
   this.bindArtworkBudget(root,artworkImageResidency.get(root),depth);
   if(useStablePaintPixels()&&depth&&artworkDepthFar(root,depth,residencyView(camera,75)))return;
   const textures=new Set();root.traverse(node=>{for(const mat of Array.isArray(node.material)?node.material:node.material?[node.material]:[])for(const value of Object.values(mat))if(value?.isTexture)textures.add(value);});
   for(const texture of textures){if(image?.lod&&(texture===image.texture||texture===image.nativeMipTail?.texture))continue;if(exactTail&&texture===image.nativeMipTail?.texture)continue;if(largeArtworkMember(image)&&image.texture===texture){if(await this.largeArtworkUploads.upload(image))this.largeArtworkUploads.releaseConfirmed(image);}else{renderer.initTexture(texture);if(useStablePaintPixels())await awaitNativeWarmGpu(renderer);}}
  }
  setPlayerAnimation(root,name){const data=root?.userData;if(!data?.actions||data.current===name)return;const next=data.actions[name]||data.actions.idle,current=data.actions[data.current];current?.fadeOut(.1);if(next){next.setLoop(name==='jump'?THREE.LoopOnce:THREE.LoopRepeat);next.clampWhenFinished=name==='jump';next.reset().fadeIn(.1).play();}data.current=name;}
  sync(world,players=[]){
  const previous=this.syncedWorld;
  this.syncedWorld=world;this.world=world;this.players=players;
  // RELETTER coin collection: *every* disappearing coin, whether on a disc
  // or dropped by a monster/player, spins upward and diminishes for .8 sec.
  if(previous?.coins!==world.coins)for(const p of PLATFORMS){
   if(previous?.coins?.[p.id]?.available&&!world.coins?.[p.id]?.available&&!this.coinFlights.has(p.id)&&!this.pickupPreviews.has('pickup-coin',p.id))
    this.coinFlights.set(p.id,{age:0,y:p.coinPosition[1]+Math.sin(this.clock*1.7+p.index)*.18});
  }
  if(!previous||previous.groundDrops!==world.groundDrops){
   const active=new Set((world.groundDrops||[]).map(d=>d.id));
   const receipts=new Set((world.pickupReceipts||[]).map(r=>r.id));
   for(const prior of previous?.groundDrops||[]){
    if(!active.has(prior.id)&&receipts.has(prior.id)&&!this.pickupPreviews.has('pickup-drop',prior.id))this.spawnDropCoinFlight(prior);
   }
   this.syncHearts();this.syncDrops();this.syncBossRewardGlows();
  }
  this.pickupPreviews.reconcile(world);
  if(!previous||previous.structures!==world.structures)this.syncStructures();
  if(!previous||previous.wallPaintRevision!==world.wallPaintRevision||previous.structures!==world.structures)
   this.outerCity?.wallPaint?.sync(world.wallPaint||{},world.wallPaintRevision||0,world.structures||[]);
  if(!previous||previous.floatingPlatforms!==world.floatingPlatforms||
    previous.customPedestals!==world.customPedestals||previous.platformOverrides!==world.platformOverrides||
    previous.artworkLayout!==world.artworkLayout||previous.customArtworks!==world.customArtworks||
    previous.removedPlatformIds!==world.removedPlatformIds)this.displayPlatforms.sync();
  if(!previous||previous.discPaint!==world.discPaint)this.displayPlatforms.paint.sync(world.discPaint);
  this.adventure.sync(world);
  if(!previous||previous.monster!==world.monster||previous.monsters!==world.monsters||previous.paperRigs!==world.paperRigs)this.syncMonster();
  else this.islandEnemies.cityDamage=world.cityDamage||EMPTY_CITY_DAMAGE;
  }
  beginPickupPreview(action,id){
   const entry=this.pickupPreviews.begin(action,id,this.world,()=>{
    if(action==='pickup-coin'){
     const p=PLATFORMS.find(p=>p.id===id);if(!p||!this.coinMesh||this.coinFlights.has(id))return null;
     const flight={age:0,y:p.coinPosition[1]+Math.sin(this.clock*1.7+p.index)*.18};
     this.coinFlights.set(id,flight);return flight;
    }
    const drop=this.world?.groundDrops?.find(d=>d.id===id);
    return drop?this.spawnDropCoinFlight(drop):null;
   });
   if(entry&&action==='pickup-drop')this.syncBossRewardGlows();
   return entry;
  }
  cancelPickupPreview(entry){
   if(entry.action==='pickup-coin'){
    if(this.coinFlights.get(entry.id)===entry.visual)this.coinFlights.delete(entry.id);
    return;
   }
   const index=this.dropCoinFlights.indexOf(entry.visual);
   if(index>=0){const fly=this.dropCoinFlights[index];this.dropCoinFlights.splice(index,1);fly.mesh.removeFromParent();fly.dispose();}
   // Authority still contains the object; restore only its representation.
   this.syncHearts();this.adventure.syncLoot(this.world);this.syncBossRewardGlows();
  }
  spawnDropCoinFlight(drop){
   if(!this.coinMesh||!Array.isArray(drop.position))return;
   const kind=groundDropVisualKind(drop);let mesh,dispose=()=>{},scale=1;
   if(kind==='heart'){mesh=this.heartDrops.get(drop.id);if(mesh)this.heartDrops.delete(drop.id);else{mesh=createHeart();mesh.position.fromArray(drop.position);mesh.position.y+=.9;}dispose=()=>{mesh.geometry.dispose();mesh.material.dispose();};}
   else if(kind==='equipment'||kind==='artist-monster'){mesh=this.adventure.takeLoot(drop.id,drop);if(mesh)dispose=()=>disposeGardenModel(mesh);}
   else if(kind==='cash'){mesh=new THREE.Mesh(this.groundDropGeometry('cash'),cashDropMaterial(THREE,itemById(drop.itemId)));mesh.position.fromArray(drop.position);mesh.position.y+=.85;dispose=()=>mesh.material.dispose();}
   else if(kind==='coin'){mesh=new THREE.Mesh(this.coinMesh.geometry,this.coinMesh.material);mesh.position.fromArray(drop.position);mesh.position.y+=.55;mesh.scale.setScalar(1.6);}
   if(!mesh)return;
   if(this.dropCoinFlights.length>=40){const old=this.dropCoinFlights.shift();old.mesh.removeFromParent();old.dispose();}
   mesh.name='Collected '+kind+' ascension';this.scene.add(mesh);
   const flight={mesh,age:0,startY:mesh.position.y,spin:mesh.rotation.y,scale:mesh.scale.clone(),dispose};this.dropCoinFlights.push(flight);return flight;
  }
  syncHearts(){
    const live=new Set();
    for(const drop of this.world?.groundDrops||[]){
     if(groundDropVisualKind(drop)!=='heart'||this.pickupPreviews.has('pickup-drop',drop.id))continue;
     live.add(drop.id);
     if(this.heartDrops.has(drop.id))continue;
     const mesh=createHeart();mesh.name='Floating rotating healing heart '+drop.id;
     mesh.position.fromArray(drop.position);mesh.userData.baseY=mesh.position.y+.90;
     mesh.position.y=mesh.userData.baseY;mesh.userData.seed=this.heartDrops.size*.83;
     this.scene.add(mesh);this.heartDrops.set(drop.id,mesh);
    }
    for(const [id,mesh] of this.heartDrops)if(!live.has(id)){
     mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();this.heartDrops.delete(id);
    }
   }
  groundDropGeometry(kind){
   return kind==='cash'?(this.groundCashGeometry??=createCashDropGeometry(THREE)):this.coinMesh.geometry;
  }
  async warmGroundDropPrograms(renderer,camera){
   const stage=new THREE.Scene(),target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType});
   const before=renderer.getRenderTarget(),keepers=[];let ready=false;
   try{
    const cashGeometry=this.groundDropGeometry('cash');
    for(const denomination of [20,50,100]){
     const material=cashDropMaterial(THREE,itemById('comfort-dollar-'+denomination));
     // All three denominations have the same program flags, but each uses
     // its original atlas. Upload them before a live kill can reveal one.
     if(!keepers.length){keepers.push(material);stage.add(new THREE.InstancedMesh(cashGeometry,material,1),new THREE.Mesh(cashGeometry,material));}
     try{renderer.initTexture(material.map);}finally{if(material!==keepers[0])material.dispose();}
    }
    const coinGeometry=this.groundDropGeometry('coin'),coinMaterial=this.coinMesh.material.clone();
    const coins=new THREE.InstancedMesh(coinGeometry,coinMaterial,1);
    coins.setColorAt(0,new THREE.Color('#f2cf55'));
    keepers.push(coinMaterial);stage.add(coins,new THREE.Mesh(coinGeometry,this.coinMesh.material));
    renderer.setRenderTarget(target);await renderer.compileAsync(stage,camera,this.scene);
    // Keep references to the real programs even when the last pile despawns.
    // Live batches still get their own material/id in the original order.
    for(const material of this.groundDropWarmMaterials||[])material.dispose();
    this.groundDropWarmMaterials=keepers;ready=true;
   }finally{
    stage.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
    if(!ready)for(const material of keepers)material.dispose();
    renderer.setRenderTarget(before);target.dispose();
   }
  }
  syncBossRewardGlows(){
   this.bossRewardGlow=syncBossRewardGlows(this.scene,this.bossRewardGlow,this.world?.groundDrops||[],this.clock,id=>this.pickupPreviews.has('pickup-drop',id));
  }
  syncDrops(){
   const drops=(this.world?.groundDrops||[]).filter(d=>['coin','cash'].includes(groundDropVisualKind(d))),signature=drops.map(d=>d.id+':'+d.kind+':'+(d.itemId||'')+':'+d.position.join(',')).join('|');
   if(signature===this.dropSignature)return;this.dropSignature=signature;
   const groups=new Map(),previous=new Map(this.dropMeshes.map(mesh=>[mesh.userData.dropKey,mesh])),next=[];
   for(const drop of drops){const kind=groundDropVisualKind(drop),key=kind==='cash'?drop.itemId:'coin';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(drop);}
   for(const [key,records] of groups){
    const cash=key!=='coin',item=cash?itemById(key):null,shape=cash?'cash':'coin';
    let mesh=previous.get(key);previous.delete(key);
    if(!mesh||mesh.instanceMatrix.count<records.length){
     const geometry=this.groundDropGeometry(shape),material=mesh?.material??(cash?cashDropMaterial(THREE,item):this.coinMesh.material.clone());
     if(mesh){mesh.removeFromParent();mesh.dispose();}
     const capacity=2**Math.ceil(Math.log2(Math.max(1,records.length)));
     mesh=new THREE.InstancedMesh(geometry,material,capacity);mesh.userData.dropKey=key;mesh.userData.dropShape=shape;mesh.frustumCulled=false;
     if(!cash){const color=new THREE.Color('#f2cf55');for(let i=0;i<capacity;i++)mesh.setColorAt(i,color);mesh.instanceColor.needsUpdate=true;}
     mesh.name=cash?'Ground loot · cash '+item.denomination:'Ground loot · coin';this.scene.add(mesh);
    }
    const old=mesh.userData.records;
    const changed=!old||old.length!==records.length||records.some((d,i)=>d.id!==old[i].id||d.position.some((v,j)=>v!==old[i].position[j]));
    mesh.count=records.length;mesh.userData.records=records;
    if(changed){records.forEach((drop,i)=>setDropMatrix(mesh,drop,i,shape,this.clock));mesh.instanceMatrix.needsUpdate=true;}next.push(mesh);
   }
   for(const mesh of previous.values()){mesh.removeFromParent();mesh.dispose();mesh.material.dispose();}
   this.dropMeshes=next;
  }
  syncStructures(){
   const revision=this.world?.revision??-1;
   for(const [id,pending] of this.fastStructureRecords||[])if(pending.revision<=revision)this.fastStructureRecords.delete(id);
   const structures=(this.world?.structures||[]).map(s=>this.fastStructureRecords?.has(s.id)?this.fastStructureRecords.get(s.id).record:s).filter(Boolean);
   // Keep a dying home's existing slots until the shared street motion ends.
   // Nothing here enters the world snapshot, collision or permanent archive.
   const city=this.outerCity,ruinCount=this.world?.ruinCount||0;
   if(this.stuffMesh&&city?.collapseAnimations){
    const live=new Set(structures.map(s=>s.id));
    for(const lot of this.stuffMesh.userData.homes.values()){
     if(live.has(lot.id))continue;
     if(ruinCount>this.lastRuinCount&&lot.tier<10){
      lot.ordinal??=ruinCount-1;
      city.beginCollapse(lot,lot.tier,10);
     }
     if(city.collapseAnimations.get(lot.id)?.target===10||
        (this.ruins&&lot.ordinal!=null&&lot.ordinal>=this.ruins.count)){
      const s=this.stuffMesh.userData.records[lot.first];
      structures.push(s.hp===0?s:{...s,hp:0,ruinOrdinal:lot.ordinal});
     }
    }
   }
   this.lastRuinCount=ruinCount;
   // Geometry/placement identity is independent of HP. Previous code
   // disposed EVERY structure mesh/material and recreated its GL resources
   // after a single damage tick, forcing shader rebuilds and long GPU stalls.
   const signature=JSON.stringify(structures.map(s=>[s.id,s.kind,s.surface,s.variant,s.stuff,s.seed,s.position[0],seededHouse(s)?0:s.position[1],s.position[2],s.rotation,s.house])),
   health=JSON.stringify(structures.map(s=>[s.id,s.hp,s.maxHp,s.signDamage,s.position[1]]));
   if(health!==this.structureHealthSignature)this.groundMemo=null;
   if(health!==this.structureHealthSignature)this.outerCity?.fireField?.syncHomes?.(structures);
   const sameGeometry=signature===this.structureSignature,previousStuff=this.stuffMesh,joined=this.structureSignature!==undefined;
   let onlyStuffChanged=false;
   if(!sameGeometry){
    const fixed=JSON.stringify(structures.filter(s=>!s.stuff).map(s=>[s.id,s.kind,s.surface,s.variant,s.position,s.rotation,s.house]));
    onlyStuffChanged=fixed===this.fixedStructureSignature;
    this.fixedStructureSignature=fixed;
   }
   if(!sameGeometry)this.stuffMesh=null;
   if(onlyStuffChanged){
    // Keep every unrelated buffer, material and sign when a player builds.
    const prior=this.structureGroup.children.find(mesh=>mesh.userData.parts);
    // Build the replacement before releasing the prior shared texture lease.
    const stuff=structures.filter(s=>s.stuff);if(stuff.length)this.addStuffInstances(stuff,previousStuff,joined);
    if(prior){disposeStuffUtility(prior);prior.removeFromParent();prior.dispose();prior.geometry.dispose();prior.material.dispose();}
    this.structureSignature=signature;
   }
   if(sameGeometry||onlyStuffChanged){
    if(sameGeometry&&health===this.structureHealthSignature)return;
    this.structureHealthSignature=health;
    const byId=new Map(structures.map(record=>[record.id,record]));
    for(const mesh of this.structureGroup.children){
     if(mesh.userData.gmHouseId){const s=byId.get(mesh.userData.gmHouseId);if(s)this.updateGmHouseHealth(mesh,s);}
     if(mesh.userData?.records)mesh.userData.records=
      mesh.userData.records.map(record=>byId.get(record.id)||record);
    }
    this.registerStructureMeshes(); // in-place GPU instance updates only
    return;
   }
   this.structureSignature=signature;this.structureHealthSignature=health;
   // Adding/moving another structure must not destroy every unrelated GM house
   // and regenerate all its sign canvases, textures, windows and materials.
   const wantedHouses=new Map(structures.filter(s=>s.gmHouse).map(s=>[s.id,JSON.stringify(s.house)])),retained=new Map();
   for(const child of [...this.structureGroup.children]){
    if(child.userData.gmHouseId){
     const id=child.userData.gmHouseId;
     if(wantedHouses.has(id)&&wantedHouses.get(id)===child.userData.houseGeometryKey){retained.set(id,child);continue;}
     disposeGmHouseMesh(child);continue;
    }
    disposeStuffUtility(child);child.removeFromParent();if(child.isInstancedMesh)child.dispose();child.geometry?.dispose();child.material?.dispose();
   }
   const kinds=new Map();for(const structure of structures){if(structure.gmHouse){
    const mesh=retained.get(structure.id)||createGmHouseMesh(structure.house,{seed:signPortraitSeed(structure.id)});
    mesh.userData.gmHouseId=structure.id;mesh.userData.houseGeometryKey=wantedHouses.get(structure.id);
    mesh.position.fromArray(structure.position);mesh.rotation.y=structure.rotation;this.updateGmHouseHealth(mesh,structure);
    if(!mesh.parent)this.structureGroup.add(mesh);continue;}
    const key=structure.stuff?'stuff':structure.kind+'|'+(structure.surface||'');
    if(!kinds.has(key))kinds.set(key,[]);kinds.get(key).push(structure);
   }
   for(const [key,list] of kinds){
    if(key==='stuff'){this.addStuffInstances(list,previousStuff,joined);continue;}
    const kind=list[0].kind;if(kind==='tree'){this.addTreeInstances(list);continue;}if(kind==='house'){this.addHouseInstances(list);this.addLegacyHouseSigns(list);continue;}const mesh=new THREE.InstancedMesh(buildGeometry(kind),buildMaterial(list[0].surface),list.length);list.forEach((structure,index)=>{const dimensions=originalBuildSizes[structure.kind]||[2,2,2],variant=structure.variant||0,temp=1+(variant%3)*.08;tempPosition.set(structure.position[0],structure.position[1]+dimensions[1]*temp/2,structure.position[2]);tempQuaternion.setFromEuler(new THREE.Euler(0,structure.rotation||0,0));tempScale.set(dimensions[0]*temp,dimensions[1]*temp,dimensions[2]);tempMatrix.compose(tempPosition,tempQuaternion,tempScale);mesh.setMatrixAt(index,tempMatrix);});mesh.instanceMatrix.needsUpdate=true;mesh.userData.records=list;mesh.userData.baseMatrices=list.map((_,i)=>{const m=new THREE.Matrix4();mesh.getMatrixAt(i,m);return m;});list.forEach((_,i)=>mesh.setColorAt(i,new THREE.Color('#ffffff')));mesh.instanceColor.needsUpdate=true;mesh.name=`${kind} structures`;this.structureGroup.add(mesh);}this.registerStructureMeshes();}
  addStuffInstances(list,previous,joined){this.stuffMesh=stuffBatch(list,hashText,null,this.outerCity?.signs,this.outerCity?.wires?.material,previous);queueHouseBirths(this.stuffMesh,previous,performance.now(),joined);this.structureGroup.add(this.stuffMesh);}
  updateGmHouseHealth(mesh,structure){for(const child of mesh.children)if(child.userData.houseSignId)child.visible=(structure.signDamage?.[child.userData.houseSignId]??42)>0;const wear=THREE.MathUtils.clamp(1-structure.hp/structure.maxHp,0,1);for(const m of mesh.userData.gmHouseMaterials||[]){m.userData.baseColor??=m.color.clone();m.color.copy(m.userData.baseColor).lerp(new THREE.Color('#3a302c'),wear*.55);m.userData.damageColor??=m.color.clone();m.userData.damageColor.copy(m.color);}}
  addLegacyHouseSigns(list){
   for(const index of [0,1]){
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.8}),list.length);
    mesh.userData.records=list;mesh.userData.signIds=[];
    const signs=this.outerCity?.signs,panels=signs?.userData.panels?.[index];
    if(panels?.length){
     const rects=new Float32Array(list.length*4);
     list.forEach((s,i)=>rects.set(panels[hashText(s.id)%panels.length],i*4));
     mesh.geometry.setAttribute('signRect',new THREE.InstancedBufferAttribute(rects,4));
     mesh.material.map=signs.material.map;
     mesh.material.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec4 signRect;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
       vec2 panelUv=abs(normal.${index?'z':'x'})>.5?uv:vec2(.012,.09);
       vMapUv=signRect.xy+panelUv*signRect.zw;`);
     };
     mesh.material.customProgramCacheKey=()=> 'legacy-street-sign-'+index;
    }
    list.forEach((s,i)=>{const sign=structureSignSpecs(s)[index];mesh.userData.signIds.push(sign.id);const p=signWorldPosition({x:s.position[0],y:s.position[1],z:s.position[2],yaw:s.rotation||0},sign);tempPosition.fromArray(p);tempQuaternion.setFromEuler(new THREE.Euler(0,s.rotation||0,0));tempScale.set(sign.width,sign.height,sign.depth);tempMatrix.compose(tempPosition,tempQuaternion,tempScale);mesh.setMatrixAt(i,tempMatrix);mesh.setColorAt(i,new THREE.Color(panels?.length?'#ffffff':sign.color));});
    mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;this.structureGroup.add(mesh);
   }
  }
  registerStructureMeshes(){
   for(const mesh of this.structureGroup.children)if(mesh.isInstancedMesh&&Array.isArray(mesh.userData.records))updateStructureInstanceBases(mesh,hashText);
   if(this.stuffMesh)syncHomeTiers(this.stuffMesh,this.outerCity);
   this.outerCity?.wallPaint?.bindHomes(this.stuffMesh?.userData.homes);
  }
  addTreeInstances(list){const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.28,.42,3.2,7),new THREE.MeshStandardMaterial({color:'#43382b',roughness:1}),list.length),crowns=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.4,1),new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.95,vertexColors:false}),list.length),color=new THREE.Color();list.forEach((structure,index)=>{const variant=structure.variant||0,height=1+(variant%4)*.12;tempPosition.set(structure.position[0],structure.position[1]+1.6*height,structure.position[2]);tempQuaternion.setFromEuler(new THREE.Euler(0,structure.rotation||0,0));tempScale.set(1,height,1);tempMatrix.compose(tempPosition,tempQuaternion,tempScale);trunks.setMatrixAt(index,tempMatrix);tempPosition.y=structure.position[1]+3.65*height;tempScale.set(1+(variant%2)*.22,1.25+(variant%3)*.18,1+(variant%2)*.22);tempMatrix.compose(tempPosition,tempQuaternion,tempScale);crowns.setMatrixAt(index,tempMatrix);crowns.setColorAt(index,color.set(['#465b3d','#596a3b','#3f6249','#66704a'][variant%4]));});trunks.instanceMatrix.needsUpdate=crowns.instanceMatrix.needsUpdate=true;if(crowns.instanceColor)crowns.instanceColor.needsUpdate=true;trunks.userData.records=list;crowns.userData.records=list;this.structureGroup.add(trunks,crowns);}
  addHouseInstances(list){const walls=new THREE.InstancedMesh(facadeBox(new THREE.BoxGeometry(1,1,1),4),facadeMaterial(),list.length),roofs=new THREE.InstancedMesh(new THREE.ConeGeometry(3.45,1.7,4),new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.9,vertexColors:false}),list.length),doors=new THREE.InstancedMesh(facadeBox(new THREE.BoxGeometry(1,1,1),2),facadeMaterial('#ffebc8'),list.length),color=new THREE.Color();list.forEach((structure,index)=>{const variant=structure.variant||0,width=4.7+(variant%2)*.65,depth=3.8+(variant%3)*.3,height=3.4+(variant%2)*.45,yaw=structure.rotation||0;tempQuaternion.setFromEuler(new THREE.Euler(0,yaw,0));tempPosition.set(structure.position[0],structure.position[1]+height/2,structure.position[2]);tempScale.set(width,height,depth);tempMatrix.compose(tempPosition,tempQuaternion,tempScale);walls.setMatrixAt(index,tempMatrix);walls.setColorAt(index,color.set(['#f0dbc3','#edd3c2','#c9dfd9','#e5dfd3'][variant%4]));tempPosition.y=structure.position[1]+height+.8;tempQuaternion.setFromEuler(new THREE.Euler(0,yaw+Math.PI/4,0));tempScale.set(width/5.4,1,depth/5.4);tempMatrix.compose(tempPosition,tempQuaternion,tempScale);roofs.setMatrixAt(index,tempMatrix);roofs.setColorAt(index,color.set(['#666f73','#9d5142','#477775','#71645c'][variant%4]));tempQuaternion.setFromEuler(new THREE.Euler(0,yaw,0));const forward=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));tempPosition.set(structure.position[0]+forward.x*(depth/2+.03),structure.position[1]+1.05,structure.position[2]+forward.z*(depth/2+.03));tempScale.set(.85,2.1,.12);tempMatrix.compose(tempPosition,tempQuaternion,tempScale);doors.setMatrixAt(index,tempMatrix);});for(const mesh of [walls,roofs,doors])mesh.instanceMatrix.needsUpdate=true;if(walls.instanceColor)walls.instanceColor.needsUpdate=true;if(roofs.instanceColor)roofs.instanceColor.needsUpdate=true;for(const mesh of [walls,roofs,doors])mesh.userData.records=list;this.structureGroup.add(walls,roofs,doors);}
  syncPlants(){const plants=this.world?.plants||[],signature=plants.map(plant=>plant.id).join('|');if(signature===this.plantSignature)return;this.plantSignature=signature;while(this.plantGroup.children.length){const child=this.plantGroup.children[0];child.removeFromParent();if(child.isInstancedMesh)child.dispose();child.geometry?.dispose();child.material?.dispose();}if(!plants.length)return;const stems=new THREE.InstancedMesh(new THREE.CylinderGeometry(.025,.05,1,6),new THREE.MeshStandardMaterial({color:'#41573a',roughness:1}),plants.length),blooms=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.18,1),new THREE.MeshStandardMaterial({roughness:.72,vertexColors:false,emissive:'#15140b'}),plants.length),color=new THREE.Color(),branches=[];plants.forEach((plant,index)=>{const seed=hashText(plant.id),height=.65+(seed%7)*.08,x=plant.position[0],z=plant.position[2];tempQuaternion.setFromEuler(new THREE.Euler(0,seed*.01,0));tempPosition.set(x,height/2,z);tempScale.set(1,height,1);tempMatrix.compose(tempPosition,tempQuaternion,tempScale);stems.setMatrixAt(index,tempMatrix);tempPosition.set(x,height+.13,z);tempScale.setScalar(.8+(seed%4)*.09);tempMatrix.compose(tempPosition,tempQuaternion,tempScale);blooms.setMatrixAt(index,tempMatrix);blooms.setColorAt(index,color.set(['#d1b76c','#86b88a','#b08bc0','#d38f82'][seed%4]));const parent=plant.parentId&&plants.find(entry=>entry.id===plant.parentId);if(parent)branches.push(parent.position[0],.18,parent.position[2],x,.18,z);});stems.instanceMatrix.needsUpdate=blooms.instanceMatrix.needsUpdate=true;if(blooms.instanceColor)blooms.instanceColor.needsUpdate=true;stems.userData.records=plants;blooms.userData.records=plants;this.plantGroup.add(stems,blooms);if(branches.length){const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(branches,3));this.plantGroup.add(new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:'#647854',transparent:true,opacity:.55})));}}
  syncMonster(){this.islandEnemies.cityDamage=this.world?.cityDamage||{};this.islandEnemies.sync(this.world?.monster,this.world?.monsters||[],this.world?.paperRigs);this.monster=this.islandEnemies.current;}
  update(dt,time,camera,playerRoots=new Map(),viewerRoot=null,vitalFor=null,animationDt=dt,mediaSuspended=false,combatPriority=false){
    this.presentation.beforeAnimation();const frameNow=performance.now(),wallNow=Date.now();for(const root of playerRoots.values())if(!root.userData.ambientOffscreen||root.userData.hitColors?.size)updateHitFlash(root,frameNow);
    this.clock=time;if(this.bossRewardGlow)this.bossRewardGlow.material.uniforms.time.value=time;this.displayPlatforms?.update(time);this.scene.userData.moonlitSky?.update(camera,time);this.grass?.update(time,playerRoots);this.outerCity?.syncDamage(this.world?.cityDamage||EMPTY_CITY_DAMAGE,this.world?.revision??-1);this.outerCity?.update(time,dt,camera,mediaSuspended,this.largeArtworkUploads?.scenePressure(),combatPriority);for(const mixer of this.mixers){if(mixer.templeAmbientRoot&&!mixer.templeAmbientRoot.visible)continue;if(mixer.templeCollectorRoot&&!mixer.templeCollectorRoot.visible){mixer.templeDeferredDt=(mixer.templeDeferredDt||0)+animationDt;continue;}const deferred=mixer.templeDeferredDt||0;if(deferred)mixer.templeDeferredDt=0;mixer.update(animationDt+deferred);
      // Three computes the conservative sphere lazily after world matrices
      // reflect this pose. Equipment and name sprites keep their own bounds.
      if(mixer.templeSkins)for(const mesh of mixer.templeSkins)mesh.boundingSphere=null;
    }if(this.dust){this.dust.rotation.y=time*.004;const positions=this.dust.geometry.attributes.position.array;for(let i=1;i<positions.length;i+=3){positions[i]+=dt*.025;if(positions[i]>22)positions[i]=0;}this.dust.geometry.attributes.position.needsUpdate=true;}if(this.water)this.water.material.opacity=.72+Math.sin(time*1.4)*.05;
    if(this.coinMesh&&this.world)this.updatePlatformCoins(dt,time);
    for(const mesh of this.heartDrops.values()){
      const seed=mesh.userData.seed;mesh.position.y=mesh.userData.baseY+.32*Math.sin(time*2.1+seed);
      mesh.rotation.set(.09*Math.sin(time*.9+seed),time*1.55+seed,.10*Math.sin(time*1.1+seed));
     }
     for(const mesh of this.dropMeshes){const shape=mesh.userData.dropShape;mesh.userData.records.forEach((drop,i)=>setDropMatrix(mesh,drop,i,shape,time,this.pickupPreviews.has('pickup-drop',drop.id)));mesh.instanceMatrix.needsUpdate=true;}
    for(let i=this.dropCoinFlights.length-1;i>=0;i--){
     const fly=this.dropCoinFlights[i];fly.age+=dt;
     const t=Math.min(1,fly.age/.8),ease=1-(1-t)*(1-t);
     fly.mesh.position.y=fly.startY+5*ease;
     fly.mesh.rotation.set(0,fly.spin+fly.age*13,fly.age*2.5);
     fly.mesh.scale.copy(fly.scale).multiplyScalar((1-t)**1.25);
     if(t>=1){fly.mesh.removeFromParent();fly.dispose();this.dropCoinFlights.splice(i,1);}
    }
    for(const id of this.world?.removedArtworkIds||[]){const gone=this.artworks.get(id);if(gone)gone.visible=false;}
    for(const p of this.artworkRenderDefinitions()){const root=this.artworks.get(p.id),state=this.world?.artworks?.[p.id];if(!root||!state||root.userData.editing)continue;const layout=this.world?.artworkLayout?.[p.id]||this.defaultLayout[p.id]||this.fallbackArtworkLayout(p);root.userData.titleOverride=layout.title;root.userData.authorOverride=layout.author;const d=root.userData,prior=d.frameAppearanceInputs;if(!prior||prior.appearance!==layout.appearance||prior.preview!==d.previewAppearance||prior.title!==layout.title||prior.author!==layout.author||prior.record!==d.record||prior.recordTitle!==d.record?.title||prior.draft!==d.editTitleDraft||prior.applied!==d.appearanceSignature||prior.plate!==d.titlePlateSignature){applyArtworkAppearance(root,layout.appearance);d.frameAppearanceInputs={appearance:layout.appearance,preview:d.previewAppearance,title:layout.title,author:layout.author,record:d.record,recordTitle:d.record?.title,draft:d.editTitleDraft,applied:d.appearanceSignature,plate:d.titlePlateSignature};}const now=wallNow,localFlight=this.localArtworkFlights.get(p.id),visual=localFlight||state.throwEvent?artworkRenderFlight(state,localFlight,now):STATIC_ARTWORK_FLIGHT;if(localFlight&&!visual.local)this.localArtworkFlights.delete(p.id);if(visual.waiting){root.visible=false;continue;}const holder=state.holder&&playerRoots.get(state.holder);if(holder&&!visual.local){root.visible=true;root.position.copy(holder.position);root.position.y+=1.6;root.rotation.set(0,holder.rotation.y+Math.PI,Math.sin(time*2)*.05);root.scale.fromArray(layout.scale).multiplyScalar(.48);continue;}if(root.scale.x!==layout.scale[0]||root.scale.y!==layout.scale[1]||root.scale.z!==layout.scale[2])root.scale.fromArray(layout.scale);const flight=visual.event;if(flight&&root.userData.flightId!==flight.id){root.userData.flightId=flight.id;root.userData.flightLanding=artworkLanding(flight,(x,z,y)=>this.groundHeight(x,z,y));}if(flight&&now-flight.time<root.userData.flightLanding.time*1000){const age=Math.max(0,(now-flight.time)/1000);root.visible=true;root.position.fromArray(artworkPosition(flight,age));root.rotation.set(...layout.rotation);continue;}const available=wallNow>=(state.availableAt||0);root.visible=available;if(available){root.position.set(layout.position[0],layout.position[1]+Math.sin(time*.72+p.index)*(this.artFloat??.17),layout.position[2]);if(root.rotation.x!==layout.rotation[0]||root.rotation.y!==layout.rotation[1]||root.rotation.z!==layout.rotation[2]||(layout.rotation[3]!==undefined&&root.rotation.order!==layout.rotation[3]))root.rotation.set(...layout.rotation);}}
    // Use the physical local avatar as the distance origin, NOT the zoomable
    // camera. Held / airborne artworks still use their current world position.
    // No textures are regenerated and no shared player styling is changed.
    // Stop outgoing decoders before starting incoming ones. This ordering
    // prevents an abrupt teleport from briefly running both regions at once.
    const starts=this.pendingArtworkVideoStarts??=[];starts.length=0;
    for(const root of this.artworks.values()){
     if(root.userData.titlePlate)updateArtworkTitleVisibility(root,viewerRoot?.position);
     const video=artworkVideoOwners.get(root);if(!video||mediaSuspended)continue;
     const audioSettings=this.world?.audioSettings?.artworkVideo;
     const audioNow=performance.now(),radius=audioSettings?.distance??20;
     const enabled=root.userData.record?.audioEnabled===true;
     // Reuse existing traversal; silent uploads never compute audio distance.
     if(enabled&&root.visible&&!document.hidden&&viewerRoot){
      const volume=audioSettings?.volumes?.[root.userData.platformId]??1;
      if(audioNow>=(video.nextAudioAt||0)||video.audioRadius!==radius||video.audioVolume!==volume){
       video.nextAudioAt=audioNow+100;
       const state=this.world?.artworks?.[root.userData.platformId],pos=root.position;
       // Ordinary artwork bobbing is decorative, not audible movement.
       // Held, thrown and edited works use the real current coordinates.
       const fixed=!state?.holder&&!state?.throwEvent&&!root.userData.editing&&!this.localArtworkFlights.has(root.userData.platformId);
       const y=fixed?(this.world?.artworkLayout?.[root.userData.platformId]?.position?.[1]??root.userData.base?.[1]??pos.y):pos.y;
       const gain=sampleArtworkVideoAudio(video,viewerRoot.position,pos.x,y,pos.z,radius,volume);
       video.audible=setArtworkVideoAudio(video,gain,this.gameAudio);
      }
     }else if(video.audioGain||video.audible){setArtworkVideoAudio(video,0,this.gameAudio);video.audible=false;video.nextAudioAt=0;}
     const wanted=root.visible&&!document.hidden&&(camera.position.distanceToSquared(root.position)<900||video.audible);
     if(wanted){if(!video.wanted||video.video.paused)starts.push(video);}
     else setArtworkVideoPlaying(video,false,audioNow);
    }
    const startNow=performance.now();for(const video of starts)setArtworkVideoPlaying(video,true,startNow);starts.length=0;
    if(this.monster?.visible&&this.world?.monster?.position){
      const before=this.monster.position.clone();
      // Durable Object snapshots arrive much slower than the render loop.
      // Sample the server-authored flight analytically every frame so all
      // three decreasing rebounds remain visible instead of being skipped.
      const flight=this.world.monster.panBlastFlight;
      const position=flight?samplePanBlastPosition(flight,Date.now()).position:this.world.monster.position;
      if(flight)this.monster.position.fromArray(position);
      else{
       tempPosition.fromArray(position);
       // Main boss position is also smoothed by arena-view, so use the
       // same physical building constraint as its island-enemies replicas.
       const proposed=this.monster.position.clone().lerp(tempPosition,1-Math.exp(-dt*8));
       if(!cityBlocked(proposed.x,proposed.z,proposed.y,this.world?.cityDamage||{},.58))
        this.monster.position.copy(proposed);
      }
      const change=this.monster.position.clone().sub(before);
      let near=null,nearestDistance=18*18;for(const actor of playerRoots.values()){const distance=actor.position.distanceToSquared(this.monster.position);if(distance<nearestDistance){nearestDistance=distance;near=actor;}}
      if(near)this.monster.rotation.y=Math.atan2(near.position.x-this.monster.position.x,near.position.z-this.monster.position.z);
      else if(change.lengthSq()>.00005)this.monster.rotation.y=Math.atan2(change.x,change.z);
     }
    for(let burstIndex=this.debrisBursts.length-1;burstIndex>=0;burstIndex--){const burst=this.debrisBursts[burstIndex];burst.userData.age+=dt;burst.userData.pieces.forEach((piece,index)=>{piece.velocity.y-=12*dt;piece.position.addScaledVector(piece.velocity,dt);if(piece.position.y<.12){piece.position.y=.12;piece.velocity.y*=-.28;piece.velocity.x*=.72;piece.velocity.z*=.72;}tempPosition.copy(piece.position);tempQuaternion.setFromEuler(tempEuler.set(piece.spin.x*burst.userData.age,piece.spin.y*burst.userData.age,piece.spin.z*burst.userData.age));tempScale.setScalar(Math.max(.05,1-burst.userData.age/2.6));tempMatrix.compose(tempPosition,tempQuaternion,tempScale);burst.setMatrixAt(index,tempMatrix);});burst.instanceMatrix.needsUpdate=true;burst.material.opacity=Math.max(0,1-burst.userData.age/2.6);if(burst.userData.age>=2.6){burst.removeFromParent();burst.dispose();burst.geometry.dispose();burst.material.dispose();this.debrisBursts.splice(burstIndex,1);}}
    for(let i=this.collapsingShells.length-1;i>=0;i--){
      const shell=this.collapsingShells[i],age=shell.userData.age+=dt,t=Math.min(1,age/1.6);
      const ease=t*t*(3-2*t);
      shell.rotation.z=shell.userData.direction*ease*.85;
      shell.rotation.x=ease*.18;
      shell.position.y-=dt*2.2*ease;
      shell.scale.set(1-.18*ease,Math.max(.04,1-.92*ease),1-.18*ease);
      shell.traverse(part=>{if(part.isMesh&&part.material)part.material.opacity=Math.max(0,1-t*t);});
      if(t>=1){disposeVisual(shell);this.collapsingShells.splice(i,1);}
    }
    this.animateStructureHits();
    this.islandEnemies.update(dt,Date.now(),this.renderer.domElement.height,camera,vitalFor);
    const plants=this.world?.plants||EMPTY_PLANTS;
    if(this.insectPlantSource!==plants){this.insectPlantSource=plants;this.insects?.sync(plants);}
    this.insects?.update(time);
    // Monster bodies spin independent of the normal AI-facing direction.
     const spinNow=Date.now();
     for(const [mob,root] of [[this.world?.monster,this.monster],...
       (this.islandEnemies.extraLive||[]).map(e=>[e.state,e.root])]){
      const spin=mob?.vortexSpin;
      if(root&&spin&&spinNow<spin.time+2000)
       root.rotation.y=(spinNow-spin.time)/2000*Math.PI*4;
     }
     this.presentation.update(dt,time,camera,this.world,animationDt);this.adventure.update(dt,time,playerRoots,camera);if(time-this.lastLightUpdate>.35){this.lastLightUpdate=time;this.updateArtLights(camera);}
  }
  fallbackArtworkLayout(p){const cache=this.fallbackArtworkLayouts??=new WeakMap();let layout=cache.get(p);if(!layout){layout={position:p.artPosition,rotation:[0,p.artYaw,0],scale:[1,1,1]};cache.set(p,layout);}return layout;}
  updateArtLights(camera){const visible=this.artLightRoots??=[],distances=this.artLightDistances??=[];visible.length=0;distances.length=0;const count=this.lightPool.length;for(const root of this.artworks.values()){if(!root.visible)continue;const d=root.position.distanceToSquared(camera.position);let i=distances.length;while(i>0&&d<distances[i-1])i--;if(i>=count)continue;visible.splice(i,0,root);distances.splice(i,0,d);if(visible.length>count){visible.pop();distances.pop();}}this.lightPool.forEach((light,i)=>{const art=visible[i];light.intensity=art?(i?18:24):0;if(art){light.position.copy(art.position);light.position.y+=2;light.position.z+=2.5;light.color.set(i%2?'#d6dfff':'#ffe1b8');}});}
  retireUnusedBuildTextures(manager){return retireUnusedBuildTextures([this.structureGroup,...this.collapsingShells],manager);}
  buildTextureCount(){return buildTextureCount();}
  updatePlatformCoins(dt,time){
   const matrices=this.platformCoinMatrices??=PLATFORMS.map(()=>new THREE.Matrix4());
   const active=this.platformCoinActive??=new Uint8Array(PLATFORMS.length);
   for(let i=0;i<PLATFORMS.length;i++){
    const p=PLATFORMS[i],fly=this.coinFlights?.get(p.id);
    const available=this.world.coins?.[p.id]?.available&&!this.pickupPreviews.has('pickup-coin',p.id);
    if(fly)fly.age+=dt;
    const t=fly?fly.age/.8:1;
    if(fly&&t>=1)this.coinFlights.delete(p.id);
    const scale=fly?1.6*Math.max(0,1-t):available?1.6:0;
    active[i]=scale>0;
    if(!active[i])continue;
    tempPosition.fromArray(p.coinPosition);
    tempPosition.y=fly?fly.y+Math.min(1,t)*5:tempPosition.y+Math.sin(time*1.8+i)*.4;
    tempQuaternion.setFromEuler(tempEuler.set(0,time*(fly?6:2)+i,0));
    matrices[i].compose(tempPosition,tempQuaternion,tempScale.setScalar(scale));
   }
  }
  prepareCoinVisibility(frustum){
   const mesh=this.coinMesh,matrices=this.platformCoinMatrices;
   if(!mesh||!matrices)return;
   const geometry=mesh.geometry;
   if(!geometry.boundingSphere)geometry.computeBoundingSphere();
   const sphere=this.platformCoinSphere??=new THREE.Sphere();
   let count=0;
   for(let i=0;i<matrices.length;i++){
    if(!this.platformCoinActive[i])continue;
    const matrix=matrices[i];
    if(!frustum.intersectsSphere(sphere.copy(geometry.boundingSphere).applyMatrix4(matrix)))continue;
    mesh.setMatrixAt(count++,matrix);
   }
   mesh.count=count;
   if(count)markMergedUpdateRange(mesh.instanceMatrix,0,count*16);
  }
  async warmArtworkTextures(roots=this.artworks.values()){
   const uploaded=new Set();
   for(const root of roots){
    const image=artworkImageResidency.get(root),texture=image?.texture;
    if(!texture||uploaded.has(texture))continue;
    // Decoding an image does not upload it to WebGL. Do this during loading
    // so a first turn does not synchronously upload several full-size maps.
    await new Promise(resolve=>setTimeout(resolve,0));
    const pause=waitForEntryForeground();if(pause)await pause;
    if(this.renderer.getContext().isContextLost())break;
    if(image.lod){if(await this.largeArtworkUploads.restoreLODProxy(image))uploaded.add(texture);continue;}
    if(image.dormant){if(!largeArtworkMember(image))wakeOriginalArtworkImage(image);image.dormant=false;image.farSince=null;}if(largeArtworkMember(image)){if(!await this.largeArtworkUploads.upload(image))continue;this.largeArtworkUploads.releaseConfirmed(image);}else this.renderer.initTexture(texture);
    // Complete the native upload before staging the next full-size image on WebKit.
    if(useStablePaintPixels()&&!largeArtworkMember(image)&&!await awaitNativeWarmGpu(this.renderer))continue;
    uploaded.add(texture);
   }
   return uploaded.size;
  }
  prepareRoomArtworks(){
   for(const [id,root] of this.artworks){
    const layout=this.world?.artworkLayout?.[id]||this.defaultLayout[id];
    if(layout){root.userData.titleOverride=layout.title;root.userData.authorOverride=layout.author;}
    applyArtworkAppearance(root,layout?.appearance);
   }
   this.displayPlatforms?.sync();
  }
  setGalleryRecoveryHold(value){
   const hold=!!value;if(this.galleryRecoveryHold===hold)return;
   this.galleryRecoveryHold=hold;
   // Native recovery already owns the GPU. Leave active decodes and explicit
   // visible restores alone; only new background installs wait. The existing
   // first successful draw releases this gate, with one normal queue drain.
   if(!hold)this.nativeArtworkQueue?.drain();
  }
  updateGalleryAdmission(now,busy){
   const previous=this.deferColdGallery;this.deferColdGallery=busy;
   const q=this.nativeArtworkQueue;if(!q||q.active||!q.pending.length)return;
   if(previous!==busy||now>=(this.nextGalleryAdmissionAt||0)){this.nextGalleryAdmissionAt=now+100;q.drain();}
  }
  updateImageResidency(view,now,manager=null,{allowWantedPending=false}={}){
   let ready=true,buildReady=true,regionalCandidates=null;const pressure=this.largeArtworkUploads?.scenePressure()===true;const clipped=this.artworkClippedParts??=[];clipped.length=0;this.largeArtworkUploads?.beginGatePass();
   let rangeCulled=0,frustumCulled=0,visibleSurfaces=0;
   for(const root of this.artworks.values()){
    const classification=artworkRenderClass(root,view,this.artworkRenderDistance),inRange=!!(classification&ART_RANGE),surface=!!(classification&ART_SURFACE);
    if(root.visible){if(!inRange){clipped.push(root);rangeCulled++;}else if(!(classification&(ART_SURFACE|ART_LABEL))){clipped.push(root);frustumCulled++;}else if(surface)visibleSurfaces++;}
    updateArtworkTitleResidency(root,now,manager);
    if(pressure||root.userData.modelResidency)updateArtworkModelResidency(root,now,manager,!inRange,pressure);
    const gif=artworkGifOwners.get(root),d=root.userData,video=artworkVideoOwners.get(root);
    if(video){const p=d.depthParts,eligible=root.visible&&inRange&&!document.hidden&&p;const visible=eligible&&surface;updateArtworkVideoFrame(video,!!visible,manager);retireArtworkVideoScratch(video,now,manager,!visible&&(!eligible||artworkDepthFar(root,p,view,true)||pressure&&!d.editing&&!artworkDepthVisible(root,p,view.artworkGuardFrustum||view.frustum)),pressure?5000:15000);continue;}
    if(gif){
     const p=d.depthParts,eligible=root.visible&&inRange&&p,visible=eligible&&surface;
     const far=!visible&&!d.editing&&(!eligible||artworkDepthFar(root,p,view,true));
     if(needsArtworkResidencyPass(gif,far)){
      const actions=gif.residencyActions??={retire:()=>retireGif(gif),wake:()=>resumeGif(gif),live:()=>artworkGifOwners.get(root)===gif&&!root.userData.editing};
      updateResidency(gif,far,now,actions.retire,actions.wake,true,manager,'artworkGif',actions.live);
     }
     tickGif(gif,now,visible||!!d.editing);continue;
    }
    const image=artworkImageResidency.get(root);if(!image||root.userData.gpuCompressed)continue;
    const p=d.depthParts;
    if(image.lod){this.bindArtworkBudget(root,image,p);const u=this.largeArtworkUploads,q=this.nativeArtworkQueue??=new NativeArtworkLoadQueue();if(!u.updateLOD(image,q,surface)&&surface){for(const part of [p.front,p.back,p.side])if(part?.visible)clipped.push(part);}continue;}
    let far=false;
    if(!d.editing&&p){
     far=!inRange||artworkDepthFar(root,p,view);
    }
    if(largeArtworkMember(image)){
     this.bindArtworkBudget(root,image,p);
     const uploads=this.largeArtworkUploads,queue=this.nativeArtworkQueue??=new NativeArtworkLoadQueue();
     if(far&&inRange&&uploads.inRegion(image))far=false;
     uploads.observeCold(image,far,now,manager,queue,()=>artworkImageResidency.get(root)===image&&!root.userData.editing&&!uploads.inRegion(image)&&(!artworkWithinRange(root,this.artworkCamera.position,this.artworkRenderDistance)||artworkDepthFar(root,p,residencyView(this.artworkCamera,75))));
     if(!inRange)continue;
     // Choose the exact sampled mip chain before any world submission.
     // Never wake an original map when its retained native tail suffices.
     const needs=uploads.needsVisibility(image),hasTail=!!image.nativeMipTail?.confirmed;
     if(!needs&&!hasTail)continue;
     const depthClass=surface&&p?classifyArtworkDepth(root,p,view.frustum):0;
     const sphereVisible=depthClass!==0,visible=depthClass===2;
     // An empty projection must not block the world or cause an implicit
     // full texture upload. Suppress only these parts during the world draw;
     // restore authored visibility immediately afterwards.
     if(sphereVisible&&!visible){for(const part of [p.front,p.back,p.side])if(part?.visible)clipped.push(part);continue;}
     const mipChecked=!!(image.nativeMipMaterials&&visible);
     if(mipChecked&&uploads.useNativeMip(image))continue;
     // A retained tail already covers certified minification. Do not let an
     // offscreen prediction restore a full original merely because of yaw.
     if(image.nativeMipTail&&!visible){if(needs&&!image.restoreJob&&!queue.active&&!queue.waiting&&!queue.pending.length&&uploads.inRegion(image)&&!uploads.regionalTailCandidate(image))(regionalCandidates??=[]).push(image);continue;}
     if(needs&&root.visible&&p){
      const liveRank=image.liveRestoreRank;
      if(visible){if(!uploads.observe(image,true,queue,{liveRank,priority:2,mipChecked})){ready=false;uploads.recordGateMember(image);if(allowWantedPending)for(const part of [p.front,p.back,p.side])if(part?.visible)clipped.push(part);}}
      else if(!far&&view.artworkGuardFrustum&&artworkDepthVisible(root,p,view.artworkGuardFrustum))uploads.observe(image,true,queue,{liveRank,priority:1});
      else if(!image.restoreJob&&!queue.active&&!queue.waiting&&!queue.pending.length&&uploads.inRegion(image))(regionalCandidates??=[]).push(image);
      // A partial stable neighbourhood is admitted below, after all urgent
      // visible work has been observed. Never let speculation jump ahead.
     }
     continue;
    }
    if(needsArtworkResidencyPass(image,far)){
     const actions=image.residencyActions??={retire:()=>retireOriginalArtworkImage(image),wake:()=>wakeOriginalArtworkImage(image),live:()=>artworkImageResidency.get(root)===image&&!root.userData.editing};
     updateResidency(image,far,now,actions.retire,actions.wake,true,manager,'artwork',actions.live);
    }
   }
   globalThis.templeIphoneDiag?.rare('artwork-render-culling',rangeCulled,frustumCulled,visibleSurfaces,this.artworkRenderDistance);
   for(const root of this.buildPreview?.children||[]){const gif=artworkGifOwners.get(root);if(gif)tickGif(gif,now,true);const video=artworkVideoOwners.get(root);if(video){setArtworkVideoPlaying(video,!document.hidden,now);updateArtworkVideoFrame(video,!document.hidden,manager);}const image=artworkImageResidency.get(root);if(image?.lod){this.bindArtworkBudget(root,image,root.userData.depthParts);if(!this.largeArtworkUploads.updateLOD(image,this.nativeArtworkQueue??=new NativeArtworkLoadQueue()))ready=buildReady=false;}else if(largeArtworkMember(image)&&!this.largeArtworkUploads.observe(image,true,this.nativeArtworkQueue??=new NativeArtworkLoadQueue()))ready=buildReady=false;}
   const uploads=this.largeArtworkUploads,queue=this.nativeArtworkQueue;
   if(ready&&uploads&&queue)uploads.resumeDeferredTail(queue);
   if(ready&&regionalCandidates?.length&&uploads&&queue&&!queue.active&&!queue.waiting&&!queue.pending.length){
    const candidate=uploads.regionalCandidate(queue,regionalCandidates);if(candidate){uploads.observe(candidate,true,queue,{needed:()=>!candidate.removed&&uploads.inRegion(candidate),priority:1});globalThis.templeIphoneDiag?.rare('image-regional-partial-warm',candidate.texture.id,uploads.lastLimit);}
   }
   // Only an explicit Wanted camera may draw while unavailable native gallery
   // parts are clipped. The exact upload, admission rank and original pixels
   // remain unchanged; never unblock an unfinished build preview.
   return ready||(allowWantedPending&&buildReady);
  }
  withClippedArtworkDraws(render){
   const parts=this.artworkClippedParts;
   if(!parts?.length)return render();
   for(const part of parts)part.visible=false;
   try{return render();}finally{for(const part of parts)part.visible=true;parts.length=0;}
  }
  // Called only at an actual video decoder admission under the existing
  // pressure signal. Use the same playback radius; do not interrupt an
  // audible, currently playing or wanted source, and retain exact pixels.
  releaseInactiveArtworkVideoSources(){
   if(!this.artworkCamera)return 0;
   let released=0;
   for(const root of this.artworks.values()){
    const state=artworkVideoOwners.get(root);
    if(!state||state.disposed||state.wanted||state.audible||!state.video.paused)continue;
    if(!state.parked&&(!root.visible||!root.userData.record?.audioEnabled&&this.artworkCamera.position.distanceToSquared(root.position)>=900))parkArtworkVideo(state);
    if(releaseParkedArtworkVideoSource(state))released++;
   }
   if(released)globalThis.templeIphoneDiag?.mark('video-parked-source-released',released);
   return released;
  }
  retireIdleMediaScratch(now,manager){return retireVideoWorkerScratch(now,manager);}
  videoScratchDiagnostics(){return videoScratchDiagnostics();}
  originalImageDiagnostics(){return originalImageResidencyStats(this.artworks.values(),artworkImageResidency);}
  prepareArtworkNavigationMedia(camera,viewerRoot,view){
   const now=performance.now(),radius=this.world?.audioSettings?.artworkVideo?.distance??20;
   for(const root of this.artworks.values()){
    const video=artworkVideoOwners.get(root);if(!video)continue;
    video.nextAudioAt=0;
    // Do not restart a decoder which will still be needed at the destination.
    // The next ordinary update samples the exact audio gain before playback.
    const pos=root.position,listener=viewerRoot?.position;
    const audioPossible=!!(root.userData.record?.audioEnabled&&listener&&
     (listener.x-pos.x)**2+(listener.z-pos.z)**2<radius*radius);
    if(!root.visible||(!audioPossible&&camera.position.distanceToSquared(pos)>=900)){
     setArtworkVideoAudio(video,0,this.gameAudio);video.audible=false;
     setArtworkVideoPlaying(video,false,now);
    }
    if(video.copyVisible){
     const p=root.userData.depthParts,eligible=root.visible&&p;
     if(eligible){root.updateWorldMatrix(true,false);for(const part of [p.front,p.back,p.side])part.updateWorldMatrix(part.parent!==root,false);}
     const visible=eligible&&((p.front.visible&&view.frustum.intersectsObject(p.front))||(p.back.visible&&view.frustum.intersectsObject(p.back))||(p.side.visible&&view.frustum.intersectsObject(p.side)));
     if(!visible){
      updateArtworkVideoFrame(video,false);
      if(!audioPossible&&eligible&&farMesh(p.front,view,12,true)&&farMesh(p.back,view,12,true)&&farMesh(p.side,view,12,true))retireOutgoingArtworkVideoTexture(video);
     }
    }
   }
  }
  pauseArtworkVideos(){for(const roots of [this.artworks.values(),this.buildPreview?.children||[]])for(const root of roots){const video=artworkVideoOwners.get(root);if(video){setArtworkVideoAudio(video,0,this.gameAudio);video.audible=false;video.nextAudioAt=0;setArtworkVideoPlaying(video,false,performance.now());updateArtworkVideoFrame(video,false);}const gif=artworkGifOwners.get(root);if(gif)pauseGif(gif);}}
  iphoneVideoCounts(){let loaded=0,playing=0,visible=0,audible=0;for(const root of this.artworks.values()){const s=artworkVideoOwners.get(root);if(!s)continue;loaded++;if(!s.video.paused)playing++;if(s.copyVisible)visible++;if(s.audible)audible++;}return [loaded,playing,visible,audible];}
  artworkVideoDiagnostics(){return [...this.artworks.values()].flatMap(root=>{const s=artworkVideoOwners.get(root);return s?[{id:root.userData.platformId,title:root.userData.record?.title,width:s.width,height:s.height,route:s.route,parked:!!s.parked,readyState:s.video.readyState,pending:!!s.capture,playing:!s.video.paused,visible:s.copyVisible,copies:s.copies,copyFailures:s.copyFailures,maxCopyMs:Math.round(s.maxCopyMs*100)/100,audioLevel:s.audioLevel||0,audioDistanceSamples:s.audioDistanceSamples||0,audioError:s.audioError||null,error:s.error}]:[];});}
  artworkRenderDefinitions(){
   // Only custom artwork definitions and layout affect this render cache.
   // HP, combat, coin and other world revisions do not invalidate it.
   const custom=this.world?.customArtworks,layout=this.world?.artworkLayout,removed=this.world?.removedArtworkIds;
   if(this.artworkRenderCustom!==custom||this.artworkRenderRemoved!==removed||!this.artworkRenderList){
    this.artworkRenderRemoved=removed;
    this.artworkRenderCustom=custom;this.artworkRenderList=artworkDefinitions(this.world);
    this.artworkRenderRevision=(this.artworkRenderRevision||0)+1;
   }
   if(this.artworkRenderLayout!==layout){
    this.artworkRenderLayout=layout;this.artworkRenderRevision=(this.artworkRenderRevision||0)+1;
   }
   return this.artworkRenderList;
  }
  cacheArtworkPickupReach(layout){const reach=artworkPickupReach(layout);this.artworkPickupReaches.set(layout,reach);return reach;}
  nearest(position){
    if(!this.world)return null;
    const world=this.world,now=Date.now(),cached=this.nearestCache;
    if(cached&&cached.x===position[0]&&cached.y===position[1]&&cached.z===position[2]&&now<cached.until&&cached.artworks===world.artworks&&cached.coins===world.coins&&cached.layout===world.artworkLayout&&cached.custom===world.customArtworks&&cached.removed===world.removedArtworkIds&&cached.drops===world.groundDrops&&cached.structures===world.structures&&cached.plants===world.plants)return cached.result;
    let until=Infinity;
    const remember=result=>{this.nearestCache={x:position[0],y:position[1],z:position[2],until,artworks:world.artworks,coins:world.coins,layout:world.artworkLayout,custom:world.customArtworks,removed:world.removedArtworkIds,drops:world.groundDrops,structures:world.structures,plants:world.plants,result};return result;};
    let artwork=null,candidate=null;
    const consider=(type,id,distance)=>{if(distance<4.4&&(!candidate||distance<candidate.distance))candidate={type,id,distance};};
    const definitions=this.artworkRenderDefinitions();
    let index=this.nearestArtworkIndex;
    if(!index||index.definitions!==definitions||index.layout!==world.artworkLayout){
     const arts=[],coins=[];let radius=4.4;
     for(const p of definitions){
      const layout=world.artworkLayout?.[p.id],reach=layout?(this.artworkPickupReaches??=new WeakMap()).get(layout)||this.cacheArtworkPickupReach(layout):DEFAULT_PICKUP_REACH;
      arts.push({id:p.id,position:layout?.position||p.artPosition,reach});radius=Math.max(radius,reach.horizontal);
      if(p.coinPosition)coins.push({id:p.id,position:p.coinPosition});
     }
     index=this.nearestArtworkIndex={definitions,layout:world.artworkLayout,arts,coins,radius};
    }
    for(const row of nearbySnapshotRows(index.arts,position[0],position[2],index.radius)){
      const {id,position:artPosition,reach}=row,art=world.artworks?.[id];
      if(art&&!art.holder&&art.availableAt>now)until=Math.min(until,art.availableAt);
      // A large displayed work must remain reachable at its visible edge,
      // and decorative structures cannot mask an available artwork.
      if(art&&!art.holder&&now>=(art.availableAt||0)&&
         Math.abs((position[1]||0)-artPosition[1])<=reach.vertical){
        const distance=distance2d(position,artPosition);
        if(distance<=reach.horizontal&&(!artwork||distance<artwork.distance))artwork={type:'artwork',id,distance};
      }
    }
    if(artwork)return remember(artwork);
    for(const row of nearbySnapshotRows(index.coins,position[0],position[2],4.4))if(world.coins?.[row.id]?.available)consider('coin',row.id,distance2d(position,row.position));
    for(const drop of nearbySnapshotRows(this.world.groundDrops,position[0],position[2],4.4))consider('drop',drop.id,distance2d(position,drop.position));
    for(const structure of nearbySnapshotRows(this.world.structures,position[0],position[2],4.4))if(structure.kind!=='house')consider('structure',structure.id,distance2d(position,structure.position));
    for(const plant of nearbySnapshotRows(this.world.plants,position[0],position[2],4.4))consider('plant',plant.id,distance2d(position,plant.position));
    return remember(candidate);
  }
  groundHeight(x,z,y=0){
    // The preceding movement step already evaluated this exact support.
    // Reuse only identical coordinates and unchanged collision sources.
    const discs=this.displayPlatforms?.discs,damage=this.world?.cityDamage||this.outerCity?.damage||EMPTY_CITY_DAMAGE,paint=this.world?.spacePaint,structures=this.world?.structures,c=this.groundMemo;
    if(c&&c.x===x&&c.z===z&&c.y===y&&c.discs===discs&&c.damage===damage&&c.paint===paint&&c.structures===structures)return c.height;
    const platforms=this.displayPlatforms?.ground(x,z,y)||0;
    const city=cityGroundHeight(x,z,y,damage),height=Math.max(platforms,city,spacePaintFloor(paint,x,z,y),structures?.length?houseFloor(structures,x,z,y):0);
    const memo=this.groundMemo??={};memo.x=x;memo.z=z;memo.y=y;memo.discs=discs;memo.damage=damage;memo.paint=paint;memo.structures=structures;memo.height=height;return height;
  }
  spacePaintClip(from,to){return spacePaintMoveFraction(this.world?.spacePaint,from,to);}
  blocked(x,z,y=0,fromX,fromZ){return cityBlocked(x,z,y,this.world?.cityDamage||this.outerCity?.damage||EMPTY_CITY_DAMAGE)||localBuildBlocked(this.world?.structures,x,z,y,fromX,fromZ);}
}

function direction(name){return {east:[1,0],west:[-1,0],north:[0,-1],south:[0,1]}[name]||[1,0];}
function hashText(value){let hash=2166136261;for(const char of String(value)){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619);}return hash>>>0;}
function setDropMatrix(mesh,drop,index,shape,time,hidden=false){tempPosition.set(...drop.position);tempPosition.y+=(shape==='cash'?.85:.55)+Math.sin(time*2+index)*.12;if(shape==='cash')tempQuaternion.setFromEuler(tempEuler.set(.20+Math.sin(time*1.1+index)*.13,time*.7+index,.15));else tempQuaternion.setFromEuler(tempEuler.set(time*.25,time*.85+index,0));tempScale.setScalar(hidden?0:shape==='coin'?1.6:shape==='weapon'?.9:1);tempMatrix.compose(tempPosition,tempQuaternion,tempScale);mesh.setMatrixAt(index,tempMatrix);}
function previewMeshes(kind,material,stuff=true,seed){const mesh=(geometry,x=0,y=0,z=0)=>{const value=new THREE.Mesh(geometry,material.clone());value.position.set(x,y,z);return value;};if(kind==='art-bomb')return [mesh(new THREE.BoxGeometry(3,3,.16),0,1.5,0)];if(kind==='tree')return [mesh(new THREE.CylinderGeometry(.28,.42,3.2,7),0,1.6,0),mesh(new THREE.IcosahedronGeometry(1.4,1),0,3.7,0)];if(kind==='house')return stuff?[stuffBatch([{kind,id:'ghost',stuff:true,seed,position:[0,0,0]}],()=>0,material)]:[mesh(new THREE.BoxGeometry(4.8,3.4,3.8),0,1.7,0),mesh(new THREE.ConeGeometry(3.45,1.7,4),0,4.25,0)];const dimensions=originalBuildSizes[kind]||[2,2,2];return [mesh(kind==='cylinder'?new THREE.CylinderGeometry(dimensions[0]/2,dimensions[0]/2,dimensions[1],24):new THREE.BoxGeometry(...dimensions),0,dimensions[1]/2,0)];}
function disposeChildren(group){for(const child of [...group.children]){group.remove(child);disposeArtworkRoot(child);}}
function seededRandom(seed){let state=seed||1;return()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};}
function fitObject(object,height){const box=new THREE.Box3().setFromObject(object),size=box.getSize(new THREE.Vector3()),scale=height/Math.max(.001,size.y);object.scale.multiplyScalar(scale);box.setFromObject(object);const center=box.getCenter(new THREE.Vector3());object.position.x-=center.x;object.position.z-=center.z;object.position.y-=box.min.y;return object;}
function tintCharacter(model,color,admin,boundedSkins){
  const tint=new THREE.Color(color);model.traverse(node=>{if(!node.isMesh)return;node.frustumCulled=false;
    if(installIslandSkinBounds(node))boundedSkins.push(node);
    const sources=Array.isArray(node.material)?node.material:[node.material];const materials=sources.map(source=>{const material=source.clone();material.color?.set('#ffffff');material.envMapIntensity=.6;material.onBeforeCompile=shader=>{shader.uniforms.templeTint={value:tint};shader.fragmentShader='uniform vec3 templeTint;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        vec3 templeSource = diffuseColor.rgb;
        float templeCool = smoothstep(0.02, 0.12, min(templeSource.g, templeSource.b) - templeSource.r);
        templeCool *= smoothstep(0.2, 0.5, templeSource.b / max(templeSource.g, 0.0001));
        float templeShade = clamp(dot(templeSource, vec3(0.2126, 0.7152, 0.0722)) / 0.65, 0.58, 1.3);
        diffuseColor.rgb = mix(templeSource, templeTint * templeShade, templeCool);
      `);};material.customProgramCacheKey=()=>'temple-player-tint-v2';if(material.emissive){material.emissive.set(0);material.emissiveIntensity=0;}material.needsUpdate=true;return material;});node.material=Array.isArray(node.material)?materials:materials[0];});
}
function disposeNameSprite(sprite){const t=sprite.material.map,image=t?.image;t?.dispose();if(t?.isCanvasTexture&&image)image.width=image.height=0;else if(t?.isDataTexture&&image)image.data=null;sprite.material.dispose();}
function makeNameSprite(name,admin){const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;const context=canvas.getContext('2d');context.font='700 46px Arial, sans-serif';context.textAlign='center';context.textBaseline='middle';context.shadowColor='#000';context.shadowBlur=14;context.fillStyle=admin?'#f0cd65':'#f5eed8';context.fillText(String(name||'Pilgrim').slice(0,24),256,58);context.font='600 22px system-ui';context.fillStyle=admin?'#f0cd65':'#9cc9bd';context.fillText(admin?'GM':'',256,101);const texture=snapshotLabelTexture(THREE,canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.minFilter=THREE.LinearFilter;texture.generateMipmaps=false;const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));sprite.scale.set(2.5,.63,1);sprite.renderOrder=8;return sprite;}
import {updateHitFlash} from './hit-flash.js';
