import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bindDrawingNameValidation,confirmWildMonsterRelease} from '../src/action-feedback.js';

class Field extends EventTarget{
 value='';attrs=new Map();focused=0;scrolled=0;
 constructor(){super();const classes=new Set();this.classList={add:(...args)=>args.forEach(c=>classes.add(c)),remove:(...args)=>args.forEach(c=>classes.delete(c)),contains:c=>classes.has(c)};}
 setAttribute(k,v){this.attrs.set(k,v);}
 removeAttribute(k){this.attrs.delete(k);}
 focus(){this.focused++;}
 scrollIntoView(){this.scrolled++;}
}
test('blank and whitespace-only drawing names flash, focus and remain invalid until named',()=>{
 const f=new Field(),binding=bindDrawingNameValidation(f);
 for(const value of ['', ' \t  ']){
  f.value=value;assert.equal(binding.value(),'');
  assert.equal(f.attrs.get('aria-invalid'),'true');
  assert.ok(f.classList.contains('drawing-name-flash'));assert.ok(f.classList.contains('drawing-name-invalid'));
 }
 assert.equal(f.focused,2);assert.equal(f.scrolled,2);
 f.value='  ';f.dispatchEvent(new Event('input'));
 assert.ok(!f.classList.contains('drawing-name-flash'));assert.ok(f.classList.contains('drawing-name-invalid'));
 assert.equal(binding.value(),'');
 const e=new Event('animationend');Object.defineProperty(e,'animationName',{value:'drawing-name-required'});f.dispatchEvent(e);
 assert.ok(!f.classList.contains('drawing-name-flash'));assert.ok(f.classList.contains('drawing-name-invalid'));
 f.value='  Moon moth  ';f.dispatchEvent(new Event('input'));
 assert.equal(binding.value(),'Moon moth');assert.equal(f.attrs.has('aria-invalid'),false);
 assert.equal(f.classList.contains('drawing-name-invalid'),false);
 f.value='';binding.value();binding.dispose();assert.equal(f.attrs.has('aria-invalid'),false);
 assert.equal(f.classList.contains('drawing-name-flash'),false);
});
class FakeDialog extends EventTarget{
 open=false;removed=false;dataset={};attrs={};children=new Map();
 querySelector(s){if(!this.children.has(s))this.children.set(s,new EventTarget());return this.children.get(s);}
 setAttribute(k,v){this.attrs[k]=v;}
 showModal(){this.open=true;}
 close(){this.open=false;this.dispatchEvent(new Event('close'));}
 remove(){this.removed=true;}
}
test('wild confirmation resolves only on deliberate confirm; cancellation, Escape and abort all return false and remove modal',async()=>{
 const prior=globalThis.document;let dialog;
 globalThis.document={createElement:()=>dialog=new FakeDialog(),body:{append(){}}};
 try{
  for(const [action,expected] of [
   [d=>d.querySelector('[data-wild-release-confirm]').dispatchEvent(new Event('click')),true],
   [d=>d.querySelector('[data-wild-release-cancel]').dispatchEvent(new Event('click')),false],
   [d=>d.dispatchEvent(new Event('cancel',{cancelable:true})),false],
   [d=>d.close(),false],
   [(_d,ctrl)=>ctrl.abort(),false]
  ]){
   const ctrl=new AbortController(),pending=confirmWildMonsterRelease(true,ctrl.signal);
   assert.equal(dialog.open,true);assert.match(dialog.querySelector('p').textContent,/will not enter your bag/);
   action(dialog,ctrl);assert.equal(await pending,expected);assert.ok(dialog.removed);
  }
  const ctrl=new AbortController(),pending=confirmWildMonsterRelease(false,ctrl.signal);
  assert.match(dialog.querySelector('p').textContent,/不會作為守護怪物進入你的背包/);
  ctrl.abort();assert.equal(await pending,false);
 }finally{if(prior===undefined)delete globalThis.document;else globalThis.document=prior;}
});
test('all editors gate save before upload, evaluation or player actions; only ordinary wild draws need consent',()=>{
 const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const paper=read('src/paper-editor.js'),wing=read('src/gm-wing-painter.js'),mask=read('src/mask-painter.js');
 const saves=paper.slice(paper.indexOf("$('[data-save]').onclick=async()=>"));
 assert.match(saves,/!rig&&redeem&&!boss&&\$\('\[data-wild\]'\)\?\.checked===true/);
 assert.ok(saves.indexOf('nameValidation.value()')<saves.indexOf('confirmWildMonsterRelease'));
 assert.ok(saves.indexOf('confirmWildMonsterRelease')<saves.indexOf('uploadEncodedMedia'));
 assert.ok(saves.indexOf('confirmWildMonsterRelease')<saves.indexOf('requestDrawingReview'));
 assert.ok(saves.indexOf('confirmWildMonsterRelease')<saves.indexOf('sendAction'));
 assert.match(saves,/wild:boss\|\|!redeem\|\|wildRequested/);
 assert.ok(wing.indexOf('nameValidation.value()')<wing.indexOf("ui.emit('wing-publish-request'"));
 assert.ok(mask.indexOf('nameValidation.value()')<mask.indexOf("ui.emit('mask-save-request'"));
 const css=read('styles.css');assert.match(css,/drawing-name-required \.65s ease-in-out 3/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\).*drawing-name-flash\{animation:none\}/);
});
