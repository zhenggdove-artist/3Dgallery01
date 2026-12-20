import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';

const root=new URL('../',import.meta.url);
const safari=process.env.PAPER_ENGINE==='webkit';
const browser=safari?await webkit.launch({headless:true}):await chromium.launch({headless:true, ...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><script type="module">import {openPaperEditor} from "/src/paper-editor.js";import {evaluateDrawing,traitsForDrawing} from "/src/shared/monster-drawing-score.js";window.openDrawing=()=>openPaperEditor({ui:{world:{profile:{key:"brush-test"}},closePanel(){},toast(){}},sendAction:async(action,data)=>{window.submission={action,data};const {score,comment}=evaluateDrawing(data.paper.evaluation);return {guardSummoned:true,level:traitsForDrawing(score).level,drawingScore:score,drawingComment:comment};},redeem:true});openDrawing();window.ready=true;</script>';
async function exercise(baseline=null){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('http://paper.test/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:html});
  // Stub the unneeded inventory icon and upload transport, not the editor,
  // actual 2D canvas APIs, or animated wanted frame.
  if(path==='/src/bag-view.js')return route.fulfill({contentType:'application/javascript',body:'export const monsterIcon="MONSTER";'});
  if(path==='/src/media-ui.js')return route.fulfill({contentType:'application/javascript',body:'export async function uploadEncodedMedia(_network,blob){return {type:blob.type,id:"00000000-0000-4000-8000-000000000010"};}'});
  if(!path.startsWith('/src/'))return route.abort();
  const body=path==='/src/paper-editor.js'&&baseline?baseline:await readFile(new URL(path.substring(1),root),'utf8');
  return route.fulfill({contentType:'application/javascript',body});
 });
 await page.goto('http://paper.test/');await page.waitForFunction(()=>window.ready);
 const result=await page.evaluate(async(isBaseline)=>{
  const dlg=document.querySelector('#paper-editor'),c=dlg.querySelector('[data-sheet]'),ctx=c.getContext('2d');
  const r=c.getBoundingClientRect(),realRect=c.getBoundingClientRect.bind(c),realCopy=ctx.drawImage.bind(ctx);
  let reads=0,copies=0,brushWrites=0,fullWrites=0;
  const nativeStroke=CanvasRenderingContext2D.prototype.stroke;
  for(const method of ['drawImage','fill','getImageData','putImageData']){
   const native=CanvasRenderingContext2D.prototype[method];
   CanvasRenderingContext2D.prototype[method]=function(...args){
    if(this.canvas.width===256&&this.canvas.height===256)fullWrites++;
    return native.apply(this,args);
   };
  }
  CanvasRenderingContext2D.prototype.stroke=function(...args){if(this.canvas.width===256&&this.canvas.height===256)brushWrites++;return nativeStroke.apply(this,args);};
  c.getBoundingClientRect=()=>{reads++;return realRect();};
  ctx.drawImage=(...args)=>{copies++;return realCopy(...args);};
  // Deterministic pointer bursts emulate coalesced stylus samples without
  // dispatching a separate OS event for every point. The actual editor
  // handlers and Canvas2D compositor run, including the actual RAF callback.
  c.setPointerCapture=()=>{};
  const point=([x,y])=>({clientX:r.left+x*r.width/256,clientY:r.top+y*r.height/256});
  const fire=(type,xy,extra=[])=>{
   const e=new PointerEvent(type,{...point(xy),pointerId:7,pointerType:'pen',bubbles:true});
   if(extra.length)Object.defineProperty(e,'getCoalescedEvents',{value:()=>extra.map(point)});
   c.dispatchEvent(e);
  };
  const pixel=(x,y)=>[...ctx.getImageData(x,y,1,1).data];
  const hash=()=>{let n=2166136261;for(const v of ctx.getImageData(0,0,256,256).data)n=Math.imul(n^v,16777619);return n>>>0;};
  const click=sel=>dlg.querySelector(sel).click();
  // Build an outline and make the actual layer compositor mask the strokes.
  dlg.querySelector('[data-no-line]').checked=true;
  fire('pointerdown',[24,24]);for(const p of [[232,24],[232,232],[24,232]])fire('pointermove',p);fire('pointerup',[24,24]);
  click('[data-tab="3"]');
  const picker=dlg.querySelector('[data-color]');copies=0;
  for(let i=0;i<16;i++){picker.value='#'+(0x11aa11+i*0x101).toString(16).padStart(6,'0');picker.dispatchEvent(new Event('input'));}
  const colorBefore=copies;await new Promise(resolve=>requestAnimationFrame(resolve));const colorAfter=copies;
  picker.dispatchEvent(new Event('change'));click('[data-tab="1"]');
  const initial=hash(),stats=[];
  let lastBefore=initial,lastAfter=initial;
  for(let s=0;s<24;s++){
   const y=38+s*7;lastBefore=hash();reads=0;copies=0;brushWrites=0;
   const start=performance.now();
   fire('pointerdown',[30,y]);
   // Most samples are intermediate coalesced points, not event endpoints.
   for(let i=0;i<30;i++){
    const x=30+i*6;
    fire('pointermove',[x+5,y+2],[[x+1,y-2],[x+2,y+1],[x+3,y],[x+4,y+1]]);
   }
   const before=copies,brushBefore=brushWrites,dispatchMs=performance.now()-start;
   await new Promise(resolve=>requestAnimationFrame(resolve));
   const after=copies,partial=hash();
   fire('pointerup',[209,y+2]);await new Promise(resolve=>requestAnimationFrame(resolve));lastAfter=hash();
   assertSame(partial,lastAfter,'partial and complete raster must match exactly');
   stats.push({before,after,reads,dispatchMs,brushBefore});
  }
  function assertSame(a,b,msg){if(a!==b)throw Error(msg+': '+a+' != '+b);}
  click('[data-undo]');assertSame(hash(),lastBefore,'undo');click('[data-redo]');assertSame(hash(),lastAfter,'redo');
  click('[data-erase]');fire('pointerdown',[90,80]);fire('pointermove',[160,80]);fire('pointerup',[160,80]);await new Promise(resolve=>requestAnimationFrame(resolve));const erased=hash();
  if(erased===lastAfter)throw Error('eraser did not change texture');
  click('[data-undo]');assertSame(hash(),lastAfter,'undo eraser');
  // Queue 8 complete distinct outline strokes without allowing even one frame.
  // The earlier release must never synchronously snapshot, fill or block the
  // subsequent pointer down. Each remains independently undoable.
  click('[data-tab="0"]');dlg.querySelector('[data-no-line]').checked=true;
  const beforeRapid=hash();brushWrites=0;fullWrites=0;copies=0;
  for(let i=0;i<8;i++){
   const x=4+i*29;
   fire('pointerdown',[x,2]);fire('pointermove',[x+12,2]);
   fire('pointermove',[x+12,15]);fire('pointerup',[x,15]);
  }
  const rapidInput={brushWrites,fullWrites,copies};
  await new Promise(resolve=>requestAnimationFrame(resolve));const rapidHash=hash();
  if(rapidHash===beforeRapid)throw Error('eight rapid outlines were not rasterized');
  for(let i=0;i<8;i++)if(pixel(10+i*29,8)[3]!==255)throw Error('rapid stroke '+i+' lost');
  click('[data-undo]');if(pixel(10+7*29,8)[3]!==0||pixel(10+6*29,8)[3]!==255)throw Error('rapid undo removed wrong stroke');
  click('[data-redo]');assertSame(hash(),rapidHash,'rapid redo');
  for(let i=0;i<8;i++)click('[data-undo]');
  assertSame(hash(),beforeRapid,'eight independent undo operations');
  click('[data-tab="1"]');
  if(!isBaseline&&(rapidInput.brushWrites||rapidInput.fullWrites||rapidInput.copies))throw Error('raster work ran inside rapid pointer burst '+JSON.stringify(rapidInput));
  const beforeClose=hash(),outside=pixel(4,4),inside=pixel(125,125);
  click('[data-close]');await new Promise(resolve=>requestAnimationFrame(resolve));window.openDrawing();
  const reopened=document.querySelector('#paper-editor [data-sheet]').getContext('2d'),reopenedData=reopened.getImageData(0,0,256,256).data;
  let reopenedHash=2166136261;for(const v of reopenedData)reopenedHash=Math.imul(reopenedHash^v,16777619);
  assertSame(reopenedHash>>>0,beforeClose,'draft round trip');
  return {stats,initial,lastAfter,outside,inside,colorBefore,colorAfter,rapidInput,rapidHash};
 },!!baseline);
 if(!baseline){
  await page.locator('#paper-editor [data-name]').fill('Latency fixture');
  await page.locator('#paper-editor [data-save]').click();
  await page.locator('#paper-drawing-review').waitFor({state:'visible'});
  const data=await page.evaluate(()=>({submission:window.submission,review:document.querySelector('#paper-drawing-review').textContent}));
  const e=data.submission.data.paper.evaluation;
  assert.equal(data.submission.action,'redeem-monster-scroll');assert.equal(e.version,2);
  assert.ok(e.trace.steps>3500&&e.trace.strokes>=24);assert.ok(e.pixels.coverage>.5&&e.pixels.grid>=12);
  assert.match(data.review,/AI artistic rating|AI 藝術性評分/);assert.match(data.review,/\/ 100/);assert.match(data.review,/Lv /);
  assert.ok(JSON.stringify(e).length<1000,'only compact counters and pixel stats are sent');
  await page.locator('#paper-drawing-review button').click();
  await page.locator('#paper-drawing-review').waitFor({state:'detached'});
 }
 await page.close();assert.deepEqual(errors,[]);return result;
}
try{
 const result=await exercise();
 assert.equal(result.outside[3],0);assert.equal(result.inside[3],255);
 assert.notEqual(result.initial,result.lastAfter);
 assert.equal(result.colorBefore,0);assert.equal(result.colorAfter,1);
 for(const x of result.stats){assert.equal(x.brushBefore,0,'no SVG/canvas strokes in pointer event');assert.equal(x.before,0,'no composition in input handler');assert.equal(x.after,1,'one display copy per RAF');assert.equal(x.reads,1,'one layout read per captured stroke');}
 if(process.env.PAPER_BASELINE){
  const old=await exercise(await readFile(process.env.PAPER_BASELINE,'utf8'));
  assert.equal(result.lastAfter,old.lastAfter,'all composed pixels match the prior implementation');
  assert.equal(result.rapidHash,old.rapidHash,'fast-completed outlines match earlier implementation');
  console.log(JSON.stringify({oldCopiesPerBurst:old.stats[0].after,newCopiesPerBurst:result.stats[0].after,oldLayoutReads:old.stats[0].reads,newLayoutReads:result.stats[0].reads,oldLastDispatchMs:old.stats.at(-1).dispatchMs,newLastDispatchMs:result.stats.at(-1).dispatchMs,pixelsMatch:true,oldRapidInput:old.rapidInput,newRapidInput:result.rapidInput}));
 }
 console.log('PAPER_BRUSH_BATCH_OK: 24 strokes, 3600+ coalesced samples, eight rapid outlines with zero raster calls in input handlers, independent undo/redo, exact pixels, eraser, draft.');
}finally{await browser.close();}
