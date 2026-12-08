import assert from 'node:assert/strict';import {chromium,webkit} from 'playwright';
const site='http://127.0.0.1:8000',engine=process.argv[2]||'chromium';
for(let i=0;i<80;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try{const page=await browser.newPage(),faults=[];page.on('pageerror',e=>faults.push(e.message));
 await page.route('**/v316-rubble-probe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js"}}</script>'}));
 await page.goto(site+'/v316-rubble-probe.html');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{CITY_LOTS}=await import('/src/shared/city-layout.js'),{buildBrokenStructure,packStaticRubblePiece,packedRubbleMaterial}=await import('/src/city-ruins-vfx.js');
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(192,144);const scene=new T.Scene();scene.background=new T.Color('#191939');scene.add(new T.HemisphereLight('#ffeedd','#202030',2));const light=new T.DirectionalLight(0xffffff,1.5);light.position.set(3,8,5);scene.add(light);
  const camera=new T.PerspectiveCamera(48,4/3,.1,100),material=packedRubbleMaterial(),gl=renderer.getContext(),rows=[];
  const draw=()=>{renderer.render(scene,camera);const pixels=new Uint8Array(192*144*4);gl.readPixels(0,0,192,144,gl.RGBA,gl.UNSIGNED_BYTE,pixels);if(gl.getError())throw Error('GL error');return {pixels,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};};
  for(const [lotIndex,index] of [[0,0],[1,1],[2,2],[3,3]]){
   const lot=CITY_LOTS[lotIndex],root=buildBrokenStructure(lot,index,4,3,5,lot.color);root.scale.set(.88,.17,.86);root.rotation.set(.11,.23,-.12);root.position.set(.35,.26,-.17);scene.add(root);
   const views=[[5,3,7],[-5,2,7],[3,5,-7]],before=[];
   for(const view of views){camera.position.set(...view);camera.lookAt(0,.3,0);before.push(draw());}
   const packed=packStaticRubblePiece(root,material);if(!packed)throw Error('factory piece was not packed');
   for(let i=0;i<views.length;i++){camera.position.set(...views[i]);camera.lookAt(0,.3,0);const after=draw(),prior=before[i];let changed=0,large=0,max=0,sum=0;for(let j=0;j<after.pixels.length;j++){const delta=Math.abs(after.pixels[j]-prior.pixels[j]);if(delta)changed++;if(delta>8)large++;max=Math.max(max,delta);sum+=delta;}
    rows.push({lotIndex,index,view:i,callsBefore:prior.calls,callsAfter:after.calls,trianglesBefore:prior.triangles,trianglesAfter:after.triangles,changed,large,max,mean:sum/after.pixels.length,sourceBytes:packed.oldBytes,packedBytes:packed.bytes});
   }
   root.removeFromParent();packed.mesh.geometry.dispose();
  }
  material.dispose();renderer.dispose();renderer.forceContextLoss();return rows;
 });
 console.log('V316_RUBBLE_PARITY '+JSON.stringify(result));assert.deepEqual(faults,[]);for(const row of result){assert.equal(row.trianglesBefore,row.trianglesAfter);assert.equal(row.callsAfter,1);assert.ok(row.callsBefore>row.callsAfter);assert.ok(row.mean<.15&&row.large<=32,JSON.stringify(row));}
}finally{await browser.close();}
