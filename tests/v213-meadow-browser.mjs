import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const site=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const baseline=execFileSync('git',['show','adb30d99eacf73e847b963102f58695c41dbd6be:src/grass-field.js'],{encoding:'utf8'});
for(let i=0;i<80;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage(),faults=[];page.on('pageerror',e=>faults.push(e.message));
 await page.route('**/v213-probe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script>'}));
 await page.route('**/src/grass-field.js?v212-baseline',r=>r.fulfill({contentType:'text/javascript',body:baseline}));
 await page.goto(site+'/v213-probe.html');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{GrassField:Old}=await import('/src/grass-field.js?v212-baseline'),{GrassField:New}=await import('/src/grass-field.js');
  const {residencyView}=await import('/src/render-residency.js'),{createVHS}=await import('/src/reletter-vhs.js');
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true}),gl=renderer.getContext();
  const vhs=createVHS(renderer),camera=new T.PerspectiveCamera(55,1,.1,400);
  const setup=(Grass,lod)=>{const scene=new T.Scene();scene.background=new T.Color('#191939');return {scene,grass:new Grass(scene,{mobile:true,lod})};};
  const old=setup(Old,false),exact=setup(New,true),fresh=setup(New,true),actor={visible:true,position:new T.Vector3()},players=new Map([['p',actor]]);
  // Keep the previous exact-pixel contract under an identical visual configuration.
  for(const f of [old,exact,fresh])f.grass.setTerrainStyle({terrain:{grassNearOpacity:1,flowerNearOpacity:1}});
  const rows=[],times={baseline:[],exact:[],lod:[]};let image=null,exactWorst=0,lodWorst=0,exactChanged=0,lodChanged=0;
  function render(field,height,label,time,compare=false){
   field.grass.update(time,players);const start=performance.now();field.grass.prepareVisibility(camera,residencyView(camera),height);
   const prepareMs=performance.now()-start;const draw=performance.now();vhs.render(field.scene,camera,time);gl.finish();const renderMs=performance.now()-draw;
   const pixels=new Uint8Array(renderer.domElement.width*renderer.domElement.height*4);gl.readPixels(0,0,renderer.domElement.width,renderer.domElement.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   const diag=field.grass.visibilityDiagnostics(),sum=k=>diag.reduce((n,d)=>n+(d[k]||0),0);
   if(!compare)image=pixels;
   else{let delta=0,changed=0;for(let i=0;i<pixels.length;i+=4){let max=0;for(let j=0;j<3;j++){const v=Math.abs(pixels[i+j]-image[i+j]);delta+=v;max=Math.max(max,v);}if(max>12)changed++;}
    const mae=delta/(pixels.length*.75),pct=changed/(pixels.length/4);if(label==='exact'){exactWorst=Math.max(exactWorst,mae);exactChanged=Math.max(exactChanged,pct);}else{lodWorst=Math.max(lodWorst,mae);lodChanged=Math.max(lodChanged,pct);}
   }
   const error=gl.getError();if(error!==0)throw Error('GL error '+error+' '+label);
   return {prepareMs,renderMs,triangles:renderer.info.render.triangles,calls:renderer.info.render.calls,instances:sum('instances'),simplified:sum('simplifiedInstances')};
  }
  try{
   for(const [width,height,distance] of [[390,220,180],[390,844,180],[390,220,400]]){
    renderer.setSize(width,height,false);camera.aspect=width/height;camera.far=distance;camera.updateProjectionMatrix();for(const f of [old,exact,fresh])f.grass.setDistanceFog(new T.FogExp2('#12284d',Math.sqrt(Math.log(1000))/distance));
    for(let i=0;i<12;i++){
     const angle=i*Math.PI/6,x=i<6?40:150,z=34,time=10+i/60;
     camera.position.set(x,3,z);camera.lookAt(x+Math.sin(angle)*60,1,z+Math.cos(angle)*60);actor.position.set(x+.2,0,z-2);
     const a=render(old,0,'baseline',time),b=render(exact,0,'exact',time,true),c=render(fresh,height,'lod',time,true);
     if(i>=2){rows.push({height,a,b,c});times.baseline.push(a.renderMs);times.exact.push(b.renderMs);times.lod.push(c.renderMs);}
    }
   }
   const sums=key=>rows.reduce((out,r)=>{for(const k of ['a','b','c'])out[k]+=r[k][key];return out;},{a:0,b:0,c:0});
   const summarize=f=>f.grass.visibilityDiagnostics().reduce((out,d)=>{for(const key of ['sourceBytes','streamBytes','filterBytes','repacks','copiedBytes','dirtyBytes'])out[key]=(out[key]||0)+d[key];return out;},{});
   return {frames:rows.length,triangles:sums('triangles'),calls:sums('calls'),instances:sums('instances'),simplified:sums('simplified'),prepareMs:sums('prepareMs'),renderMs:sums('renderMs'),baseline:summarize(old),candidate:summarize(fresh),exactWorst,exactChanged,lodWorst,lodChanged};
  }finally{old.grass.dispose();exact.grass.dispose();fresh.grass.dispose();renderer.dispose();renderer.forceContextLoss();}
 });
 console.log('V213_MEADOW='+JSON.stringify(result));
 assert.deepEqual(faults,[]);
 assert.equal(result.candidate.streamBytes,result.baseline.streamBytes,'two draws share the original buffer');
 assert.ok(result.baseline.copiedBytes>0);
 assert.ok(result.exactWorst<.08&&result.exactChanged<.001,'exact tile submission must preserve visible pixels');
 assert.ok(result.lodWorst<.6&&result.lodChanged<.015,'projected-error LOD must remain visually close');
 assert.ok(result.simplified.c>0,'at least some distant grass uses simplified geometry');
 assert.ok(result.triangles.c<result.triangles.a,'new route must submit fewer triangles than baseline');
 assert.ok(result.calls.c<=result.calls.a+result.frames*2,'no more than two extra draws per frame');
}finally{await browser.close();}
