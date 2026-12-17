const TTL=48*60*60*1000,MAX_BODY=6000,MAX_RUNS=10,MAX_TOTAL=100;
const response=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
export function initializeIphoneDiagnostic(sql){
 sql.exec('CREATE TABLE IF NOT EXISTS iphone_diagnostic_v1 (code TEXT NOT NULL, started INTEGER NOT NULL, mode TEXT NOT NULL, updated INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(code,started,mode))');
 sql.exec('CREATE INDEX IF NOT EXISTS iphone_diagnostic_v1_updated ON iphone_diagnostic_v1(updated)');
}
export function sanitizeIphoneDiagnostic(raw){
 if(!raw||typeof raw.version!=='string'||!/^V[1-9][0-9]{2,4}-diag-r[0-9]{1,5}$/.test(raw.version)||!['original','ktx'].includes(raw.mode)||!Number.isSafeInteger(raw.started)||!Array.isArray(raw.events)||raw.events.length>64)throw Error('Invalid diagnostic');
 const events=raw.events.map(e=>{
  if(!Array.isArray(e)||e.length<3||e.length>13||typeof e[1]!=='string'||! /^[a-z0-9-]{1,48}$/.test(e[1])||e.some((v,i)=>i!==1&&(!Number.isSafeInteger(v)||v< -1||v>1e15)))throw Error('Invalid diagnostic event');
  return e.slice();
 });
 if(!events.length||!events.some(e=>!['html-config-ready','pageshow','pagehide','hidden','visible'].includes(e[1]))&&raw.meaningful!==true)throw Error('Empty diagnostic');
 return {version:raw.version,sha:'production',started:raw.started,mode:raw.mode,meaningful:true,events};
}
export async function iphoneDiagnosticApi(room,request,code,now=Date.now()){
 if(!/^[a-f0-9]{32}$/.test(code))return response({error:'Invalid diagnostic code'},404);
 const sql=room.sql;
 if(request.method==='GET'){
  const rows=sql.exec('SELECT payload FROM iphone_diagnostic_v1 WHERE code=? AND updated>=? ORDER BY started DESC LIMIT 10',code,now-TTL).toArray();
  return response({sessions:rows.map(r=>JSON.parse(r.payload))});
 }
 if(request.method!=='POST')return response({error:'Method not allowed'},405);
 // Strict global rate limit bounds writes even if arbitrary codes are generated.
 if(!room.consumeRate('iphone-diagnostic-global',120,60000))return response({error:'Rate limit'},429);
 const reader=request.body?.getReader();if(!reader)return response({error:'Empty diagnostic'},400);
 let size=0;const chunks=[];
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_BODY){await reader.cancel();return response({error:'Diagnostic too large'},413);}chunks.push(value);}
  const bytes=new Uint8Array(size);let at=0;for(const part of chunks){bytes.set(part,at);at+=part.length;}
  const payload=sanitizeIphoneDiagnostic(JSON.parse(new TextDecoder().decode(bytes)));
  const old=sql.exec('SELECT updated FROM iphone_diagnostic_v1 WHERE code=? AND started=? AND mode=?',code,payload.started,payload.mode).toArray()[0];
  if(old&&now-old.updated<4000)return response({ok:true,throttled:true});
  sql.exec('DELETE FROM iphone_diagnostic_v1 WHERE updated<?',now-TTL);
  sql.exec('INSERT INTO iphone_diagnostic_v1 VALUES(?,?,?,?,?) ON CONFLICT(code,started,mode) DO UPDATE SET updated=excluded.updated,payload=excluded.payload',code,payload.started,payload.mode,now,JSON.stringify(payload));
  sql.exec('DELETE FROM iphone_diagnostic_v1 WHERE rowid IN (SELECT rowid FROM iphone_diagnostic_v1 WHERE code=? ORDER BY started DESC LIMIT -1 OFFSET ?)',code,MAX_RUNS);
  sql.exec('DELETE FROM iphone_diagnostic_v1 WHERE rowid IN (SELECT rowid FROM iphone_diagnostic_v1 ORDER BY updated DESC LIMIT -1 OFFSET ?)',MAX_TOTAL);
  return response({ok:true});
 }catch{return response({error:'Invalid diagnostic'},400);}
}
