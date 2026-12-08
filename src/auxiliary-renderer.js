import * as THREE from 'three';
import {installManagedShaderCompilation} from './managed-shader-compilation.js';
// All auxiliary rendering uses one context. HUD keeps a lease; SHOP and
// portrait borrow the same renderer. The world compositor is independent.
let renderer=null,owners=0,hudLease=null,hudRatio=1;
export function acquireAuxiliaryRenderer(){
 if(!renderer){renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});installManagedShaderCompilation(renderer);renderer.outputColorSpace=THREE.SRGBColorSpace;}
 if(renderer.getContext().isContextLost())throw Error('Auxiliary WebGL context lost');
 owners++;return renderer;
}
function configureSize(r,width,height,ratio){
 if(r.getPixelRatio()!==ratio)r.setPixelRatio(ratio);
 if(r.getSize(sizeCheck).x!==width||sizeCheck.y!==height)r.setSize(width,height,false);
}
export function acquireHudRenderer(ratio){
 const r=acquireAuxiliaryRenderer();hudLease=r;hudRatio=ratio;configureSize(r,48,96,ratio);return r;
}
export function releaseAuxiliaryRenderer(value){
 if(value!==renderer||!owners)return;
 if(--owners){if(owners===1&&hudLease===renderer){configureSize(renderer,48,96,hudRatio);renderer.setClearColor(0,0);renderer.toneMapping=THREE.NoToneMapping;}return;}
 const old=renderer;renderer=null;hudLease=null;
 old.dispose();old.forceContextLoss();old.domElement.width=old.domElement.height=0;
}
export function auxiliaryRendererDiagnostics(){return {contexts:renderer?1:0,owners,hud:!!hudLease,contextLost:renderer?.getContext().isContextLost()??false};}
const savedSize=new THREE.Vector2(),sizeCheck=new THREE.Vector2(),savedColor=new THREE.Color();
function renderAuxiliaryCanvas(r,scene,camera,canvas,width,height,ratio,opaque,restore){
 const oldRatio=r.getPixelRatio(),oldAlpha=r.getClearAlpha(),oldTone=r.toneMapping;
 r.getSize(savedSize);r.getClearColor(savedColor);
 const oldW=savedSize.x,oldH=savedSize.y;
 try{
  configureSize(r,width,height,ratio);r.setClearColor(opaque?0xf5f4f7:0,opaque?1:0);r.toneMapping=THREE.NoToneMapping;
  r.render(scene,camera);
  if(r.getContext().isContextLost())throw Error('Auxiliary WebGL context lost');
  const w=r.domElement.width,h=r.domElement.height;
  if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
  const ctx=opaque?canvas.getContext('2d',{alpha:false}):canvas.getContext('2d',{alpha:true});if(!ctx)throw Error('Auxiliary display canvas unavailable');
  ctx.globalCompositeOperation='copy';ctx.drawImage(r.domElement,0,0);
 }finally{
  if(restore){configureSize(r,oldW,oldH,oldRatio);r.setClearColor(savedColor,oldAlpha);r.toneMapping=oldTone;}
 }
}
export function renderAuxiliaryPortrait(scene,camera,canvas,width,height,ratio){
 const r=acquireAuxiliaryRenderer();
 try{renderAuxiliaryCanvas(r,scene,camera,canvas,width,height,ratio,true,owners>1);}
 finally{releaseAuxiliaryRenderer(r);}
}
export function renderAuxiliaryHud(r,scene,camera,canvas,ratio){
 if(r!==renderer||r!==hudLease)throw Error('HUD auxiliary lease unavailable');
 renderAuxiliaryCanvas(r,scene,camera,canvas,48,96,ratio,false,owners>1);
}
