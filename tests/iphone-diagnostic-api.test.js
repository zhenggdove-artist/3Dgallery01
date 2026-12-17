import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {initializeIphoneDiagnostic,iphoneDiagnosticApi,sanitizeIphoneDiagnostic} from '../cloudflare/iphone-diagnostic.js';
const code='a'.repeat(32),other='b'.repeat(32),now=1796761441161;
const payload={version:'V311-diag-r441',sha:'production',started:now,mode:'original',meaningful:true,events:[[0,'html-config-ready',0],[100,'room-entered',0],[200,'art-installed-size',0,4096,4096,0]],token:'secret',name:'artist'};
test('sanitization excludes identities and rejects text events',()=>{const value=sanitizeIphoneDiagnostic(payload);assert.equal(value.token,undefined);assert.equal(value.name,undefined);assert.throws(()=>sanitizeIphoneDiagnostic({...payload,events:[[1,'test',0,'secret']]}));});
test('share code isolated, snapshots overwritten rather than accumulated, expiry enforced',async()=>{
 const db=new DatabaseSync(':memory:');const sql={exec(q,...a){const rows=db.prepare(q).all(...a);return {toArray:()=>rows};}};const room={sql,consumeRate:()=>true};initializeIphoneDiagnostic(sql);
 const post=(value)=>new Request('https://test/api/iphone-diagnostic/'+code,{method:'POST',body:JSON.stringify(value)}),get=()=>new Request('https://test/api/iphone-diagnostic/'+code);
 try{
  assert.equal((await iphoneDiagnosticApi(room,post(payload),code,now)).status,200);
  assert.equal((await (await iphoneDiagnosticApi(room,get(),other,now)).json()).sessions.length,0);
  const next={...payload,events:[...payload.events,[5000,'room-sample-5',0,1]]};
  await iphoneDiagnosticApi(room,post(next),code,now+5000);
  const result=await (await iphoneDiagnosticApi(room,get(),code,now+5000)).json();assert.equal(result.sessions.length,1);assert.equal(result.sessions[0].events.at(-1)[1],'room-sample-5');
  assert.equal((await (await iphoneDiagnosticApi(room,get(),code,now+5000+48*3600000+1)).json()).sessions.length,0);
  assert.equal((await iphoneDiagnosticApi(room,post({...payload,events:[[1,'test',0,'private']]}),code,now+10000)).status,400);
 }finally{db.close();}
});

test('diagnostics accept V400+ releases without weakening numeric payload validation',async()=>{
 const db=new DatabaseSync(':memory:');const sql={exec(q,...a){const rows=db.prepare(q).all(...a);return {toArray:()=>rows};}};const room={sql,consumeRate:()=>true};initializeIphoneDiagnostic(sql);
 try{
  for(const version of ['V399-diag-r554','V401-diag-r556','V402-diag-r557','V500-diag-r1000']){
   const value={...payload,version,started:now+Number(version.match(/V(\d+)/)[1])};
   assert.equal(sanitizeIphoneDiagnostic(value).version,version);
   const res=await iphoneDiagnosticApi(room,new Request('https://test/api/iphone-diagnostic/'+code,{method:'POST',body:JSON.stringify(value)}),code,now);
   assert.equal(res.status,200);
  }
  const stored=await (await iphoneDiagnosticApi(room,new Request('https://test/api/iphone-diagnostic/'+code),code,now)).json();
  assert.equal(stored.sessions.length,4);
  for(const version of ['V401-diag-rx','V0401-diag-r556','V401-diag-r123456','V401-diag-r556-extra'])assert.throws(()=>sanitizeIphoneDiagnostic({...payload,version}));
 }finally{db.close();}
});
