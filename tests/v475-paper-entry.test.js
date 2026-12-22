import test from 'node:test';
import assert from 'node:assert/strict';
import {createPaperEditorLoader,bindPaperEditorEntry} from '../src/paper-editor-entry.js';
const editor=()=>{};
test('transient lazy import is retried once, concurrent scrolls share it, success is cached',async()=>{
 const attempts=[],marks=[];
 const load=createPaperEditorLoader({mark:(...m)=>marks.push(m),load:async()=>{attempts.push(0);throw new TypeError('fetch failed');},retry:async n=>{attempts.push(n);return {openPaperEditor:editor};}});
 const a=load(),b=load();assert.equal(a,b);
 assert.equal(await a,editor);assert.equal(await load(),editor);
 assert.deepEqual(attempts,[0,1]);
 assert.deepEqual(marks,[['paper-module-failed',0,1],['paper-module-ready',1]]);
});
test('only a bounded number of alternate module URLs are used on persistent failure',async()=>{
 const attempts=[];
 const f=async n=>{attempts.push(n);throw new TypeError('unavailable');};
 const load=createPaperEditorLoader({load:()=>f(0),retry:f});
 await assert.rejects(load(),TypeError);await assert.rejects(load(),TypeError);await assert.rejects(load(),TypeError);
 assert.deepEqual(attempts,[0,1,2,3]);
});
test('do not treat syntax/link errors as transient fetch failures',async()=>{
 let count=0;
 const load=createPaperEditorLoader({load:async()=>{throw new SyntaxError('link failed')},retry:async()=>{count++;return {openPaperEditor:editor};}});
 await assert.rejects(load(),SyntaxError);assert.equal(count,0);
});
test('late module receipt cannot open editor for different account, closed panel or no eligible scroll',async()=>{
 let resolve,calls=0,eligible=true;
 const ui=Object.assign(new EventTarget(),{panelName:'bag',self:{key:'original'},toast(){throw Error('unexpected toast');}});
 const open=bindPaperEditorEntry(ui,{canOpen:()=>eligible,options:()=>({ui}),loadEditor:()=>new Promise(r=>resolve=r)});
 for(const reason of ['other','panel','eligibility']){
  ui.panelName='bag';ui.self.key='original';eligible=true;
  const p=open();assert.equal(typeof resolve,'function');
  if(reason==='other')ui.self.key='different';else if(reason==='panel')ui.panelName=null;else eligible=false;
  resolve(()=>calls++);await p;assert.equal(calls,0);
 }
});
