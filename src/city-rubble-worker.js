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
  // Four immutable shader attributes share a single exact float buffer.
  // Keep positions/index separate for bounds and collision; no quantization
  // or vertex changes. Reduces GL buffer allocations/rebinds on each wake.
  const names=['normal','color','rubbleLocal','rubbleSurface'];
  const stride=names.reduce((n,name)=>n+g.attributes[name].itemSize,0),count=g.attributes.position.count;
  const interleavedArray=new Float32Array(count*stride);let offset=0;const layout={};
  for(const name of names){const a=g.attributes[name],size=a.itemSize;layout[name]={size,offset};for(let i=0;i<count;i++)for(let j=0;j<size;j++)interleavedArray[i*stride+offset+j]=a.array[i*size+j];offset+=size;}
  const stored=archive?packStaticPixels(new Uint8Array(interleavedArray.buffer)):null;
  let interleaved=null;
  if(!archive||stored){
   interleaved={stride,count,layout,...(stored?{archive:stored}:{array:interleavedArray})};
   if(stored)for(const b of stored.blocks)transfer.push(b.buffer);else transfer.push(interleavedArray.buffer);
  }else{
   // An unusually incompressible layout must not replace useful existing
   // per-attribute archives with a large raw retained backing.
   for(const name of names){const a=g.attributes[name],array=a.array,packed=array.byteLength>=1024?packStaticPixels(new Uint8Array(array.buffer)):null;
    if(packed){attrs[name]={size:a.itemSize,archive:packed};for(const b of packed.blocks)transfer.push(b.buffer);}
    else{attrs[name]={size:a.itemSize,array};transfer.push(array.buffer);}
   }
  }
  const position=g.attributes.position;attrs.position={size:position.itemSize,array:position.array};transfer.push(position.array.buffer);
  const indices=g.index.array;transfer.push(indices.buffer);
  self.postMessage({id:data.id,attrs,interleaved,indices,sourceMeshes:packed.sourceMeshes,triangles:packed.triangles,oldBytes:packed.oldBytes,bytes:packed.bytes,ms:performance.now()-started},transfer);
 }catch{self.postMessage({id:data.id,unsupported:true});}
};
