import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const site=process.env.TEMPLE_SITE||'http://127.0.0.1:8000',baseline=execFileSync('git',['show','8187d58ce103fb07a44945a9b3cf08284bb4744c:src/grass-field.js'],{encoding:'utf8'});
for(let i=0;i<80;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage(),faults=[];page.on('pageerror',e=>faults.push(e.message));
 await page.route('**/v214-probe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script>'}));
 await page.route('**/src/grass-field.js?v213-baseline',r=>r.fulfill({contentType:'text/javascript',body:baseline}));
 await page.goto(site+'/v214-probe.html');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{GrassField:Old}=await import('/src/grass-field.js?v213-baseline'),{GrassField:New}=await import('/src/grass-field.js');
  const {CityVisibleIndices}=await import('/src/city-visible-indices.js'),{OuterCity}=await import('/src/outer-city.js'),{residencyView}=await import('/src/render-residency.js'),{createVHS}=await import('/src/reletter-vhs.js');
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true}),gl=renderer.getContext(),vhs=createVHS(renderer),camera=new T.PerspectiveCamera(55,390/220,.1,180);
  renderer.setSize(390,220,false);
  const lightScene=()=>{const scene=new T.Scene();scene.background=new T.Color('#12284d');scene.fog=new T.FogExp2('#12284d',Math.sqrt(Math.log(1000))/180);scene.add(new T.HemisphereLight(0xffffff,0x454545,2));return scene;};
  const a=lightScene(),b=lightScene(),old=new Old(a,{mobile:true,lod:true}),fresh=new New(b,{mobile:true,lod:true,stable:true});
  for(const g of [old,fresh]){g.setTerrainStyle({terrain:{grassNearOpacity:1,flowerNearOpacity:1}});g.setDistanceFog(a.fog);}
  const staging=lightScene(),city=new OuterCity(staging,{mobile:true,renderer});
  const oldCity=[],newCity=[];
  for(const mesh of [city.walls,city.signs,city.graffiti]){
   const g=mesh.geometry,clone=new T.BufferGeometry();
   for(const [name,attribute] of Object.entries(g.attributes))clone.setAttribute(name,attribute);
   clone.setIndex(g.index.clone());
   const m=new T.Mesh(clone,mesh.material);m.frustumCulled=false;a.add(m);
   oldCity.push(new CityVisibleIndices(clone,m,false));
   newCity.push(city.visibilityBatches.find(x=>x.geometry===g));b.add(mesh);
  }
  const actor={visible:true,position:new T.Vector3()},players=new Map([['p',actor]]);
  const native=gl.bufferSubData.bind(gl),counters={bytes:0,calls:0};gl.bufferSubData=function(...args){const data=args[2];counters.bytes+=(args.length>=5?args[4]:data.length)*data.BYTES_PER_ELEMENT;counters.calls++;return native(...args);};
  const stats=()=>({bytes:0,calls:0,prepareMs:0,submitMs:0,triangles:0,draws:0});
  const before=stats(),after=stats();let worst=0,changed=0,samples=0;
  function run(scene,grass,batches,time,out,render){
   grass.update(time,players);const t=performance.now(),view=residencyView(camera);grass.prepareVisibility(camera,view,220);for(const c of batches)c.prepare(view.frustum,view.guardFrustum);out.prepareMs+=performance.now()-t;
   if(!render)return null;counters.bytes=0;counters.calls=0;const start=performance.now();vhs.render(scene,camera,time);gl.finish();out.submitMs+=performance.now()-start;out.bytes+=counters.bytes;out.calls+=counters.calls;out.triangles+=renderer.info.render.triangles;out.draws+=renderer.info.render.calls;
   const pixels=new Uint8Array(390*220*4);gl.readPixels(0,0,390,220,gl.RGBA,gl.UNSIGNED_BYTE,pixels);if(gl.getError())throw Error('GL error');return pixels;
  }
  try{
   for(let i=0;i<180;i++){
    const angle=i*.0524,x=110+Math.sin(i*.025)*.9,z=32+Math.cos(i*.025)*.6,time=10+i/60;
    camera.position.set(x,3,z);camera.lookAt(x+Math.sin(angle)*80,2,z+Math.cos(angle)*80);actor.position.set(x+.5,0,z-2);
    // Actual WebGL uploads on every third camera update, including accumulated dirty ranges.
    const p=run(a,old,oldCity,time,before,i%3===0),q=run(b,fresh,newCity,time,after,i%3===0);
    if(!p)continue;let total=0,n=0;for(let j=0;j<p.length;j+=4){let max=0;for(let c=0;c<3;c++){const d=Math.abs(p[j+c]-q[j+c]);total+=d;max=Math.max(max,d);}if(max>12)n++;}
    worst=Math.max(worst,total/(p.length*.75));changed=Math.max(changed,n/(p.length/4));samples++;
   }
   const sum=(rows)=>rows.reduce((out,row)=>{for(const key of ['repacks','copiedBytes','dirtyBytes'])out[key]=(out[key]||0)+row[key];return out;},{});
   return {samples,worst,changed,before,after,grassBefore:sum(old.visibilityDiagnostics()),grassAfter:sum(fresh.visibilityDiagnostics()),cityBefore:sum(oldCity.map(x=>x.stats)),cityAfter:sum(newCity.map(x=>x.stats)),segments:fresh.visibilityPairs.map(([,d])=>[d.nearStream.segments.length,d.farStream.segments.length])};
  }finally{renderer.dispose();renderer.forceContextLoss();}
 });
 console.log('V214_ROTATION='+JSON.stringify(result));assert.deepEqual(faults,[]);
 assert.equal(result.before.triangles,result.after.triangles);assert.equal(result.before.draws,result.after.draws);
 assert.ok(result.worst<.08&&result.changed<.001,'stable opaque ordering must be visually equivalent');
 assert.ok(result.grassAfter.copiedBytes<result.grassBefore.copiedBytes*.65,'grass CPU copies must decrease materially');
 assert.ok(result.cityAfter.copiedBytes<result.cityBefore.copiedBytes*.65,'opaque city copies must decrease materially');
 assert.ok(result.after.bytes<result.before.bytes*.85,'actual GL subdata bytes must decrease');
}finally{await browser.close();}
