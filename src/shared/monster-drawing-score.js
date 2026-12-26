// Pure, versioned, fixed-size drawing evidence. No timers, path histories,
// image decoding, network traffic or game-loop monitoring.
const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
const bounded=(obj,key,max)=>typeof obj?.[key]==='number'&&Number.isFinite(obj[key])?clamp(obj[key],0,max):0;
const ratio=(a,b)=>b>0?clamp(a/b):0;
const reward=(n,target)=>clamp(n/target);
export const DRAWING_SCORE_VERSION=2;
// Every critique targets the marks on the canvas, never the artist. The
// evidence cannot recognise anatomy, motifs, style labels or intention.
export const DRAWING_COMMENTS=Object.freeze({
 color:['色彩層次相當有戲，顏料終於不是在各自開記者會了。','The colour hierarchy actually has a pulse. At last the pigments are not all holding separate press conferences.'],
 wild:['筆觸忙得像全體線條正在鬥毆，最後連贏家在哪裡都找不到。','Every mark appears to be involved in a brawl. Good luck finding the winner.'],
 minimal:['這片留白大得足以申請一間自己的美術館，其他痕跡還在辦入住。','There is enough empty space to open its own museum. The remaining marks are still checking in.'],
 detail:['粗細、長短與細節終於排出節奏，這才叫讓眼睛有地方停留。','Long, short and fine marks finally have a rhythm; the eye has somewhere worth stopping.'],
 careful:['這些線條有取捨，難得看到畫面不是靠筆畫數量來虛張聲勢。','The marks show real choices; refreshing to see a drawing that does not bluff with a sheer number of strokes.'],
 composition:['畫布各區域有了關聯，視覺重量終於不是全部塞進一個死角。','The regions of the canvas relate; the visual weight is no longer stuffed into a dead corner.'],
 filled:['色塊幾乎承包了整張畫布，但整片填滿不等於做完一張畫。','One colour has leased nearly the whole canvas; occupancy is not the same thing as making a drawing.'],
 plain:['畫面暫時只能證明畫布有被使用，距離一件有張力的作品還有不少路。','For now, the image proves the canvas was used. There is still a long walk to a compelling work.']
});
// A compact code selects compatible evidence-grounded observations. The
// numeric variant remains backward compatible with earlier saved drawings.
const REVIEW_VARIANTS={
 minimal:[
  ['留白的面積堪稱壯觀，真正出現的痕跡卻像被臨時請來湊人數。','The negative space is magnificent; the few marks look like last-minute guests drafted to fill the room.'],
  ['這幅圖的留白有宏大的企圖，形體則低調到幾乎可以報失蹤。','The negative space has monumental ambitions. The form is so discreet it could be reported missing.'],
  ['如果空白能代替造型，這幅已經足以參加雙年展；可惜它還不能。','If blank space could do all the work of form, this would already qualify for a biennial. Unfortunately, it cannot.']],
 filled:[
  ['單色佔領全場，其他視覺層次遭到強制驅逐。這不是獨裁者遊戲。','One colour has occupied the entire canvas and evicted the other visual layers. This is not a dictatorship simulator.'],
  ['這不是在畫色面，是在替畫布整間油漆。漆完牆壁還要做點別的。','This feels less like developing colour fields than repainting the entire room. The walls are done; now make something.']],
 wild:[
  ['線條互相踩踏得相當熱鬧，最後只剩一場視覺交通事故。','The marks are enthusiastically running each other over. All that remains is a visual traffic accident.'],
  ['速度確實驚人，快到連畫面本身都來不及發展出秩序。','The speed is impressive. So impressive that the image itself never had time to develop an order.'],
  ['反覆折返的筆觸像在同一塊地上打群架；可以休戰一下，讓強弱出場。','Repeated reversals are fighting a gang war on the same patch of ground. Call a truce and let contrast appear.']],
 quick:[
  ['這個構想才剛發芽就被抓來領畢業證書。草稿可以很猛，但得讓它再長一下。','The idea barely sprouted before someone dragged it to graduation. A sketch can be fierce; give this one time to grow.'],
  ['畫面像是把第一句話講完就直接關掉麥克風。後面其實還有很多東西可以說。','This is like switching off the microphone after the first sentence. The image still has a great deal left to say.'],
  ['目前這張圖比較像作品的預告片，而且正片尚未開拍。別急著散場。','This looks more like a trailer for the work, and the main feature has not even started shooting. Do not leave yet.']],
 color:[
  ['色彩不是隨便集合，而是開始爭奪與讓出視線，這才是有組織的配色。','The hues are not merely assembled; they compete for and yield attention. That is a real colour structure.'],
  ['色塊之間有分工，速度較慢的細部筆觸讓它們不只是裝飾品。','The colour fields have distinct roles, and slower detail marks make them more than decoration.'],
  ['色彩與局部細節有來有往，難得不是把顏色庫全部倒出來就宣稱完成。','The palette and local detail are in conversation, rather than declaring victory after dumping out the colour library.']],
 detail:[
  ['長線、短筆和密集區域有了清楚的節拍，畫面不再像同一個動作按了三十次複製。','Long marks, short strokes and dense passages establish a distinct beat instead of duplicating one gesture thirty times.'],
  ['局部細節有變化，筆觸的尺度也換得漂亮；畫面終於不必靠聲量取勝。','The local detail varies and the scale of marks shifts beautifully. The image no longer has to win by sheer volume.'],
  ['線段長短和邊緣變化讓表面活起來，不是只有一坨視覺噪音。','Varying lengths and edges bring the surface alive. It is not just a lump of visual noise.']],
 careful:[
  ['線條在速度與密度上有取捨，畫面確實留下了經過調整的秩序。','There are real decisions about speed and density, with an order shaped by revisions.'],
  ['筆觸有快有慢，作品不靠無止盡的加法硬撐，這份節制很有價值。','The marks move between speeds; the image is not propped up by endless additions. That restraint has real value.']],
 composition:[
  ['畫布各區域終於能彼此對話，而不是只有一個角落在自言自語。','The regions finally speak to one another instead of leaving one corner talking to itself.'],
  ['留白與著色區有各自的重量；畫面不再只是被動佔據一格畫布。','Marked and unmarked areas have different weights; the image does more than occupy a square of canvas.']],
 plain:[
  ['形體已有一點眉目，可惜視覺重心還在推卸責任，沒人肯站出來。','Something has taken shape, but the visual focus is still passing the buck. Nothing quite steps forward.'],
  ['視覺元素已經到場，主次關係卻還在開會，整張圖暫時像一份未定稿。','The elements have arrived, but the hierarchy is still in committee. The whole thing remains a draft.']]
};
const SECONDARY={
 short:['第一輪就宣布完稿未免太急，下次讓構成也有機會長大。','Announcing the final version after round one is a bit premature; give the structure a chance to grow.'],
 narrow:['每條線不必都用同一個口氣說話，長短互相制衡才有張力。','Not every line needs to speak in the same voice; contrast between long and short marks creates tension.'],
 limited:['顏色少不是罪，明暗、筆寬和留白仍然要負責，不是全部一起請假。','A small palette is no crime, but value, width and space must still do their jobs. They cannot all take the day off.'],
 edge:['這些細節值得看第二眼，附近安靜一些會讓它們更有力量。','These details reward a second look; quieter neighbouring areas would give them even more force.'],
 uneven:['視線被拖往部分區域；如果不是有意為之，其他地方就像被忘在門外。','Visual weight pulls toward certain regions; unless that is a deliberate choice, the rest feels left outside.'],
 measured:['已有足夠的差異與節奏，再添太多反而會糟蹋這份成果。','The variation and rhythm are here; adding too much would squander what has already been achieved.'],
 revise:['變化的筆寬與修正痕跡有自己的質感，值得讓它們繼續發揮。','Varied widths and revisions have a texture of their own. They are worth developing further.'],
 rapid:['再快也不會把重疊痕跡自動變成細節。畫面需要的是選擇，不是加班。','Speed will not automatically turn overlapping marks into detail. The image needs decisions, not overtime.'],
 refine:['先讓一處真正值得看的東西站穩，別讓更多痕跡來分散注意力。','Establish one thing really worth looking at before letting more marks compete for attention.']
};
// Tone depends on actual score, while the observation still follows the
// existing metric. A restrained palette is not automatically bad art.
export const DRAWING_REVIEW_TIERS=Object.freeze([
 Object.freeze({id:'0-19',min:0,max:19,zh:'0–19：災情現場',en:'0–19: Disaster area'}),
 Object.freeze({id:'20-39',min:20,max:39,zh:'20–39：還沒完工',en:'20–39: Not quite a work'}),
 Object.freeze({id:'40-59',min:40,max:59,zh:'40–59：有救',en:'40–59: Has potential'}),
 Object.freeze({id:'60-79',min:60,max:79,zh:'60–79：有兩把刷子',en:'60–79: Really promising'}),
 Object.freeze({id:'80-100',min:80,max:100,zh:'80–100：精彩作品',en:'80–100: Exceptional'})
]);
const TIER_LEADS=[
 [['很遺憾，畫布沒有哭，評審先哭了。','Tragically, the canvas did not cry. The jury did.'],['一件光憑宣言還救不回來的作品。','Even a manifesto cannot save this one yet.'],['請暫時別讓這幅參加作品保險。','Please hold off on insuring this masterpiece for now.']],
 [['有想法，但想法目前還只是想法。','There is an idea here, but an idea is all it is so far.'],['評審願意等正片，不想替草稿頒大獎。','The jury will wait for the main feature rather than award the trailer.'],['不是無可救藥，只是顯然還沒到散場的時候。','Not beyond rescue, but clearly not time to close the exhibition.']],
 [['有幾分意思，不過別急著把它掛到館長辦公室。','There is something here, but do not rush to hang it in the director’s office.'],['已經有些值得看的地方，可惜還不是全部。','There are parts worth looking at, unfortunately not all of them yet.'],['構成有機會翻身，得把散漫的部分收拾好。','The composition can turn things around if its loose passages are resolved.']],
 [['這下有點意思了，評審終於有東西可看。','Now we are getting somewhere; the jury finally has something worth looking at.'],['有掌控力、有節奏，也有讓人多看一眼的理由。','Control, rhythm and a real reason to take a second look.'],['這幅不只是佔了畫布，還真的把畫布組織起來了。','This does not merely occupy the canvas; it actually organises it.']],
 [['精彩！節奏與細節都經得起停下來細看，這張值得好好展出。','Brilliant! Its rhythm and detail reward sustained looking. This deserves a proper exhibition.'],['漂亮得讓評審想把其他畫作先收起來，留一面牆給它。','So compelling that the jury wants to clear the other works away and give this one a whole wall.'],['這才叫精彩作品！線條與畫面的安排不是碰運氣，是扎實的視覺語言。','This is an outstanding work! The arrangement of marks is not a lucky accident but a convincing visual language.']]
];
export const DRAWING_REVIEW_MAX=280,DRAWING_REVIEW_TIER_LIMIT=24;
export function drawingReviewTier(score){
 return DRAWING_REVIEW_TIERS[score<20?0:score<40?1:score<60?2:score<80?3:4];
}
const validCopy=v=>typeof v==='string'&&!!v.trim()&&v.length<=DRAWING_REVIEW_MAX&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v);
const copyPair=v=>validCopy(v?.zh)&&validCopy(v?.en)?{zh:v.zh.trim(),en:v.en.trim()}:null;
const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
export function normalizeDrawingReviews(value){
 const seen=new Set(),rows=[];
 for(const tier of DRAWING_REVIEW_TIERS){
  let count=0;
  if(!Array.isArray(value))break;
  for(const row of value.slice(0,DRAWING_REVIEW_TIERS.length*DRAWING_REVIEW_TIER_LIMIT)){
   if(row?.tier!==tier.id||count>=DRAWING_REVIEW_TIER_LIMIT||!validId(row.id)||seen.has(row.id))continue;
   const pair=copyPair(row);if(!pair)continue;
   rows.push({id:row.id,tier:tier.id,...pair});seen.add(row.id);count++;
  }
 }
 return rows;
}
export function addDrawingReview(current,record,id){
 const pair=copyPair(record),tier=DRAWING_REVIEW_TIERS.find(t=>t.id===record?.tier);
 if(!pair||!tier||!validId(id))throw Error('評語必須選擇有效分數區間，並填寫 1–'+DRAWING_REVIEW_MAX+' 字的中英文文字。');
 const rows=normalizeDrawingReviews(current);
 const same=rows.filter(r=>r.tier===tier.id);
 if(same.some(r=>r.zh===pair.zh&&r.en===pair.en))throw Error('該區間已有相同評語。');
 if(same.length>=DRAWING_REVIEW_TIER_LIMIT)throw Error('該分數區間已有 '+DRAWING_REVIEW_TIER_LIMIT+' 則自訂評語。');
 return [...rows,{id,tier:tier.id,...pair}];
}
// Use the unique atlas ID for stable selection without consuming a combat RNG
// draw. Custom entries extend the stock bank. A selected pair is frozen in the
// monster record, so a reconnect, sale, stow or later GM edit cannot erase it.
export function selectDrawingReview(value,score,key,mediaId){
 const rows=normalizeDrawingReviews(value).filter(r=>r.tier===drawingReviewTier(score).id);
 if(!rows.length)return key;
 let hash=2166136261;for(const c of String(mediaId||''))hash=Math.imul(hash^c.charCodeAt(0),16777619);
 const i=(hash>>>0)%(rows.length+3);
 return i<rows.length?{zh:rows[i].zh,en:rows[i].en}:key;
}
export function drawingComment(key,english=false,score){
 const lang=Number(!!english),pair=copyPair(key);
 if(pair)return english?pair.en:pair.zh;
 const [primary,secondary]=typeof key==='string'?key.split('|'):['plain'],[kind,v]=primary.split(':'),variants=REVIEW_VARIANTS[kind];
 const n=Number(v)||0,first=variants?.[Number(v)]||DRAWING_COMMENTS[kind]||DRAWING_COMMENTS.plain;
 if(!Number.isFinite(score))return first[lang]+(SECONDARY[secondary]?' '+SECONDARY[secondary][lang]:'');
 const tier=score<20?0:score<40?1:score<60?2:score<80?3:4;
 const salted=n+kind.length+(secondary?.length||0);
 const lead=TIER_LEADS[tier][salted%TIER_LEADS[tier].length][lang];
 // For high scores the leading praise and factual observation are enough;
 // don't append a condescending admonition to an exceptional achievement.
 return lead+' '+first[lang]+(tier<4&&SECONDARY[secondary]?' '+SECONDARY[secondary][lang]:'');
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
export const DRAWING_LEVEL_DEFAULT=100,DRAWING_LEVEL_MAX=999;
export const validDrawingLevelCap=value=>Number.isSafeInteger(value)&&value>=1&&value<=DRAWING_LEVEL_MAX;
export const normalizeDrawingLevelCap=value=>validDrawingLevelCap(value)?value:DRAWING_LEVEL_DEFAULT;
export function traitsForDrawing(score,maxLevel=DRAWING_LEVEL_DEFAULT){
 score=clamp(Number.isFinite(score)?score:0,0,100);
 return {level:1+Math.floor(score*(normalizeDrawingLevelCap(maxLevel)-1)/100),pace:(50+score)/100,drive:Math.round(score)};
}
