import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const ui=read('../src/ui.js');
const gm=read('../src/platform-delete-editor.js');
const playerBranch=ui.match(/if\(this\.buildKind\)\{[^\n]+?return;\}(?=if\(code==='Tab')/)?.[0];
const gmBranch=gm.match(/if\(this\.mode==='place'&&this\.kind!=='house'&&e\.code==='KeyA'[^\n]+\{[\s\S]*?\n   \}[\s\S]*?if\(\['Enter','NumpadEnter','KeyE'\]\.includes\(e\.code\)&&!e\.repeat\)\{[\s\S]*?\n   \}/)?.[0];
assert.ok(playerBranch,'real player build keyboard branch');
assert.ok(gmBranch,'real GM placement keyboard branch');
const playerHandler=runInNewContext('(function(event){const code=event.code;'+playerBranch+'})');
const gmHandler=runInNewContext('(function(e){'+gmBranch+'})');
function dispatch(handler,mode,code,repeat=false){
 const events=[];let prevented=false,stopped=false;
 const context={buildKind:mode,mode:'place',kind:mode,emit:type=>events.push(type),place:()=>events.push('place')};
 handler.call(context,{code,repeat,preventDefault(){prevented=true;},stopImmediatePropagation(){stopped=true;}});
 return {events,prevented,stopped};
}
test('physical WASD never places a player house/block or GM house',()=>{
 for(const kind of ['house','cube'])for(const key of ['KeyW','KeyA','KeyS','KeyD']){
  assert.deepEqual(dispatch(playerHandler,kind,key),{events:[],prevented:false,stopped:false});
 }
 for(const key of ['KeyW','KeyA','KeyS','KeyD']){
  assert.deepEqual(dispatch(gmHandler,'house',key),{events:[],prevented:false,stopped:false});
 }
});
test('explicit placement remains single-shot; artwork and non-house GM shortcuts remain',()=>{
 for(const kind of ['house','cube']){
  assert.deepEqual(dispatch(playerHandler,kind,'KeyE').events,['build-confirm']);
  assert.deepEqual(dispatch(playerHandler,kind,'KeyE',true).events,[]);
  assert.deepEqual(dispatch(playerHandler,kind,'KeyR').events,['build-rotate']);
  assert.deepEqual(dispatch(playerHandler,kind,'Escape').events,['build-cancel']);
 }
 for(const key of ['Enter','NumpadEnter','KeyE']){
  assert.deepEqual(dispatch(gmHandler,'house',key).events,['place']);
  assert.deepEqual(dispatch(gmHandler,'house',key,true).events,[]);
 }
 assert.deepEqual(dispatch(playerHandler,'art-bomb','KeyA').events,['build-confirm']);
 assert.deepEqual(dispatch(gmHandler,'disc','KeyA').events,['place']);
 assert.match(ui,/\$\('build-confirm'\)\.onclick=\(\)=>this\.emit\('build-confirm'\)/);
 assert.match(read('../src/main.js'),/if\(\(coarse\|\|gmMobilePreviewActive\(\)\)&&buildPlacement\)\{confirmBuildPlacement\(\);return;\}/);
});
