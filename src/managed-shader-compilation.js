// Own all asynchronous shader polling for a renderer. Three's default
// compileAsync polls indefinitely and can throw inside a timer when a
// context/material is disposed, leaving its caller's Promise unresolved.
export function installManagedShaderCompilation(renderer,{timeoutMs=30000,pollMs=10}={}){
 if(typeof renderer.compile!=='function'||!renderer.properties?.get)return ()=>{};
 const jobs=new Set();let timer=null,disposed=false;
 const clear=()=>{if(timer!==null){clearTimeout(timer);timer=null;}};
 const finish=(job,error)=>{jobs.delete(job);job.programs.clear();if(error)job.reject(error);else job.resolve(job.scene);};
 const abort=message=>{clear();for(const job of jobs)finish(job,Error(message));};
 const lost=()=>abort('Shader compilation interrupted by WebGL context loss');
 const canvas=renderer.domElement;
 canvas?.addEventListener?.('webglcontextlost',lost);
 const schedule=()=>{if(!disposed&&jobs.size&&timer===null)timer=setTimeout(poll,pollMs);};
 function poll(){
  clear();
  if(disposed||renderer.getContext().isContextLost()){abort('Shader compilation context unavailable');return;}
  for(const job of jobs){
   try{
    for(const program of job.programs)if(program.isReady())job.programs.delete(program);
    if(!job.programs.size)finish(job);
    else if(performance.now()>=job.deadline)finish(job,Error('Shader compilation timed out'));
   }catch(error){finish(job,error);}
  }
  schedule();
 }
 renderer.compileAsync=(scene,camera,targetScene=null)=>{
  if(disposed||renderer.getContext().isContextLost())return Promise.reject(Error('Shader compilation context unavailable'));
  try{
   const materials=renderer.compile(scene,camera,targetScene),programs=new Set();
   for(const material of materials){
    const program=renderer.properties.get(material).currentProgram;
    if(!program)throw Error('Shader program unavailable after compilation');
    programs.add(program);
   }
   return new Promise((resolve,reject)=>{
    jobs.add({scene,programs,resolve,reject,deadline:performance.now()+timeoutMs});
    schedule();
   });
  }catch(error){return Promise.reject(error);}
 };
 const originalDispose=renderer.dispose.bind(renderer);
 const dispose=()=>{
  if(disposed)return;
  disposed=true;canvas?.removeEventListener?.('webglcontextlost',lost);
  abort('Shader compilation interrupted by renderer disposal');
 };
 renderer.dispose=(...args)=>{dispose();return originalDispose(...args);};
 return dispose;
}

/** Recover only an interrupted GPU boot phase, never reconstruct the arena.
 * One observed native loss permits one bounded restore wait and retry.
 * Unrelated compilation errors must remain visible to the caller. */
export async function recoverBootShaderStage(renderer,run,{restoreTimeoutMs=12000,onWait=()=>{},onRetry=()=>{}}={}){
 const canvas=renderer.domElement,contextUnavailable=()=>renderer.getContext().isContextLost();
 let loss=0;
 const noteLoss=()=>{loss++;};canvas.addEventListener('webglcontextlost',noteLoss);
 const awaitRestore=()=>{
  if(!contextUnavailable())return Promise.resolve();
  return new Promise((resolve,reject)=>{
   let timer,done=false;
   const finish=error=>{if(done)return;done=true;clearTimeout(timer);canvas.removeEventListener('webglcontextrestored',restored);error?reject(error):resolve();};
   const restored=()=>{if(!contextUnavailable())finish();};
   canvas.addEventListener('webglcontextrestored',restored);
   timer=setTimeout(()=>finish(Error('Graphics context did not restore during startup')),restoreTimeoutMs);
   restored();
  });
 };
 try{
  for(let attempt=0;attempt<2;attempt++){
   const before=loss,check=()=>{if(loss!==before||contextUnavailable())throw Error('Graphics context lost during startup shader preparation');};
   try{check();await run({attempt,check});check();return;}
   catch(error){if(attempt||loss===before&&!contextUnavailable())throw error;
    onWait();await awaitRestore();onRetry();
   }
  }
 }finally{canvas.removeEventListener('webglcontextlost',noteLoss);}
}
