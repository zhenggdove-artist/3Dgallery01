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

test('capture retains more than 600 encrypted batches and exposes newest and older bounded pages',async()=>{
 const db=new DatabaseSync(':memory:'),sql={exec(q,...a){const rows=db.prepare(q).all(...a);return {toArray:()=>rows};}},room={sql,consumeRate:()=>true};
 initializeIphoneCapture(sql);const write=randomBytes(32),id=createHash('sha256').update(write).digest('hex'),run=randomBytes(16).toString('hex'),url='https://test/api/iphone-capture/'+id,now=Date.now();
 try{
  for(let i=0;i<600;i++)sql.exec('INSERT INTO iphone_capture_v1 VALUES(?,?,?,?,?,?,?)',id,run,i,i,'AAAAAAAAAAAAAAAA','AAAAAAAAAAAAAAAAAAAAAAAA',now-1000+i);
  const result=await iphoneCaptureApi(room,new Request(url,{method:'POST',body:JSON.stringify({write:write.toString('hex'),run,first:600,last:600,iv:'AAAAAAAAAAAAAAAA',data:'AAAAAAAAAAAAAAAAAAAAAAAA'})}),id,now);
  assert.equal(result.status,200);
  const recent=await (await iphoneCaptureApi(room,new Request(url),id,now)).json();assert.equal(recent.total,601);assert.equal(recent.batches.length,600);assert.equal(recent.batches[0].first,1);assert.equal(recent.batches.at(-1).first,600);assert.equal(recent.nextOffset,600);
  const old=await (await iphoneCaptureApi(room,new Request(url+'?offset=600'),id,now)).json();assert.equal(old.batches.length,1);assert.equal(old.batches[0].first,0);assert.equal(old.nextOffset,null);
  assert.equal((await iphoneCaptureApi(room,new Request(url+'?offset=-1'),id,now)).status,400);
 }finally{db.close();}
});

test('full authenticated capture rotates oldest own batches, keeps newest crash data and preserves other channels',async()=>{
 const db=new DatabaseSync(':memory:'),sql={exec(q,...a){const rows=db.prepare(q).all(...a);return {toArray:()=>rows};}},room={sql,consumeRate:()=>true};
 initializeIphoneCapture(sql);const write=randomBytes(32),id=createHash('sha256').update(write).digest('hex'),other='f'.repeat(64),run=randomBytes(16).toString('hex'),url='https://test/api/iphone-capture/'+id,now=Date.now();
 const body={write:write.toString('hex'),run,first:2400,last:2401,iv:'AAAAAAAAAAAAAAAA',data:'AAAAAAAAAAAAAAAAAAAAAAAA'};
 const send=(v,t=now)=>iphoneCaptureApi(room,new Request(url,{method:'POST',body:JSON.stringify(v)}),id,t);
 try{
  for(let i=0;i<2400;i++)sql.exec('INSERT INTO iphone_capture_v1 VALUES(?,?,?,?,?,?,?)',id,run,i,i,body.iv,body.data,now-5000+i);
  sql.exec('INSERT INTO iphone_capture_v1 VALUES(?,?,?,?,?,?,?)',other,run,0,0,body.iv,body.data,now-6000);
  assert.equal((await send({...body,write:'0'.repeat(64)})).status,403);
  assert.equal(Number(sql.exec('SELECT COUNT(*) AS n FROM iphone_capture_v1 WHERE channel=?',id).toArray()[0].n),2400);
  assert.equal((await send(body)).status,200);assert.equal((await send(body,now+1000)).status,200);
  assert.equal(Number(sql.exec('SELECT COUNT(*) AS n FROM iphone_capture_v1 WHERE channel=?',id).toArray()[0].n),2400);
  assert.equal(sql.exec('SELECT first FROM iphone_capture_v1 WHERE channel=? ORDER BY updated ASC LIMIT 1',id).toArray()[0].first,1);
  assert.equal(sql.exec('SELECT last FROM iphone_capture_v1 WHERE channel=? AND first=2400',id).toArray()[0].last,2401);
  assert.equal(Number(sql.exec('SELECT COUNT(*) AS n FROM iphone_capture_v1 WHERE channel=?',other).toArray()[0].n),1);
  const page=await(await iphoneCaptureApi(room,new Request(url),id,now+2000)).json();assert.equal(page.total,2400);assert.equal(page.batches.at(-1).first,2400);
 }finally{db.close();}
});
test('full global capture can rotate only authenticated channel and will not evict other channels',async()=>{
 const db=new DatabaseSync(':memory:'),sql={exec(q,...a){const rows=db.prepare(q).all(...a);return {toArray:()=>rows};}},room={sql,consumeRate:()=>true};
 initializeIphoneCapture(sql);const write=randomBytes(32),id=createHash('sha256').update(write).digest('hex'),run=randomBytes(16).toString('hex'),now=Date.now(),url='https://test/api/iphone-capture/'+id;
 const v={write:write.toString('hex'),run,first:2,last:2,iv:'AAAAAAAAAAAAAAAA',data:'AAAAAAAAAAAAAAAAAAAAAAAA'};
 const send=()=>iphoneCaptureApi(room,new Request(url,{method:'POST',body:JSON.stringify(v)}),id,now);
 try{
  for(let i=0;i<6000;i++)sql.exec('INSERT INTO iphone_capture_v1 VALUES(?,?,?,?,?,?,?)',String(1+Math.floor(i/2000)).repeat(64),run,i,i,v.iv,v.data,now-10000+i);
  assert.equal((await send()).status,507);
  sql.exec('DELETE FROM iphone_capture_v1 WHERE channel=? AND first=0','1'.repeat(64));
  sql.exec('INSERT INTO iphone_capture_v1 VALUES(?,?,?,?,?,?,?)',id,run,1,1,v.iv,v.data,now-1000);
  assert.equal((await send()).status,200);assert.equal(Number(sql.exec('SELECT COUNT(*) AS n FROM iphone_capture_v1').toArray()[0].n),6000);
  assert.equal(sql.exec('SELECT first FROM iphone_capture_v1 WHERE channel=?',id).toArray()[0].first,2);
 }finally{db.close();}
});
