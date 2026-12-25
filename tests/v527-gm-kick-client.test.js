import test from 'node:test';
import assert from 'node:assert/strict';
import {TempleNetwork} from '../src/network.js';

test('GM-kicked client clears active credentials, closes transport and stops reconnect once',()=>{
 const network=new TempleNetwork({backendUrl:'https://fixture.invalid'});
 const values=new Map([['temple-session-token','fixture-session']]);
 const oldStorage=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{removeItem:k=>values.delete(k),setItem:(k,v)=>values.set(k,v)}});
 const socket={readyState:1,close(code){this.code=code;this.readyState=3;}};
 try{
  network.token='fixture-session';network.joinData={};network.socket=socket;
  let received=0;network.addEventListener('gm-kicked',()=>received++);
  network.handleGmKick(socket);network.handleGmKick(socket);
  assert.equal(network.closedByUser,true);assert.equal(network.token,'');assert.equal(network.socket,null);assert.equal(network.joinData,null);
  assert.equal(values.has('temple-session-token'),false);assert.equal(values.get('temple-removed-by-gm'),'1');assert.equal(received,1);
  assert.equal(socket.readyState,3);assert.equal(socket.code,4003);
 }finally{if(oldStorage)Object.defineProperty(globalThis,'sessionStorage',oldStorage);else delete globalThis.sessionStorage;}
});

test('session credential renewal closes old transport and clears stored bearer',()=>{
 const network=new TempleNetwork({backendUrl:'https://fixture.invalid'});
 const values=new Map([['temple-session-token','old-public-id']]);
 const oldStorage=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{removeItem:k=>values.delete(k),setItem:(k,v)=>values.set(k,v)}});
 const socket={readyState:1,close(code){this.code=code;this.readyState=3;}};
 try{
  network.token='old-public-id';network.joinData={};network.socket=socket;
  let received=0;network.addEventListener('session-renewal',()=>received++);
  network.handleSessionRenewal(socket);network.handleSessionRenewal(socket);
  assert.equal(network.closedByUser,true);assert.equal(network.token,'');assert.equal(network.socket,null);assert.equal(network.joinData,null);
  assert.equal(values.has('temple-session-token'),false);assert.equal(values.get('temple-renew-sign-in'),'1');assert.equal(received,1);
  assert.equal(socket.readyState,3);
 }finally{if(oldStorage)Object.defineProperty(globalThis,'sessionStorage',oldStorage);else delete globalThis.sessionStorage;}
});
