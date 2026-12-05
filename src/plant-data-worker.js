// Module workers do not inherit the page import map. Use the identical vendored Three revision.
import * as THREE from '../vendor/three/build/three.module.js';
const moduleURL=new URL('./reletter/plant-data.js',import.meta.url);
moduleURL.search=new URL(import.meta.url).search;
const {createPlantDataGenerator}=await import(moduleURL.href);
const {preparePlantData}=createPlantDataGenerator(THREE);
self.onmessage=({data:job})=>{
 try{
  const start=performance.now();
  const data=preparePlantData(job.seed);
  self.postMessage({serial:job.serial,data,buildMs:performance.now()-start},
   [data.position.buffer,data.normal.buffer,data.color.buffer,data.index.buffer]);
 }catch(error){self.postMessage({serial:job.serial,error:String(error?.message||error)});}
};
