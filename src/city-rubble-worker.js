// CPU only: the original deterministic geometry and lossless archive are
// prepared away from input/render. One piece at a time, transferred not copied.
import * as THREE from '../vendor/three/build/three.module.js';
const version=new URL(import.meta.url).search;
const ready=Promise.all([import('./city-rubble-piece.js'+version),import('./static-texture-archive.js'+version)]).then(([core,archive])=>({...core.cityRubbleFactory(THREE),packStaticPixels:archive.packStaticPixels}));
const material=new THREE.MeshStandardMaterial();
self.onmessage=async({data})=>{
 const started=performance.now();
 try{
  const {buildBrokenStructure,packStaticRubblePiece,packStaticPixels}=await ready;
  const {lot,index,description,archive}=data;
  const [,,,w,h,d,color]=description;
  const root=buildBrokenStructure(lot,index,w,h,d,color),packed=packStaticRubblePiece(root,material);
  if(!packed){self.postMessage({id:data.id,unsupported:true});return;}
  const g=packed.mesh.geometry,attrs={},transfer=[];
  for(const [name,a] of Object.entries(g.attributes)){
   const array=a.array;
   const stored=archive&&name!=='position'&&array.byteLength>=1024?packStaticPixels(new Uint8Array(array.buffer)):null;
   if(stored){attrs[name]={size:a.itemSize,archive:stored};for(const b of stored.blocks)transfer.push(b.buffer);}
   else{attrs[name]={size:a.itemSize,array};transfer.push(array.buffer);}
  }
  const indices=g.index.array;transfer.push(indices.buffer);
  self.postMessage({id:data.id,attrs,indices,sourceMeshes:packed.sourceMeshes,triangles:packed.triangles,oldBytes:packed.oldBytes,bytes:packed.bytes,ms:performance.now()-started},transfer);
 }catch{self.postMessage({id:data.id,unsupported:true});}
};
