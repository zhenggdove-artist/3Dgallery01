// Pure, versioned, fixed-size drawing evidence. No timers, path histories,
// image decoding, network traffic or game-loop monitoring.
const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
const bounded=(obj,key,max)=>typeof obj?.[key]==='number'&&Number.isFinite(obj[key])?clamp(obj[key],0,max):0;
const ratio=(a,b)=>b>0?clamp(a/b):0;
const reward=(n,target)=>clamp(n/target);
export const DRAWING_SCORE_VERSION=1;
export const DRAWING_COMMENTS=Object.freeze({
 color:['色彩層次非常講究，看得出你在細節上花了不少心思！','Your attention to colour and tiny details really shows!'],
 wild:['充滿爆發力的狂野筆觸……你確定這不是在發洩壓力嗎？','Explosive, wild strokes… are you sure you weren’t just letting off steam?'],
 minimal:['大膽的極簡留白風格，很有現代美術館的氣息。','Bold minimalist use of negative space. Very contemporary museum.'],
 detail:['長短筆觸相互呼應，連細小的紋理也沒有被你放過。','Long lines meet short strokes; even the smallest textures have your attention.'],
 careful:['看得出你有耐心地思考線條，也願意收回重畫。','You took your time with the lines, and were willing to revise them.'],
 composition:['你讓怪物占據了畫布，而不是把牠留在角落。','You’ve given your creature room to inhabit the canvas.'],
 filled:['這麼大片的單色……怪物是不是還在等待細節？','A rather large expanse of one colour… is your creature still waiting for its details?'],
 plain:['怪物已經活過來了，下次再試試不同的筆觸和細節吧。','Your creature has come to life. Try more varied marks and details next time!']
});
export function drawingComment(key,english=false){return (DRAWING_COMMENTS[key]||DRAWING_COMMENTS.plain)[Number(english)];}

// All points are already supplied by the existing coalesced pen loop.
// Store only running sums/counters and one 8×8 rolling reversal window.
export function createDrawingTrace(){
 const record={activeMs:0,slowMs:0,fastMs:0,pauses:0,strokes:0,short:0,long:0,length:0,lengthSq:0,changes:0,colorChanges:0,sizeChanges:0,erasures:0,undos:0,turns:0,fastTurns:0,steps:0,peak:0};
 const turns=new Uint16Array(64);
 let windowAt=-1,stroke=null,lastPen=null;
 const cap=n=>Math.min(n,1e7);
 function begin(x,y,time,color,size,erase){
  stroke={x,y,time:Number.isFinite(time)?time:0,dx:0,dy:0,length:0,color,size,erase,previousSpeed:0,registered:false};
 }
 function move(x,y,time){
  if(!stroke)return;
  const dx=x-stroke.x,dy=y-stroke.y,d2=dx*dx+dy*dy;
  if(!d2)return; // Stationary events do not add time or length.
  const length=Math.sqrt(d2),dt=Number.isFinite(time)?time-stroke.time:0;
  if(!stroke.registered){
   stroke.registered=true;
   if(lastPen){
    if(lastPen.color!==stroke.color)record.colorChanges=cap(record.colorChanges+1);
    if(lastPen.size!==stroke.size)record.sizeChanges=cap(record.sizeChanges+1);
    if(lastPen.color!==stroke.color||lastPen.size!==stroke.size||lastPen.erase!==stroke.erase)record.changes=cap(record.changes+1);
   }
   lastPen={color:stroke.color,size:stroke.size,erase:stroke.erase};
  }
  stroke.length=Math.min(20000,stroke.length+length);record.steps=cap(record.steps+1);
  let speed=0;
  if(dt>0&&dt<=180){
   const moving=Math.min(dt,100);speed=length/dt*1000;
   record.activeMs=cap(record.activeMs+moving);
   if(speed<165)record.slowMs=cap(record.slowMs+moving);
   if(speed>600)record.fastMs=cap(record.fastMs+moving);
  }else if(dt>180&&dt<4000)record.pauses=cap(record.pauses+1);
  if(d2>=4&&stroke.dx*stroke.dx+stroke.dy*stroke.dy>=4){
   const dot=dx*stroke.dx+dy*stroke.dy;
   if(dot<0&&dot*dot>.49*d2*(stroke.dx*stroke.dx+stroke.dy*stroke.dy)){
    record.turns=cap(record.turns+1);
    if(dt>0&&dt<=100&&speed>400&&stroke.previousSpeed>400){
     record.fastTurns=cap(record.fastTurns+1);
     if(windowAt<0||time-windowAt>=1800||time<windowAt){turns.fill(0);windowAt=time;}
     const cell=Math.min(7,(x+stroke.x)>>6)+8*Math.min(7,(y+stroke.y)>>6);
     turns[cell]=Math.min(65535,turns[cell]+1);record.peak=Math.max(record.peak,turns[cell]);
    }
   }
  }
  stroke.x=x;stroke.y=y;stroke.time=Number.isFinite(time)?time:stroke.time;
  // Ignore sub-2px jitter for direction changes, but retain every real mark.
  if(d2>=4){stroke.dx=dx;stroke.dy=dy;stroke.previousSpeed=speed;}
 }
 function finish(){
  if(stroke?.registered&&stroke.length>=2){
   const len=stroke.length;
   record.strokes=cap(record.strokes+1);record.length=Math.min(2e7,record.length+len);
   record.lengthSq=Math.min(4e11,record.lengthSq+len*len);
   if(len<=45)record.short=cap(record.short+1);
   if(len>=120)record.long=cap(record.long+1);
   if(stroke.erase)record.erasures=cap(record.erasures+1);
  }
  stroke=null;
 }
 return {begin,move,finish,undo(){record.undos=cap(record.undos+1);},summary(){return {...record};}};
}

// Reuse the already-read final composite (256×256 RGBA). Only the successful
// save path calls this; no per-stroke getImageData or new image buffer.
export function analyzeDrawingPixels(pixels){
 if(!pixels||pixels.length!==256*256*4)return {coverage:0,grid:0,balance:0,hues:0,dominant:1,edges:0};
 const bins=new Uint32Array(13),grid=new Uint32Array(16);
 let total=0,sumX=0,sumY=0,edges=0,pairs=0;
 for(let i=0;i<65536;i++){
  const p=i*4;if(pixels[p+3]<32)continue;
  const x=i&255,y=i>>8,r=pixels[p],g=pixels[p+1],b=pixels[p+2],max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
  total++;sumX+=x;sumY+=y;grid[(x>>6)+4*(y>>6)]++;
  let bucket=12;
  if(d>=24&&d/Math.max(1,max)>=.18){
   const h=(max===r?(g-b)/d+(g<b?6:0):max===g?(b-r)/d+2:(r-g)/d+4);
   bucket=Math.min(11,Math.floor(h*2));
  }
  bins[bucket]++;
  // Compare only interior neighbours, not the silhouette against transparency.
  for(let k=0;k<2;k++){
   if(k===0&&x===255||k===1&&y===255)continue;
   const q=p+(k===0?4:1024);
   if(pixels[q+3]<32)continue;
   pairs++;if(Math.abs(r-pixels[q])+Math.abs(g-pixels[q+1])+Math.abs(b-pixels[q+2])>=72)edges++;
  }
 }
 let occupied=0,hues=0,largest=0;
 for(const n of grid)if(n>=Math.max(6,total*.003))occupied++;
 for(let i=0;i<bins.length;i++){const n=bins[i];largest=Math.max(largest,n);if(i<12&&n>=Math.max(8,total*.004))hues++;}
 return {coverage:total/65536,grid:occupied,balance:total?1-clamp(Math.hypot(sumX/total-127.5,sumY/total-127.5)/180):0,hues,dominant:total?largest/total:1,edges:pairs?edges/pairs:0};
}

// The Worker recomputes the score from bounded evidence, not a client score,
// claimed level, HP or combat multiplier. This is a heuristic, not proof of
// human authorship; a modified client can still falsify measurements.
export function evaluateDrawing(evidence){
 const t=evidence?.trace,p=evidence?.pixels;
 if(evidence?.version!==DRAWING_SCORE_VERSION||!t||!p)return {score:0,comment:'plain'};
 const time=bounded(t,'activeMs',1800000),slow=Math.min(time,bounded(t,'slowMs',1800000)),fast=Math.min(time-slow,bounded(t,'fastMs',1800000));
 const steps=bounded(t,'steps',1e7),strokes=Math.min(steps,bounded(t,'strokes',10000));
 const length=Math.min(steps*362,strokes*20000,bounded(t,'length',2e7));
 const lengthSq=Math.min(length*length,length*20000,bounded(t,'lengthSq',4e11));
 const mean=strokes?length/strokes:0,sd=strokes?Math.sqrt(Math.max(0,lengthSq/strokes-mean*mean)):0;
 const short=Math.min(strokes,bounded(t,'short',10000)),long=Math.min(strokes-short,bounded(t,'long',10000));
 const changes=Math.min(strokes,bounded(t,'changes',10000)),color=Math.min(changes,bounded(t,'colorChanges',10000)),size=Math.min(changes,bounded(t,'sizeChanges',10000));
 const turns=Math.min(steps,bounded(t,'turns',1e7)),fastTurns=Math.min(turns,bounded(t,'fastTurns',1e7)),peak=Math.min(fastTurns,bounded(t,'peak',65535));
 const coverage=bounded(p,'coverage',1),grid=bounded(p,'grid',16),balance=bounded(p,'balance',1),hues=bounded(p,'hues',12),dominant=bounded(p,'dominant',1),edges=bounded(p,'edges',1);
 const work=20*clamp(Math.log1p(time/1800)/Math.log1p(60000/1800));
 const variation=14*reward(strokes,10)*(.35+.35*reward(sd,Math.max(35,mean*.65))+.30*reward(Math.min(short,long),3));
 const deliberate=12*(.55*reward(ratio(slow,time),.40)+.30*reward(ratio(Math.max(0,time-slow-fast),time),.40)+.15*reward(bounded(t,'pauses',10000),5))*reward(time,4000);
 const tools=12*(.45*reward(color,5)+.25*reward(size,4)+.15*reward(Math.min(strokes,bounded(t,'erasures',10000)),3)+.15*reward(Math.min(strokes,bounded(t,'undos',10000)),3));
 const cover=12*clamp(coverage/.18)*(coverage>.85?(.85/coverage):1);
 const space=10*(.8*reward(grid,9)+.2*balance)*reward(coverage,.06);
 const detail=20*(.35*reward(hues,5)+.65*reward(edges,.11))*reward(coverage,.06);
 let points=work+variation+deliberate+tools+cover+space+detail,comment='plain';
 const scribble=ratio(fastTurns,steps)>.09&&peak>=8||peak>=20;
 if(scribble){points=Math.min(45,points-20-20*reward(peak,24));comment='wild';}
 else if(coverage>.85&&dominant>.86&&edges<.025){points=Math.min(25,points*.65);comment='filled';}
 else if(coverage<.05&&time<5000){points=Math.min(15,points);comment='minimal';}
 else if(color>=3&&hues>=3&&ratio(slow,time)>=.24&&edges>=.035)comment='color';
 else{
  // Compare normalized strengths, with style-specific eligibility so that
  // one isolated metric cannot manufacture a flattering comment.
  const candidates=[['color',color>=2&&hues>=2?(tools/12+detail/20+deliberate/12)/3:0],['detail',(variation/14+detail/20)/2],['careful',(work/20+deliberate/12)/2],['composition',(cover/12+space/10)/2]];
  candidates.sort((a,b)=>b[1]-a[1]);if(candidates[0][1]>.45)comment=candidates[0][0];
 }
 return {score:Math.round(clamp(points,0,100)),comment};
}
export function traitsForDrawing(score){
 score=clamp(Number.isFinite(score)?score:0,0,100);
 return {level:1+Math.floor(score*19/100),pace:(50+score)/100,drive:Math.round(score)};
}
