const TTL=48*3600000,MAX_BODY=18000,MAX_BATCHES=600,GLOBAL_BATCHES=2000;
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const validHex=(s,n)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s);
const toHex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
export function initializeIphoneCapture(sql){
 sql.exec('CREATE TABLE IF NOT EXISTS iphone_capture_v1 (channel TEXT NOT NULL,run TEXT NOT NULL,first INTEGER NOT NULL,last INTEGER NOT NULL,iv TEXT NOT NULL,data TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(channel,run,first))');
 sql.exec('CREATE INDEX IF NOT EXISTS iphone_capture_updated ON iphone_capture_v1(updated)');
}
export async function iphoneCaptureApi(room,request,id,now=Date.now()){
 if(!validHex(id,64))return json({error:'Invalid channel'},404);
 const sql=room.sql;
 if(request.method==='GET'){
  const rows=sql.exec('SELECT run,first,last,iv,data,updated FROM iphone_capture_v1 WHERE channel=? AND updated>=? ORDER BY updated,run,first LIMIT ?',id,now-TTL,MAX_BATCHES).toArray();
  return json({format:1,batches:rows});
 }
 if(request.method!=='POST')return json({error:'Method not allowed'},405);
 if(!room.consumeRate('iphone-capture-global',180,60000))return json({error:'Rate limit'},429);
 const reader=request.body?.getReader();if(!reader)return json({error:'Empty body'},400);
 let size=0;const chunks=[];
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();return json({error:'Too large'},413);}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  const {write,run,first,last,iv,data}=JSON.parse(new TextDecoder().decode(bytes));
  if(!validHex(write,64)||!validHex(run,32)||!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||first<0||last<first||last>10000000||typeof iv!=='string'||iv.length!==16||!/^[A-Za-z0-9+/]+$/.test(iv)||typeof data!=='string'||data.length<24||data.length>16000||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))return json({error:'Invalid batch'},400);
  const proof=toHex(await crypto.subtle.digest('SHA-256',Uint8Array.from(write.match(/../g),v=>parseInt(v,16))));if(proof!==id)return json({error:'Invalid writer'},403);
  // Only a valid writer can consume the per-channel allowance.
  if(!room.consumeRate('iphone-capture:'+id,75,60000))return json({error:'Channel rate limit'},429);
  const old=sql.exec('SELECT last FROM iphone_capture_v1 WHERE channel=? AND run=? AND first=?',id,run,first).toArray()[0];
  if(old&&old.last>=last)return json({ok:true,last});
  sql.exec('DELETE FROM iphone_capture_v1 WHERE updated<?',now-TTL);
  if(!old&&Number(sql.exec('SELECT COUNT(*) AS n FROM iphone_capture_v1 WHERE channel=?',id).toArray()[0].n)>=MAX_BATCHES)return json({error:'Channel capacity reached'},507);
  if(!old&&Number(sql.exec('SELECT COUNT(*) AS n FROM iphone_capture_v1').toArray()[0].n)>=GLOBAL_BATCHES)return json({error:'Capture capacity reached'},507);
  sql.exec('INSERT INTO iphone_capture_v1 VALUES(?,?,?,?,?,?,?) ON CONFLICT(channel,run,first) DO UPDATE SET last=excluded.last,iv=excluded.iv,data=excluded.data,updated=excluded.updated',id,run,first,last,iv,data,now);
  return json({ok:true,last});
 }catch{return json({error:'Invalid batch'},400);}
}
