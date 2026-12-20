// Pure, versioned, fixed-size drawing evidence. No timers, path histories,
// image decoding, network traffic or game-loop monitoring.
const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
const bounded=(obj,key,max)=>typeof obj?.[key]==='number'&&Number.isFinite(obj[key])?clamp(obj[key],0,max):0;
const ratio=(a,b)=>b>0?clamp(a/b):0;
const reward=(n,target)=>clamp(n/target);
export const DRAWING_SCORE_VERSION=2;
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
// A compact code selects compatible, metric-grounded observations. Never
// claim to identify a face, motif, anatomical feature or artistic intention
// from a histogram. Existing V443 single-key comments remain readable.
const REVIEW_VARIANTS={
 minimal:[
  ['畫面把大部分空間留給了沉默，幾個痕跡還不足以形成鮮明的視覺秩序。','Most of the canvas is left to silence; the few marks have not yet established a distinct visual order.'],
  ['這種近乎消失的輪廓很大膽，但留白與造型的張力目前還沒有充分建立。','The almost vanishing contour is bold, but the tension between form and negative space is not yet established.'],
  ['極簡有它的力量；這張圖的形體與空間關係仍然偏初步。','Minimalism has its power; the relationship between form and space is still preliminary.']],
 filled:[
  ['大面積重複的色彩把畫面連成一體，卻也讓不同區域的視覺關係變得不清楚。','A large repeated colour unifies the image, but obscures the relationship between its different regions.'],
  ['色塊幾乎佔據了整張畫布，畫面需要更多疏密或明暗的變化來支持這個選擇。','Colour occupies nearly the entire canvas; more variation in density or value would support this choice.']],
 wild:[
  ['筆觸的力量很直接，但反覆折返使局部痕跡彼此吞沒，節奏尚未形成。','The energy is direct, but repeated reversals make local marks swallow one another before a rhythm emerges.'],
  ['有一種猛烈的即興感，然而高速堆疊的線條很難留下足夠的視覺層次。','There is a fierce improvisational quality, but the rapidly piled lines leave little visual hierarchy.'],
  ['這件作品像是把衝動直接留在畫布上；若讓部分筆觸停下來，強弱之間會有更清楚的對比。','The work leaves impulse directly on the surface; letting some marks stop would make the contrast clearer.']],
 quick:[
  ['造型已經出現，但多數痕跡仍帶著草稿的未決定感。','A form has emerged, but most marks retain the unresolved feeling of a sketch.'],
  ['目前看得見直接的構成選擇，還看不出足以支撐高分的細節發展。','The compositional choices are direct, but the details do not yet justify a high rating.'],
  ['畫面的第一個想法很清楚，然而線條與色面的關聯還需要繼續推敲。','The first idea is clear, but the relationship between line and colour needs more development.']],
 color:[
  ['色相之間並非單純並置，局部變化使畫面產生了不同的視覺重心。','The hues do more than sit side by side; local variations create different centres of attention.'],
  ['配色的層次有一定的組織性，較慢的細部筆觸也讓色塊不至於顯得平板。','The palette has an organised hierarchy, and slower marks keep the colour fields from feeling flat.'],
  ['色彩的變化足以建立節奏；它與筆觸細節之間的呼應，是這張圖比較成熟的地方。','The colour shifts establish rhythm; their correspondence with the marks is one of the more developed aspects.']],
 detail:[
  ['不同長度的線段與較細密的區域形成對比，使畫面具備可停留觀看的層次。','Lines of different lengths and denser regions create contrasts that reward a longer look.'],
  ['筆觸的尺度出現轉換，畫面不完全仰賴單一手勢；局部的邊緣變化是值得保留的部分。','The scale of marks changes rather than depending on one gesture; retain the local edge variation.'],
  ['部分線條有建立結構的作用，較短的痕跡則讓表面呈現更細微的變化。','Some lines establish structure, while shorter marks introduce subtler changes to the surface.']],
 careful:[
  ['筆觸在速度與密度之間有取捨，畫面看起來經過了反覆調整，而不只是累積痕跡。','Choices in speed and density make the work feel revised rather than merely accumulated.'],
  ['不同階段的筆跡透露出處理畫面的節奏，這種節奏比單純增加線條更能建立層次。','The stages of mark-making reveal a rhythm that builds hierarchy more effectively than simply adding lines.']],
 composition:[
  ['畫布各區域的關聯已經建立，疏密變化讓畫面不只集中在一個角落。','The regions of the canvas relate to one another; differences in density keep it from collapsing into one corner.'],
  ['形體在畫布上具有明確的分布，留白與著色區域之間有可辨認的比重。','The form is distributed clearly, with a discernible balance between marked areas and negative space.']],
 plain:[
  ['造型與筆觸目前仍在發展中，部分區域可以再建立更清楚的主次。','The form and mark-making are still developing; some areas could establish a clearer hierarchy.'],
  ['畫面已有自己的輪廓，但視覺元素之間的關係尚未充分分化。','The image has its own contours, but the relationships between elements are not yet differentiated.']]
};
const SECONDARY={
 short:['這一階段完成得很快，建議讓下一輪修正真正改變畫面的結構。','This stage was completed quickly; let the next revision genuinely change the structure.'],
 narrow:['筆畫的尺度變化有限，試著讓少量長線和更短的細節互相制衡。','The scale of marks is limited; try balancing a few longer lines with smaller details.'],
 limited:['色彩的範圍相對收斂，可以透過明暗、粗細或留白進一步建立對比。','The palette is restrained; contrast can develop through value, width or negative space.'],
 edge:['局部邊緣變化比較豐富，保留較平靜的區域會讓這些變化更突出。','Local edge changes are rich; quieter areas would let them stand out.'],
 uneven:['視覺重量明顯偏向某些區域，這個傾向可以有意識地保留或平衡。','Visual weight favours certain areas; that tendency can be retained or balanced deliberately.'],
 measured:['線條與色面的變化有足夠的差異，接下來應該避免把已建立的節奏填滿。','Line and colour vary enough; avoid filling in the rhythm already established.'],
 revise:['不同筆寬或修正痕跡提供了另一層質感，接下來可再整理它們的彼此關係。','Different widths or revisions add another texture; their relationship could be refined.'],
 rapid:['密集的重覆運動讓部分痕跡難以分辨，減少重複不等於減少表現力。','Dense repeated motion makes some marks hard to distinguish; fewer repetitions need not mean less expression.'],
 refine:['優先建立一處清楚的視覺重心，比一味增加痕跡更有意義。','Establishing one clear visual focus matters more than merely adding marks.']
};
export function drawingComment(key,english=false){
 if(typeof key!=='string'||!key.includes(':'))return (DRAWING_COMMENTS[key]||DRAWING_COMMENTS.plain)[Number(english)];
 const [primary,secondary]=key.split('|'),[kind,v]=primary.split(':'),variants=REVIEW_VARIANTS[kind];
 const first=variants?.[Number(v)]||DRAWING_COMMENTS[kind]||DRAWING_COMMENTS.plain;
 return first[Number(english)]+(SECONDARY[secondary]?' '+SECONDARY[secondary][Number(english)]:'');
}

// All points are already supplied by the existing coalesced pen loop.
// Store only running sums/counters and one 8×8 rolling reversal window.
export function createDrawingTrace(){
 const record={activeMs:0,slowMs:0,fastMs:0,pauses:0,strokes:0,short:0,long:0,length:0,lengthSq:0,changes:0,colorChanges:0,sizeChanges:0,erasures:0,undos:0,turns:0,fastTurns:0,steps:0,peak:0,cellVisits:0,fastRevisits:0};
 const turns=new Uint16Array(64),visits=new Uint16Array(256);
 let windowAt=-1,stroke=null,lastPen=null;
 const cap=n=>Math.min(n,1e7);
 function begin(x,y,time,color,size,erase){
  stroke={x,y,time:Number.isFinite(time)?time:0,dx:0,dy:0,length:0,color,size,erase,previousSpeed:0,registered:false,cell:-1};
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
  const visit=(x>>4)+16*(y>>4);
  if(visit!==stroke.cell){
   stroke.cell=visit;record.cellVisits=cap(record.cellVisits+1);
   if(speed>400&&visits[visit]>=3)record.fastRevisits=cap(record.fastRevisits+1);
   visits[visit]=Math.min(65535,visits[visit]+1);
  }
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
  stroke.x=x;stroke.y=y;stroke.time=Number.isFinite(time)?Math.max(stroke.time,time):stroke.time;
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
 // A two-finger zoom cancels a tentative first-finger stroke without
 // counting it as art, an undo, or a deliberate tool change.
 function checkpoint(){return {record:{...record},turns:turns.slice(),visits:visits.slice(),windowAt,lastPen};}
 function restore(saved){if(!saved)return;Object.assign(record,saved.record);turns.set(saved.turns);visits.set(saved.visits);windowAt=saved.windowAt;lastPen=saved.lastPen;stroke=null;}
 return {begin,move,finish,checkpoint,restore,undo(){record.undos=cap(record.undos+1);},summary(){return {...record};}};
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
 if(![1,DRAWING_SCORE_VERSION].includes(evidence?.version)||!t||!p)return {score:0,comment:'plain'};
 const steps=bounded(t,'steps',1e7),strokes=Math.min(steps,bounded(t,'strokes',10000));
 const time=Math.min(steps*100,bounded(t,'activeMs',1800000)),slow=Math.min(time,bounded(t,'slowMs',1800000)),fast=Math.min(time-slow,bounded(t,'fastMs',1800000));
 const length=Math.min(steps*362,strokes*20000,bounded(t,'length',2e7));
 const lengthSq=Math.min(length*length,length*20000,bounded(t,'lengthSq',4e11));
 const mean=strokes?length/strokes:0,sd=strokes?Math.sqrt(Math.max(0,lengthSq/strokes-mean*mean)):0;
 const short=Math.min(strokes,bounded(t,'short',10000)),long=Math.min(strokes-short,bounded(t,'long',10000));
 const changes=Math.min(strokes,bounded(t,'changes',10000)),color=Math.min(changes,bounded(t,'colorChanges',10000)),size=Math.min(changes,bounded(t,'sizeChanges',10000));
 const turns=Math.min(steps,bounded(t,'turns',1e7)),fastTurns=Math.min(turns,bounded(t,'fastTurns',1e7)),peak=Math.min(fastTurns,bounded(t,'peak',65535));
 const visits=Math.min(steps,bounded(t,'cellVisits',1e7)),revisits=Math.min(visits,bounded(t,'fastRevisits',1e7));
 const coverage=bounded(p,'coverage',1),grid=bounded(p,'grid',16),balance=bounded(p,'balance',1),hues=bounded(p,'hues',12),dominant=bounded(p,'dominant',1),edges=bounded(p,'edges',1);
 const fastShare=ratio(fast,time),slowShare=ratio(slow,time);
 const work=20*clamp(Math.log1p(time/4000)/Math.log1p(180000/4000));
 const variation=14*reward(strokes,16)*(.30+.40*reward(sd,Math.max(40,mean*.65))+.30*reward(Math.min(short,long),4));
 const deliberate=12*(.55*reward(slowShare,.40)+.30*reward(ratio(Math.max(0,time-slow-fast),time),.40)+.15*reward(bounded(t,'pauses',10000),5))*reward(time,10000);
 const tools=10*(.45*reward(color,5)+.25*reward(size,4)+.15*reward(Math.min(strokes,bounded(t,'erasures',10000)),3)+.15*reward(Math.min(strokes,bounded(t,'undos',10000)),3));
 const cover=10*clamp(coverage/.18)*(coverage>.72?(.72/coverage):1);
 const space=8*(.75*reward(grid,10)+.25*balance)*reward(coverage,.08);
 // High-frequency noise is not the same thing as considered detail.
 const edgeQuality=reward(edges,.10)*(edges>.18?Math.max(.18,1-(edges-.18)*2.5):1);
 const detail=26*(.28*reward(hues,5)+.72*edgeQuality)*reward(coverage,.08);
 const raw=work+variation+deliberate+tools+cover+space+detail;
 let points=100*Math.pow(clamp(raw/100),1.22),kind='plain';
 // Two independent gates: a brief drawing cannot rack up points by covering
 // a lot of pixels or cycling colours; sustained FAST repetition is not
 // interpreted as careful practice. 10s ≈ 21 max, 20s ≈ 27, 90s ≈ 63.
 const timeCeiling=12+88*Math.pow(clamp(time/180000),.80);
 points=Math.min(points,timeCeiling);
 if(strokes<=3&&time<45000)points=Math.min(points,28);
 const scribble=(ratio(fastTurns,steps)>.07&&peak>=6)||peak>=15||(revisits>=8&&ratio(revisits,visits)>.22&&fastShare>.25);
 if(scribble){points=Math.min(30,points-16-15*reward(peak,20));kind='wild';}
 else if(fastShare>.48&&time>800){points=Math.min(32,points-12);kind='wild';}
 else if(coverage>.85&&dominant>.86&&edges<.025){points=Math.min(18,points*.55);kind='filled';}
 else if(coverage<.05&&time<12000){points=Math.min(15,points);kind='minimal';}
 else if(time<25000||strokes<4&&time<60000){points=Math.min(time<25000?30:35,points);kind='quick';}
 else if(color>=3&&hues>=3&&slowShare>=.24&&edges>=.035)kind='color';
 else{
  const candidates=[['color',color>=2&&hues>=2?(tools/10+detail/26+deliberate/12)/3:0],['detail',(variation/14+detail/26)/2],['careful',(work/20+deliberate/12)/2],['composition',(cover/10+space/8)/2]];
  candidates.sort((a,b)=>b[1]-a[1]);if(candidates[0][1]>.45)kind=candidates[0][0];
 }
 const score=Math.round(clamp(points,0,100));
 let secondary;
 if(kind==='wild')secondary='rapid';
 else if(kind==='quick'&&time<20000)secondary='short';
 else if(variation<5&&kind!=='minimal')secondary='narrow';
 else if(hues<2&&kind!=='filled')secondary='limited';
 else if(balance<.55)secondary='uneven';
 else if(edges>.12)secondary='edge';
 else if(size>=2||bounded(t,'undos',10000)>=2)secondary='revise';
 else secondary=score>=55?'measured':'refine';
 // Stable variety, derived from several independent measures, not random
 // judgments that could contradict the selected observation.
 const seed=Math.round(time/41+length/3+strokes*17+coverage*997+hues*31+edges*727);
 const variant=seed%REVIEW_VARIANTS[kind].length;
 return {score,comment:kind+':'+variant+'|'+secondary};
}
export function traitsForDrawing(score){
 score=clamp(Number.isFinite(score)?score:0,0,100);
 return {level:1+Math.floor(score*19/100),pace:(50+score)/100,drive:Math.round(score)};
}
