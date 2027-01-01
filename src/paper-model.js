import * as T from 'three';
import {readGuardImage,useStablePaintPixels,snapshotLabelTexture,packColdLabelPixels,unpackColdLabelPixels} from './paint-texture-source.js';
import {registerRenderOwner,releaseWearable,acquireRootTexture,releaseRootTextures} from './shared-render-resources.js';

// The CPU copy only needs to be expanded during a WebGL upload or restoration.
export function retainAtlas(map,pixels,width,height){
 let data=new Uint8Array(pixels.buffer,pixels.byteOffset,pixels.byteLength);
 let packed=packColdLabelPixels(data);
 map.isDataTexture=true;map.flipY=false;
 globalThis.templeIphoneDiag?.mark('guard-atlas-bytes',data.byteLength,packed?.byteLength??data.byteLength);
 if(!packed)return {width,height,data};
 // Offscreen rigs may not upload for minutes. Once the lossless RLE is
 // certified by its encoder, retain only that backing until first upload.
 data=null;
 map.onUpdate=()=>{data=null;};
 return {width,height,
  get data(){if(!data&&packed)data=unpackColdLabelPixels(packed,width*height*4);return data;},
  set data(value){data=value;packed=null;map.onUpdate=null;}
 };
}
// Only the lower convex edge of each moving part can touch the floor.
// Extract once per shared atlas. All limb rotations stay below 90 degrees.
export function contactEdges(bytes,flipped){
 const edges=[];
 for(let tile=0;tile<8;tile++){
  const edge=[],ox=(tile%4)*256,oy=(tile>>2)*256;
  for(let x=0;x<256;x++){
   let y=255,at=4*((flipped?511-oy-y:oy+y)*1024+ox+x)+3;
   while(y>=0&&bytes[at]<7){y--;at+=flipped?4096:-4096;}
   if(y<0)continue;
   let n=edge.length;
   while(n>=4&&(edge[n-2]-edge[n-4])*(y-edge[n-1])>=(edge[n-1]-edge[n-3])*(x-edge[n-2]))n-=2;
   edge.length=n;edge.push(x,y);
  }
  edges.push(new Uint8Array(edge));
 }
 return edges;
}
function atlasPixels(map,image){
 if(typeof document==='undefined')return image;
 const apple=useStablePaintPixels();
 const canvas=document.createElement('canvas');
 canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
 try{
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)return image;
  if(apple)ctx.setTransform(1,0,0,-1,0,canvas.height);
  ctx.drawImage(image,0,0);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  if(!ctx.isContextLost?.()){
   canvas.width=canvas.height=0;
   map.contactEdges=contactEdges(pixels.data,apple);
   if(!map.contactEdges.some(e=>e.length))return null;
   if(apple)return retainAtlas(map,pixels.data,pixels.width,pixels.height);
  }
 }catch(error){console.warn('Using original atlas image',error.message);}
 finally{if(canvas.width)canvas.width=canvas.height=0;}
 return image;
}
function loadAtlas(url){
 const map=new T.Texture();
 const cancel=()=>{
  image.onload=image.onerror=null;
  image.removeAttribute?.('src');
  map.removeEventListener('dispose',cancel);
 };
 const image=readGuardImage(url,img=>{
  const source=atlasPixels(map,img);
  if(!source)return false;
  map.image=source;
  if(source!==img)img.removeAttribute('src');
  map.needsUpdate=true;
  return true;
 },ok=>{
  map.removeEventListener('dispose',cancel);
  if(!ok){map.userData.missing=true;console.warn('Guard image unavailable');}
 });
 map.addEventListener('dispose',cancel);
 return map;
}
// All moving parts occupy a single indexed mesh. UVs and indices are immutable.
export function createPaperModel(paper,height,load=loadAtlas){
 const root=registerRenderOwner(new T.Group(),'sharedGeometry'), pivot=new T.Group();
 const texture=acquireRootTexture(root,'paper:'+paper.media,()=>load((globalThis.TEMPLE_CONFIG?.backendUrl||'')+'/api/media/'+paper.media));
 texture.colorSpace=T.SRGBColorSpace;
 const material=new T.MeshBasicMaterial({map:texture,alphaTest:.025,side:T.DoubleSide});
 const geo=new T.BufferGeometry(), count=paper.quad?8:7,worm=paper.worm===true&&paper.quad;
 // A small subdivided mesh bends the authored segments together with a
 // continuous wave. Same single draw call; existing rigs retain 4 vertices.
 const steps=worm?2:1,row=steps+1,verts=row*row;
 const positions=new T.BufferAttribute(new Float32Array(count*verts*3),3).setUsage(T.DynamicDrawUsage);
 const uv=[],index=[],joints=paper.pivots.match(/../g).map(v=>parseInt(v,16));
 const bounds=paper.bounds?.match(/../g)?.map(v=>parseInt(v,16));
 const corners=[];
 for(let i=0;i<count;i++){
  const j=i*4,first=i*verts;
  for(let y=0;y<steps;y++)for(let x=0;x<steps;x++){const k=first+y*row+x;index.push(k,k+row,k+1,k+row,k+row+1,k+1);}
  for(let k=0;k<verts;k++){
   const x0=bounds?.[j]??0,y0=bounds?.[j+1]??0,x1=bounds?.[j+2]??255,y1=bounds?.[j+3]??255;
   const x=x0+(x1-x0)*(k%row)/steps,y=y0+(y1-y0)*Math.floor(k/row)/steps;
   corners.push(x-joints[2*i],y-joints[2*i+1]);
   uv.push(((i%4)*256+x+.5)/1024,1-((i>>2)*256+y+.5)/512);
  }
 }
 geo.setIndex(index);geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setAttribute('position',positions);
 geo.boundingSphere=new T.Sphere(new T.Vector3(0,height*.5,0),height*1.6);
 const mesh=new T.Mesh(geo,material),mouth=new T.Group();
 pivot.scale.set(paper.sx??1,paper.sy??1,paper.boss?1.5:1);
 pivot.add(mesh,mouth);root.add(pivot);
 Object.assign(root.userData,{paperMesh:mesh,pivot,bones:{Head:mouth},materials:[[material,material.color.clone()]]});
 const scale=height/256, biped=!paper.quad;
 // Stable depth layers for the billboard: left arm in front, right arm
 // behind torso. Keep the exact same atlas, mesh, indices and material.
 const armDepth=Math.max(.016,height*.008);
 const hipX=(joints[10]+joints[12])*.5,hipY=(joints[11]+joints[13])*.5;
 let base=0;
 if(bounds)for(let j=3;j<count*4;j+=4)base=Math.max(base,bounds[j]);
 if(!base)base=256;
 // Project the edited rig onto its head-to-tail axis. Canvas flip/rotation
 // thus preserves the direction of wave propagation. Precompute each vertex's
 // spatial phase so the animation uses two trig calls for the whole mesh.
 const wx=joints[14]-joints[2],wy=joints[15]-joints[3],span=Math.hypot(wx,wy);
 const axisX=span>1?wx/span:-1,axisY=span>1?wy/span:0,freq=Math.PI*2.5/Math.max(64,span);
 const waveDistance=(x,y)=>((x-joints[2])*axisX+(y-joints[3])*axisY)*freq;
 const phaseTable=worm?new Float32Array(count*verts*2):null;
 if(worm)for(let i=0;i<count;i++)for(let k=i*verts;k<(i+1)*verts;k++){
  const phase=waveDistance(joints[i*2]+corners[k*2],joints[i*2+1]+corners[k*2+1]);
  phaseTable[k*2]=Math.cos(phase);phaseTable[k*2+1]=Math.sin(phase);
 }
 let contactSource=null,contactPhases=null;
 root.paperPose=(state,now,camera)=>{
  if(camera)pivot.rotation.y=Math.atan2(camera.position.x-root.position.x,camera.position.z-root.position.z)-root.rotation.y;
  const walk=state.moving?Math.sin(now*.009):0;
  const age=now-(state.paperStrike??-Infinity);
  let punch=age>=0&&age<500?Math.sin(Math.PI*age/500):0,jump=0,bite=0;
  for(const s of state.skills||[]){
   const t=Math.min(1,Math.max(0,(now-s.start)/Math.max(1,s.end-s.start)));
   if(s.motion==='stomp'&&s.phase==='warning')jump=Math.sin(t*Math.PI);
   if(s.phase!=='active')continue;
   if(s.motion==='swipe')punch=Math.sin(t*Math.PI);
   if(s.motion==='swipe'||s.motion==='venom'||s.motion==='beam')bite=Math.sin(Math.min(1,(now-s.start)/480)*Math.PI);
  }
  const warning=state.paperAim?.end>now||state.skills?.some(s=>s.phase==='warning'&&s.end>now);
  if(warning)material.color.setRGB(1,.45+.25*Math.sin(now*.015),.26);
  else if(root.userData.warning)material.color.setRGB(1,1,1);
  root.userData.warning=warning;
  const lift=40*jump;
  let bottom=-Infinity;
  if(worm){
   const phase=now*.010,ps=Math.sin(phase),pc=Math.cos(phase),amp=state.moving?8:2.4,compress=amp*.32;
   if(texture.contactEdges!==contactSource){
    contactSource=texture.contactEdges;
    contactPhases=contactSource?.map(edge=>{
     const phases=new Float32Array(edge.length);
     for(let j=0;j<edge.length;j+=2){const v=waveDistance(edge[j],edge[j+1]);phases[j]=Math.cos(v);phases[j+1]=Math.sin(v);}
     return phases;
    })||null;
   }
   for(let i=0;i<count;i++){
    const edge=contactSource?.[i],ep=contactPhases?.[i];
    if(edge?.length)for(let j=0;j<edge.length;j+=2){
     const wave=amp*(ps*ep[j]-pc*ep[j+1]),contract=compress*(pc*ep[j]+ps*ep[j+1]);
     bottom=Math.max(bottom,edge[j+1]+wave+contract*axisY);
    }
    for(let k=i*verts;k<(i+1)*verts;k++){
     const x=joints[2*i]+corners[k*2],y=joints[2*i+1]+corners[k*2+1];
     const c=phaseTable[k*2],s=phaseTable[k*2+1];
     const wave=amp*(ps*c-pc*s),contract=compress*(pc*c+ps*s);
     positions.setXYZ(k,(x-128+contract*axisX)*scale,
      (256-y+lift-wave-contract*axisY)*scale,i*.004);
    }
   }
   // Staff effects remain anchored to the animated head joint.
   mouth.position.set((joints[2]-128+compress*pc*axisX)*scale,
    (256-joints[3]+lift-amp*ps-compress*pc*axisY)*scale,0);
   pivot.position.y=((bottom===-Infinity?base:bottom)-256)*scale*pivot.scale.y;
   positions.needsUpdate=true;return;
  }
  // Only bipeds get a pelvis-anchored upper-body pose. Rotate the actual
  // authored shoulder/head joints with the torso, rather than disconnecting
  // the atlas pieces. The old legs, quadrupeds and worms keep their motion.
  const counter=biped?(state.moving?Math.cos(now*.009):Math.sin(now*.004)):0;
  const lean=biped?.06*walk+.065*punch-.055*jump+.012*counter:0;
  const lc=biped?Math.cos(lean):1,ls=biped?Math.sin(lean):0;
  const headTurn=biped?-.6*lean+.025*counter:0;
  const hc=biped?Math.cos(headTurn):1,hs=biped?Math.sin(headTurn):0;
  mouth.position.set((joints[4]-128)*scale,(256-joints[5]+lift)*scale,0);
  for(let i=0;i<count;i++){
   const swing=i===3||i===6?1:-1;
   let a=i===2?.45*bite:i===7?.25*Math.sin(now*.006):
    i>=3?swing*(.25*walk+(i<5?.95*punch:.32*jump)):0;
   const px=joints[2*i],py=joints[2*i+1],jawOffset=i===2?5*bite:0;
   let x0=px,y0=py,z=i*.004;
   if(biped&&i<5){
    // The jaw follows the head hinge before both follow the torso.
    if(i===2){const dx=px-joints[2],dy=py-joints[3];x0=joints[2]+hc*dx-hs*dy;y0=joints[3]+hs*dx+hc*dy;}
    const dx=x0-hipX,dy=y0-hipY;
    x0=hipX+lc*dx-ls*dy;y0=hipY+ls*dx+lc*dy;
    a+=lean;
    if(i===1||i===2)a+=headTurn;
    if(i===3){a=Math.min(1.47,a+.075+.06*counter+.12*punch);z=armDepth;}
    if(i===4){a-=.035+.04*counter-.55*punch;z=-armDepth;}
    if(i===2)mouth.position.set((x0-128)*scale,(256-y0+lift-jawOffset)*scale,0);
   }
   const c=Math.cos(a),s=Math.sin(a);
   const edge=texture.contactEdges?.[i];
   if(edge?.length){
    const offset=y0+jawOffset;
    for(let j=0;j<edge.length;j+=2)
     bottom=Math.max(bottom,offset+s*(edge[j]-px)+c*(edge[j+1]-py));
   }
   for(let k=i*4;k<i*4+4;k++){
    const x=corners[k*2],y=corners[k*2+1];
    positions.setXYZ(k,(x0-128+c*x-s*y)*scale,
     (256-y0+lift-s*x-c*y-jawOffset)*scale,z);
   }
  }
  pivot.position.y=((bottom===-Infinity?base:bottom)-256)*scale*pivot.scale.y;
  positions.needsUpdate=true;
 };
 // Draw once per name/artist change. Reuse the existing health-bar mesh
 // (one draw call), keeping its original name position and pixel scale.
 let label,attemptedName,attemptedArtist;
 root.paperName=(bar,name,artistName='')=>{
  if(texture.userData.missing)name+=' · 圖檔讀取失敗';
  const artist=typeof artistName==='string'?artistName:'';
  if(!bar||!name||(attemptedName===name&&attemptedArtist===artist))return;
  attemptedName=name;attemptedArtist=artist;
  const credit=artist.trim();
  const c=document.createElement('canvas');c.width=256;c.height=credit?80:40;
  const ctx=c.getContext('2d');
  if(!ctx||ctx.isContextLost?.()){
   c.width=c.height=0;
   globalThis.templeIphoneDiag?.rare('guard-name-canvas-unavailable');
   return;
  }
  if(!label){
   label=new T.Mesh(bar.children[0].geometry,new T.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false}));
   bar.add(label);
  }
  // The top line stays centered at y=.38; the credit baseline is below
  // the health bar (whose lower edge is y=-.065). No author, no extra area.
  label.position.y=credit ? .08 : .38;label.scale.set(3.84,credit?1.2:.6,1);
  label.name=name;
  ctx.clearRect(0,0,c.width,c.height);ctx.font='bold 28px system-ui';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=5;
  ctx.strokeStyle='#151127';ctx.strokeText(name,128,20,248);
  ctx.fillStyle='#fff';ctx.fillText(name,128,20,248);
  if(credit){
   ctx.font='bold 18px system-ui';ctx.lineWidth=3;
   const by='by '+credit;
   ctx.strokeText(by,128,62,248);ctx.fillStyle='#fff';ctx.fillText(by,128,62,248);
  }
  const map=snapshotLabelTexture(T,c);map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=false;map.minFilter=T.LinearFilter;
  label.material.map?.dispose();label.material.map=map;
 };
 root.paperPose({},0);
 root.releasePaper=()=>releaseWearable(root,()=>{
  if(label){label.material.map?.dispose();label.material.dispose();}
  geo.dispose();material.dispose();releaseRootTextures(root);
 });
 return root;
}
