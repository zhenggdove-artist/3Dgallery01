import * as THREE from 'three';
import {farMesh,updateResidency} from './render-residency.js';
import {paintOwnerStrokes} from './paint-composite.js';
import {DecalPaintRaster} from './paint-texture-source.js';
const SIZE=512,DISC_PAINT_HEIGHT=.207;
export class DiscPaintView{
 constructor(platforms){this.platforms=platforms;this.slots=new Map();this.data={};this.signature='';}
 slot(key){let s=this.slots.get(key);if(s)return s;if(!this.platforms.discs.some(d=>d.key===key))return null;const raster=new DecalPaintRaster(THREE,SIZE),texture=raster.texture;const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.MeshBasicMaterial({map:texture,visible:false,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));mesh.rotation.x=-Math.PI/2;mesh.renderOrder=1;this.platforms.arena.scene.add(mesh);s={mesh,raster,strokes:this.data[key]||[],pending:[],preview:null};this.slots.set(key,s);const index=this.platforms.discs.findIndex(d=>d.key===key),disc=this.platforms.discs[index];if(this.platforms.mesh&&index>=0){const m=new THREE.Matrix4(),position=new THREE.Vector3();this.platforms.mesh.getMatrixAt(index,m);position.setFromMatrixPosition(m);this.transform(key,position,disc.radius);}return s;}
 draw(key,s,now=performance.now()){const d=this.platforms.discs.find(d=>d.key===key);if(!d)return;s.raster.invalidate();s.mesh.material.visible=s.raster.render(ctx=>{ctx.save();ctx.beginPath();ctx.arc(SIZE/2,SIZE/2,SIZE/2,0,Math.PI*2);ctx.clip();const seen=new Set(s.strokes.map(v=>v.clientId));paintOwnerStrokes(ctx,[...s.strokes,...s.pending.filter(v=>!seen.has(v.clientId)),...(s.preview?[s.preview]:[])],(ctx,stroke,mode)=>{ctx.save();const points=stroke.points;if(!points?.length){ctx.restore();return;}ctx.globalCompositeOperation=mode;ctx.strokeStyle=ctx.fillStyle=stroke.color;ctx.lineWidth=2*Math.max(.8,stroke.size*SIZE/(2*d.radius));ctx.lineCap=ctx.lineJoin='round';ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p[0]*SIZE,p[1]*SIZE):ctx.moveTo(p[0]*SIZE,p[1]*SIZE));if(points.length===1){ctx.beginPath();ctx.arc(points[0][0]*SIZE,points[0][1]*SIZE,ctx.lineWidth/2,0,Math.PI*2);ctx.fill();}else ctx.stroke();ctx.restore();});ctx.restore();},now);}
 preview(v){const s=this.slot(v.lotId);if(s){s.preview=v;this.draw(v.lotId,s);}}
 queuePreview(v){const s=this.slot(v.lotId);if(s){s.preview=null;s.pending.push(v);this.draw(v.lotId,s);}}
 ackPreview(v,server){const s=this.slot(v.lotId);if(s){if(!s.strokes.some(a=>a.id===server.id))s.strokes=[...s.strokes,server];s.pending=s.pending.filter(a=>a.clientId!==v.clientId);this.draw(v.lotId,s);}}
 rejectPreview(v){const s=this.slots.get(v.lotId);if(s){s.pending=s.pending.filter(a=>a.clientId!==v.clientId);this.draw(v.lotId,s);}}
 sync(data){this.data=data||{};for(const [key,strokes] of Object.entries(this.data)){if(!strokes.length)continue;const s=this.slot(key);if(s&&JSON.stringify(s.strokes)!==JSON.stringify(strokes)){s.strokes=strokes;s.raster.invalidate();}}for(const [key,s] of this.slots){if(!this.data[key]?.length&&s.strokes.length){s.strokes=[];if(s.pending.length||s.preview)s.raster.invalidate();}if(!this.platforms.discs.some(d=>d.key===key)||(!this.data[key]?.length&&!s.pending.length&&!s.preview)){s.mesh.removeFromParent();s.mesh.geometry.dispose();s.mesh.material.dispose();s.raster.release();this.slots.delete(key);}}}
 updateResidency(view,now,manager=null){
  for(const [key,s] of this.slots){
   const far=farMesh(s.mesh,view)&&!s.preview&&!s.pending.length;
   updateResidency(s.residency??={},far,now,()=>{s.raster.release();s.mesh.material.visible=false;s.mesh.geometry.dispose();},()=>{},s.raster.ready,manager,'discPaint',()=>s.mesh.parent!==null&&!s.preview&&!s.pending.length);
   if(!far&&s.raster.dirty&&now>=s.raster.retryAt)this.draw(key,s,now);
  }
 }
 transform(key,position,radius,visible=true){const s=this.slots.get(key);if(s){s.mesh.position.copy(position);s.mesh.position.y+=DISC_PAINT_HEIGHT;s.mesh.scale.set(radius,radius,1);s.mesh.visible=visible;}}
 pick(origin,direction){const platforms=this.platforms;if(!platforms.mesh)return null;const ray=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...direction),0,100);const hits=ray.intersectObject(platforms.mesh,false);for(const hit of hits){if(hit.face?.normal?.y<.9)continue;const disc=platforms.discs[hit.instanceId];if(!disc)continue;const m=new THREE.Matrix4();platforms.mesh.getMatrixAt(hit.instanceId,m);// The visible paint plane sits above the cylinder cap. Project onto it, not the cap.
 const center=new THREE.Vector3().setFromMatrixPosition(m),t=(center.y+DISC_PAINT_HEIGHT-origin[1])/direction[1];if(!Number.isFinite(t)||t<0)continue;const point=ray.ray.at(t,new THREE.Vector3()),p=point.clone().applyMatrix4(m.invert());if(Math.hypot(p.x,p.z)>1.001)continue;return {lotId:disc.key,wall:'top',u:Math.max(0,Math.min(1,(p.x+1)/2)),v:Math.max(0,Math.min(1,(p.z+1)/2)),distance:t,point};}return null;}
}
