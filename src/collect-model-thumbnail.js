import * as THREE from 'three';
import {modelPreviewTriangles,modelPreviewPixels} from './shared/collect-model-preview.js';
import {makeCollectThumbnail} from './collect-thumbnail.js';
// Reuse the uploader's already parsed model. Sample at most 2400 triangles.
export async function makeCollectModelThumbnail(root){
 if(!root)return null;
 try{
  root.updateMatrixWorld(true);
  const meshes=[],point=new THREE.Vector3();
  root.traverse(o=>{
   if(!o.isMesh||meshes.length>=200)return;
   const p=o.geometry?.attributes?.position,idx=o.geometry?.index;if(!p)return;
   const mat=Array.isArray(o.material)?o.material[0]:o.material;
   const color=mat?.color?[mat.color.r,mat.color.g,mat.color.b].map(x=>Math.max(.08,Math.pow(Math.max(0,x),1/2.2))):[.7,.7,.7];
   meshes.push({count:idx?.count||p.count,color,point:i=>{point.fromBufferAttribute(p,idx?idx.getX(i):i).applyMatrix4(o.matrixWorld);return [point.x,point.y,point.z];}});
  });
  const result=modelPreviewPixels(modelPreviewTriangles(meshes));if(!result)return null;
  const canvas=document.createElement('canvas');canvas.width=result.width;canvas.height=result.height;
  try{const ctx=canvas.getContext('2d');if(!ctx)return null;ctx.putImageData(new ImageData(result.pixels,result.width,result.height),0,0);return await makeCollectThumbnail(canvas);}finally{canvas.width=canvas.height=0;}
 }catch{return null;}
}
