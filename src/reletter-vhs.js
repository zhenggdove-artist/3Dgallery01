import * as THREE from 'three';
// Shader copied verbatim from RELETTER index.html; only viewport host adapted.
const VHSShader={
  uniforms:{
    tDiffuse:{value:null},
    time:{value:0},
    intensity:{value:1.0},
    brightness:{value:2.0},
    resolution:{value:new THREE.Vector2(globalThis.innerWidth||1,globalThis.innerHeight||1)},
    dizzy:{value:0},
  },
  vertexShader:`
    varying vec2 vUv;
    void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
  `,
  fragmentShader:`
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform float intensity;
    uniform float brightness;
    uniform float dizzy;
    uniform vec2 resolution;
    varying vec2 vUv;

    float rand(vec2 co){return fract(sin(dot(co,vec2(12.9898,78.233)))*43758.5453);}

    void main(){
      vec2 uv=vUv;
      // Local victim only: the dizzy spell twists the entire view for 3s.
      vec2 centered=uv-vec2(.5);
      // Uniform branch: a normal frame has no dizzy rotation. Preserve the
      // original recentering arithmetic and the full authored dizzy path.
      if(dizzy==0.0){
        uv=centered+vec2(.5);
      }else{
        float radius=length(centered);
        float spin=dizzy*(1.0-smoothstep(.05,.72,radius))*
          (1.75+sin(time*9.0)*.65);
        float cs=cos(spin),sn=sin(spin);
        uv=vec2(centered.x*cs-centered.y*sn,centered.x*sn+centered.y*cs)+vec2(.5);
      }

      // === 波浪扭曲（慢） ===
      // 12.0=波浪密度（越大波紋越密）  2.5=晃動速度  0.0021=扭曲幅度（越大越歪）
      float wave=sin(uv.y*12.0+time*2.5)*0.0021*intensity;
      // === 波浪扭曲（快） ===
      // 35.0=高頻密度  4.0=速度  0.0021=振幅（細微抖動）
      wave+=sin(uv.y*35.0+time*4.0)*0.0021*intensity;
      // === 故障橫帶 ===
      // 0.95=觸發門檻（越低越頻繁出現）  0.015=橫移量（越大偏移越大）
      float band=step(0.98,sin(time*0.7+uv.y*3.0))*0.0005*intensity;
      uv.x+=wave+band;

      // === 垂直抖動（整個畫面上下微跳） ===
      // 13.0=跳動速度  0.0008=跳動幅度
      uv.y+=sin(time*13.0)*0.0008*intensity;

      // === 色差分離（RGB頻道錯位） ===
      // 0.002=偏移量（越大彩色邊緣越明顯，0=關閉）
      float shift=0.00002*intensity;
      float r=texture2D(tDiffuse,vec2(uv.x+shift,uv.y)).r;
      float g=texture2D(tDiffuse,uv).g;
      float b=texture2D(tDiffuse,vec2(uv.x-shift,uv.y)).b;
      vec3 col=vec3(r,g,b);

      // === 掃描線（水平條紋） ===
      // 1.2=線條密度  0.02=線條深度（越大越明顯，0=關閉）
      float scanline=sin(vUv.y*resolution.y*1.2)*0.012*intensity;
      col-=scanline;

      // === 靜態雜訊（雪花點） ===
      // 0.04=雜訊強度（越大雪花越多，0=關閉）
      float noise=(rand(vUv*time)-0.5)*0.04*intensity;
      col+=noise;

      // Vignette was permanently disabled (zero weight); no color operation.

      // === 去飽和（褪色感） ===
      // 1.0=全彩  0.85=微褪色  0.0=全黑白
      float lum=dot(col,vec3(0.299,0.587,0.114));
      col=mix(vec3(lum),col,0.7);

      // === 亮度補償 ===
      // 1.35=補回被掃描線/雜訊吃掉的亮度（1.0=不補  越大越亮）
      col*=brightness;

      gl_FragColor=vec4(col,1.0);
      #include <tonemapping_fragment>
      // Original RELETTER VHS outputs its display palette directly (no OutputPass).
    }
  `
};
// The post-process samples displaced source UVs. Picking uses that exact
// output-to-source mapping and the camera matrices of the last submitted frame.
export function paintScreenRay(event,rect,frame){
 if(!frame||!rect.width||!rect.height)return null;
 let u=(event.clientX-rect.left)/rect.width,v=1-(event.clientY-rect.top)/rect.height;
 const x=u-.5,y=v-.5,r=Math.hypot(x,y),t=Math.max(0,Math.min(1,(r-.05)/(.72-.05)));
 const spin=frame.dizzy*(1-t*t*(3-2*t))*(1.75+Math.sin(frame.time*9)*.65),cs=Math.cos(spin),sn=Math.sin(spin);
 u=x*cs-y*sn+.5;v=x*sn+y*cs+.5;
 u+=(Math.sin(v*12+frame.time*2.5)*.0021+Math.sin(v*35+frame.time*4)*.0021+(Math.sin(frame.time*.7+v*3)>=.98?.0005:0))*frame.intensity;
 v+=Math.sin(frame.time*13)*.0008*frame.intensity;
 // Render-target sampling clamps at the viewport boundary.
 u=Math.max(0,Math.min(1,u));v=Math.max(0,Math.min(1,v));
 const origin=new THREE.Vector3().setFromMatrixPosition(frame.matrixWorld);
 const direction=new THREE.Vector3(u*2-1,v*2-1,.5).applyMatrix4(frame.projectionMatrixInverse).applyMatrix4(frame.matrixWorld).sub(origin).normalize();
 return {origin:origin.toArray(),direction:direction.toArray()};
}
// Startup shader selection is lossless: enumerate material nodes (including
// hidden nodes) once, and capture the original visible light objects once.
// Three r160 compile traverses targetScene only to gather visible lights; the
// prototype inherits the exact scene environment/fog and all other properties.
export async function prepareBootSceneBatches(world,compile,{check=()=>{},onBatch=()=>{},yieldFrame=()=>new Promise(resolve=>setTimeout(resolve,0)),batchSize=12}={}){
 const nodes=[],lights=[];world.traverse(node=>{if(node.material)nodes.push(node);});world.traverseVisible(node=>{if(node.isLight)lights.push(node);});
 const lighting=Object.create(world);Object.defineProperty(lighting,'traverseVisible',{value:fn=>{for(const light of lights)fn(light);}});
 const size=Math.max(1,Math.min(32,Math.floor(batchSize)||12));
 for(let i=0;i<nodes.length;i+=size){
  check();const batch=nodes.slice(i,i+size),subset={traverse:fn=>{for(const node of batch)fn(node);},traverseVisible:()=>{}};
  onBatch(i,nodes.length);await compile(subset,lighting);check();
  if(i+size<nodes.length){await yieldFrame();check();}
 }
 return nodes.length;
}

export function createVHS(renderer){
 const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType});
 const material=new THREE.ShaderMaterial({...VHSShader,depthTest:false,depthWrite:false}),quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material),scene=new THREE.Scene(),camera=new THREE.Camera();scene.add(quad);
 // Fullscreen opaque pass never tests depth. Its camera and quad never move.
 scene.updateMatrixWorld(true);scene.matrixWorldAutoUpdate=false;camera.updateMatrixWorld(true);camera.matrixWorldAutoUpdate=false;
 let width=0,height=0;const size=new THREE.Vector2(),frame={matrixWorld:new THREE.Matrix4(),projectionMatrixInverse:new THREE.Matrix4(),time:0,dizzy:0,intensity:1};let presented=false;
 async function prepareWorld(world,view,targetScene=null,{valid=()=>true}={}){
  const previous=renderer.getRenderTarget(),known=new Set(renderer.info.programs),selected=new Set();
  let ready;
  try{
   renderer.setRenderTarget(target);ready=renderer.compileAsync(world,view,targetScene);
   // The managed compiler selects each program synchronously before polling.
   world.traverse(node=>{
    for(const material of Array.isArray(node.material)?node.material:node.material?[node.material]:[]){
     const program=renderer.properties.get(material).currentProgram;
     if(program)selected.add(program);
    }
   });
   for(const program of renderer.info.programs)if(!known.has(program))selected.add(program);
  }finally{renderer.setRenderTarget(previous);}
  await ready;if(!valid())return;
  // Reflect uniforms and attributes while input is still behind the entry UI.
  // A linked program can otherwise block on its first real draw in Chrome.
  let slice=performance.now();
  for(const program of selected){
   if(!valid())return;
   if(!renderer.info.programs.includes(program))continue;
   if(renderer.getContext().isContextLost())throw Error('Room shader preparation interrupted by WebGL context loss');
   program.getUniforms();
   if(performance.now()-slice>=8){await new Promise(resolve=>setTimeout(resolve,0));slice=performance.now();}
  }
 }
 async function prepareBootWorld(world,view,options){
  return prepareBootSceneBatches(world,(subset,lighting)=>prepareWorld(subset,view,lighting),options);
 }
 // Recovery only: select genuine existing mesh/material permutations,
 // not clones or substitute shaders. One small compile batch at a time
 // using the actual scene lights and the same HalfFloat target as play.
 async function prepareRestoredWorld(world,view,{valid=()=>true,yieldFrame=()=>new Promise(resolve=>setTimeout(resolve,0)),budgetMs=6000,batchSize=8}={}){
  const started=performance.now(),nodes=[],seen=new Set(),frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse));
  world.traverseVisible(node=>{
   if(!node.material||!node.geometry||!node.layers.test(view.layers))return;
   const geometry=node.geometry,material=Array.isArray(node.material)?node.material:[node.material];
   const key=material.map(m=>m?.id).join(',')+'|'+Number(!!node.isSkinnedMesh)+Number(!!node.isInstancedMesh)+Number(!!node.instanceColor)+Number(!!node.isBatchedMesh)+'|'+Object.keys(geometry.attributes||{}).sort().join(',')+'|'+Object.entries(geometry.morphAttributes||{}).map(([k,v])=>k+':'+v.length).join(',');
   if(seen.has(key))return;seen.add(key);
   let visible=true;try{if(node.frustumCulled)visible=node.isSprite?frustum.intersectsSprite(node):frustum.intersectsObject(node);}catch{}
   nodes.push({node,visible});
  });
  nodes.sort((a,b)=>Number(b.visible)-Number(a.visible));let prepared=0;
  for(let i=0;i<nodes.length&&valid()&&performance.now()-started<budgetMs;i+=batchSize){
   const attached=node=>{for(let o=node;o;o=o.parent){if(!o.visible)return false;if(o===world)return true;}return false;};
   const batch=nodes.slice(i,i+batchSize).filter(x=>attached(x.node)),subset={traverse:fn=>{for(const x of batch)fn(x.node);},traverseVisible:()=>{}};
   if(batch.length){
    let timer,active=true;const remaining=Math.max(1,budgetMs-(performance.now()-started));
    try{const complete=await Promise.race([prepareWorld(subset,view,world,{valid:()=>active&&valid()}).then(()=>true),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),remaining);})]);if(!complete)break;prepared+=batch.length;}
    finally{active=false;clearTimeout(timer);}
   }
   if(valid())await yieldFrame();
  }
  return {prepared,total:nodes.length,ms:performance.now()-started};
 }
 return {prepareWorld,prepareBootWorld,prepareRestoredWorld,async warm(world,view,time,renderWorld=null){
  // Prepare the actual HalfFloat variant used during play.
  await prepareWorld(world,view);
  this.render(world,view,time,renderWorld);presented=false;
 },screenRay(event,rect){return paintScreenRay(event,rect,presented?frame:null);},setDizzy(amount){material.uniforms.dizzy.value=Math.max(0,Math.min(1,amount));},render(world,view,time,renderWorld=null,fullScreenNative=false){/* Always composite native flame/ice passes through VHS. */renderer.getDrawingBufferSize(size);if(width!==size.x||height!==size.y){width=size.x;height=size.y;target.setSize(width,height);material.uniforms.resolution.value.copy(size);}const autoReset=renderer.info.autoReset;renderer.info.autoReset=false;renderer.info.reset();const previous=renderer.getRenderTarget();try{renderer.setRenderTarget(target);if(renderWorld)renderWorld(renderer,world,view);else renderer.render(world,view);renderer.setRenderTarget(previous);material.uniforms.tDiffuse.value=target.texture;material.uniforms.time.value=time;renderer.render(scene,camera);frame.matrixWorld.copy(view.matrixWorld);frame.projectionMatrixInverse.copy(view.projectionMatrixInverse);frame.time=time;frame.dizzy=material.uniforms.dizzy.value;frame.intensity=material.uniforms.intensity.value;presented=true;}finally{if(renderer.getRenderTarget()!==previous)renderer.setRenderTarget(previous);renderer.info.autoReset=autoReset;}}};
}
