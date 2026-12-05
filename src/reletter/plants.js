// Window-side material and model construction. Seeded math is shared with the worker.
import * as THREE from 'three';
import {createPlantDataGenerator} from './plant-data.js';
let groundClip=null;
export const PLANT_SATURATION_MULTIPLIER=3;
export const {preparePlantData,saturatedPlantColor}=createPlantDataGenerator(THREE);

export function createPlantFromData(text,data,opts={}){
 const clipBelow=opts.clipBelow!==undefined?opts.clipBelow:true;
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.BufferAttribute(data.position,3));
 geo.setAttribute('normal',new THREE.BufferAttribute(data.normal,3));
 geo.setAttribute('color',new THREE.BufferAttribute(data.color,3));
 geo.setIndex(new THREE.BufferAttribute(data.index,1));
 const mat=new THREE.MeshStandardMaterial({
  vertexColors:true,roughness:0.6,metalness:0.05,
  emissive:new THREE.Color(data.emissive),emissiveIntensity:0.35,
  side:THREE.DoubleSide,envMapIntensity:0
 });
 if(clipBelow&&groundClip)mat.clippingPlanes=[groundClip];
 const mesh=new THREE.Mesh(geo,mat);
 mesh.userData.entryText=text;mesh.userData.totalIdx=geo.getIndex().count;mesh.userData.plantH=data.plantH;
 const grp=new THREE.Group();
 grp.rotation.set(...data.rotation);grp.scale.setScalar(data.scale);grp.add(mesh);
 return grp;
}
export function makePlant(text,opts){return createPlantFromData(text,preparePlantData(text),opts);}
