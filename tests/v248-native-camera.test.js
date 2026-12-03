import test from 'node:test';
import assert from 'node:assert/strict';
import {PlayerController} from '../src/player-controller.js';
test('native camera ownership survives Safari pointer cancellation, independent joystick and lost touch end',()=>{
 const target=()=>({events:new Map(),style:{},addEventListener(name,fn){const a=this.events.get(name)||[];a.push(fn);this.events.set(name,a);},fire(name,event={}){for(const fn of this.events.get(name)||[])fn({...event,type:name});},setPointerCapture(){},hasPointerCapture(){return false;}});
 const win=target(),doc=target(),canvas=target(),stick=target();
 const previous=new Map();
 const globals={addEventListener:win.addEventListener.bind(win),document:doc,innerWidth:400,innerHeight:800};
 for(const [key,value] of Object.entries(globals)){previous.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});}
 try{
  const c=Object.create(PlayerController.prototype);Object.assign(c,{canvas,enabled:true,status:{},keys:new Set(),pointers:new Map(),move:{set(){}},distance:7,yaw:0,pitch:.2});
  c.bind(null);
  const t=(identifier,clientX,clientY,target=canvas)=>({identifier,clientX,clientY,target});
  const touch=(type,touches,changedTouches)=>win.fire(type,{touches,changedTouches});
  const first=t(1,100,100),joy=t(2,30,500,stick);
  canvas.fire('pointerdown',{pointerId:19,pointerType:'touch',button:0,clientX:100,clientY:100});
  touch('touchstart',[first],[first]);win.fire('pointercancel',{pointerId:19,pointerType:'touch'});
  touch('touchstart',[first,joy],[joy]);touch('touchmove',[t(1,150,100),joy],[t(1,150,100)]);
  assert.equal(c.yaw,-.5);
  const second=t(3,200,100);touch('touchstart',[t(1,150,100),joy,second],[second]);assert.ok(c.pinch);
  touch('touchmove',[t(1,150,100),joy,t(3,250,100)],[t(3,250,100)]);assert.equal(c.distance,3.5);
  touch('touchend',[joy,t(3,250,100)],[t(1,150,100)]);assert.equal(c.pinch,null);assert.equal(c.drag.id,'touch:3');
  touch('touchmove',[joy,t(3,270,100)],[t(3,270,100)]);assert.equal(c.yaw,-.7);
  const fresh=t(4,140,140);touch('touchstart',[joy,fresh],[fresh]);assert.equal(c.pointers.size,1);assert.equal(c.drag.id,'touch:4');
  doc.hidden=true;doc.fire('visibilitychange');assert.equal(c.pointers.size,0);assert.equal(c.nativeCameraActive,false);
 }finally{for(const [key,descriptor] of previous)if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}
});
