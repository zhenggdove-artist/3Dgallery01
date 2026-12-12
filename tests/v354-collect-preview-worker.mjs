import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {PREVIEW_SHA} from '../cloudflare/preview-assets.generated.js';
const bundle=await build({entryPoints:[fileURLToPath(new URL('../cloudflare/preview-worker.js',import.meta.url))],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error'});
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'v354-collect-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',bindings:{TEMPLE_ADMIN_KEY:'local-fixture-only',SPACE_PAINT_SUSPENDED:'true',TEMPLE_PREVIEW:'true',PREVIEW_SHA},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
try{
 const base=await mf.ready;
 const call=(path,body,token)=>fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 const checked=async r=>{const res=await r,data=await res.json();assert.equal(res.status,200,JSON.stringify(data));return data;};
 const data=await checked(call('/api/gallery-media-manifest?prepare=1')),items=data.artworks.filter(a=>String(a.mediaId).startsWith('preview-collect-media-'));
 const video=items.find(a=>a.type==='video'),model=items.find(a=>a.type==='model');assert.ok(video&&model);assert.ok(items.length>=12);
 for(const art of [video,model]){
  const r=await call('/api/collect-thumb/'+art.mediaId);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/jpeg');assert.ok((await r.arrayBuffer()).byteLength<=8192);
  const media=await call('/api/art-media/'+art.mediaId);assert.equal(media.status,200);assert.equal(media.headers.get('content-type'),art.mime);await media.body.cancel();
 }
 const a=await checked(call('/api/join',{mode:'guest',name:'Collect mixed tester',color:'#43b59a'}));
 for(const art of [video,model,...items.filter(a=>a.type==='image').slice(0,8)])await checked(call('/api/artwork-comments?id='+encodeURIComponent(art.id),{text:'Collect verification'},a.token));
 const c=await checked(call('/api/collect?page=0',{},a.token));assert.equal(c.comments,10);assert.equal(c.rewarded,true);assert.ok(c.entries.some(x=>x.kind==='video'));assert.ok(c.entries.some(x=>x.kind==='model'));
 await checked(call('/api/artwork-comments?id='+encodeURIComponent(model.id),{text:'Repeat'},a.token));
 const again=await checked(call('/api/collect?page=0',{},a.token));assert.equal(again.comments,10);assert.equal(again.rewarded,true);
 const world=await checked(call('/api/world',undefined,a.token));assert.equal(world.world.profile.wingDesignCredits,1);
 console.log('V354 Collect preview: real model/video media, static thumbnails, comments, one canvas reward verified');
}finally{await mf.dispose();}
