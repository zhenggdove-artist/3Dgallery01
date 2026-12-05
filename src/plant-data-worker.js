// Module workers do not inherit the page import map. Use the identical vendored Three revision.
import * as THREE from '../vendor/three/build/three.module.js';
const moduleURL=new URL('./reletter/plant-data.js',import.meta.url);
moduleURL.search=new URL(import.meta.url).search;
const generator=import(moduleURL.href).then(({createPlantDataGenerator})=>createPlantDataGenerator(THREE));
// Install the handler synchronously: browser module workers may dispatch the
// first message while the dynamic dependency is still resolving.
self.onmessage=async ({data:job})=>{
 try{
  const {preparePlantData}=await generator;
  const start=performance.now();
  const data=preparePlantData(job.seed);
  self.postMessage({serial:job.serial,data,buildMs:performance.now()-start},
   [data.position.buffer,data.normal.buffer,data.color.buffer,data.index.buffer]);
 }catch(error){self.postMessage({serial:job.serial,error:String(error?.message||error)});}
};
