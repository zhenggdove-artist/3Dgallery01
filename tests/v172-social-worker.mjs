import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {PLATFORMS} from '../src/shared/arena.js';
const bundle=await build({entryPoints:[fileURLToPath(new URL('../cloudflare/worker.js',import.meta.url))],bundle:true,write:false,format:'esm',target:'es2022',external:['cloudflare:workers'],logLevel:'error'});
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'v172-social-fixture',modules:[{type:'ESModule',path:'worker.mjs',contents:bundle.outputFiles[0].text}],compatibilityDate:'2026-10-13',bindings:{TEMPLE_ADMIN_KEY:'local-fixture-only',SPACE_PAINT_SUSPENDED:'true',TEMPLE_PREVIEW:'true',PREVIEW_SHA:'fixture'},durableObjects:{TEMPLE_ROOM:{className:'TempleRoom',useSQLite:true}}}],host:'127.0.0.1',port:0}));
try{
 const base=await mf.ready;
 const call=(path,body,token)=>fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 const checked=async r=>{const res=await r,data=await res.json();assert.equal(res.status,200,JSON.stringify(data));return data;};
 const cap=await checked(call('/api/social-capabilities'));assert.equal(cap.preview,true);assert.equal(cap.commit,'fixture');
 const a=await checked(call('/api/join',{mode:'guest',name:'Commenter A',color:'#43b59a'})),b=await checked(call('/api/join',{mode:'guest',name:'Commenter B',color:'#abcdee'}));
 const gm=await checked(call('/api/join',{mode:'guest',name:'Ely',color:'#43b59a',memoryCode:'local-fixture-only'}));assert.equal(gm.self.profile.admin,true);
 const path='/api/artwork-comments?id='+encodeURIComponent(PLATFORMS[1].id);
 assert.equal((await call(path)).status,401);assert.equal((await call(path,{text:'   '},a.token)).status,400);assert.equal((await call(path,{text:'x'.repeat(501)},a.token)).status,400);
 const model=await checked(call('/api/artwork-comments?id='+PLATFORMS[0].id,{text:'model'},a.token));assert.equal(model.credit,1);
 const one=await checked(call(path,{text:'<plain text>',author:'spoof'},a.token));assert.equal(one.comment.author,'Commenter A');assert.equal(one.credit,1);
 const read=await checked(call(path,undefined,b.token));assert.equal(read.comments[0].text,'<plain text>');assert.equal(read.comments[0].author,'Commenter A');assert.equal(read.more,false);
 const repeat=await checked(call(path,{text:'Repeat by A'},a.token));assert.equal(repeat.credit,1);
 const second=await checked(call(path,{text:'Second'},b.token));assert.equal(second.credit,2);
 const all=await checked(call(path,undefined,a.token));assert.equal(all.comments.length,3);assert.equal(all.credit,2);
 console.log('V172 social Worker verified: isolated preview, GM key, authenticated plain-text comments, validation and cross-player persistence.');
}finally{await mf.dispose();}
