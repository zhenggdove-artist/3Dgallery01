// The server must never trust artwork/rarity/stat fields supplied by a
// non-GM. Validate and normalize before attaching a catalog entry to the room.
export const MAX_PAINTED_WINGS=24;
const hex=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
const finite=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
const ALLOWED_ABILITIES=new Set(['glide','swift','aerial','guardian','sparkle']);
const ALLOWED_MATERIALS=new Set(['ink','airbrush','chalk','watercolor','metallic']);
export const DEFAULT_CUSTOM_WING_RATE_PCT=1;
export function wingDrawRatePercent(wing){
 const raw=wing?.drawRatePct;
 return raw===undefined||raw===null?DEFAULT_CUSTOM_WING_RATE_PCT:Number(raw);
}
export function validWingDrawRate(value){
 return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100&&Math.abs(Math.round(value*1000)-value*1000)<1e-7;
}
export function totalCustomWingRates(wings=[]){
 return wings.filter(wing=>wing&&wing.design!=='painted-mask'&&wing.retired!==true)
  .reduce((total,wing)=>total+wingDrawRatePercent(wing),0);
}
export const MAX_WING_CONTOURS=24;
// Preserve the original aggregate bound (90 strokes × 96 points), not a
// per-gesture cutoff which silently stops a held brush.
export const MAX_WING_STROKES=90;
export const MAX_WING_STROKE_POINTS=MAX_WING_STROKES*96;
 // Legacy single-outline designs keep their original black 8px border.
 export function wingContours(art){
  if(Array.isArray(art?.contours))return art.contours;
  return art?.outline?.length>=3?[{points:art.outline,color:'#26242a',size:8}]:[];
 }
 export function normalizePaintedWing(raw,id){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid wing');
 const name=String(raw.name||'').trim();
 if(!name||name.length>50||/[<>\x00-\x1f]/.test(name))throw Error('Wing name must be 1–50 characters');
 const tier=Number(raw.tier);
 if(!Number.isInteger(tier)||tier<1||tier>5)throw Error('Invalid quality');
 if(!hex(raw.color))throw Error('Invalid base color');
 const abilities=raw.abilities===undefined?[raw.ability]:raw.abilities;
 if(!Array.isArray(abilities)||abilities.length>ALLOWED_ABILITIES.size||abilities.some(a=>!ALLOWED_ABILITIES.has(a)))throw Error('Invalid wing ability');
 const cleanAbilities=[...new Set(abilities)];
 for(const field of ['offsetX','offsetY'])if(!finite(Number(raw[field]??0),-1.5,1.5))throw Error('Invalid wing offset');
 const normalizePoint=p=>{
  if(!Array.isArray(p)||p.length!==2||!p.every(n=>finite(n,0,1)))throw Error('Invalid paint coordinate');
  return p.map(n=>Math.round(n*10000)/10000);
 };
 const layers=raw.layers;
 const layered=layers!==undefined;
 if(layered&&(!Array.isArray(layers)||!layers.length||layers.length>6||!layers.includes(0)||new Set(layers).size!==layers.length||layers.some(n=>!Number.isInteger(n)||n<0||n>=6)))throw Error('Invalid wing layers');
 const contours=wingContours(raw);
 if((!layered&&!contours.length)||contours.length>MAX_WING_CONTOURS)throw Error('Draw a wing outline (maximum 24 contours)');
 let traceCount=0;
 const cleanContours=contours.map(contour=>{
  if(!Array.isArray(contour?.points)||contour.points.length<(contour.closed===false?2:3)||contour.points.length>96||!hex(contour.color)||!finite(Number(contour.size),.5,90))throw Error('Invalid wing contour');
  const fillStart=contour.fillStart;
  if(fillStart!==undefined&&(!Number.isInteger(fillStart)||fillStart<1||fillStart>contour.points.length-3||contour.closed!==true))throw Error('Invalid wing fill join');
  const trace=contour.tracePoints;
  if(trace!==undefined&&(!Array.isArray(trace)||trace.length<2||trace.length>2048||(traceCount+=trace.length)>12000||typeof contour.autoFill!=='boolean'))throw Error('Invalid contour trace');
  return {points:contour.points.map(normalizePoint),...(trace?{tracePoints:trace.map(normalizePoint),autoFill:contour.autoFill}:{}),color:contour.color,size:Number(contour.size),
   ...(typeof contour.closed==='boolean'?{closed:contour.closed}:{}),...(fillStart===undefined?{}:{fillStart})};
 });
 const strokes=raw.strokes||[];
 if(!Array.isArray(strokes)||strokes.length>MAX_WING_STROKES)throw Error('Maximum 90 brush strokes');
 let pointCount=0,fillCount=0;
 const clean=strokes.map(stroke=>{
  if(layered&&stroke?.tool==='clear'){
   if(!layers.includes(stroke.layer))throw Error('Invalid wing layer');
   return {tool:'clear',layer:stroke.layer,points:[]};
  }
  if(!['brush','eraser'].includes(stroke.tool)||!ALLOWED_MATERIALS.has(stroke.material)||!hex(stroke.color)||
    !finite(Number(stroke.size),.5,90)||!finite(Number(stroke.opacity),.05,1)||
    !Array.isArray(stroke.points)||stroke.points.length<1||stroke.points.length>MAX_WING_STROKE_POINTS)throw Error('Invalid brush data');
  pointCount+=stroke.points.length;
  if(pointCount>MAX_WING_STROKE_POINTS)throw Error('Maximum total brush points exceeded');
  if(stroke.afterContours!==undefined&&(!Number.isInteger(stroke.afterContours)||stroke.afterContours<0||stroke.afterContours>contours.length))throw Error('Invalid paint order');
  if(layered&&stroke.layer===undefined&&!contours.length||stroke.layer!==undefined&&(!layered||!layers.includes(stroke.layer)))throw Error('Invalid wing layer');
  if(stroke.clipLayers!==undefined&&(!layered||stroke.layer===undefined||!Array.isArray(stroke.clipLayers)||stroke.clipLayers.length<1||stroke.clipLayers.length>6||new Set(stroke.clipLayers).size!==stroke.clipLayers.length||!stroke.clipLayers.includes(stroke.layer)||stroke.clipLayers.some(n=>!layers.includes(n))))throw Error('Invalid wing clipping mask');
  if(stroke.fillColor!==undefined&&(!layered||stroke.layer===undefined||stroke.tool!=='brush'||!hex(stroke.fillColor)||++fillCount>MAX_WING_CONTOURS))throw Error('Invalid wing fill color');
  return {tool:stroke.tool,...(stroke.layer===undefined?{}:{layer:stroke.layer}),...(stroke.clipLayers===undefined?{}:{clipLayers:[...stroke.clipLayers]}),...(stroke.fillColor===undefined?{}:{fillColor:stroke.fillColor}),...(stroke.afterContours===undefined?{}:{afterContours:stroke.afterContours}),material:stroke.material,color:stroke.color,size:Number(stroke.size),
   opacity:Number(stroke.opacity),mirrorX:stroke.mirrorX===true,mirrorY:stroke.mirrorY===true,
   points:stroke.points.map(normalizePoint)};
 });
 if(layered&&!contours.length&&!clean.some(s=>s.tool==='brush'))throw Error('Draw a wing first');
 for(const field of ['scaleX','scaleY'])if(!finite(Number(raw[field]),.35,2))throw Error('Invalid wing scale');
 if(!finite(Number(raw.impulse),5,18)||!finite(Number(raw.gravity),.2,1)||
  !finite(Number(raw.flapMs),180,900))throw Error('Invalid wing stats');
 const drawRatePct=raw.drawRatePct===undefined?DEFAULT_CUSTOM_WING_RATE_PCT:Number(raw.drawRatePct);
 if(!validWingDrawRate(drawRatePct))throw Error('Winning probability must be 0–100% (up to 3 decimals)');
 return {id,name,tier,slot:'wings',family:'wings',design:'painted-wing',
  premiumWing:true,gmWingExclusive:true,notForSale:true,price:0,
  color:raw.color,ability:cleanAbilities[0]||'glide',abilities:cleanAbilities,drawRatePct,retired:false,
  outline:cleanContours[0]?.points||[],contours:cleanContours,strokes:clean,...(layered?{layers:[...layers]}:{}),shape:String(raw.shape||'freehand').slice(0,20),
  scaleX:Number(raw.scaleX),scaleY:Number(raw.scaleY),offsetX:Number(raw.offsetX??0),offsetY:Number(raw.offsetY??0),
  impulse:Number(raw.impulse),gravity:Number(raw.gravity),flapMs:Number(raw.flapMs),
  visualComplexity:clean.length,description:'GM-painted original collectible'};
}
