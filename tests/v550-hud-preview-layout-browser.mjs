import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {readFile} from 'node:fs/promises';
const base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000',engine=process.argv[2]||'chromium';
const styles=['styles.css','src/reletter/fonts.css','reletter-theme.css','gun.css','sketch-hud.css','fidelity-ui.css','wing-atelier.css','wall-paint.css','wanted-list.css'];
const index=await readFile(new URL('../index.html',import.meta.url),'utf8');
const hud=index.slice(index.indexOf('<section id="hud"'),index.indexOf('<!-- Purchase status must be outside #hud:')).replace('<section id="hud" hidden>','<section id="hud">');
const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+styles.map(p=>'<link rel="stylesheet" href="/'+p+'">').join('')+'<script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>'+hud;
const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{channel:'chrome'}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const device of [{viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:3},{viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:2},{viewport:{width:1280,height:800},deviceScaleFactor:1}]){
  const page=await browser.newPage(device);
  try{
   await page.route(base+'/v550-hud-preview-fixture',r=>r.fulfill({contentType:'text/html',body:html}));await page.goto(base+'/v550-hud-preview-fixture');
   const report=await page.evaluate(async()=>{
    const T=await import('three'),{VitalModels}=await import('/src/vital-models.js'),{itemPreview,releaseIdleItemPreviewRenderer}=await import('/src/item-preview.js'),{acquireAuxiliaryRenderer,releaseAuxiliaryRenderer,auxiliaryRendererDiagnostics}=await import('/src/auxiliary-renderer.js');
    const hud=new VitalModels(new T.CylinderGeometry(.65,.65,.12,12),new T.MeshBasicMaterial({color:0xeac357}));hud.draw();
    const native=hud.renderer.domElement,host=document.getElementById('vital-models'),rect=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height];};
    const baseline=rect(native),beforeHost=rect(host),vis=()=>[native.style.display,hud.canvas.style.display];
    // Actual fresh mask generated in the same preview queue as after a drawing
    // save. 768px portrait, not a simulated CSS resize.
    document.body.classList.add('panel-open','panel-wing-painter');
    const url=await itemPreview({id:'painted-mask-00000000-0000-4000-8000-000000000550',name:'HUD regression',slot:'head',design:'painted-mask',color:'#fff',updatedAt:Date.now(),strokes:[{tool:'pen',opacity:1,color:'#b82f40',size:25,points:[[.2,.3],[.7,.5]]}]});
    if(!url)throw Error('Actual painted mask preview could not render');
    const img=new Image();img.src=url;await img.decode();const previewSize=[img.naturalWidth,img.naturalHeight];
    const inPreview={css:[native.style.width,native.style.height],render:[native.width,native.height],visibility:vis()};
    releaseIdleItemPreviewRenderer();document.body.classList.remove('panel-open','panel-wing-painter');hud.draw();
    const after=rect(native),restoredHost=rect(host),postCss=[native.style.width,native.style.height],postBuffer=[native.width,native.height];
    // Guard against a future preview accidentally setting CSS dimensions again.
    const borrow=acquireAuxiliaryRenderer();borrow.setSize(768,768);releaseAuxiliaryRenderer(borrow);hud.draw();
    const defensive=rect(native),contexts=auxiliaryRendererDiagnostics(),gl=hud.renderer.getContext().getError();
    releaseAuxiliaryRenderer(hud.renderer);
    return {baseline,beforeHost,previewSize,inPreview,after,restoredHost,postCss,postBuffer,defensive,contexts,gl};
   });
   console.log('V550_HUD_PREVIEW_LAYOUT='+JSON.stringify({engine,viewport:device.viewport,...report}));
   assert.deepEqual(report.previewSize,[768,768]);assert.deepEqual(report.baseline.slice(2),[48,96]);assert.deepEqual(report.after,report.baseline);assert.deepEqual(report.restoredHost,report.beforeHost);assert.deepEqual(report.defensive,report.baseline);assert.equal(report.contexts.contexts,1);assert.equal(report.contexts.owners,1);assert.equal(report.gl,0);
  }finally{await page.close();}
 }
}finally{await browser.close();}
