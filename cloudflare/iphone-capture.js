const TTL=48*3600000,MAX_BODY=18000,MAX_BATCHES=2400,GLOBAL_BATCHES=6000,PAGE_SIZE=600;
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const validHex=(s,n)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s);
const toHex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
export function initializeIphoneCapture(sql){
 sql.exec('CREATE TABLE IF NOT EXISTS iphone_capture_v1 (channel TEXT NOT NULL,run TEXT NOT NULL,first INTEGER NOT NULL,last INTEGER NOT NULL,iv TEXT NOT NULL,data TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(channel,run,first))');
 sql.exec('CREATE INDEX IF NOT EXISTS iphone_capture_updated ON iphone_capture_v1(updated)');
 sql.exec('CREATE INDEX IF NOT EXISTS iphone_capture_channel_updated ON iphone_capture_v1(channel,updated,run,first)');
}
export async function iphoneCaptureApi(room,request,id,now=Date.now()){
 if(!validHex(id,64))return json({error:'Invalid channel'},404);
 const sql=room.sql;
 if(request.method==='GET'){
  const offset=Number(new URL(request.url).searchParams.get('offset')||0);
  if(!Number.isSafeInteger(offset)||offset<0||offset>=MAX_BATCHES)return json({error:'Invalid offset'},400);
  const total=Number(sql.exec('SELECT COUNT(*) AS n FROM iphone_capture_v1 WHERE channel=? AND updated>=?',id,now-TTL).toArray()[0].n);
  const rows=sql.exec('SELECT run,first,last,iv,data,updated FROM iphone_capture_v1 WHERE channel=? AND updated>=? ORDER BY updated DESC,run DESC,first DESC LIMIT ? OFFSET ?',id,now-TTL,PAGE_SIZE,offset).toArray().reverse();
  return json({format:1,batches:rows,total,offset,nextOffset:offset+rows.length<total?offset+rows.length:null});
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
  sql.exec('DELETE FROM iphone_capture_v1 WHERE updated<?',now-TTL);
  const old=sql.exec('SELECT last FROM iphone_capture_v1 WHERE channel=? AND run=? AND first=?',id,run,first).toArray()[0];
  if(old&&old.last>=last)return json({ok:true,last});
  // A full channel must never reject its own new crash breadcrumbs for 48h.
  // Rotate oldest batches of this authenticated channel only. Never evict
  // another user's channel, and retain the existing global/TTL limits.
  if(!old){
   const own=Number(sql.exec('SELECT COUNT(*) AS n FROM iphone_capture_v1 WHERE channel=?',id).toArray()[0].n);
   const total=Number(sql.exec('SELECT COUNT(*) AS n FROM iphone_capture_v1').toArray()[0].n);
   const retire=Math.max(0,own-MAX_BATCHES+1,total-GLOBAL_BATCHES+1);
   if(retire>own)return json({error:'Capture capacity reached'},507);
   if(retire)sql.exec('DELETE FROM iphone_capture_v1 WHERE rowid IN (SELECT rowid FROM iphone_capture_v1 WHERE channel=? ORDER BY updated ASC,run ASC,first ASC LIMIT ?)',id,retire);
  }
  sql.exec('INSERT INTO iphone_capture_v1 VALUES(?,?,?,?,?,?,?) ON CONFLICT(channel,run,first) DO UPDATE SET last=excluded.last,iv=excluded.iv,data=excluded.data,updated=excluded.updated',id,run,first,last,iv,data,now);
  return json({ok:true,last});
 }catch{return json({error:'Invalid batch'},400);}
}
