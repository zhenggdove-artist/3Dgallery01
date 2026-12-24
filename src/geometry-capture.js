import {staticAttributeArchiveInfo,staticAttributeArchiveKey} from './static-texture-archive.js';
import {renderOwnerKind} from './shared-render-resources.js';
// Codes are fixed and contain no user data: 1 artwork, 2 effect,
// 3 wearable, 4 city, 5 grass, 6 enemy, 7 plant, 8 pickup,
// 9 other, 10 compositor. The renderer's own count is also reported.
export function geometryCategory(object){
 for(let o=object;o;o=o.parent){
  const kind=renderOwnerKind(o);
  if(kind==='artwork')return 1;
  if(kind==='effect'||kind==='shield')return 2;
  if(['head','outfit','wing','weapon'].includes(kind))return 3;
  if(kind==='pickup')return 8;
  const name=o.name||'';
  if(o.userData?.monsterId||/^(Giant Nangan enemy|Sixfold outer monster|GM test Art Master)/.test(name))return 6;
  if(o.userData?.growDur||/^(RELETTER message tree|Message plant)/.test(name))return 7;
  if(/^High-density ruined city/.test(name))return 4;
  if(/grass|meadow|wildflowers/i.test(name))return 5;
 }
 return 9;
}
function estimatedBytes(g){
 const seen=new Set();let total=0;
 const add=a=>{const archived=staticAttributeArchiveInfo(a);if(archived){const key=staticAttributeArchiveKey(a);if(!seen.has(key)){seen.add(key);total+=archived.rawBytes;}return;}const b=a?.array?.buffer||a?.data?.array?.buffer;if(b&&!seen.has(b)){seen.add(b);total+=b.byteLength;}};
 add(g.index);for(const a of Object.values(g.attributes||{}))add(a);
 return total;
}
export function installGeometryCapture(renderer,diag){
 if(!diag||typeof renderer.renderBufferDirect!=='function')return null;
 const records=new WeakMap(),seen=new WeakSet(),groups=Array.from({length:11},()=>({live:0,first:0,reused:0,disposed:0,bytes:0,dirty:false}));
 let epoch=0;
 const render=renderer.renderBufferDirect;
 renderer.renderBufferDirect=function(camera,scene,geometry,material,object,group){
  if(geometry?.isBufferGeometry){
   const previous=records.get(geometry);
   if(!previous||previous.epoch!==epoch){
    if(previous)geometry.removeEventListener('dispose',previous.release);
    const kind=geometryCategory(object),g=groups[kind],bytes=estimatedBytes(geometry),e=epoch;
    g.live++;g.bytes+=bytes;g.dirty=true;
    if(seen.has(geometry))g.reused++;else{seen.add(geometry);g.first++;}
    const release=()=>{geometry.removeEventListener('dispose',release);const r=records.get(geometry);if(r?.release!==release)return;records.delete(geometry);if(e===epoch){g.live--;g.bytes-=bytes;g.disposed++;g.dirty=true;}};
    records.set(geometry,{epoch,release});geometry.addEventListener('dispose',release);
   }
  }
  return render.call(this,camera,scene,geometry,material,object,group);
 };
 // Context restoration re-submits known geometry. No geometry reference is
 // retained by the tracker, and no geometry disposal is initiated here.
 return {reset(){epoch++;for(const g of groups){g.live=0;g.bytes=0;g.dirty=true;}},sample(){
  let live=0,bytes=0,first=0,reused=0,disposed=0;
  for(let i=1;i<groups.length;i++){const g=groups[i];live+=g.live;bytes+=g.bytes;first+=g.first;reused+=g.reused;disposed+=g.disposed;if(g.dirty){diag.mark('geometry-category',i,g.live,g.first,g.reused,g.disposed,g.bytes);g.dirty=false;}}
  diag.mark('geometry-accounting',renderer.info.memory.geometries,live,first,reused,disposed,bytes,epoch);
 }};
}
