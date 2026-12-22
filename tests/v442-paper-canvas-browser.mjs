import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium,webkit} from 'playwright';

const root=new URL('../',import.meta.url);
const safari=process.env.PAPER_ENGINE==='webkit';
const browser=safari?await webkit.launch({headless:true}):await chromium.launch({headless:true, ...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:existsSync(chromium.executablePath())?{}:{channel:'chrome'}),args:['--no-sandbox','--disable-dev-shm-usage']});
const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><script type="module">import {openPaperEditor} from "/src/paper-editor.js";import {evaluateDrawing,traitsForDrawing} from "/src/shared/monster-drawing-score.js";window.openDrawing=()=>openPaperEditor({ui:{world:{profile:{key:"brush-test"}},closePanel(){},toast(){}},sendAction:async(action,data)=>{window.submission={action,data};const {score,comment}=evaluateDrawing(data.paper.evaluation);return {guardSummoned:true,level:traitsForDrawing(score).level,drawingScore:score,drawingComment:comment};},redeem:true});openDrawing();window.ready=true;</script>';
async function exercise(baseline=null,boss=false){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('http://paper.test/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:boss?html.replace('redeem:true','redeem:true,boss:true'):html});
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
  if(!isBaseline){
   const fill=dlg.querySelector('[data-fill-closed]');
   if(fill.checked)throw Error('auto fill should be opt in');
   const drawFace=()=>{fire('pointerdown',[24,24]);for(const p of [[232,24],[232,232],[24,232]])fire('pointermove',p);fire('pointerup',[27,24]);};
   drawFace();await new Promise(resolve=>requestAnimationFrame(resolve));
   if(pixel(125,125)[3]||!pixel(24,120)[3])throw Error('unchecked fill changed the face or removed its ink');
   click('[data-undo]');click('[data-fill-closed]');
   drawFace();await new Promise(resolve=>requestAnimationFrame(resolve));
   if(!pixel(125,125)[3])throw Error('touching endpoints did not fill with the option checked');
   click('[data-undo]');
   const widthControl=dlg.querySelector('[data-size]');
   widthControl.value=1;widthControl.dispatchEvent(new Event('input'));
   const drawSideJoin=end=>{
    fire('pointerdown',[52,21]);for(const p of [[52,231],[205,231],[205,91]])fire('pointermove',p);
    fire('pointerup',[end,91]);
   };
   drawSideJoin(54);await new Promise(requestAnimationFrame);
   if(pixel(128,155)[3])throw Error('a 2px gap filled at 1px');
   click('[data-undo]');
   drawSideJoin(52.7);await new Promise(requestAnimationFrame);
   if(!pixel(128,155)[3]||pixel(95,50)[3]||!pixel(52,50)[3])throw Error('1px middle join did not fill only its loop and preserve the lead-in');
   click('[data-undo]');
   widthControl.value=5;widthControl.dispatchEvent(new Event('input'));
   // Open on release: keep the authored pixels, never draw the diagonal
   // between the endpoints or fill its triangle. Undo/redo preserves that.
   for(const hide of [false,true]){
    dlg.querySelector('[data-no-line]').checked=hide;
    const pristine=hash();
    fire('pointerdown',[20,20]);fire('pointermove',[190,20]);fire('pointerup',[190,190]);
    await new Promise(resolve=>requestAnimationFrame(resolve));
    const opened=hash();
    if(pixel(95,20)[3]===0||pixel(100,100)[3]!==0||pixel(155,65)[3]!==0)throw Error('open outline was lost or auto-bridged/filled');
    click('[data-undo]');assertSame(hash(),pristine,'undo open outline');
    click('[data-redo]');assertSame(hash(),opened,'redo open outline');
    click('[data-undo]');
   }
  }
  if(!isBaseline){
   const widthControl=dlg.querySelector("[data-size]");
   const draw=async points=>{fire('pointerdown',points[0]);for(const p of points.slice(1,-1))fire('pointermove',p);fire('pointerup',points.at(-1));await new Promise(requestAnimationFrame);};
   dlg.querySelector('[data-no-line]').checked=false;
   // Half a logical pixel must be visibly finer than 1px, not just
   // accepted by the slider. Closed/crossing faces still fill at that width.
   const columnInk=()=>[18,19,20,21,22].reduce((sum,y)=>sum+pixel(100,y)[3],0);
   widthControl.value=.5;widthControl.dispatchEvent(new Event('input'));
   await draw([[40,20],[190,20]]);
   const halfInk=columnInk();click('[data-undo]');
   widthControl.value=1;widthControl.dispatchEvent(new Event('input'));
   await draw([[40,20],[190,20]]);
   if(!(halfInk>0&&halfInk<columnInk()))throw Error('0.5px outline did not render finer than 1px');
   click('[data-undo]');
   widthControl.value=.5;widthControl.dispatchEvent(new Event('input'));
   await draw([[40,40],[190,40],[190,190],[40,190],[40,42]]);
   if(pixel(100,100)[3])throw Error('0.5px open gap was artificially closed');
   click('[data-undo]');
   await draw([[20,20],[100,100],[20,100],[100,20],[20,20],[140,20]]);
   if(!pixel(55,32)[3]||!pixel(55,85)[3]||pixel(110,60)[3])throw Error('0.5px diagonal figure-eight did not fill both faces');
   click('[data-undo]');
   await draw([[30,30],[30,145],[120,145]]);
   widthControl.value=1;widthControl.dispatchEvent(new Event('input'));
   await draw([[120,145],[120,65],[30,65],[15,80]]);
   if(!pixel(75,105)[3]||pixel(75,45)[3])throw Error('1px stroke could not close earlier 0.5px line');
   click('[data-undo]');click('[data-undo]');

   widthControl.value=1;widthControl.dispatchEvent(new Event('input'));
   await draw([[20,20],[20,100],[75,100],[75,45],[20,45],[20,20],[130,20],[130,100],[185,100],[185,45],[130,45],[130,20],[230,16]]);
   if(!pixel(45,70)[3]||!pixel(155,70)[3]||pixel(105,70)[3])throw Error('intermediate multiple closures not filled independently');
   click('[data-undo]');
   await draw([[20,20],[100,100],[20,100],[100,20],[20,20],[140,20]]);
   if(!pixel(55,32)[3]||!pixel(55,85)[3]||pixel(110,60)[3])throw Error('1px diagonal crossing failed to fill both faces');
   click('[data-undo]');
   await draw([[30,30],[30,145],[120,145]]);
   await draw([[120,145],[120,65],[30,65],[15,80]]);
   if(!pixel(75,105)[3]||pixel(75,45)[3])throw Error('separate-stroke closure failed');
   click('[data-undo]');click('[data-undo]');
   await draw([[30,30],[180,30]]);
   widthControl.value=15;widthControl.dispatchEvent(new Event('input'));
   click('[data-erase]');await draw([[90,15],[90,45]]);
   if(pixel(90,30)[3]||!pixel(60,30)[3])throw Error('outline eraser failed');
   click('[data-undo]');if(!pixel(90,30)[3])throw Error('outline eraser undo failed');
   click('[data-undo]');click('[data-erase]');
   widthControl.value=5;widthControl.dispatchEvent(new Event('input'));
  }
  if(!isBaseline){
   // The hidden-line option must remove the complete brush footprint,
   // not only its interior half. Reproduce the real mobile HUD assertion
   // at both ordinary and thick widths, including both open tails of the same stroke.
   const widthControl=dlg.querySelector('[data-size]');
   dlg.querySelector('[data-no-line]').checked=true;
   for(const width of [0.5,5,20]){
    widthControl.value=width;widthControl.dispatchEvent(new Event('input'));
    fire('pointerdown',[40,12]);for(const p of [[40,40],[210,40],[210,210],[40,210],[40,40]])fire('pointermove',p);fire('pointerup',[100,12]);
    await new Promise(requestAnimationFrame);
    if(pixel(128,128)[3]!==255||pixel(40-Math.floor(width/2),128)[3]!==0||pixel(40,128)[3]!==0||pixel(40,14)[3]||pixel(90,17)[3])throw Error('hidden outline retained outer brush pixels or same-stroke tails at width '+width);
    click('[data-undo]');
   }
   widthControl.value=5;widthControl.dispatchEvent(new Event('input'));
  }

  if(!isBaseline){
   // Actual canvas antialiasing at thin and very thick closed edges,
   // especially convex corners. The display mask must leave no fringe.
   const {outlineExterior,newlyClosedOutline,hideFilledOutline}=await import('/src/shared/drawing-outline.js');
   for(const shape of ['square','diagonal','circle'])for(const width of [1,5,20,60]){
    const scratch=document.createElement('canvas');scratch.width=scratch.height=256;
    const c=scratch.getContext('2d');c.lineWidth=width;c.lineJoin=c.lineCap='round';c.beginPath();
    if(shape==='square'){c.moveTo(60,60);c.lineTo(190,60);c.lineTo(190,190);c.lineTo(60,190);c.closePath();}
    else if(shape==='diagonal'){c.moveTo(50,127);c.lineTo(127,50);c.lineTo(205,127);c.lineTo(127,205);c.closePath();}
    else c.arc(128,128,70,0,Math.PI*2);
    c.stroke();
    const ink=c.getImageData(0,0,256,256).data,before=outlineExterior(new Uint8Array(ink.length),256,256);
    const {inside,count}=newlyClosedOutline(before,ink,256,256),fill=new Uint8ClampedArray(ink.length);
    if(!count)throw Error('closed fixture failed '+shape+' '+width);
    for(let i=0;i<inside.length;i++)if(inside[i])fill[i*4+3]=255;
    const visible=hideFilledOutline(ink.slice(),fill,256,256);
    for(let i=3;i<visible.length;i+=4)if(visible[i])throw Error('visible outline fringe '+shape+' '+width);
    if(!ink.some((v,i)=>i%4===3&&v))throw Error('original outline mutated');
    scratch.width=scratch.height=0;
   }
   // The checkbox is a brush-mode switch for future strokes. Existing
   // ordinary outlines must never disappear just by checking it, and
   // completed no-line strokes don't reappear when the switch is unchecked.
   const noLine=dlg.querySelector('[data-no-line]'),width=dlg.querySelector('[data-size]');
   const setHidden=v=>{noLine.checked=v;noLine.dispatchEvent(new Event('change'));};
   const draw=async points=>{fire('pointerdown',points[0]);for(const p of points.slice(1,-1))fire('pointermove',p);fire('pointerup',points.at(-1));await new Promise(requestAnimationFrame);};
   setHidden(false);width.value=5;width.dispatchEvent(new Event('input'));
   await draw([[20,20],[100,20],[100,100],[20,100],[20,20]]);
   const ordinary=hash();
   if(!pixel(50,20)[3]||!pixel(50,50)[3])throw Error('ordinary outline missing');
   setHidden(true);assertSame(hash(),ordinary,'checking never alters existing outlines');
   // Two new hidden strokes close a face. Both segments disappear only
   // once that face closes; unrelated earlier ordinary ink stays visible.
   await draw([[125,35],[125,150],[225,150]]);
   if(!pixel(125,80)[3])throw Error('open stroke was hidden before closure');
   width.value=1;width.dispatchEvent(new Event('input'));
   await draw([[225,150],[225,65],[125,65]]);
   if(!pixel(170,100)[3]||pixel(125,100)[3]||pixel(225,100)[3]||!pixel(50,20)[3]||!pixel(125,40)[3])throw Error('new hidden cross-stroke closure did not preserve earlier outlines or open tail');
   const hidden=hash();setHidden(false);assertSame(hash(),hidden,'unchecking never reveals earlier hidden strokes');
   // Whole-stroke hiding must survive multiple render frames and preserve
   // an independently drawn line even when crossed by the hidden tail.
   width.value=5;width.dispatchEvent(new Event('input'));
   await draw([[12,190],[120,190]]);
   const withLine=hash();setHidden(true);
   fire('pointerdown',[15,175]);fire('pointermove',[45,208]);
   await new Promise(requestAnimationFrame);
   if(!pixel(22,183)[3])throw Error('active stroke was invisible before pointer release');
   for(const p of [[105,208],[105,245],[45,245],[45,208]])fire('pointermove',p);
   await new Promise(requestAnimationFrame);
   fire('pointerup',[18,235]);await new Promise(requestAnimationFrame);
   if(!pixel(75,225)[3]||pixel(22,183)[3]||pixel(20,233)[3]||!pixel(29,190)[3])throw Error('whole-stroke tails or prior overlapping ordinary line incorrect');
   const whole=hash();click('[data-undo]');assertSame(hash(),withLine,'undo restores prior line');
   click('[data-redo]');assertSame(hash(),whole,'redo keeps whole stroke invisible');
   click('[data-undo]');click('[data-undo]');assertSame(hash(),hidden,'independent stroke undo');
   setHidden(false);
   // A subsequent ordinary stroke is visible even if the artist enables
   // no-line again; undo/redo retain the recorded brush mode.
   await draw([[26,160],[85,160],[85,230],[26,230],[26,160]]);
   if(!pixel(26,190)[3])throw Error('new ordinary stroke not visible');
   const visible=hash();setHidden(true);assertSame(hash(),visible,'later enable leaves both prior modes intact');
   click('[data-undo]');assertSame(hash(),hidden,'undo new ordinary stroke');
   click('[data-redo]');assertSame(hash(),visible,'redo retains ordinary mode despite current checkbox');
   for(let i=0;i<4;i++)click('[data-undo]');
   setHidden(false);width.value=5;width.dispatchEvent(new Event('input'));
   // A later hidden stroke may close against a prior visible path, but
   // only the hidden part disappears. Earlier visible segments remain.
   await draw([[40,35],[40,165],[150,165]]);
   setHidden(true);width.value=1;width.dispatchEvent(new Event('input'));
   await draw([[150,165],[150,65],[40,65]]);
   if(!pixel(100,115)[3]||!pixel(40,110)[3]||pixel(150,110)[3]||!pixel(40,40)[3])throw Error('hidden stroke erased an earlier ordinary edge or was still visible');
   const cross=hash();setHidden(false);assertSame(hash(),cross,'uncheck keeps mixed closure unchanged');
   click('[data-undo]');click('[data-undo]');
   setHidden(true);width.value=5;width.dispatchEvent(new Event('input'));
  }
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
   fire('pointermove',[x+12,15]);fire('pointermove',[x,15]);fire('pointerup',[x,2]);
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
  if(!isBaseline){
   picker.value='#093fea';picker.dispatchEvent(new Event('change'));
   const beforePinch=hash(),couldRedo=!dlg.querySelector('[data-redo]').disabled;
   const vp=dlg.querySelector('[data-viewport]'),base=vp.getBoundingClientRect();
   const makeTouch=(id,x,y)=>({identifier:id,target:c,clientX:base.left+x*base.width,clientY:base.top+y*base.height});
   const native=(type,changed,all)=>{
    const ev=new Event(type,{bubbles:true,cancelable:true});
    Object.defineProperties(ev,{changedTouches:{value:changed},touches:{value:all}});
    c.dispatchEvent(ev);
   };
   let a=makeTouch(31,.39,.45),b=makeTouch(32,.60,.45);
   native('touchstart',[a],[a]);a=makeTouch(31,.39,.50);native('touchmove',[a],[a]);
   await new Promise(resolve=>requestAnimationFrame(resolve));
   if(hash()===beforePinch)throw Error('first tentative stroke did not paint before pinch');
   native('touchstart',[b],[a,b]);
   a=makeTouch(31,.25,.50);b=makeTouch(32,.75,.50);native('touchmove',[a,b],[a,b]);
   await new Promise(resolve=>requestAnimationFrame(resolve));
   assertSame(hash(),beforePinch,'pinch rolled back first-finger ink');
   assertSame(!dlg.querySelector('[data-redo]').disabled,couldRedo,'pinch preserves redo');
   if(realRect().width<base.width*1.8)throw Error('native pinch did not zoom');
   native('touchend',[b],[a]);a=makeTouch(31,.34,.52);native('touchmove',[a],[a]);native('touchend',[a],[]);
   await new Promise(resolve=>requestAnimationFrame(resolve));
   assertSame(hash(),beforePinch,'remaining finger did not paint');
   // Correct source-space brush coordinates at the new CSS scale.
   picker.value='#093fea';picker.dispatchEvent(new Event('change'));
   const enlarged=realRect(),onPaper=(id,x,y)=>({identifier:id,target:c,clientX:enlarged.left+x/256*enlarged.width,clientY:enlarged.top+y/256*enlarged.height});
   a=onPaper(33,115,128);native('touchstart',[a],[a]);a=onPaper(33,140,128);native('touchmove',[a],[a]);native('touchend',[a],[]);
   await new Promise(resolve=>requestAnimationFrame(resolve));
   assertSame(pixel(128,128).slice(0,3).join(','),'9,63,234','zoomed touch paint maps to original pixels');
   click('[data-undo]');assertSame(hash(),beforePinch,'undo zoomed stroke');
   // Contracting two fingers returns to the full sheet; visual zoom is not
   // the physical monster size and must never change the saved bitmap.
   a=makeTouch(34,.20,.50);b=makeTouch(35,.80,.50);native('touchstart',[a,b],[a,b]);a=makeTouch(34,.425,.50);b=makeTouch(35,.575,.50);native('touchmove',[a,b],[a,b]);native('touchend',[a,b],[]);
   if(realRect().width>=base.width)throw Error('native pinch contraction did not zoom out');
   assertSame(hash(),beforePinch,'zoom out preserves every raster pixel');
   if(!dlg.querySelector('[data-zoom-status]').textContent.includes('%'))throw Error('missing pinch zoom status');
   // Once the undo ring is warm, keep drawing real mobile batches without
   // allocating a fresh 256px canvas for every tentative first-finger stroke.
   let allocations=0;
   const create=document.createElement;
   document.createElement=function(tag,...args){if(tag==='canvas')allocations++;return create.call(this,tag,...args);};
   const touchStroke=async i=>{
    const r=realRect(),y=.25+(i%12)*.027;
    const t=x=>({identifier:42,target:c,clientX:r.left+x*r.width,clientY:r.top+y*r.height});
    let finger=t(.28);native('touchstart',[finger],[finger]);finger=t(.62);native('touchmove',[finger],[finger]);
    await new Promise(resolve=>requestAnimationFrame(resolve));native('touchend',[finger],[]);
    await new Promise(resolve=>requestAnimationFrame(resolve));
   };
   try{
    for(let i=0;i<16;i++)await touchStroke(i);
    allocations=0;
    for(let i=0;i<24;i++)await touchStroke(i);
    assertSame(allocations,0,'warm touch history allocates no new canvas backing stores');
   }finally{document.createElement=create;}
  }
  const beforeClose=hash(),outside=pixel(4,4),inside=pixel(125,125);
  click('[data-close]');await new Promise(resolve=>requestAnimationFrame(resolve));window.openDrawing();
  const reopened=document.querySelector('#paper-editor [data-sheet]').getContext('2d'),reopenedData=reopened.getImageData(0,0,256,256).data;
  let reopenedHash=2166136261;for(const v of reopenedData)reopenedHash=Math.imul(reopenedHash^v,16777619);
  assertSame(reopenedHash>>>0,beforeClose,'draft round trip');
  return {stats,initial,lastAfter,outside,inside,colorBefore,colorAfter,rapidInput,rapidHash};
 },!!baseline);
 if(!baseline&&!safari){
  // The actual Chromium touch input path emits trusted pointer AND native
  // TouchList events. The native stream must not duplicate or lose strokes.
  const c=page.locator('#paper-editor [data-sheet]'),vp=page.locator('#paper-editor [data-viewport]');
  const base=await vp.boundingBox(),sx=(x)=>base.x+base.width*x,sy=(y)=>base.y+base.height*y;
  const before=await c.evaluate(el=>el.toDataURL());
  const cdp=await page.context().newCDPSession(page);
  const touch=(id,x,y)=>({id,x:sx(x),y:sy(y)});
  const dispatch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await dispatch('touchStart',[touch(0,.37,.42),touch(1,.63,.42)]);
  await dispatch('touchMove',[touch(0,.20,.42),touch(1,.80,.42)]);
  await dispatch('touchEnd',[]);
  const enlarged=await c.boundingBox();assert.ok(enlarged.width>base.width*1.8,'trusted device pinch enlarges the actual sheet');
  assert.equal(await c.evaluate(el=>el.toDataURL()),before,'trusted pinch leaves artwork unchanged');
  // Consecutive real one-finger strokes at the enlarged viewport, with no
  // delay between touchEnd and the next touchStart.
  await page.locator('#paper-editor [data-color]').evaluate(el=>{el.value='#48a3ef';el.dispatchEvent(new Event('change'));});
  for(const y of [.47,.53]){
   await dispatch('touchStart',[touch(0,.43,y)]);
   await dispatch('touchMove',[touch(0,.57,y)]);
   await dispatch('touchEnd',[]);
  }
  await page.waitForFunction(old=>document.querySelector('[data-sheet]').toDataURL()!==old,before);
  await page.locator('#paper-editor [data-undo]').click();assert.notEqual(await c.evaluate(el=>el.toDataURL()),before,'one of two strokes is still present after first undo');
  await page.locator('#paper-editor [data-undo]').click();assert.equal(await c.evaluate(el=>el.toDataURL()),before,'both strokes independently undo');
  const slider=page.locator('#paper-editor [data-size]');
  await slider.scrollIntoViewIfNeeded();
  const width=await slider.boundingBox(),y=width.y+width.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:width.x+width.width-1,y}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:width.x+width.width*.45,y}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:width.x+1,y}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await slider.inputValue(),'0.5','touch drag reaches leftmost 0.5px');
  await cdp.detach();
 }
 if(!baseline){
  await page.locator('#paper-editor [data-type]').selectOption({index:1});
  const guide=page.locator('#paper-editor [data-head-guide]');
  assert.match(await guide.innerText(),/右側|right →/);
  const image=()=>page.locator('#paper-editor [data-sheet]').evaluate(el=>{
   const data=el.getContext('2d').getImageData(0,0,256,256).data;
   function hash(x,y){
    let n=2166136261;
    for(let i=0;i<256;i++)for(let j=0;j<256;j++){
     const k=4*((y?255-i:i)*256+(x?255-j:j));
     for(let c=0;c<4;c++)n=Math.imul(n^data[k+c],16777619);
    }
    return n>>>0;
   }
   return [hash(0,0),hash(1,0),hash(1,1)];
  });
  const [normal,mirrored,mixed]=await image();
  assert.notEqual(normal,mirrored,'fixture is asymmetric');
  await page.locator('[data-flip="x"]').click();
  assert.match(await guide.innerText(),/左側|← left/);
  assert.equal((await image())[0],mirrored,'left/right flip reflects the complete raster');
  await page.locator('[data-flip="y"]').click();
  assert.equal((await image())[0],mixed,'up/down flip reflects the complete raster');
  await page.locator('#paper-editor [data-undo]').click();
  assert.equal((await image())[0],mirrored,'undo vertical flip');
  await page.locator('#paper-editor [data-undo]').click();
  assert.equal((await image())[0],normal,'undo horizontal flip');
  assert.match(await guide.innerText(),/右側|right →/);
  await page.locator('#paper-editor [data-redo]').click();
  await page.locator('#paper-editor [data-redo]').click();
  assert.equal((await image())[0],mixed,'redo both flips');
  await page.locator('#paper-editor [data-close]').click();
  await page.locator('#paper-editor').waitFor({state:'detached'});
  await page.evaluate(()=>window.openDrawing());
  assert.equal((await image())[0],mixed,'draft retains the reflection');
  assert.match(await guide.innerText(),/左側|← left/);
  await page.locator('#paper-editor [data-name]').fill('Latency fixture');
  await page.locator('#paper-editor [data-save]').click();
  await page.locator('#paper-drawing-review').waitFor({state:'visible'});
  const data=await page.evaluate(()=>({submission:window.submission,review:document.querySelector('#paper-drawing-review').textContent}));
  const e=data.submission.data.paper.evaluation;
  assert.equal(data.submission.action,boss?'redeem-boss-scroll':'redeem-monster-scroll');assert.equal(e.version,2);
  assert.equal(data.submission.data.paper.quad,true);
  assert.equal(data.submission.data.paper.pivots.slice(4,8),'49a6','baked head pivot reflects on both axes');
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
 const boss=await exercise(null,true);assert.equal(boss.inside[3],255);assert.equal(boss.outside[3],0);
 console.log('PAPER_BRUSH_BATCH_OK: 24 strokes, 3600+ coalesced samples, eight rapid outlines with zero raster calls in input handlers, independent undo/redo, exact pixels, eraser, draft, pinch zoom and immediate touch strokes.');
}finally{await browser.close();}
