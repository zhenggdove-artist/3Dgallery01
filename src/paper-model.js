import * as T from 'three';
import {registerRenderOwner,releaseWearable,acquireRootTexture,releaseRootTextures} from './shared-render-resources.js';

// All moving parts occupy a single indexed mesh. UVs and indices are immutable.
export function createPaperModel(paper,height,load=url=>new T.TextureLoader().load(url)){
 const root=registerRenderOwner(new T.Group(),'sharedGeometry'), pivot=new T.Group();
 const texture=acquireRootTexture(root,'paper:'+paper.media,()=>load((globalThis.TEMPLE_CONFIG?.backendUrl||'')+'/api/media/'+paper.media));
 texture.colorSpace=T.SRGBColorSpace;
 const material=new T.MeshBasicMaterial({map:texture,alphaTest:.36,side:T.DoubleSide});
 const geo=new T.BufferGeometry(), count=paper.quad?8:7;
 const positions=new T.BufferAttribute(new Float32Array(count*12),3).setUsage(T.DynamicDrawUsage);
 const uv=[],index=[],joints=paper.pivots.match(/../g).map(v=>parseInt(v,16));
 const bounds=paper.bounds?.match(/../g)?.map(v=>parseInt(v,16));
 const corners=[];
 for(let i=0;i<count;i++){
  const j=i*4;
  index.push(j,j+2,j+1,j+2,j+3,j+1);
  for(let k=0;k<4;k++){
   const x=bounds?.[j+(k&1)*2]??((k&1)*255),y=bounds?.[j+1+(k&2)]??((k>>1)*255);
   corners.push(x-joints[2*i],y-joints[2*i+1]);
   uv.push(((i%4)*256+x+.5)/1024,1-((i>>2)*256+y+.5)/512);
  }
 }
 geo.setIndex(index);geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setAttribute('position',positions);
 geo.boundingSphere=new T.Sphere(new T.Vector3(0,height*.5,0),height*1.6);
 const mesh=new T.Mesh(geo,material),mouth=new T.Group();
 pivot.scale.set(paper.sx??1,paper.sy??1,1);
 pivot.add(mesh,mouth);root.add(pivot);
 Object.assign(root.userData,{paperMesh:mesh,pivot,bones:{Head:mouth},materials:[[material,material.color.clone()]]});
 const scale=height/256;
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
  const lift=40*jump+3*Math.abs(walk);
  mouth.position.set((joints[4]-128)*scale,(256-joints[5]+lift)*scale,0);
  for(let i=0;i<count;i++){
   const swing=i===3||i===6?1:-1;
   const a=i===2?.45*bite:i===7?.25*Math.sin(now*.006):
    i>=3?swing*(.25*walk+(i<5?.95*punch:.32*jump)):0;
   const c=Math.cos(a),s=Math.sin(a);
   for(let k=i*4;k<i*4+4;k++){
    const x=corners[k*2],y=corners[k*2+1];
    positions.setXYZ(k,(joints[i*2]-128+c*x-s*y)*scale,
     (256-joints[i*2+1]+lift-s*x-c*y-(i===2?5*bite:0))*scale,i*.004);
   }
  }
  positions.needsUpdate=true;
 };
 root.paperPose({},0);
 root.releasePaper=()=>releaseWearable(root,()=>{geo.dispose();material.dispose();releaseRootTextures(root);});
 return root;
}
