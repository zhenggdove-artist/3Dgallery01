import test from 'node:test';
import assert from 'node:assert/strict';
import {bindAttackInput} from '../src/attack-input.js';
function setup(nativeTouch=true){
 const calls=[],listeners=new Map(),buttonListeners=new Map(),button={contains:t=>t===button,setPointerCapture(){},hasPointerCapture:()=>false,addEventListener:(type,fn)=>buttonListeners.set(type,fn)};
 const win={addEventListener:(type,fn)=>listeners.set(type,fn)},doc={addEventListener(){}};
 bindAttackInput(button,{win,doc,nativeTouch,emit:type=>calls.push(type)});
 const finger=(id,target=button)=>({identifier:id,target});
 const touch=(type,changedTouches,touches)=>listeners.get(type)({type,changedTouches,touches,cancelable:true,preventDefault(){}});
 const pointer=(type,id,pointerType='touch')=>(type==='pointerdown'?buttonListeners:listeners).get(type)({type,pointerId:id,pointerType,button:0,preventDefault(){}});
 return {calls,finger,touch,pointer,listeners};
}
test('native touch starts even when Safari emits no pointerdown, and releases exactly once',()=>{
 const {calls,finger,touch,pointer}=setup(),a=finger(7);
 touch('touchstart',[a],[a]);pointer('pointerdown',50);pointer('pointercancel',50);
 touch('touchend',[a],[]);pointer('pointerup',50);
 assert.deepEqual(calls,['attack-start','attack-release']);
});
test('pointer-first touch stream and lost capture never duplicate or interrupt A',()=>{
 const {calls,finger,touch,pointer}=setup(),a=finger(7),b=finger(8,{});
 pointer('pointerdown',50);touch('touchstart',[a],[a]);touch('touchstart',[b],[a,b]);
 pointer('lostpointercapture',50);touch('touchend',[b],[a]);touch('touchend',[a],[]);
 assert.deepEqual(calls,['attack-start','attack-release']);
});
test('a missing native end does not permanently lock the next A gesture',()=>{
 const {calls,finger,touch}=setup(),a=finger(7),b=finger(8,{});
 touch('touchstart',[a],[a]);touch('touchstart',[b],[b]);touch('touchstart',[a],[a,b]);touch('touchend',[a],[b]);
 assert.deepEqual(calls,['attack-start','attack-cancel','attack-start','attack-release']);
});
test('cancel or blur retires the hold; later terminal events do not replay it',()=>{
 const {calls,finger,touch,listeners}=setup(),a=finger(7);
 touch('touchstart',[a],[a]);touch('touchcancel',[a],[]);touch('touchstart',[a],[a]);
 listeners.get('blur')();touch('touchend',[a],[]);
 assert.deepEqual(calls,['attack-start','attack-cancel','attack-start','attack-cancel']);
});
test('desktop mouse and pointer-only touch preserve press and release',()=>{
 for(const native of [true,false]){
  const {calls,pointer}=setup(native);const kind=native?'mouse':'touch';
  pointer('pointerdown',9,kind);pointer('pointerup',9,kind);pointer('lostpointercapture',9,kind);
  assert.deepEqual(calls,['attack-start','attack-release']);
 }
});

test('touch-capable browser with only PointerEvents still attacks and releases',()=>{const {calls,pointer}=setup(true);pointer('pointerdown',77);pointer('pointerup',77);assert.deepEqual(calls,['attack-start','attack-release']);});
