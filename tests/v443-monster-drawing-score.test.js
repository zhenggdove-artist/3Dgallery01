import test from 'node:test';
import assert from 'node:assert/strict';
import {createDrawingTrace,analyzeDrawingPixels,evaluateDrawing,traitsForDrawing,DRAWING_SCORE_VERSION,drawingComment} from '../src/shared/monster-drawing-score.js';
import {applyAction,createInitialWorld,ensureProfile,guardDetails,worldView} from '../src/shared/temple-rules.js';

const detailed={version:DRAWING_SCORE_VERSION,trace:{activeMs:180000,slowMs:72000,fastMs:18000,pauses:12,strokes:32,short:13,long:9,length:4500,lengthSq:1100000,steps:3600,turns:40,fastTurns:3,peak:2,changes:14,colorChanges:6,sizeChanges:6,erasures:3,undos:3},pixels:{coverage:.42,grid:13,balance:.9,hues:6,dominant:.31,edges:.15}};
const minimal={version:1,trace:{activeMs:1100,slowMs:300,fastMs:300,steps:18,strokes:1,length:90,lengthSq:8100},pixels:{coverage:.02,grid:1,balance:.2,hues:1,dominant:1,edges:0}};
const flat={...detailed,pixels:{coverage:.98,grid:16,balance:1,hues:1,dominant:.96,edges:.001}};
test('time, stroke variability and actual editing reward a considered drawing, not waiting or filling the canvas',()=>{
 const good=evaluateDrawing(detailed),small=evaluateDrawing(minimal),fill=evaluateDrawing(flat);
 assert.ok(good.score>=85,JSON.stringify(good));assert.ok(small.score<=15);assert.match(small.comment,/^minimal:/);
 assert.ok(fill.score<=18);assert.match(fill.comment,/^filled:/);
 const scribble=evaluateDrawing({...detailed,trace:{...detailed.trace,fastTurns:350,turns:420,peak:42}});
 assert.ok(scribble.score<=30&&scribble.score<good.score);assert.match(scribble.comment,/^wild:/);
 assert.match(drawingComment('color'),/色彩層次/);
 assert.equal(evaluateDrawing({score:100,level:999}).score,0);
 for(let s=0;s<100;s++){const a=traitsForDrawing(s),b=traitsForDrawing(s+1);assert.ok(a.level<=b.level&&a.pace<b.pace&&a.drive<b.drive);}
 assert.deepEqual(traitsForDrawing(100),{level:100,pace:1.5,drive:100});
});
test('trace excludes idle, stationary taps and long gaps, tracks real colour/width, bounded fast reversals',()=>{
 const trace=createDrawingTrace();
 trace.begin(50,50,0,'#f00',5,false);trace.move(50,50,150000);
 trace.move(51,50,150010);trace.move(54,50,150020);trace.finish();
 let summary=trace.summary();assert.equal(summary.activeMs,10);assert.equal(summary.strokes,1);
 trace.begin(50,50,150100,'#00f',9,true);
 for(let i=0;i<40;i++)trace.move(i%2?50:70,50,150110+15*i);
 trace.finish();trace.undo();
 summary=trace.summary();assert.equal(summary.colorChanges,1);assert.equal(summary.sizeChanges,1);assert.equal(summary.erasures,1);assert.equal(summary.undos,1);
 assert.ok(summary.fastTurns>=30&&summary.peak>=30);assert.ok(summary.activeMs<700);
 const before=summary.activeMs;trace.begin(70,70,1000000,'#00f',9,false);trace.finish();assert.equal(trace.summary().activeMs,before);
 assert.ok(JSON.stringify(summary).length<500);
});
test('one alpha-based pixel pass distinguishes a blank corner, full single colour and multicolour details',()=>{
 const pixels=new Uint8ClampedArray(256*256*4);
 assert.deepEqual(analyzeDrawingPixels(pixels),{coverage:0,grid:0,balance:0,hues:0,dominant:1,edges:0});
 for(let y=0;y<20;y++)for(let x=0;x<20;x++)pixels.set([255,0,0,255],4*(x+y*256));
 let results=analyzeDrawingPixels(pixels);assert.ok(results.coverage<.01);assert.equal(results.grid,1);
 const palette=[[255,0,0,255],[0,255,0,255],[0,0,255,255],[255,255,0,255]];
 for(let y=0;y<256;y++)for(let x=0;x<256;x++)pixels.set(palette[(x+y)%4],4*(x+y*256));
 results=analyzeDrawingPixels(pixels);assert.equal(results.coverage,1);assert.equal(results.grid,16);assert.equal(results.hues,4);assert.ok(results.edges>.9);assert.ok(results.dominant<.3);
});
test('bounded evidence survives malicious types and does not trust a supplied score',()=>{
 const bad={version:1,trace:{activeMs:Infinity,strokes:-4,steps:'10000',fastTurns:1e100,peak:NaN},pixels:{coverage:-5,grid:1e100,hues:{},edges:Infinity},score:999};
 const result=evaluateDrawing(bad);assert.ok(Number.isInteger(result.score)&&result.score>=0&&result.score<=100);
 assert.ok(result.score<20);assert.equal(evaluateDrawing({version:3,trace:detailed.trace,pixels:detailed.pixels}).score,0);
});
test('server derives stats reproducibly, keeps score on pack/re-equip and ignores client level/pace/drive',()=>{
 const now=1700000000000,w=createInitialWorld(now);
 const actor={key:'player',name:'Painter',role:'fighter',position:[60,0,0]};
 const profile=ensureProfile(w,actor.key,actor.name,null,now,false);profile.monsterScrolls=3;
 const submit=(evaluation,rng,wild=false)=>applyAction(w,actor,{action:'redeem-monster-scroll',media:{type:'image/webp',id:crypto.randomUUID()},paper:{name:'Ink',quad:false,bounds:'0000ffff'.repeat(8),pivots:'80'.repeat(16),evaluation,level:999,pace:999,drive:999,wild}},{now,rng});
 const low=submit(minimal,()=>.95),high=submit(detailed,()=>.01);assert.ok(low.monsterId&&high.monsterId);
 const a=w.monsters.find(m=>m.id===low.monsterId),b=w.monsters.find(m=>m.id===high.monsterId);
 assert.ok(a.level<b.level&&a.maxHp<b.maxHp&&a.damage<b.damage&&a.paperBrain.pace<b.paperBrain.pace&&a.paperBrain.drive<b.paperBrain.drive);
 assert.equal(high.drawingScore,evaluateDrawing(detailed).score);assert.equal(b.paper.drawingScore,high.drawingScore);
 assert.match(high.drawingComment,/^color:/);assert.ok(!JSON.stringify(w).includes('activeMs'));assert.ok(!JSON.stringify(w).includes('\"evaluation\"'));
 assert.ok(applyAction(w,actor,{action:'guard-stow',guardId:b.id},{now:now+500}).guardId);
 assert.equal(guardDetails(w,actor.key,b.id).drawingScore,high.drawingScore);
 assert.ok(applyAction(w,actor,{action:'guard-equip',guardId:b.id},{now:now+1000}).guardId);
 assert.equal(guardDetails(w,actor.key,b.id).drawingScore,high.drawingScore);
 const legacy=submit(undefined,()=>.99);assert.equal(legacy.level,1);assert.equal(legacy.drawingScore,0);
 assert.equal(worldView(w,actor.key,now).profile.monsterScrolls,0);
});

test('even a busy colourful quick sketch cannot earn 90; repeated fast coverage stays low',()=>{
 const quick={...detailed,trace:{...detailed.trace,activeMs:18000,slowMs:5000,fastMs:4000,steps:650}};
 const q=evaluateDrawing(quick);assert.ok(q.score>=20&&q.score<=30,JSON.stringify(q));assert.match(q.comment,/^quick:/);
 const reckless={...detailed,trace:{...detailed.trace,activeMs:180000,slowMs:20000,fastMs:95000,steps:5000,cellVisits:900,fastRevisits:390}};
 const r=evaluateDrawing(reckless);assert.ok(r.score<=30);assert.match(r.comment,/^wild:/);
 assert.notEqual(drawingComment(q.comment),drawingComment(r.comment));
 assert.ok(drawingComment(q.comment).length>35&&drawingComment(q.comment,true).length>70);
 // Previous clients still use the stricter server evaluation, not the V443 rubric.
 assert.equal(evaluateDrawing({...quick,version:1}).score,q.score);
 const impossible={...detailed,trace:{...detailed.trace,steps:5}};
 assert.ok(evaluateDrawing(impossible).score<=20);
});
test('English Monster label is canonical and translates to Chinese only when requested',async()=>{
 const {bagTabRows}=await import('../src/bag-view.js');
 const {translateUi}=await import('../src/ui-language.js');
 const label=bagTabRows().flat().find(([id])=>id==='monsters')[1];
 assert.equal(label,'Monster');assert.equal(translateUi(label,'en'),'Monster');assert.equal(translateUi(label,'zh-Hant'),'怪物');
});

test('pinch cancellation restores every drawing evidence counter and rolling-window state',()=>{
 const a=createDrawingTrace(),b=createDrawingTrace();
 for(const trace of [a,b]){
  trace.begin(20,20,0,'#ff0000',5,false);trace.move(30,30,20);trace.move(40,40,40);trace.finish();
 }
 const before=a.checkpoint();
 a.begin(34,30,60,'#ffee00',9,true);
 for(let i=0;i<20;i++)a.move(i%2?30:70,30,70+i*5);
 a.restore(before);
 for(const trace of [a,b]){
  trace.begin(40,40,200,'#00ff00',5,false);trace.move(50,40,210);trace.move(59,40,220);trace.finish();
 }
 assert.deepEqual(a.summary(),b.summary());
});
