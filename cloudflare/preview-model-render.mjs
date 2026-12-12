// Build machine only. Render every actual triangle and texture once, not in the game.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
export async function renderModelSnapshot(raw){
 const vendor=resolve('vendor/three'),server=createServer(async(req,res)=>{
  try{
   const path=new URL(req.url,'http://localhost').pathname;
   if(path==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>');return;}
   if(path==='/model.glb'){res.setHeader('Content-Type','model/gltf-binary');res.end(raw);return;}
   if(!path.startsWith('/vendor/three/'))throw Error('not found');
   const file=resolve('.'+path);if(!file.startsWith(vendor+sep))throw Error('not found');
   res.setHeader('Content-Type',extname(file)==='.wasm'?'application/wasm':'text/javascript');res.end(await readFile(file));
  }catch{res.statusCode=404;res.end();}
 });
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
 let browser;
 try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
  const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
  const result=await page.evaluate(async()=>{
   const THREE=await import('three'),{GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js'),{DRACOLoader}=await import('three/addons/loaders/DRACOLoader.js'),{MeshoptDecoder}=await import('three/addons/libs/meshopt_decoder.module.js');
   const draco=new DRACOLoader().setDecoderPath('/vendor/three/examples/jsm/libs/draco/').setWorkerLimit(1);
   const loader=new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
   const {scene:model}=await loader.loadAsync('/model.glb');
   const scene=new THREE.Scene();scene.background=new THREE.Color(0xdedede);scene.add(model);
   const box=new THREE.Box3().setFromObject(model,true),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());if(box.isEmpty()||!Number.isFinite(size.length()))throw Error('Invalid model bounds');
   model.position.sub(center);model.updateMatrixWorld(true);
   const span=Math.max(size.x,size.y,size.z,.001);
   const camera=new THREE.OrthographicCamera(-span,span,span,-span,.001,span*12);
   camera.position.set(1.3,.75,1.8).normalize().multiplyScalar(span*3);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
   // Fit projected bounds exactly, preserving the entire silhouette.
   const projected=new THREE.Box3(),worldBox=new THREE.Box3().setFromObject(model,true);
   for(const x of [worldBox.min.x,worldBox.max.x])for(const y of [worldBox.min.y,worldBox.max.y])for(const z of [worldBox.min.z,worldBox.max.z])projected.expandByPoint(new THREE.Vector3(x,y,z).applyMatrix4(camera.matrixWorldInverse));
   const c=projected.getCenter(new THREE.Vector3()),extent=projected.getSize(new THREE.Vector3()),half=Math.max(extent.x,extent.y,.001)*.55;
   camera.left=c.x-half;camera.right=c.x+half;camera.top=c.y+half;camera.bottom=c.y-half;camera.updateProjectionMatrix();
   scene.add(new THREE.HemisphereLight(0xffffff,0x777777,2.0));const light=new THREE.DirectionalLight(0xffffff,2.0);light.position.set(3,5,4);scene.add(light);
   const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(288,288,false);renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;
   renderer.render(scene,camera);
   const canvas=document.createElement('canvas');canvas.width=canvas.height=96;const ctx=canvas.getContext('2d');ctx.drawImage(renderer.domElement,0,0,96,96);
   const pixels=ctx.getImageData(0,0,96,96).data;let foreground=0;for(let i=0;i<pixels.length;i+=4)if(Math.abs(pixels[i]-222)+Math.abs(pixels[i+1]-222)+Math.abs(pixels[i+2]-222)>30)foreground++;
   if(foreground<80)throw Error('Model thumbnail is empty or nearly invisible: '+foreground);
   let output;for(const q of [.85,.7,.5,.3]){output=canvas.toDataURL('image/jpeg',q).split(',')[1];if(output.length<=10920)break;}
   renderer.dispose();renderer.forceContextLoss();draco.dispose();return output;
  });
  const bytes=Buffer.from(result,'base64');if(bytes.length>8192||bytes.length<12)throw Error('Model snapshot exceeds limit');return bytes;
 }finally{if(browser)await browser.close();await new Promise(ok=>server.close(ok));}
}
