import {DiscPaintView} from './disc-paint-view.js';
import * as THREE from 'three';
import {artworkDefinitions} from './shared/artwork-library.js';
import {TERRAIN_DEFAULTS} from './shared/terrain-style.js';


// One shared atlas, captured from the original V348 PBR surface and static
// world illumination. Bake at the loading stage, never in the frame loop.
// The canonical viewing direction fixes view-dependent highlights in the map.
const DISC_ATLAS_SIZE=512,DISC_TILE=256,DISC_GUTTER=8,DISC_RADIANCE=4,DISC_REFERENCE_RADIUS=5.4;
const discTiles=[[0,0],[1,0],[0,1]];
export function originalDiscMaterial(){
 return new THREE.MeshPhysicalMaterial({color:'#E84887',roughness:.25,metalness:.1,clearcoat:.8,iridescence:.6,emissive:'#E84887',emissiveIntensity:.06});
}
function discAtlasUv(part,u,v){
 const [x,y]=discTiles[part],inner=DISC_TILE-2*DISC_GUTTER;
 return [(x*DISC_TILE+DISC_GUTTER+u*inner)/DISC_ATLAS_SIZE,(y*DISC_TILE+DISC_GUTTER+v*inner)/DISC_ATLAS_SIZE];
}
// Keep every original vertex, normal, triangle and group. Only UVs change.
export function mapDiscAtlas(geometry){
 const uv=geometry.attributes.uv,indices=geometry.index;
 for(const group of geometry.groups){
  const visited=new Set();
  for(let i=group.start;i<group.start+group.count;i++){
   const j=indices.getX(i);if(visited.has(j))continue;visited.add(j);
   uv.setXY(j,...discAtlasUv(group.materialIndex,uv.getX(j),uv.getY(j)));
  }
 }
 uv.needsUpdate=true;return geometry;
}
// Rasterize the complete tiles, including the cap corners and seam gutters,
// so filtering never reads unpainted pixels on the actual cylinder.
export function discBakeSurface(){
 const positions=[],normals=[],uvs=[],indices=[],r=DISC_REFERENCE_RADIUS;
 for(let part=0;part<3;part++){
  const nx=part===0?96:32,ny=32,base=positions.length/3;
  const [tx,ty]=discTiles[part],inner=DISC_TILE-2*DISC_GUTTER;
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   const s=i/nx,t=j/ny,u=(s*DISC_TILE-DISC_GUTTER)/inner,v=(t*DISC_TILE-DISC_GUTTER)/inner;
   if(part===0){
    const theta=u*Math.PI*2,sin=Math.sin(theta),cos=Math.cos(theta),radius=r*(1.06-.06*v),slope=r*.06/.4,len=Math.hypot(1,slope);
    positions.push(radius*sin,.4*(v-.5),radius*cos);normals.push(sin/len,slope/len,cos/len);
   }else{
    const sign=part===1?1:-1,radius=r*(sign===1?1:1.06);
    positions.push((v-.5)*2*radius*sign,.2*sign,(u-.5)*2*radius);normals.push(0,sign,0);
   }
   uvs.push((tx+s)/2,(ty+t)/2);
  }
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
   const a=base+j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;indices.push(a,b,c,b,d,c);
  }
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
 geo.setAttribute('discBakeUv',new THREE.Float32BufferAttribute(uvs,2));
 geo.setIndex(indices);return geo;
}

// Keep the baked PBR luminance and directional detail, but grade the
// radiance into the authored hot-pink palette before the existing bright,
// partially desaturated VHS composite. All three faces retain their shading.
// No per-frame colour correction and no additional texture or shader.
export function gradeDiscAtlas(pixels){
 const decode=Float32Array.from({length:256},(_,i)=>{
  const s=i/255;return s<=.04045?s/12.92:Math.pow((s+.055)/1.055,2.4);
 });
 const encode=value=>{
  const v=Math.max(0,Math.min(1,value/DISC_RADIANCE));
  return Math.round(255*(v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055));
 };
 const luminance=i=>.2126*decode[pixels[i]]+.7152*decode[pixels[i+1]]+.0722*decode[pixels[i+2]];
 for(let part=0;part<discTiles.length;part++){
  const [x,y]=discTiles[part],ox=x*DISC_TILE,oy=y*DISC_TILE;
  let sum=0,count=0;
  for(let v=DISC_GUTTER;v<DISC_TILE-DISC_GUTTER;v+=2)for(let u=DISC_GUTTER;u<DISC_TILE-DISC_GUTTER;u+=2){
   sum+=luminance(((oy+v)*DISC_ATLAS_SIZE+ox+u)*4);count++;
  }
  const mean=Math.max(.0001,sum/count);
  // Top, bevel and underside differ in brightness, not in base hue.
  const face=[.89,1,.78][part];
  for(let v=0;v<DISC_TILE;v++)for(let u=0;u<DISC_TILE;u++){
   const i=((oy+v)*DISC_ATLAS_SIZE+ox+u)*4;
   const r=decode[pixels[i]],g=decode[pixels[i+1]],b=decode[pixels[i+2]];
   const lum=.2126*r+.7152*g+.0722*b;
   const shade=face*Math.max(.66,Math.min(1.38,Math.pow(Math.max(.01,lum/mean),.55)));
   // Bound residual reflection chroma so highlights cannot turn grey.
   const tint=Math.max(-.12,Math.min(.12,(b-r)/Math.max(.001,r+g+b)*.18));
   pixels[i]=encode(.57*shade);
   pixels[i+1]=encode(.018*shade);
   pixels[i+2]=encode(.16*shade*(1+tint));
  }
 }
 return pixels;
}

export function bakeDiscMaterial(renderer,scene,{gradePink=true}={}){
 const source=originalDiscMaterial();
 // Renderer-less callers (unit tests) and failed bakes retain V348's exact
 // material, not a flat colour or a visually degraded substitute.
 if(!renderer)return source;
 const stage=new THREE.Scene(),camera=new THREE.PerspectiveCamera(55,1,.1,100);
 camera.position.set(0,8,12);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
 stage.environment=scene.environment;stage.environmentIntensity=scene.environmentIntensity;
 if(scene.environmentRotation)stage.environmentRotation.copy(scene.environmentRotation);
 scene.traverse(light=>{
  if(!light.isAmbientLight&&!light.isHemisphereLight&&!light.isDirectionalLight)return;
  const copy=light.clone();light.getWorldPosition(copy.position);if(light.isDirectionalLight){light.target.getWorldPosition(copy.target.position);stage.add(copy.target);}stage.add(copy);
 });
 const surface=discBakeSurface(),mesh=new THREE.Mesh(surface,source);mesh.frustumCulled=false;stage.add(mesh);
 const target=new THREE.WebGLRenderTarget(DISC_ATLAS_SIZE,DISC_ATLAS_SIZE,{depthBuffer:false,stencilBuffer:false,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
 const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel(),autoClear=renderer.autoClear;
 const clearColor=renderer.getClearColor(new THREE.Color()),clearAlpha=renderer.getClearAlpha();
 let baked=null;
 try{
  source.toneMapped=false;source.depthTest=false;source.depthWrite=false;source.fog=false;
  source.onBeforeCompile=shader=>{
   shader.vertexShader='attribute vec2 discBakeUv;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n gl_Position=vec4(discBakeUv*2.0-1.0,0.0,1.0);');
   // Store scaled linear radiance in sRGB bytes, then reconstruct it before
   // the normal game tone mapping and VHS compositor.
   shader.fragmentShader=shader.fragmentShader.replace('#include <colorspace_fragment>',[
    'gl_FragColor.rgb *= 0.25;',
    'vec3 bakeRGB=max(gl_FragColor.rgb,vec3(0.0));',
    'gl_FragColor.rgb=mix(12.92*bakeRGB,1.055*pow(bakeRGB,vec3(1.0/2.4))-0.055,step(vec3(0.0031308),bakeRGB));'
   ].join('\n'));
  };
  source.customProgramCacheKey=()=> 'v350-disc-pbr-uv-bake';
  renderer.autoClear=true;renderer.setClearColor(0x000000,0);renderer.setRenderTarget(target);renderer.render(stage,camera);
  const pixels=new Uint8Array(DISC_ATLAS_SIZE*DISC_ATLAS_SIZE*4);
  renderer.readRenderTargetPixels(target,0,0,DISC_ATLAS_SIZE,DISC_ATLAS_SIZE,pixels);
  for(const [x,y] of discTiles){
   const at=((y*DISC_TILE+DISC_TILE/2)*DISC_ATLAS_SIZE+x*DISC_TILE+DISC_TILE/2)*4;
   if(pixels[at+3]!==255||pixels[at]+pixels[at+1]+pixels[at+2]===0)throw Error('Disc atlas did not render all three surfaces');
  }
  if(renderer.getContext().isContextLost())throw Error('Disc atlas context lost');
  if(gradePink)gradeDiscAtlas(pixels);
  const atlas=new THREE.DataTexture(pixels,DISC_ATLAS_SIZE,DISC_ATLAS_SIZE,THREE.RGBAFormat);
  atlas.name=gradePink?'V352 pink PBR disc radiance atlas':'V348 PBR disc radiance atlas';atlas.colorSpace=THREE.SRGBColorSpace;atlas.magFilter=THREE.LinearFilter;atlas.minFilter=THREE.LinearMipmapLinearFilter;atlas.generateMipmaps=true;atlas.needsUpdate=true;
  baked=new THREE.MeshBasicMaterial({map:atlas,color:new THREE.Color().setRGB(DISC_RADIANCE,DISC_RADIANCE,DISC_RADIANCE)});
 }catch(error){console.warn('Disc lighting bake unavailable; retaining original PBR material',error);}
 finally{
  renderer.setRenderTarget(previous,face,level);renderer.setClearColor(clearColor,clearAlpha);renderer.autoClear=autoClear;surface.dispose();target.dispose();source.dispose();
 }
 return baked||originalDiscMaterial();
}

// One material/program and one atlas for every live disc. Face selection
// uses the authored cylinder normals, before instance scaling or lighting.
// A disabled override leaves the original baked pixels exactly unchanged.
export function discFacePalette(material){
 const colors=['discSideColor','discTopColor','discBottomColor'];
 const uniforms={uDiscSide:{value:new THREE.Color()},uDiscTop:{value:new THREE.Color()},uDiscBottom:{value:new THREE.Color()},uDiscOverrides:{value:new THREE.Vector3()}};
 const baked=material.isMeshBasicMaterial===true&&!!material.map;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='varying float vDiscFace;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vDiscFace=normal.y>.9?1.:(normal.y<-.9?2.:0.);');
  shader.fragmentShader='varying float vDiscFace;\nuniform vec3 uDiscSide,uDiscTop,uDiscBottom,uDiscOverrides;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    float discOverride=vDiscFace<.5?uDiscOverrides.x:(vDiscFace<1.5?uDiscOverrides.y:uDiscOverrides.z);
    vec3 discTint=vDiscFace<.5?uDiscSide:(vDiscFace<1.5?uDiscTop:uDiscBottom);
    if(discOverride>.5){${baked?'diffuseColor.rgb=discTint*(diffuseColor.r/.57);':'diffuseColor.rgb=discTint;'}}
  `);
  if(!baked)shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n if(discOverride>.5)totalEmissiveRadiance=discTint*.06;');
 };
 material.customProgramCacheKey=()=>baked?'v358-disc-palette-baked':'v358-disc-palette-fallback';
 let previous='';
 return style=>{
  const values=colors.map(key=>style?.[key]||TERRAIN_DEFAULTS[key]),key=values.join('|');if(previous===key)return;previous=key;
  [uniforms.uDiscSide,uniforms.uDiscTop,uniforms.uDiscBottom].forEach((u,i)=>u.value.set(values[i]));
  uniforms.uDiscOverrides.value.set(...values.map((v,i)=>+(v.toLowerCase()!==TERRAIN_DEFAULTS[colors[i]])));
 };
}

// Only the thirteen original exhibition works use display decks and pedestals.
// Player uploads have no surrounding discs, staircases or cone bases.
export class DisplayPlatforms{
 constructor(arena){
  this.arena=arena;this.paint=new DiscPaintView(this);this.discs=[];this.cones=[];this.lastFloatAt=-Infinity;
  this.floatMatrix=new THREE.Matrix4();this.floatPosition=new THREE.Vector3();
  this.floatScale=new THREE.Vector3();this.floatQuaternion=new THREE.Quaternion();
  this.geometry=new THREE.CylinderGeometry(1,1.06,.4,48);
  this.coneGeometry=new THREE.ConeGeometry(1,1,3,1);
  this.highlight=new THREE.Mesh(new THREE.CylinderGeometry(1.015,1.07,.45,48),new THREE.MeshBasicMaterial({color:'#1676ff',transparent:true,opacity:.88,depthTest:true,depthWrite:false,toneMapped:false}));
  this.highlight.name='GM selected disc';this.highlight.visible=false;arena.scene.add(this.highlight);
  this.coneHighlight=new THREE.Mesh(this.coneGeometry,new THREE.MeshBasicMaterial({color:'#1676ff',transparent:true,opacity:.9,depthWrite:false,toneMapped:false}));
  this.coneHighlight.name='GM selected gray pedestal';this.coneHighlight.visible=false;arena.scene.add(this.coneHighlight);
  this.selectedKey=null;this.editPreview=null;this.placement=null;
  this.placementMesh=new THREE.Mesh(this.geometry,new THREE.MeshBasicMaterial({color:'#E84887',transparent:true,opacity:.72,depthWrite:false}));
  this.placementCone=new THREE.Mesh(this.coneGeometry,new THREE.MeshBasicMaterial({color:'#777d85',transparent:true,opacity:.72,depthWrite:false}));
  this.placementMesh.visible=this.placementCone.visible=false;
  arena.scene.add(this.placementMesh,this.placementCone);
  // Bake once; all live decks share the same texture and unlit program.
  this.material=bakeDiscMaterial(arena.renderer,arena.scene);
  if(this.material.isMeshBasicMaterial)mapDiscAtlas(this.geometry);
  this.setPalette=discFacePalette(this.material);this.setPalette(TERRAIN_DEFAULTS);
  this.coneMaterial=new THREE.MeshStandardMaterial({color:'#777d85',roughness:.89,metalness:.06,flatShading:true});
 }
 sync(){
  const a=this.arena,defs=artworkDefinitions(a.world);
  const signature=JSON.stringify([a.world?.artworkLayout||a.defaultLayout,a.world?.floatingPlatforms,defs.map(d=>d.id),a.artworks.size,a.world?.removedPlatformIds,a.world?.customPedestals,a.world?.platformOverrides,defs.map(d=>a.artworks.get(d.id)?.userData.previewPlatformRadius??null)]);
  if(signature===this.signature)return;this.signature=signature;
  const discs=[],cones=[],matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),scale=new THREE.Vector3();
  const customIds=new Set((a.world?.customArtworks||[]).map(d=>d.id)),removed=new Set(a.world?.removedPlatformIds||[]);
  const overrides=a.world?.platformOverrides||{};
  for(const d of defs){
   if(customIds.has(d.id))continue;
   const root=a.artworks.get(d.id);if(!root)continue;
   let box=root.userData.displayBounds;
   if(!box){
    root.updateMatrixWorld(true);
    const inverse=root.matrixWorld.clone().invert();box=new THREE.Box3();
    root.traverse(o=>{if(!o.geometry)return;o.geometry.computeBoundingBox();
     box.union(o.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld)));
    });
    root.userData.displayBounds=box;
   }
   const l=a.world?.artworkLayout?.[d.id]||a.defaultLayout[d.id]||{position:d.artPosition,rotation:[0,d.artYaw,0],scale:[1,1,1]};
   const transformed=box.clone().applyMatrix4(matrix.compose(new THREE.Vector3(),q.setFromEuler(new THREE.Euler(...l.rotation)),scale.fromArray(l.scale)));
   // Exhibition decks are world fixtures: moving the artwork does not relocate its floor.
   const top=Math.max(0,d.size[1]);
   // Radius is a standalone GM-editable property, never hard-locked to art scale.
   const automatic=Math.min(14,2*Math.max(2.4,Math.min(8,Math.max(transformed.max.x-transformed.min.x,transformed.max.z-transformed.min.z)*.54+.75)));
   const chosenRadius=root.userData.previewPlatformRadius??l.platformRadius;
   const radius=Number.isFinite(chosenRadius)?THREE.MathUtils.clamp(chosenRadius,1.5,14):automatic;
   const displayKey='display:'+d.id,displayOverride=overrides[displayKey];
   const deckTop=displayOverride?.position?.[1]??top;
   const deckRadius=displayOverride?.radius??radius;
   const position=[displayOverride?.position?.[0]??d.position[0],deckTop-.2,displayOverride?.position?.[2]??d.position[2]];
   if(!removed.has(displayKey))
    discs.push({position,radius:deckRadius,top:deckTop,artwork:d.id,display:true,key:displayKey,
     editPosition:[position[0],deckTop,position[2]]});
   const pedestalKey='pedestal:'+d.id,pedestalOverride=overrides[pedestalKey],coneHeight=pedestalOverride?.height??.62;
   const coneRadius=pedestalOverride?.radius??Math.min(.72,Math.max(.3,deckRadius*.13));
   const pedestalBase=pedestalOverride?.position||[position[0],deckTop+.015,position[2]];
   if(!removed.has(pedestalKey))cones.push({position:[pedestalBase[0],pedestalBase[1]+coneHeight*.5,pedestalBase[2]],radius:coneRadius,height:coneHeight,artwork:d.id,key:pedestalKey,
    editPosition:[...pedestalBase]});
   // Narrow jumpable access steps remain independent of artwork dimensions.
   // Ground-level art needs no stairs; elevated works now need roughly half as many.
   // Two access discs per formerly five-step route: roughly half as many
   // total pink discs while keeping stairs distributed across the ascent.
   const steps=top<=.25?0:Math.max(1,Math.round(Math.max(5,Math.ceil(top/1.7))/3));
   const angle=Math.atan2(position[2],position[0]);
   for(let i=0;i<steps;i++){
    const t=(i+1)/(steps+1),dist=radius+1.2+(1-t)*4;
    const turn=angle+(1-t)*Math.PI*1.6,x=position[0]+Math.cos(turn)*dist,z=position[2]+Math.sin(turn)*dist,stepTop=Math.max(.15,top*t);
    const key='stair:'+d.id+':'+i,override=overrides[key],rise=override?.position?.[1]??stepTop;
    const place=override?.position||[x,rise,z];
    if(!removed.has(key))discs.push({position:[place[0],rise-.2,place[2]],top:rise,
     radius:override?.radius??5.4,artwork:d.id,stair:true,key,editPosition:[...place]});
   }
  }
  for(const d of a.world?.floatingPlatforms||[])discs.push({position:[d.position[0],d.position[1]-.2,d.position[2]],top:d.position[1],radius:d.radius*2,id:d.id,key:'floating:'+d.id,editPosition:[...d.position]});
  for(const d of a.world?.customPedestals||[])cones.push({position:[d.position[0],d.position[1]+d.height*.5,d.position[2]],
    radius:d.radius,height:d.height,id:d.id,key:'pedestal:custom:'+d.id,editPosition:[...d.position]});
  for(const mesh of [this.mesh,this.pedestals]){mesh?.removeFromParent();mesh?.dispose();}
  const draw=(list,name,geometry,material)=>{
   if(!list.length)return null;
   const mesh=new THREE.InstancedMesh(geometry,material,list.length);mesh.name=name;
   list.forEach((d,i)=>{
    mesh.setMatrixAt(i,matrix.compose(new THREE.Vector3(...d.position),q.identity(),scale.set(d.radius,d.height||1,d.radius)));
   });
   mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();a.scene.add(mesh);return mesh;
  };
  this.mesh=draw(discs,'Original artwork platforms and access stairs',this.geometry,this.material);
  this.pedestals=draw(cones,'Gray triangular-cone artwork pedestals',this.coneGeometry,this.coneMaterial);
  // Precompute each deterministic drift phase once per world sync.
  const seedPhase=(key)=>{
   let hash=2166136261;
   for(const c of key){hash^=c.charCodeAt(0);hash=Math.imul(hash,16777619);}
   return (hash>>>0)/4294967296;
  };
  for(const d of [...discs,...cones])d.floatPhase=seedPhase(d.key);
  this.discs=discs;this.cones=cones;this.paint.sync(a.world?.discPaint);this.select(this.selectedKey);
  this.lastFloatAt=-Infinity;this.update(a.clock||0);
 }
 // Cosmetic motion only: physics uses the fixed deck surface to avoid
 // server/client reconciliation, jitter and fall-through on moving platforms.
 update(time=0){
  if((!this.mesh&&!this.pedestals)||!Number.isFinite(time)||time-this.lastFloatAt<.04)return;
  this.lastFloatAt=time;
  const drift=(d)=>{
   const phase=d.floatPhase;
   return [Math.sin(time*(.29+phase*.12)+phase*19)*.09,
    Math.sin(time*(.39+phase*.15)+phase*21)*.075,
    Math.cos(time*(.32+phase*.1)+phase*17)*.09];
  };
  const apply=(mesh,list)=>{
   if(!mesh)return;
   list.forEach((d,i)=>{
    const [dx,dy,dz]=drift(d);
    const edited=this.editPreview?.key===d.key?this.editPreview:null;
    this.floatPosition.set(d.position[0]+dx,d.position[1]+dy,d.position[2]+dz);
    this.floatScale.set(edited?0:d.radius,edited?0:(d.height||1),edited?0:d.radius);
    mesh.setMatrixAt(i,this.floatMatrix.compose(this.floatPosition,this.floatQuaternion,this.floatScale));if(mesh===this.mesh)this.paint.transform(d.key,this.floatPosition,d.radius,!edited);
    if(d.key===this.selectedKey){
      const visual=mesh===this.pedestals?this.coneHighlight:this.highlight;
      if(edited){
        const centerY=edited.position[1]+(mesh===this.pedestals?edited.height*.5:-.2);
        visual.position.set(edited.position[0],centerY,edited.position[2]);
        visual.scale.set(edited.radius,mesh===this.pedestals?edited.height:1,edited.radius);
      }else{
        visual.position.copy(this.floatPosition);
        visual.scale.set(d.radius,mesh===this.pedestals?d.height:1,d.radius);
      }
    }
   });
   mesh.instanceMatrix.needsUpdate=true;
  };
  apply(this.mesh,this.discs);apply(this.pedestals,this.cones);
 }
 select(key){
  const disc=this.discs.find(d=>d.key===key)||this.cones.find(d=>d.key===key);
  this.selectedKey=disc?.key||null;
  const cone=!!disc&&disc.key.startsWith('pedestal:');
  this.highlight.visible=!!disc&&!cone;
  this.coneHighlight.visible=!!disc&&cone;
  if(disc){
   const mesh=cone?this.coneHighlight:this.highlight;
   mesh.position.set(...disc.position);mesh.scale.set(disc.radius,cone?disc.height:1,disc.radius);
  }
  this.lastFloatAt=-Infinity;
  return disc||null;
 }
 pick(ray){
  const meshes=[this.mesh,this.pedestals].filter(Boolean);
  if(!meshes.length)return null;
  const hit=ray.intersectObjects(meshes,false).find(h=>Number.isInteger(h.instanceId));
  return hit?(hit.object===this.pedestals?this.cones:this.discs)[hit.instanceId]||null:null;
 }
 previewSelected(key,position,radius,height){
  this.editPreview={key,position:[...position],radius,height:height||.62};
  this.lastFloatAt=-Infinity;this.update(this.arena.clock||0);
 }
 clearPreview(){
  this.editPreview=null;this.lastFloatAt=-Infinity;this.update(this.arena.clock||0);
 }
 previewPlacement(kind,position,radius,height=.62){
  this.placement={kind,position:[...position],radius,height};
  const cone=kind==='pedestal',mesh=cone?this.placementCone:this.placementMesh;
  this.placementCone.visible=cone;this.placementMesh.visible=!cone;
  mesh.position.set(position[0],position[1]+(cone?height*.5:-.2),position[2]);
  mesh.scale.set(radius,cone?height:1,radius);
 }
 stopPlacement(){
  this.placement=null;this.placementMesh.visible=this.placementCone.visible=false;
 }

 ground(x,z,y){
  let h=0;
  // A disc only supports a foot at/above its top. The old half-metre
  // underside tolerance could latch falling players back onto an edge.
  for(const d of this.discs)if(y>=d.top-.06&&Math.hypot(x-d.position[0],z-d.position[2])<d.radius)h=Math.max(h,d.top);
  return h;
 }
}
