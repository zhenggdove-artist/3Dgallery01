import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.TEMPLE_SITE||'http://127.0.0.1:8000';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage();
 await page.route(base+'/wall-paint-performance-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><canvas></canvas><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>'}));
 await page.goto(base+'/wall-paint-performance-fixture');
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{CityWallPaint}=await import('/src/city-wall-paint.js'),{CityWallPainter}=await import('/src/city-wall-painter.js'),{CITY_LOTS,cityPaintHit,cityWallPoint}=await import('/src/shared/city-layout.js');
  const lot=CITY_LOTS[0],city={damage:{}},paint=new CityWallPaint(new T.Group(),city);
  const slot=paint.slot(lot.id,'front'),history=Array.from({length:95},(_,i)=>({id:'archive-'+i,owner:'artist-'+i%3,tool:'brush',size:.13,color:i%2?'#dd4433':'#7777ff',points:[[.04+(i%15)*.05,.08+Math.floor(i/15)*.125],[.12+(i%15)*.05,.18+Math.floor(i/15)*.125]]}));
  slot.strokes=history;
  const view={eye:new T.Vector3(0,0,0),distance:Infinity};
  const drain=()=>paint.updateResidency(view,performance.now()+300);
  const pixels=()=>new Uint8Array(slot.raster.texture.image.data);
  let strokes=0,reads=0;
  const nativeStroke=CanvasRenderingContext2D.prototype.stroke,nativeRead=CanvasRenderingContext2D.prototype.getImageData;
  CanvasRenderingContext2D.prototype.stroke=function(...a){strokes++;return nativeStroke.apply(this,a);};
  CanvasRenderingContext2D.prototype.getImageData=function(...a){reads++;return nativeRead.apply(this,a);};
  const preview={lotId:lot.id,wall:'front',owner:'artist-1',clientId:'new-brush',tool:'brush',color:'#00cc66',size:.3,points:[[.1,.1]]};
  // Actual pointer-preview entry point. Old path drew the archive for each event.
  for(let frame=0;frame<10;frame++){
   for(let i=0;i<10;i++){preview.points.push([.12+(frame*10+i)*.007,.1+(frame*10+i)*.007]);paint.preview(preview);}
   if(reads!==frame)throw Error('pointer event performed raster readback before the frame');
   drain();
  }
  const live=pixels(),actual={strokes,reads};
  if(actual.strokes>110||actual.reads!==10)throw Error('archive replayed in the live pointer loop: '+JSON.stringify(actual));
  // Baseline: same original painter and raster, but full canonical replay.
  paint.clearDrawingHistory();slot.preview=null;slot.strokes=[...history,preview];strokes=reads=0;paint.draw(slot);
  const canonical=pixels(),baseline={strokes,reads};
  let delta=0;for(let i=0;i<canonical.length;i++)if(canonical[i]!==live[i])delta++;
  if(delta)throw Error('live and full replay pixels differ: '+delta);
  // Real pending/ack endpoints preserve the stroke during roundtrip.
  slot.strokes=history;paint.preview(preview);paint.queuePreview(preview);drain();
  const pending=pixels();paint.ackPreview(preview,{...preview,id:'server-paint-1'});drain();
  const ack=pixels();if(pending.some((p,i)=>p!==ack[i])||ack.some((p,i)=>p!==canonical[i]))throw Error('pending/ack pixel parity');
  // Owner-scoped erasers preserve the original reverse ordering.
  const erase={lotId:lot.id,wall:'front',owner:'artist-1',clientId:'eraser',tool:'eraser',eraseOwn:true,color:'#000000',size:.4,points:[[.15,.15],[.45,.45]]};
  paint.preview(erase);drain();const erased=pixels();
  paint.clearDrawingHistory();slot.preview=null;slot.strokes=[...slot.strokes,erase];paint.draw(slot);
  const erasedCanonical=pixels();if(erased.some((p,i)=>p!==erasedCanonical[i]))throw Error('scoped eraser pixel parity');
  CanvasRenderingContext2D.prototype.stroke=nativeStroke;CanvasRenderingContext2D.prototype.getImageData=nativeRead;
  // Find a real clear facade ray whose camera begins >18m from surface.
  const candidates=[];
  for(const l of CITY_LOTS){
   const point=cityWallPoint(l,'front',.5,.5),direction=[-Math.sin(l.yaw),0,-Math.cos(l.yaw)],origin=point.map((p,i)=>p-direction[i]*35);
   const hit=cityPaintHit(origin,direction,80,{},100,.033);
   if(hit&&hit.wall!=='roof'&&!hit.wall.startsWith('sign-')&&hit.distance>18&&hit.distance<65)candidates.push({origin,direction,hit});
  }
  if(!candidates.length)throw Error('no isolated far camera fixture');
  const {origin,direction,hit}=candidates[0];
  const painter=Object.create(CityWallPainter.prototype);
  let player=new T.Vector3(hit.position[0]-direction[0]*2,hit.position[1]-1.4,hit.position[2]-direction[2]*2);
  Object.assign(painter,{canvas:{getBoundingClientRect:()=>({width:100,height:100})},arena:{outerCity:{},world:{cityDamage:{},structures:[]}},controller:()=>({root:{position:player}}),screenRay:()=>({origin,direction}),space:{pickSurface:()=>null}});
  const farCameraHit=painter.pick({clientX:50,clientY:50});
  if(!farCameraHit||farCameraHit.lotId!==hit.lotId)throw Error('near actor with far camera cannot paint');
  const closeOrigin=hit.position.map((p,i)=>p-direction[i]*2);
  painter.screenRay=()=>({origin:closeOrigin,direction});
  player.set(hit.position[0]+100,hit.position[1]-1.4,hit.position[2]+100);
  if(painter.pick({clientX:50,clientY:50}))throw Error('distant actor painted through nearby camera');
  paint.disposeSlot(slot);
  return {actual,baseline,baselinePreviousPointerReplay:baseline.strokes*100,baselinePreviousReadbacks:100,pixelParity:true,actorReach:true};
 });
 assert.equal(result.pixelParity,true);assert.equal(result.actorReach,true);
 console.log('WALL_PAINT_FRAME_CACHE_OK',JSON.stringify(result));
}finally{await browser.close();}
