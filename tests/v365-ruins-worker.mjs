import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
// Exercise the exact SQL page writes, embedded zeros, binary range reads,
// partial pages and persistence with Workers SQLite.
const bundle=await build({stdin:{resolveDir:process.cwd(),contents:`
import {DurableObject} from 'cloudflare:workers';
import {persistRuins,readRuins} from './cloudflare/ruins.js';
import {recordRuin} from './src/shared/ruin-record.js';
export class Log extends DurableObject {
 fetch(r){
  const sql=this.ctx.storage.sql,url=new URL(r.url);
  sql.exec('CREATE TABLE IF NOT EXISTS ruin_pages(page INTEGER PRIMARY KEY,data BLOB NOT NULL)');
  const w={ruinCount:0};
  if(url.pathname==='/test'){
   const flush=()=>this.ctx.storage.transactionSync(()=>persistRuins(sql,w));
   for(let i=0;i<2077;i++){
    recordRuin(w,{seed:i,position:[70,0,-.25],rotation:0});if(i%11===0)flush();
   }
   flush();flush();
   return Response.json(sql.exec('SELECT count(*) AS pages,sum(length(data)) AS bytes FROM ruin_pages').one());
  }
  return readRuins(sql,url,2077);
 }
}
export default {fetch(r,e){return e.LOG.get(e.LOG.idFromName('test')).fetch(r)}}`},bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers']});
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'ruin-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',durableObjects:{LOG:{className:'Log',useSQLite:true}}}],host:'127.0.0.1',port:0}));
try{
 const base=await mf.ready;
 const call=p=>fetch(new URL(p,base));
 const record=await call('/test');assert.equal(record.status,200,record.ok?'':await record.text());
 assert.deepEqual(await record.json(),{pages:9,bytes:20770});
 for(const from of [0,1,255,256,1999,2048,2076,2077]){
  const view=new DataView(await (await call('/?from='+from)).arrayBuffer());
  assert.equal(view.byteLength,Math.min(2048,2077-from)*10);
  for(let i=0;i<view.byteLength;i+=10)assert.equal(view.getUint32(i,true),from+i/10);
 }
 assert.equal((await call('/?from=-1')).status,400);
 console.log('2077 records, 9 pages, verified exact incremental reads');
}finally{await mf.dispose();}
