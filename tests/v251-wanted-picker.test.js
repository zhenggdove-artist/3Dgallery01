import test from 'node:test';
import assert from 'node:assert/strict';
import {updateWantedPicker} from '../src/wanted-list.js';
test('Wanted picker retains dot and control identities on selection, confirmation and arrival',()=>{
 function node(){
  const n={children:[],textContent:'',disabled:false,classes:new Set(),setAttribute(k,v){this[k]=v;},append(child){this.children.push(child);},replaceChildren(fragment){this.children=fragment.children.slice();}};
  n.classList={toggle(k,v){if(v)n.classes.add(k);else n.classes.delete(k);}};return n;
 }
 const doc={createElement:node,createDocumentFragment:node};
 const picker=node(),parts=new Map(['.wanted-art-dots','[data-wanted-step="-1"]','[data-wanted-step="1"]','.wanted-art-target-title','.wanted-art-index'].map(k=>[k,node()]));
 picker.querySelector=k=>parts.get(k);
 const before=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{value:doc,configurable:true});
 try{
  updateWantedPicker(picker,['a','b','c'],'a',null,'A',false);
  const dots=parts.get('.wanted-art-dots').children.slice();
  assert.ok(dots[0].classes.has('is-target'));
  updateWantedPicker(picker,['a','b','c'],'b','a','B',true);
  assert.ok(dots.every((dot,i)=>dot===parts.get('.wanted-art-dots').children[i]));
  assert.ok(dots[0].classes.has('is-current'));assert.ok(!dots[0].classes.has('is-target'));assert.ok(dots[1].classes.has('is-target'));
  assert.equal(parts.get('.wanted-art-index').textContent,'2 / 3');assert.equal(parts.get('.wanted-art-target-title').textContent,'B');assert.ok(parts.get('[data-wanted-step="1"]').disabled);
  updateWantedPicker(picker,['b'],'b','b','B',false);
  assert.equal(parts.get('.wanted-art-dots').children.length,1);assert.ok(parts.get('.wanted-art-dots').children[0].classes.has('is-current'));assert.ok(parts.get('.wanted-art-dots').children[0].classes.has('is-target'));assert.ok(parts.get('[data-wanted-step="1"]').disabled);
 }finally{if(before)Object.defineProperty(globalThis,'document',before);else delete globalThis.document;}
});
