import * as THREE from 'three';

// Three r160 replaces its renderer-owned GPU managers after a native
// context loss, but old event listeners can still delete WebGL objects from
// the dead generation. That contaminates subsequent getError() checks and
// retains the old managers. Track only the known native disposal callbacks
// registered synchronously by this renderer. Never retain resources strongly.
let active=null,installed=false;
const owners=new WeakMap(),registries=new WeakMap(),prototype=THREE.EventDispatcher.prototype;
const known=(owner,fn)=>{
 switch(fn?.name){
  case 'onGeometryDispose':case 'disposeTexture':return owner.isBufferGeometry===true;
  case 'onTextureDispose':return owner.isTexture===true;
  case 'onRenderTargetDispose':return owner.isRenderTarget===true||owner.isWebGLRenderTarget===true;
  case 'onInstancedMeshDispose':return owner.isInstancedMesh===true;
  case 'onMaterialDispose':return owner.isMaterial===true;
  case 'onUniformsGroupsDispose':return owner.isUniformsGroup===true;
  default:return false;
 }
};
const add=prototype.addEventListener,remove=prototype.removeEventListener;
function forget(owner,listener){
 const callbacks=owners.get(owner),records=callbacks?.get(listener);if(!records)return;
 for(const record of records){record.registry.records.delete(record);finalizer?.unregister(record);}
 callbacks.delete(listener);if(!callbacks.size)owners.delete(owner);
}
const finalizer=typeof FinalizationRegistry==='function'?new FinalizationRegistry(record=>record.registry.records.delete(record)):null;
function track(registry,owner,listener){
 let callbacks=owners.get(owner);if(!callbacks)owners.set(owner,callbacks=new Map());
 let records=callbacks.get(listener);if(!records)callbacks.set(listener,records=new Set());
 for(const record of records)if(record.registry===registry)return;
 const record={owner:new WeakRef(owner),listener:new WeakRef(listener),registry};
 records.add(record);registry.records.add(record);finalizer?.register(owner,record,record);
}
function installHooks(){
 if(installed)return;installed=true;
 prototype.addEventListener=function(type,listener){const result=add.call(this,type,listener);if(active&&type==='dispose'&&known(this,listener))track(active,this,listener);return result;};
 prototype.removeEventListener=function(type,listener){if(type==='dispose')forget(this,listener);return remove.call(this,type,listener);};
}
export function installContextDisposalIsolation(renderer){
 if(typeof WeakRef!=='function'||!renderer?.domElement?.addEventListener)return false;
 if(registries.has(renderer))return true;
 installHooks();const registry={records:new Set()};registries.set(renderer,registry);
 const retireGeneration=()=>{
  let count=0;
  // Detach before any owner can attempt a delete on a restored context. A
  // dead context reclaims GL allocations itself; never call native disposers.
  for(const record of [...registry.records]){
   const owner=record.owner.deref(),listener=record.listener.deref();if(owner&&listener){remove.call(owner,'dispose',listener);forget(owner,listener);count++;}
   else finalizer?.unregister(record);
  }
  registry.records.clear();
  globalThis.templeIphoneDiag?.mark('gpu-stale-listeners-detached',count);
 };
 for(const name of ['render','compile','initTexture','initRenderTarget','setRenderTarget','copyTextureToTexture','copyTextureToTexture3D','copyFramebufferToTexture']){
  const fn=renderer[name];if(typeof fn!=='function')continue;
  renderer[name]=function(...args){const prior=active;active=registry;try{return fn.apply(this,args);}finally{active=prior;}};
 }
 renderer.domElement.addEventListener('webglcontextlost',retireGeneration);
 const dispose=renderer.dispose;
 renderer.dispose=function(...args){try{return dispose.apply(this,args);}finally{renderer.domElement.removeEventListener('webglcontextlost',retireGeneration);retireGeneration();registries.delete(renderer);}};
 return true;
}
