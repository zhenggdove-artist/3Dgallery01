import * as THREE from 'three';
import {installManagedShaderCompilation} from './managed-shader-compilation.js';
// All auxiliary rendering uses one context. HUD keeps a lease; SHOP and
// portrait borrow the same renderer. The world compositor is independent.
let renderer=null,owners=0,hudLease=null,hudRatio=1,hudDisplay=null;
export function acquireAuxiliaryRenderer(){
 if(!renderer){renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});installManagedShaderCompilation(renderer);renderer.outputColorSpace=THREE.SRGBColorSpace;}
 if(renderer.getContext().isContextLost())throw Error('Auxiliary WebGL context lost');
 // Preserve the last HUD frame once before a preview borrows its framebuffer.
 if(owners===1&&hudLease===renderer&&hudDisplay?.live)freezeHudDisplay();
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
 const old=renderer;renderer=null;hudLease=null;hudDisplay=null;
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
// Use the existing HUD renderer's native canvas while it owns the context.
// In normal play this removes the synchronous WebGL -> Canvas2D copy, not
// the original model, shader, resolution, interpolation or 30Hz cadence.
// Temporarily preserve its exact pixels when a preview borrows the renderer.
export function bindAuxiliaryHudDisplay(r,canvas,host){
 if(r!==renderer||r!==hudLease||!host)throw Error('HUD display unavailable');
 if(hudDisplay?.canvas===canvas)return;
 const live=r.domElement;live.setAttribute('aria-hidden','true');
 live.style.cssText='position:absolute;inset:0;width:48px;height:96px;pointer-events:none;display:none';
 canvas.style.cssText='position:absolute;inset:0;width:48px;height:96px;pointer-events:none';
 host.append(live);hudDisplay={canvas,live:false};
}
function freezeHudDisplay(){
 const d=hudDisplay;if(!d?.live)return;
 const src=renderer.domElement,dst=d.canvas;
 if(dst.width!==src.width)dst.width=src.width;if(dst.height!==src.height)dst.height=src.height;
 try{const ctx=dst.getContext('2d',{alpha:true});
  if(ctx){ctx.globalCompositeOperation='copy';ctx.drawImage(src,0,0);}
 }catch(error){console.warn('HUD snapshot unavailable during preview borrow',error);}
 finally{src.style.display='none';dst.style.display='';d.live=false;}
}
export function renderAuxiliaryHud(r,scene,camera,canvas,ratio){
 if(r!==renderer||r!==hudLease)throw Error('HUD auxiliary lease unavailable');
 const display=hudDisplay?.canvas===canvas?hudDisplay:null;
 if(display&&owners===1){
  configureSize(r,48,96,ratio);r.setClearColor(0,0);r.toneMapping=THREE.NoToneMapping;
  r.render(scene,camera);
  if(r.getContext().isContextLost())throw Error('Auxiliary WebGL context lost');
  if(!display.live){canvas.style.display='none';r.domElement.style.display='';display.live=true;}
  return;
 }
 renderAuxiliaryCanvas(r,scene,camera,canvas,48,96,ratio,false,owners>1);
}
