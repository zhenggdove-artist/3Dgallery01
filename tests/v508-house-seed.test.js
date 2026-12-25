import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {stuffPlan,validHouseSeed} from '../src/shared/arena.js';
import {translateUi} from '../src/ui-language.js';
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const ui=readFileSync(new URL('../src/ui.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const handler=main.slice(main.indexOf('function randomizeBuildHouse(){'),main.indexOf('function followSpectator('));
function setup(kind='house',bookstore=false){
 const draft={kind,bookstore,seed:123,rotation:1.25,position:[40,0,20],requestId:'first-receipt',valid:true,publishing:false};
 const labels={};for(const id of ['build-kind','build-confirm','build-randomize'])labels[id]={textContent:'',disabled:false};
 const calls=[],responses=[];let layout=0,ids=0;
 const ctx={buildPlacement:draft,stuffPlan,Math:{random:()=>123/1000000,floor:Math.floor},controller:{},artBombUploading:false,artworkWork:null,crypto:{randomUUID:()=>`new-receipt-${++ids}`},
 document:{getElementById:id=>labels[id]},ui:{layoutArtworkPrompt:()=>layout++,clearBuildMode:()=>{},toast:()=>{}},arena:{clearBuildPreview:()=>{},buildPreview:null},
 sendAction:(action,body)=>{calls.push({action,body});return responses.shift()??Promise.resolve({structure:{id:'house'}});}
 };
 runInNewContext(handler,ctx);return {ctx,draft,labels,calls,responses,getLayout:()=>layout};
}
test('randomize does not repeat design, preserve position/rotation and revalidate before sending',async()=>{
 const {ctx,draft,labels,calls,getLayout}=setup();const previous=stuffPlan(draft.seed);
 ctx.randomizeBuildHouse();assert.ok(validHouseSeed(draft.seed));assert.notEqual(stuffPlan(draft.seed),previous);
 assert.notEqual(draft.seed,123);assert.equal(draft.rotation,1.25);assert.deepEqual(draft.position,[40,0,20]);assert.equal(draft.requestId,'first-receipt');assert.equal(draft.valid,false);
 assert.equal(labels['build-kind'].textContent,'HOUSE #'+draft.seed);assert.equal(getLayout(),1);assert.equal(calls.length,0);
 await ctx.confirmBuildPlacement();assert.equal(calls.length,0);draft.valid=true;
 const seed=draft.seed;await ctx.confirmBuildPlacement();assert.equal(calls[0].body.seed,seed);assert.equal(ctx.buildPlacement,draft);assert.equal(draft.requestId,'new-receipt-1');
});
test('reroll blocked during purchase and after explicit exit; disabled until response',async()=>{
 const {ctx,draft,labels,responses}=setup();let finish;responses.push(new Promise(resolve=>{finish=resolve;}));const pending=ctx.confirmBuildPlacement();
 assert.equal(labels['build-randomize'].disabled,true);ctx.randomizeBuildHouse();assert.equal(draft.seed,123);
 finish(null);await pending;assert.equal(labels['build-randomize'].disabled,false);ctx.randomizeBuildHouse();assert.notEqual(draft.seed,123);assert.equal(draft.requestId,'first-receipt');
});
test('reroll unavailable for blocks, artwork, bookstore, and absent drafts',()=>{
 for(const [kind,b] of [['cube',false],['art-bomb',false],['house',true]]){
  const {ctx,draft,getLayout}=setup(kind,b);ctx.randomizeBuildHouse();assert.equal(draft.seed,123);assert.equal(getLayout(),0);
 }
 const {ctx}=setup();ctx.buildPlacement=null;ctx.randomizeBuildHouse();
});
test('real UI wires control, only ordinary house shows it, bilingual label',()=>{
 assert.match(html,/<button id="build-randomize" type="button" hidden>RANDOM SEED<\/button>/);
 assert.match(ui,/\$\('build-randomize'\)\.onclick=/);assert.match(ui,/randomize\.hidden=kind!=='house'\|\|bookstore/);
 assert.match(main,/ui\.addEventListener\('build-randomize',\(\)=>randomizeBuildHouse\(\)\);/);
 assert.equal(translateUi('RANDOM SEED','zh-Hant'),'隨機種子');assert.equal(translateUi('HOUSE #123','zh-Hant'),'房屋 #123');assert.equal(translateUi('RANDOM SEED','en'),'RANDOM SEED');
});
test('repeated seed changes replace and dispose the real house preview, never accumulate meshes',async()=>{
 globalThis.matchMedia??=()=>({matches:false});
 const {Scene}=await import('three'),{TempleArena}=await import('../src/arena-view.js');
 const arena=Object.create(TempleArena.prototype);arena.scene=new Scene();
 let retired=0;
 for(let seed=1;seed<=12;seed++){
  const prior=arena.buildPreview,mesh=prior?.children[0];
  if(mesh){mesh.geometry.addEventListener('dispose',()=>retired++);mesh.material.addEventListener('dispose',()=>retired++);}
  arena.setBuildPreview('house',[40,0,20],1.25,true,1,null,seed);
  assert.equal(arena.scene.children.length,1);assert.equal(arena.buildPreview.userData.seed,seed);
  assert.notEqual(arena.buildPreview,prior);if(prior)assert.equal(prior.parent,null);
 }
 assert.equal(retired,22);
 arena.clearBuildPreview();assert.equal(arena.scene.children.length,0);
});

test('continuous random only rerolls after confirmed build, never during pending or rejected build',async()=>{
 const {ctx,draft,calls,responses}=setup();draft.randomContinuous=true;
 let finish;responses.push(new Promise(resolve=>{finish=resolve;}));
 const pending=ctx.confirmBuildPlacement();assert.equal(draft.seed,123);
 finish(null);await pending;assert.equal(draft.seed,123);assert.equal(draft.requestId,'first-receipt');
 await ctx.confirmBuildPlacement();assert.notEqual(draft.seed,123);assert.notEqual(stuffPlan(draft.seed),stuffPlan(123));
 const second=draft.seed;assert.equal(draft.valid,false);
 await ctx.confirmBuildPlacement();assert.equal(calls.length,2);
 draft.valid=true;await ctx.confirmBuildPlacement();
 assert.equal(calls[2].body.seed,second);assert.notEqual(draft.seed,second);
 assert.notEqual(stuffPlan(draft.seed),stuffPlan(second));assert.equal(draft.rotation,1.25);
});
test('continuous random leaves existing fixed design and special placement unchanged unless enabled',async()=>{
 const {ctx,draft}=setup();await ctx.confirmBuildPlacement();assert.equal(draft.seed,123);
 const special=setup('house',true);special.draft.randomContinuous=true;await special.ctx.confirmBuildPlacement();assert.equal(special.ctx.buildPlacement,null);
});
