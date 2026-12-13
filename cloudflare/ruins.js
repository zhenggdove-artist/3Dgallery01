import {pendingRuins,finishRuins,RUIN_BYTES} from '../src/shared/ruin-record.js';
const PAGE=256;
// Called only inside the same SQLite transaction as the authoritative HP
// change and action receipt. At most one small tail page is rewritten.
export function persistRuins(sql,world){
 const list=pendingRuins(world);if(!list)return;
 let at=world.ruinCount-list.length;
 for(const row of list){
  const page=Math.floor(at/PAGE),offset=at%PAGE;
  if(offset===0)sql.exec('INSERT INTO ruin_pages(page,data) VALUES(?,?)',page,row);
  else{
   const result=sql.exec('UPDATE ruin_pages SET data=CAST(data || ? AS BLOB) WHERE page=? AND length(data)=?',row,page,offset*RUIN_BYTES);
   if(result.rowsWritten!==1)throw Error('Ruin page mismatch');
  }
  at++;
 }
 finishRuins(world);
}
export function readRuins(sql,url,total){
 const from=Number(url.searchParams.get('from')||0);
 if(!Number.isSafeInteger(from)||from<0||from>total)return new Response(null,{status:400});
 const end=Math.min(total,from+2048),out=new Uint8Array((end-from)*RUIN_BYTES);
 let cursor=0;
 for(const {page,data} of sql.exec('SELECT page,data FROM ruin_pages WHERE page>=? AND page<? ORDER BY page',Math.floor(from/PAGE),Math.ceil(end/PAGE))){
  const slice=new Uint8Array(data).subarray(Math.max(0,from-page*PAGE)*RUIN_BYTES,(end-page*PAGE)*RUIN_BYTES);
  out.set(slice,cursor);cursor+=slice.length;
 }
 if(cursor!==out.length)throw Error('Incomplete ruin page');
 return new Response(out,{headers:{'Content-Type':'application/octet-stream','Cache-Control':'private,no-store'}});
}
