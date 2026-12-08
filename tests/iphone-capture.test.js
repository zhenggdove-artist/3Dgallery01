import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {initializeIphoneCapture,iphoneCaptureApi} from '../cloudflare/iphone-capture.js';
test('encrypted capture keeps ordered batches, idempotent retries and rejects unrelated writers',async()=>{
 const db=new DatabaseSync(':memory:'),sql={exec(q,...a){const rows=db.prepare(q).all(...a);return {toArray:()=>rows};}},room={sql,consumeRate:()=>true};
 initializeIphoneCapture(sql);
 const write=randomBytes(32),id=createHash('sha256').update(write).digest('hex'),key=randomBytes(32),run=randomBytes(16).toString('hex'),url='https://test/api/iphone-capture/'+id,now=Date.now();
 const make=(first,last,events)=>{const iv=randomBytes(12),enc=createCipheriv('aes-256-gcm',key,iv);enc.setAAD(Buffer.from(id+':'+run+':'+first+':'+last));const cipher=Buffer.concat([enc.update(JSON.stringify(events)),enc.final(),enc.getAuthTag()]);return {write:write.toString('hex'),run,first,last,iv:iv.toString('base64'),data:cipher.toString('base64')};};
 const send=(body,t=now)=>iphoneCaptureApi(room,new Request(url,{method:'POST',body:JSON.stringify(body)}),id,t);
 try{
  const first=make(0,1,[[0,'html-config-ready'],[1,'renderer-start']]),second=make(2,3,[[2,'renderer-created'],[3,'room-entered']]);
  assert.equal((await send({...first,write:'0'.repeat(64)})).status,403);
  assert.equal((await send(first)).status,200);assert.equal((await send(second,now+1000)).status,200);assert.equal((await send(first,now+2000)).status,200);
  const result=await (await iphoneCaptureApi(room,new Request(url),id,now+3000)).json();assert.equal(result.batches.length,2);assert.ok(!JSON.stringify(result).includes('room-entered'));assert.ok(!JSON.stringify(result).includes(write.toString('hex')));
  const b=result.batches[1],cipher=Buffer.from(b.data,'base64'),dec=createDecipheriv('aes-256-gcm',key,Buffer.from(b.iv,'base64'));dec.setAAD(Buffer.from(id+':'+b.run+':'+b.first+':'+b.last));dec.setAuthTag(cipher.subarray(-16));assert.deepEqual(JSON.parse(Buffer.concat([dec.update(cipher.subarray(0,-16)),dec.final()]).toString()),[[2,'renderer-created'],[3,'room-entered']]);
  assert.equal((await (await iphoneCaptureApi(room,new Request(url),id,now+49*3600000)).json()).batches.length,0);
 }finally{db.close();}
});
