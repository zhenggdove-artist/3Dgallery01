import test from 'node:test';
import assert from 'node:assert/strict';
import {mountWantedFrame,stopWantedFrame} from '../src/wanted-list.js';
test('Wanted draws all glyphs from one shared atlas and releases closed backing store',()=>{
 const canvases=[],draws=[],frames=new Map();let id=0;
 const noop=()=>{};
 const document={hidden:false,createElement(){const canvas={width:300,height:150,dataset:{},setAttribute:noop,getContext(){return new Proxy({drawImage(...args){draws.push(args);}},{get(o,k){return o[k]??noop;}});}};canvases.push(canvas);return canvas;}};
 const panel={clientWidth:360,clientHeight:600,isConnected:true,hidden:false,classList:{contains:n=>n==='wanted-window'},append:noop};
 const globals={document,window:{devicePixelRatio:3},getComputedStyle:()=>({getPropertyValue:()=>'13'}),requestAnimationFrame:fn=>{frames.set(++id,fn);return id;},cancelAnimationFrame:n=>frames.delete(n),matchMedia:()=>({matches:false})};
 const previous=new Map();
 for(const [key,value] of Object.entries(globals)){previous.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});}
 try{
  mountWantedFrame(panel,{});assert.equal(canvases.length,2);
  const [n,fn]=frames.entries().next().value;frames.delete(n);fn(100);
  assert.ok(draws.length>0);assert.ok(draws.every(d=>d[0]===canvases[1]&&d.length===9));
  stopWantedFrame(panel);assert.equal(canvases[0].width,1);assert.equal(canvases[0].height,1);assert.equal(frames.size,0);
  mountWantedFrame(panel,{});assert.equal(canvases.length,2);stopWantedFrame(panel);
 }finally{for(const [key,descriptor] of previous)if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}
});
