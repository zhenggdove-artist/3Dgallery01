import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto,createHash} from 'node:crypto';
import vm from 'node:vm';
const source=readFileSync(new URL('../index.html',import.meta.url),'utf8').match(/<script id="iphone-crash-diagnostics">([\s\S]*?)<\/script>/)[1];
const write='12'.repeat(32),key='34'.repeat(32),channel=createHash('sha256').update(Buffer.from(write,'hex')).digest('hex'),hash='#dw='+write+'&dk='+key;
function start(storage,fetcher){
 const timers=[],listeners={},window={TEMPLE_CONFIG:{backendUrl:'https://fixture.invalid'},addEventListener:(n,f)=>listeners[n]=f};
 const localStorage={get length(){return storage.size;},key:i=>[...storage.keys()][i],getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const doc={hidden:false,addEventListener:(n,f)=>listeners[n]=f,dispatchEvent(){}};
 let clock=100000;const DateMock=class extends Date{static now(){return clock;}};
 vm.runInNewContext(source,{window,document:doc,location:{hostname:'zhenggdove-artist.github.io',pathname:'/3Dgallery01/',search:'?iphoneDiag=1&diagCapture=1',hash},URLSearchParams,Date:DateMock,JSON,Set,Map,Number,crypto:webcrypto,Uint8Array,TextEncoder,AbortController,CustomEvent:class{},fetch:fetcher,btoa,localStorage,addEventListener:(n,f)=>listeners[n]=f,setTimeout,clearTimeout,setInterval:fn=>{timers.push(fn);return 1;},clearInterval(){}});
 return {window,tick(){clock+=2000;timers.forEach(f=>f());}};
}
const settle=()=>new Promise(r=>setTimeout(r,70));
test('startup is journaled synchronously, failed transport survives reload, acknowledged events are removed',async()=>{
 const storage=new Map(),sent=[];
 const a=start(storage,async()=>{throw Error('offline');});a.window.templeIphoneDiag.mark('renderer-start',3);await settle();
 const pending=[...storage.entries()].filter(([k])=>k.startsWith('temple-capture-pending-v1:'));assert.equal(pending.length,1);const old=JSON.parse(pending[0][1]);assert.equal(old.events[0][1][1],'html-config-ready');assert.equal(old.events[1][1][1],'renderer-start');
 const b=start(storage,async(url,init)=>{assert.ok(url.endsWith(channel));const x=JSON.parse(init.body);sent.push(x);return new Response(JSON.stringify({ok:true,last:x.last}),{status:200});});
 await settle();b.tick();await settle();b.tick();await settle();assert.ok(sent.some(x=>x.run===old.run));assert.equal(storage.has(pending[0][0]),false);
 const encrypted=sent.find(x=>x.run===old.run),aes=await webcrypto.subtle.importKey('raw',Buffer.from(key,'hex'),'AES-GCM',false,['decrypt']);const bytes=await webcrypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(encrypted.iv,'base64'),additionalData:new TextEncoder().encode(channel+':'+encrypted.run+':'+encrypted.first+':'+encrypted.last)},aes,Buffer.from(encrypted.data,'base64'));const payload=JSON.parse(Buffer.from(bytes).toString());assert.deepEqual(payload.events.map(e=>e[1][1]),['html-config-ready','renderer-start']);
});

test('one synchronous heartbeat persists all probe events in two storage writes',()=>{
 let writes=0;
 const storage=new class extends Map {set(k,v){writes++;return super.set(k,v);}};
 const a=start(storage,async()=>{throw Error('offline');});
 const diag=a.window.templeIphoneDiag;
 diag.setProbe(()=>{for(let i=0;i<20;i++)diag.mark('geometry-category',i);return [42];});
 writes=0;a.tick();
 const events=JSON.parse([...storage].find(([k])=>k.startsWith('temple-capture-pending-v1:'))[1]).events;
 assert.equal(events.filter(([,e])=>e[1]==='geometry-category').length,20);
 assert.equal(events.at(-1)[1][1],'capture-heartbeat');
 assert.equal(writes,2);
});
