import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import {chromium} from 'playwright';
const site=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const baseline=execFileSync('git',['show','f2ed93e47f7e74417801d7e82bd44fd50e710e66:src/grass-field.js'],{encoding:'utf8'});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage();await page.route('**/v272-probe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script>'}));
 await page.route('**/src/grass-field.js?old272',r=>r.fulfill({contentType:'text/javascript',body:baseline}));
 await page.route('**/src/grass-field.js?tile48',r=>r.fulfill({contentType:'text/javascript',body:baseline.replace('GRASS_TILE=24','GRASS_TILE=48')}));
 await page.goto(site+'/v272-probe.html');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{GrassField:Old}=await import('/src/grass-field.js?old272'),{GrassField:Wide}=await import('/src/grass-field.js?tile48'),{GrassField:New}=await import('/src/grass-field.js'),{residencyView}=await import('/src/render-residency.js'),{createVHS}=await import('/src/reletter-vhs.js');
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true}),gl=renderer.getContext(),vhs=createVHS(renderer);renderer.setSize(390,220,false);const camera=new T.PerspectiveCamera(55,390/220,.1,180);
  const make=(Ctor,fixed=false)=>{const scene=new T.Scene();scene.background=new T.Color('#12284d');const grass=new Ctor(scene,{mobile:true,lod:true,stable:true,distantMeadow:true});grass.setTerrainStyle({terrain:{grassNearOpacity:1,flowerNearOpacity:1}});grass.setDistanceFog(new T.FogExp2('#12284d',Math.sqrt(Math.log(1000))/180));
   if(fixed)for(const [host,d] of grass.visibilityPairs){
    const tiles=d.boxes.map(tile=>{const source=new T.InstancedInterleavedBuffer(tile.selected,6,1).setUsage(T.StaticDrawUsage);
     const draw=coarse=>{const g=new T.InstancedBufferGeometry();for(const name of ['position','uv'])g.setAttribute(name,host.geometry.getAttribute(name));g.setIndex(coarse?host.geometry.userData.coarseIndex:host.geometry.index);g.instanceCount=tile.selected.length/6;for(const [name,size,offset] of [['aOffset',2,0],['aHeight',1,2],['aAngle',1,3],['aPhase',1,4],['aShade',1,5]])g.setAttribute(name,new T.InterleavedBufferAttribute(source,size,offset));const mesh=new T.Mesh(g,host.material);mesh.frustumCulled=false;host.add(mesh);return mesh;};
     return {near:draw(false),far:d.lod?draw(true):null};
    });
    host.geometry.instanceCount=0;if(d.farMesh)d.farMesh.visible=false;
    d.repack=()=>{for(let i=0;i<tiles.length;i++){const item=tiles[i],active=!!d.active[i],lod=d.lod&&!!d.boxes[i].lod;item.near.visible=active&&!lod;if(item.far)item.far.visible=active&&lod;}};
    d.repack();
   }
   return {scene,grass};
  };
  const variants=[make(Old),make(New),make(Old,true),make(Wide,true)],names=['dynamic','shader','fixed24','fixed48'];
  const actor={visible:true,position:new T.Vector3()},roots=new Map([['p',actor]]);
  const stats=variants.map(()=>({prepare:[],draw:[],bytes:0,calls:0,triangles:0,draws:0,pixelChanges:0,maxMAE:0}));
  let bytes=0,calls=0;const sub=gl.bufferSubData.bind(gl);gl.bufferSubData=(...args)=>{const d=args[2];bytes+=(args.length>=5?args[4]:d.length)*d.BYTES_PER_ELEMENT;calls++;return sub(...args);};
  function run(f,i,time,measure){const s=stats[i];f.grass.update(time,roots);bytes=calls=0;let t=performance.now();f.grass.prepareVisibility(camera,residencyView(camera),220);const prep=performance.now()-t;t=performance.now();vhs.render(f.scene,camera,time);gl.finish();const draw=performance.now()-t;const p=new Uint8Array(390*220*4);gl.readPixels(0,0,390,220,gl.RGBA,gl.UNSIGNED_BYTE,p);if(measure){s.prepare.push(prep);s.draw.push(draw);s.bytes+=bytes;s.calls+=calls;s.triangles+=renderer.info.render.triangles;s.draws+=renderer.info.render.calls;}return p;}
  // Warm every reference and candidate, then rotate around an inner and outer location.
  for(let i=0;i<28;i++){const angle=i*Math.PI/12,x=i<14?40:150,z=34,time=10+i/60;camera.position.set(x+7*Math.sin(angle),3,z+7*Math.cos(angle));camera.lookAt(x,1,z);actor.position.set(x,0,z);const pixels=variants.map((f,j)=>run(f,j,time,i>=4));if(i<4)continue;for(let j=1;j<pixels.length;j++){let n=0,sum=0;for(let k=0;k<pixels[0].length;k+=4){let diff=0;for(let c=0;c<3;c++){const d=Math.abs(pixels[0][k+c]-pixels[j][k+c]);diff=Math.max(diff,d);sum+=d;}if(diff)n++;}stats[j].pixelChanges=Math.max(stats[j].pixelChanges,n);stats[j].maxMAE=Math.max(stats[j].maxMAE,sum/(390*220*3));}}
  const pct=(values,p)=>values.slice().sort((a,b)=>a-b)[Math.ceil(values.length*p)-1];
  return stats.map((s,i)=>({...s,name:names[i],prepareP95:pct(s.prepare,.95),drawP95:pct(s.draw,.95),prepare:undefined,draw:undefined}));
 });console.log('V272_RENDER_COMPARISON '+JSON.stringify(result));assert.equal(result[1].pixelChanges,0,'skip fully collapsed vertices must preserve exact pixels');assert.equal(result[1].triangles,result[0].triangles);
}finally{await browser.close();}
