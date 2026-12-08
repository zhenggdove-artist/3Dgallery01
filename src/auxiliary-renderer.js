import * as THREE from 'three';
import {installManagedShaderCompilation} from './managed-shader-compilation.js';
// One existing auxiliary preview context, borrowed synchronously by the
// static equipment portrait. No additional timer, render loop or readPixels.
let renderer=null,owners=0;
export function acquireAuxiliaryRenderer(){
 if(!renderer){renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});installManagedShaderCompilation(renderer);renderer.outputColorSpace=THREE.SRGBColorSpace;}
 if(renderer.getContext().isContextLost())throw Error('Auxiliary WebGL context lost');
 owners++;return renderer;
}
export function releaseAuxiliaryRenderer(value){
 if(value!==renderer||!owners)return;
 if(--owners)return;
 const old=renderer;renderer=null;
 old.dispose();old.forceContextLoss();old.domElement.width=old.domElement.height=0;
}
const savedSize=new THREE.Vector2(),savedColor=new THREE.Color();
export function renderAuxiliaryPortrait(scene,camera,canvas,width,height,ratio){
 const r=acquireAuxiliaryRenderer(),oldRatio=r.getPixelRatio(),oldAlpha=r.getClearAlpha(),oldTone=r.toneMapping;
 r.getSize(savedSize);r.getClearColor(savedColor);
 try{
  r.setPixelRatio(ratio);r.setSize(width,height,false);r.setClearColor(0xf5f4f7,1);r.toneMapping=THREE.NoToneMapping;
  r.render(scene,camera);
  if(r.getContext().isContextLost())throw Error('EQUIP WebGL context lost');
  const w=r.domElement.width,h=r.domElement.height;
  if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('EQUIP canvas unavailable');
  ctx.globalCompositeOperation='copy';ctx.drawImage(r.domElement,0,0);
 }finally{
  try{if(owners>1){r.setPixelRatio(oldRatio);r.setSize(savedSize.x,savedSize.y,false);r.setClearColor(savedColor,oldAlpha);r.toneMapping=oldTone;}}
  finally{releaseAuxiliaryRenderer(r);}
 }
}
