import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {COLLECT_SNAPSHOT} from '../cloudflare/preview-collect.generated.js';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {PREVIEW_SHA} from '../cloudflare/preview-assets.generated.js';
const bundle=await build({entryPoints:[fileURLToPath(new URL('../cloudflare/preview-worker.js',import.meta.url))],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error'});
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'v354-collect-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',bindings:{TEMPLE_ADMIN_KEY:'local-fixture-only',SPACE_PAINT_SUSPENDED:'true',TEMPLE_PREVIEW:'true',PREVIEW_SHA},serviceBindings:{ASSETS:async request=>new Response(await readFile('dist-preview'+new URL(request.url).pathname))},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
try{
 const base=await mf.ready;
 const call=(path,body,token)=>fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 const checked=async r=>{const res=await r,data=await res.json();assert.equal(res.status,200,JSON.stringify(data));return data;};
 const data=await checked(call('/api/gallery-media-manifest?prepare=1')),items=data.artworks.filter(a=>String(a.mediaId).startsWith('preview-collect-media-'));
 const video=items.find(a=>a.type==='video'),model=items.find(a=>a.type==='model');assert.ok(video&&model);assert.ok(items.length>=12);
 assert.equal(items.length,COLLECT_SNAPSHOT.rows.length);
 for(const row of COLLECT_SNAPSHOT.rows){
  const item=items.find(a=>a.id===row.id);
  assert.deepEqual(JSON.parse(JSON.stringify(data.layouts[item.id])),row.layout);
  assert.equal(!!item.lodV1,row.lodV1);
  const bytes=await (await call('/api/art-media/'+item.mediaId)).arrayBuffer();
  assert.equal(createHash('sha256').update(new Uint8Array(bytes)).digest('hex'),row.digest);
  if(row.lodV1)assert.ok((await (await call('/api/art-lod/'+item.mediaId)).arrayBuffer()).byteLength>0);
 }
 const range=await fetch(new URL('/api/art-media/'+video.mediaId,base),{headers:{Range:'bytes=3-11'}});
 assert.equal(range.status,206);assert.equal((await range.arrayBuffer()).byteLength,9);
 for(const art of [video,model]){
  const r=await call('/api/collect-thumb/'+art.mediaId);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/jpeg');assert.ok((await r.arrayBuffer()).byteLength<=8192);
  const media=await call('/api/art-media/'+art.mediaId);assert.equal(media.status,200);assert.equal(media.headers.get('content-type'),art.mime);await media.body.cancel();
 }
 const a=await checked(call('/api/join',{mode:'guest',name:'Collect mixed tester',color:'#43b59a'}));
 const credits=async()=> (await checked(call('/api/world',undefined,a.token))).world.profile.wingDesignCredits;
 assert.equal(await credits(),1,'one welcome canvas on join');
 for(const art of [video,model,...items.filter(a=>a.type==='image').slice(0,8)])await checked(call('/api/artwork-comments?id='+encodeURIComponent(art.id),{text:'Collect verification'},a.token));
 const c=await checked(call('/api/collect?page=0',{},a.token));assert.equal(c.comments,10);assert.equal(c.rewarded,true);assert.ok(c.entries.some(x=>x.kind==='video'));assert.ok(c.entries.some(x=>x.kind==='model'));
 assert.equal(await credits(),2,'ten distinct comments grant one additional canvas');
 await checked(call('/api/artwork-comments?id='+encodeURIComponent(model.id),{text:'Repeat'},a.token));
 const again=await checked(call('/api/collect?page=0',{},a.token));assert.equal(again.comments,10);assert.equal(again.rewarded,true);
 assert.equal(await credits(),2,'repeat comment must not grant another canvas');
 console.log('V354 Collect preview: real model/video media, static thumbnails, comments, one canvas reward verified');
}finally{await mf.dispose();}
